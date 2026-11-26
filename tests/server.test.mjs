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

test('POST /api/llm with invalid kind returns 400', async () => {
  const r = await fetch(base + '/api/llm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'evil', messages: [{ role: 'user', content: 'hi' }] }),
  });
  assert.equal(r.status, 400);
});
