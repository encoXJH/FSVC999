// server.mjs — 静态服务 + /api/llm 代理（只用 node 内置模块，零依赖）
import { createServer } from 'node:http';
import { readFile, stat, mkdir, unlink, rename, realpath } from 'node:fs/promises';
import { existsSync, readFileSync, createReadStream } from 'node:fs';
import { join, extname, resolve, relative } from 'node:path';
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
  } catch { /* .env 不存在就是离线模式 */ }
  return env;
}
const ENV = { ...loadEnv(), ...process.env };   // process.env 优先，便于测试注入
const PORT = Number(ENV.PORT || 8000);
const LLM_BASE = (ENV.LLM_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/$/, '');
const LLM_KEY = ENV.LLM_API_KEY || '';
const LLM_MODEL = ENV.LLM_MODEL || 'deepseek-chat';
const LLM_TIMEOUT = Number(ENV.LLM_TIMEOUT_MS || 30000);
const DAILY_LIMIT = Number(ENV.LLM_DAILY_LIMIT || 0);

// 本地参考音色不可用时走 Piper，再由客户端降级到系统朗读。
let FFMPEG = null;
try { FFMPEG = createRequire(import.meta.url)('ffmpeg-static'); } catch { /* 无编码器时仅回退浏览器朗读 */ }
const PYTHON = ENV.TTS_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const TTS_MODEL = join(ROOT, 'assets/game/tts/zh_CN-huayan-medium.onnx');
const TTS_CACHE = join(ROOT, 'tmp/tts-cache');
const REFERENCE_DIR = resolve(ROOT, ENV.TTS_REFERENCE_DIR ?? 'voice-local');
const REFERENCE_SCRIPT = join(ROOT, 'scripts/tts-reference.py');
const REFERENCE_MODEL = join(REFERENCE_DIR, 'sherpa-onnx-zipvoice-distill-int8-zh-en-emilia');
const REFERENCE_FILES = ['encoder.int8.onnx', 'decoder.int8.onnx', 'tokens.txt', 'lexicon.txt', 'espeak-ng-data', 'vocos_24khz.onnx'];
const REFERENCE_SPEED = { li: 0.96, chen: 1.02, fang: 0.96, huang: 0.91, zhou: 1.07, zheng: 0.94, qian: 1.03 };
const TTS_PROFILES = Object.freeze({
  li: { pitch: 1.175, length: 1.10 },
  chen: { pitch: 1.22, length: 1.02 },
  fang: { pitch: 1.65, length: 0.98 },
  huang: { pitch: 1.10, length: 1.18 },
  zhou: { pitch: 1.24, length: 1.02 },
  zheng: { pitch: 1.17, length: 1.10 },
  qian: { pitch: 1.21, length: 1.00 },
});
const TTS_EQ = 'entry(100,5.3);entry(250,2.4);entry(500,-4.2);entry(1000,4.7);entry(2000,3.7);entry(4000,-4.7);entry(8000,6.0)';
let ttsQueue = Promise.resolve();

