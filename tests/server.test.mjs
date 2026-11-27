import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let server, base;

before(async () => {
  const port = 18000 + Math.floor(Math.random() * 1000);
  base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [join(ROOT, 'server.mjs')], {
    env: { ...process.env, PORT: String(port), LLM_API_KEY: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stderr.on('data', (d) => console.error('[server]', String(d)));
  // 等服务起来
  let ok = false;
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(base + '/'); if (r.ok) { ok = true; break; } } catch { }
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(ok, 'server should start');
});

after(() => { server?.kill(); });

test('GET / returns html', async () => {
  const r = await fetch(base + '/');
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.ok(text.includes('<html'), 'should return html');
});

test('path traversal is rejected', async () => {
  // fetch 会规范化 /../，所以直接发原始 HTTP 请求测试服务端防御
  const { request } = await import('node:http');
  const result = await new Promise((resolve) => {
    const req = request(base + '/..%2f..%2fpackage.json', { method: 'GET' }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('error', () => resolve(0));
    req.end();
  });
  assert.ok([403, 404].includes(result), `expected 403 or 404, got ${result}`);
});

test('/api/llm/status without key returns offline, no key leaked', async () => {
  const r = await fetch(base + '/api/llm/status');
  assert.equal(r.status, 200);
  const data = await r.json();
  assert.equal(data.online, false);
  assert.ok(!JSON.stringify(data).toLowerCase().includes('sk-'), 'should not leak key');
});

test('静态资源不暴露 .env、本地参考录音或合成缓存', async () => {
  for (const path of ['/.env', '/voice-local/male.wav', '/tmp/tts-cache/sample.mp3', '/assets/..%2fvoice-local/female.txt']) {
    assert.equal((await fetch(base + path)).status, 403, path);
  }
  assert.equal((await fetch(base + '/src/game/boot.js')).status, 200);
});

test('MP4 支持分段读取与正确 MIME', async () => {
  const r = await fetch(base + '/assets/game/video/home.mp4', { headers: { Range: 'bytes=0-1023' } });
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('content-type'), 'video/mp4');
  assert.match(r.headers.get('content-range'), /^bytes 0-1023\//);
  const data = await r.arrayBuffer();
  assert.equal(data.byteLength, 1024);
  const whole = await fetch(base + '/assets/game/video/home.mp4');
  assert.equal(whole.headers.get('accept-ranges'), 'bytes');
  await whole.body?.cancel();
});

test('离线 TTS 返回真实音频并缓存', async () => {
  const status = await (await fetch(base + '/api/tts/status')).json();
  assert.equal(status.available, true);
  assert.equal(status.offline, true);
  for (const gender of ['male', 'female']) assert.equal(typeof status.references[gender], 'boolean');
  const payload = { speaker: 'li', text: '先干活。' };
  const first = await fetch(base + '/api/tts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('content-type'), 'audio/mpeg');
  assert.match(first.headers.get('x-tts-engine'), /^(zipvoice-reference|piper-offline)$/);
  const audio = await first.arrayBuffer();
  assert.ok(audio.byteLength > 1000);
  const second = await fetch(base + '/api/tts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  assert.equal(second.headers.get('content-type'), 'audio/mpeg');
  assert.equal(second.headers.get('x-tts-engine'), first.headers.get('x-tts-engine'));
  assert.deepEqual(new Uint8Array(await second.arrayBuffer()), new Uint8Array(audio));
  const invalid = await fetch(base + '/api/tts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ speaker: 'bad', text: 'x' }),
  });
  assert.equal(invalid.status, 400);
  const prototypeKey = await fetch(base + '/api/tts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ speaker: 'constructor', text: 'x' }),
  });
  assert.equal(prototypeKey.status, 400);
});

test('POST /api/llm with invalid kind returns 400', async () => {
  const r = await fetch(base + '/api/llm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'evil', messages: [{ role: 'user', content: 'hi' }] }),
  });
  assert.equal(r.status, 400);
});
