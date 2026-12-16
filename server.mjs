// server.mjs — 静态服务与可选本机朗读（只用 node 内置模块，零依赖）
import { createServer } from 'node:http';
import { readFile, stat, mkdir, unlink, rename, realpath } from 'node:fs/promises';
import { existsSync, readFileSync, createReadStream } from 'node:fs';
import { delimiter, isAbsolute, join, extname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { speechProfile } from './src/game/data/voice.js';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));

// ---- .env 手写解析（支持 KEY=VALUE 和 # 注释） ----
function loadEnv() {
  const env = {};
  try {
    for (const line of readFileSync(join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (m && !line.trim().startsWith('#')) env[m[1]] = m[2];
    }
  } catch { /* 无本机配置时使用默认值 */ }
  return env;
}
const ENV = { ...loadEnv(), ...process.env };   // process.env 优先，便于测试注入
const PORT = Number(ENV.PORT || 8000);
// 朗读只用本机 Piper；没有 Piper 模型或编码器时由客户端降级到系统朗读。
// voice-local/ 里的参考录音和 ZipVoice 模型目前只用于状态显示和实验脚本，合成链路不再使用。
let FFMPEG = null;
try { FFMPEG = createRequire(import.meta.url)('ffmpeg-static'); } catch { /* 无编码器时仅回退浏览器朗读 */ }
const PYTHON = ENV.TTS_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const TTS_MODEL = join(ROOT, 'assets/game/tts/zh_CN-huayan-medium.onnx');
const TTS_CACHE = ENV.GAME_TTS_CACHE || join(ROOT, 'tmp/tts-cache');
const REFERENCE_DIR = resolve(ROOT, ENV.TTS_REFERENCE_DIR ?? 'voice-local');
const REFERENCE_SCRIPT = join(ROOT, 'scripts/tts-reference.py');
const REFERENCE_MODEL = join(REFERENCE_DIR, 'sherpa-onnx-zipvoice-distill-int8-zh-en-emilia');
const REFERENCE_FILES = ['encoder.int8.onnx', 'decoder.int8.onnx', 'tokens.txt', 'lexicon.txt', 'espeak-ng-data', 'vocos_24khz.onnx'];
// Piper 的 huayan 模型本身是女声（实测基频约 209 Hz）。男角色靠 rubberband 降调成男声，
// 女角色只需轻微调整。pitch 按实测可懂度与基频定：降太多伤可懂度，太多又不像男声。
// 全部 23 句男声 × 3 次实测：这一组参数的非单音节可懂度 0.956、谐波占比 0.844、
// 基频中位 175.6 Hz、句内最大停顿 0.172 秒，均优于 ZipVoice 参考音色路径。
const TTS_PROFILES = Object.freeze({
  li: { pitch: 0.74, length: 1.10 },    // 李工：沉稳、慢
  chen: { pitch: 0.82, length: 1.02 },  // 老陈：稍亮、稍快
  // 阿芳：唯一女性角色。原 1.65 把基频推到 305–363 Hz，音节可懂度从 1.00 掉到 0.78。
  fang: { pitch: 1.06, length: 1.00 },
  // 黄师傅：原先 0.72 是全场最极端的降调，基频约 165 Hz，比其他男角色（173–192 Hz）低一截；
  // Piper 的女声模型降到这个程度最不自然。升到 0.76 后约 174 Hz，与李工（0.74）、郑处长（0.76）同档，
  // 语速仍是最慢的（length 1.18）。
  // 试过给他去掉男声均衡里 100/250 Hz 的提升，语音频带的谐波占比反而从 0.48 降到 0.38，已放弃。
  huang: { pitch: 0.76, length: 1.18 },
  zhou: { pitch: 0.84, length: 1.02 },  // 小周：年轻、急促一点
  zheng: { pitch: 0.76, length: 1.10 }, // 郑处长：克制、压得住
  qian: { pitch: 0.80, length: 1.00 },
});
// 男声 EQ：补低频、压 500 Hz 浑浊、提 8 kHz 空气感。
const TTS_EQ = 'entry(100,5.3);entry(250,2.4);entry(500,-4.2);entry(1000,4.7);entry(2000,3.7);entry(4000,-4.7);entry(8000,6.0)';
// 女声不能套男声 EQ：女声基频高，8 kHz +6 dB 和 1 kHz +4.7 dB 会放大齿音与金属感。
// 这里只轻压 250/500 Hz 的箱体浑浊、略提 1.2 kHz 清晰度与 2.8 kHz 临场感，并压 6 kHz 以上齿音。
const TTS_EQ_FEMALE = 'entry(250,-1.0);entry(500,-1.5);entry(1200,1.0);entry(2800,2.5);entry(6000,-1.0);entry(9000,-2.0)';
// 合成响度统一，不能只限峰值：原音频平均音量小、瞬时尖峰高，滑杆拉满也听不清。
const TTS_LOUDNESS = 'loudnorm=I=-13:TP=-1.5:LRA=9,alimiter=limit=0.89';
const TTS_FILTER_VERSION = 'voice-huang-v6';
// Piper 的 espeak 桥在 stdin 非 UTF-8 时会抛 UnicodeEncodeError（"今天有鱼丸汤。"可复现），
// 表现是 wave 报 "# channels not specified"，整条回退链静默失败。固定子进程编码即可。
const TTS_CHILD_ENV = { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' };

// 只改送进合成器的文本，不改游戏数据。事件台词里有舞台提示和书名号，
// 直接送进去会被当成正文读出来（"（沉默很久）"实测多出约 0.8 秒语音）。
export function normalizeForSpeech(text) {
  return String(text)
    .replace(/（[^（）]*）|\([^()]*\)/g, '，')          // 舞台提示：（沉默很久）（皱眉）
    .replace(/《[^《》]*》/g, ' ')                       // 书名号只留内容
    .replace(/[“”„‟‘’「」『』]/g, '')                   // 引号不发音
    .replace(/[—–－]/g, '，')                            // 破折号当停顿
    .replace(/…+|\.{3,}/g, '，')                         // 省略号当停顿
    .replace(/[·•]/g, ' ')
    .replace(/，{2,}/g, '，')
    .replace(/^[，。、；：！？\s]+/u, '')                 // 句首标点不产生停顿
    .trim();
}

// 句末补终止符，合成器才会给出收尾的降调而不是把尾音截断。
function speechText(text) {
  const normalized = normalizeForSpeech(text);
  if (!normalized) return '';
  return /[。！？]$/u.test(normalized) ? normalized : `${normalized}。`;
}

let ttsQueue = Promise.resolve();

function runProcess(command, args, input, timeoutMs) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(command, args, { cwd: ROOT, env: TTS_CHILD_ENV, windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '';
    const timer = setTimeout(() => { child.kill(); rejectRun(new Error('tts_timeout')); }, timeoutMs);
    child.stderr.on('data', (chunk) => { if (stderr.length < 4000) stderr += String(chunk); });
    child.on('error', (error) => { clearTimeout(timer); rejectRun(error); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolveRun();
      else rejectRun(new Error(stderr.trim() || `exit_${code}`));
    });
    child.stdin.on('error', () => {});
    if (input) child.stdin.write(input);
    child.stdin.end();
  });
}

function referenceReady(gender) {
  return ENV.TTS_REFERENCE_DIR !== '' && existsSync(REFERENCE_SCRIPT)
    && REFERENCE_FILES.every((file) => existsSync(join(REFERENCE_MODEL, file)))
    && ['wav', 'txt'].every((ext) => existsSync(join(REFERENCE_DIR, `${gender}.${ext}`)));
}

// Source checkouts can use an installed encoder when the bundled binary is absent.
if (!FFMPEG || !existsSync(FFMPEG)) {
  const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  FFMPEG = (process.env.PATH || '').split(delimiter).filter(isAbsolute)
    .map(dir => join(dir, exe)).find(path => existsSync(path));
}

function ttsAvailable() {
  return !!(FFMPEG && existsSync(TTS_MODEL));
}

async function renderSpeech(key, generate, filter) {
  await mkdir(TTS_CACHE, { recursive: true });
  const output = join(TTS_CACHE, `${key}.mp3`);
  if (existsSync(output)) return readFile(output);
  const raw = join(TTS_CACHE, `${key}-${process.pid}.wav`);
  const partial = join(TTS_CACHE, `${key}-${process.pid}.mp3`);
  try {
    await generate(raw);
    await runProcess(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-i', raw, '-af', filter, '-ar', '48000', '-c:a', 'libmp3lame', '-b:a', '128k', partial], null, 30000);
    const audio = await readFile(partial);
    await rename(partial, output);
    return audio;
  } finally {
    await Promise.all([raw, partial].map((path) => unlink(path).catch(() => {})));
  }
}

async function synthesizeTts(speaker, rawText) {
  const { gender } = speechProfile(speaker);
  const text = speechText(rawText);
  if (!text) throw new Error('tts_empty_text');
  // 全部角色都走 Piper，不再按句子长度切换引擎：
  // 1) 参考音色本身不是男声——male.wav 实测基频 205–213 Hz，80–160 Hz 几乎无能量，
  //    克隆出来 6 个男角色都是同一个偏高嗓音；female.wav 更是气声录音（500 Hz 以下能量 0.7%）。
  // 2) 之前"短句交给 Piper、长句走参考音色"会让同一角色长短句换音色，
  //    而 Piper 女声模型配 1.10–1.24 的升调反而比参考音色更女声。
  // 3) Piper 谐波占比 0.844（参考音色 0.648–0.704）、句内停顿翻倍、合成快 36%，可懂度持平。
  if (!existsSync(TTS_MODEL)) throw new Error('tts_unavailable');
  const profile = TTS_PROFILES[speaker];
  const key = createHash('sha1').update(`${TTS_FILTER_VERSION}\0${speaker}\0${text}`).digest('hex');
  const eq = gender === 'female' ? TTS_EQ_FEMALE : TTS_EQ;
  const filter = `rubberband=pitch=${profile.pitch}:tempo=1.0:formant=preserved,firequalizer=gain_entry='${eq}',${TTS_LOUDNESS}`;
  const data = await renderSpeech(key, (raw) => runProcess(PYTHON, [
    '-m', 'piper', '-m', TTS_MODEL, '--data-dir', join(ROOT, 'assets/game/tts'),
    '-f', raw, '--length-scale', String(profile.length), '--sentence-silence', '0.3',
  ], text, 120000), filter);
  return { data, engine: 'piper-offline' };
}

// 用路径段做白名单；私人提示音、缓存和 .env 均不属于静态资源。
function publiclyServed(path) {
  return path === 'index.html' || !path.split('/').some((segment) => segment.startsWith('.'))
    && ['assets/', 'src/', 'node_modules/three/'].some((prefix) => path.startsWith(prefix));
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2',
  '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.zip': 'application/zip',
};


function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

async function handleTts(req, res) {
  req.setEncoding('utf8');
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 16384) { send(res, 413, { ok: false, error: 'too_large' }); return; }
  }
  let payload;
  try { payload = JSON.parse(body); } catch { send(res, 400, { ok: false, error: 'bad_json' }); return; }
  const speaker = String(payload?.speaker || '');
  const text = String(payload?.text || '').trim();
  if (!Object.hasOwn(TTS_PROFILES, speaker) || !text || text.length > 500) { send(res, 400, { ok: false, error: 'bad_request' }); return; }
  if (!ttsAvailable()) { send(res, 200, { ok: false, error: 'unavailable' }); return; }
  const task = ttsQueue.then(() => synthesizeTts(speaker, text));
  ttsQueue = task.catch(() => {});
  try {
    const { data, engine } = await task;
    res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store', 'Content-Length': data.length, 'X-TTS-Engine': engine });
    res.end(data);
  } catch {
    console.warn('[tts] offline synthesis failed');
    send(res, 200, { ok: false, error: 'synth_failed' });
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let path;
  try { path = decodeURIComponent(url.pathname); }
  catch { send(res, 400, 'invalid path', 'text/plain'); return; }

  if (path === '/api/tts/status' && req.method === 'GET') {
    send(res, 200, { available: ttsAvailable(), offline: true, references: { male: referenceReady('male'), female: referenceReady('female') } });
    return;
  }
  if (path === '/api/tts' && req.method === 'POST') { await handleTts(req, res); return; }
  if (path.startsWith('/api/')) { send(res, 404, { ok: false, error: 'not_found' }); return; }

  // 静态文件
  const fp = join(ROOT, path === '/' ? 'index.html' : path);
  if (!publiclyServed(relative(ROOT, fp).replaceAll('\\', '/'))) { send(res, 403, 'forbidden', 'text/plain'); return; }
  try {
    if (!publiclyServed(relative(ROOT, await realpath(fp)).replaceAll('\\', '/'))) { send(res, 403, 'forbidden', 'text/plain'); return; }
    const st = await stat(fp);
    if (st.isDirectory()) { send(res, 403, 'forbidden', 'text/plain'); return; }
    const ext = extname(fp).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    if (ext === '.mp4') {
      const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), st.size - 1) : st.size - 1;
        if (start >= st.size || end < start) {
          res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
          res.end();
          return;
        }
        res.writeHead(206, {
          'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache',
          'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1,
        });
        createReadStream(fp, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
      createReadStream(fp).pipe(res);
      return;
    }
    let data = await readFile(fp);
    if (process.argv.includes('--dev') && fp === join(ROOT,'index.html')) {
      data = data.toString('utf8').replace('<head>', '<head><meta name="campus-development" content="enabled">');
    }
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch {
    send(res, 404, 'not found', 'text/plain');
  }
});

// Windows 启动器等本机服务真正就绪再打开页面。固定端口优先，以保留浏览器存档。
const desktop = process.argv.includes('--open') && process.platform === 'win32';
export { server };
export const ready = new Promise(resolve => {
  server.once('listening',()=>resolve(true));
  server.once('error',()=>resolve(false));
});
let port = PORT;
server.on('error', error => {
  if (desktop && error.code === 'EADDRINUSE' && port < PORT + 9) {
    console.warn(`端口 ${port} 已被使用，换用 ${port + 1}。存档按端口分开，请优先使用原窗口。`);
    server.listen(++port, '127.0.0.1');
  } else {
    console.error(error.message);
    process.exitCode = 1;
  }
});
server.once('listening', () => {
  const url = `http://127.0.0.1:${server.address().port}/`;
  console.log(`校园服务器 ${url}  （独立运行）\n关闭此窗口可停止游戏服务。`);
  if (desktop) {
    const browser = spawn('explorer.exe', [url], { stdio: 'ignore', windowsHide:true });
    browser.on('error', () => console.log('请复制上方地址，用 Edge 或 Chrome 打开。'));
    browser.unref();
  }
});
server.listen(port, '127.0.0.1');