function runProcess(command, args, input, timeoutMs) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(command, args, { cwd: ROOT, windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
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

function ttsAvailable() {
  return !!(FFMPEG && (existsSync(TTS_MODEL) || referenceReady('male') || referenceReady('female')));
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

async function synthesizeTts(speaker, text) {
  const { gender } = speechProfile(speaker);
  if (referenceReady(gender)) {
    try {
      const hash = createHash('sha256').update(`zipvoice-v1\0${speaker}\0${REFERENCE_SPEED[speaker]}\0${text}\0`);
      for (const ext of ['wav', 'txt']) hash.update(await readFile(join(REFERENCE_DIR, `${gender}.${ext}`)));
      for (const file of REFERENCE_FILES) {
        const meta = await stat(join(REFERENCE_MODEL, file));
        hash.update(`\0${meta.size}:${meta.mtimeMs}`);
      }
      const data = await renderSpeech(hash.digest('hex'), (raw) => runProcess(PYTHON, [
        REFERENCE_SCRIPT, REFERENCE_DIR, gender, raw, String(REFERENCE_SPEED[speaker]),
      ], text, 15000), 'alimiter=limit=0.9');
      return { data, engine: 'zipvoice-reference' };
    } catch { console.warn('[tts] reference synthesis failed; trying Piper'); }
  }
  if (!existsSync(TTS_MODEL)) throw new Error('tts_unavailable');
  const profile = TTS_PROFILES[speaker];
  const key = createHash('sha1').update(`${speaker}\0${text}`).digest('hex');
  const filter = `rubberband=pitch=${profile.pitch}:tempo=1.0:formant=preserved,firequalizer=gain_entry='${TTS_EQ}',alimiter=limit=0.9`;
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

// ---- 限流与配额 ----
const callLog = [];            // 每分钟 30 次
let dailyCount = 0;
let dailyReset = new Date().toDateString();
function throttle() {
  const today = new Date().toDateString();
  if (today !== dailyReset) { dailyReset = today; dailyCount = 0; }
  if (DAILY_LIMIT > 0 && dailyCount >= DAILY_LIMIT) return 'quota';
  const now = Date.now();
  while (callLog.length && now - callLog[0] > 60000) callLog.shift();
  if (callLog.length >= 30) return 'rate';
  callLog.push(now);
  dailyCount++;
  return null;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2',
  '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.zip': 'application/zip',
};

const KIND_WHITELIST = new Set(['radio', 'talk', 'advisor', 'dress', 'event', 'chronicle', 'stone']);

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

async function handleLlm(req, res) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 65536) { send(res, 413, { ok: false, error: 'too_large' }); return; }
  }
  let payload;
  try { payload = JSON.parse(body); } catch { send(res, 400, { ok: false, error: 'bad_json' }); return; }
  const { kind, messages, temperature = 0.7, max_tokens = 600, json = false } = payload || {};
  if (!KIND_WHITELIST.has(kind)) { send(res, 400, { ok: false, error: 'bad_kind' }); return; }
  if (!Array.isArray(messages) || messages.length === 0) { send(res, 400, { ok: false, error: 'bad_messages' }); return; }
  if (!LLM_KEY) { send(res, 200, { ok: false, error: 'no_key' }); return; }
  const t = throttle();
  if (t) { send(res, 200, { ok: false, error: t }); return; }

  const started = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), LLM_TIMEOUT);
  try {
    const reqBody = {
      model: LLM_MODEL, messages, temperature,
      max_tokens: Math.min(max_tokens, 1200),
    };
    if (json) reqBody.response_format = { type: 'json_object' };
    let r = await fetch(`${LLM_BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${LLM_KEY}` },
      body: JSON.stringify(reqBody),
      signal: ctrl.signal,
    });
    // 服务商不支持 response_format 时去掉重试一次
    if (!r.ok && json) {
      delete reqBody.response_format;
      r = await fetch(`${LLM_BASE}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${LLM_KEY}` },
        body: JSON.stringify(reqBody),
        signal: ctrl.signal,
      });
    }
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      console.log(`[llm] ${kind} upstream ${r.status} ${Date.now() - started}ms`);
      send(res, 200, { ok: false, error: `upstream_${r.status}` });
      return;
    }
    const data = await r.json();
    const content = data?.choices?.[0]?.message?.content ?? '';
    const usage = data?.usage;
    console.log(`[llm] ${kind} ok ${Date.now() - started}ms tokens=${usage?.total_tokens ?? '?'}`);
    send(res, 200, { ok: true, content, latencyMs: Date.now() - started });
  } catch (e) {
    const isTimeout = e.name === 'AbortError';
    console.log(`[llm] ${kind} ${isTimeout ? 'timeout' : 'error'} ${Date.now() - started}ms`);
    send(res, 200, { ok: false, error: isTimeout ? 'timeout' : 'network' });
  } finally {
    clearTimeout(timer);
  }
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
  if (path === '/api/llm/status' && req.method === 'GET') {
    send(res, 200, { online: !!LLM_KEY && (DAILY_LIMIT === 0 || dailyCount < DAILY_LIMIT), model: LLM_MODEL });
    return;
  }
  if (path === '/api/llm' && req.method === 'POST') { await handleLlm(req, res); return; }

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
    const data = await readFile(fp);
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch {
    send(res, 404, 'not found', 'text/plain');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`校园服务器 http://127.0.0.1:${PORT}/  (LLM: ${LLM_KEY ? LLM_MODEL + ' 在线' : '未配置 Key，离线模式'})`);
});
