// server.mjs — 静态服务 + /api/llm 代理（只用 node 内置模块，零依赖）
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { join, extname, resolve, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2',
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

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = decodeURIComponent(url.pathname);

  if (path === '/api/llm/status' && req.method === 'GET') {
    send(res, 200, { online: !!LLM_KEY && (DAILY_LIMIT === 0 || dailyCount < DAILY_LIMIT), model: LLM_MODEL });
    return;
  }
  if (path === '/api/llm' && req.method === 'POST') { await handleLlm(req, res); return; }

  // 静态文件
  let fp = normalize(join(ROOT, path === '/' ? 'index.html' : path));
  if (!fp.startsWith(ROOT)) { send(res, 403, 'forbidden', 'text/plain'); return; }
  try {
    const st = await stat(fp);
    if (st.isDirectory()) { send(res, 403, 'forbidden', 'text/plain'); return; }
    const data = await readFile(fp);
    res.writeHead(200, { 'Content-Type': MIME[extname(fp).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch {
    send(res, 404, 'not found', 'text/plain');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`校园服务器 http://127.0.0.1:${PORT}/  (LLM: ${LLM_KEY ? LLM_MODEL + ' 在线' : '未配置 Key，离线模式'})`);
});
