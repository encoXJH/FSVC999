import { describe, it } from 'node:test';
import assert from 'node:assert';
import { checkStatus, isOnline, setAiMode, callLLM } from '../src/game/ai/llm.js';
import { advisor } from '../src/game/ai/advisor.js';
import { createState } from '../src/game/state.js';

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

function response(online) {
  return { json: async () => ({ online }) };
}

describe('llm 状态请求竞态', () => {
  it('迟到的在线状态不能覆盖强制离线', async (t) => {
    const originalFetch = globalThis.fetch;
    const request = deferred();
    globalThis.fetch = () => request.promise;
    t.after(() => { globalThis.fetch = originalFetch; setAiMode('offline'); });

    setAiMode('auto');
    const pending = checkStatus();
    setAiMode('offline');
    request.resolve(response(true));
    assert.equal(await pending, false);
    assert.equal(isOnline(), false);

    setAiMode('auto');
    assert.equal(isOnline(), false);
  });

  it('对讲非法 JSON 只重试一次后离线回退', async (t) => {
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = async (url) => {
      calls++;
      if (url === '/api/llm/status') return { json: async () => ({ online: true }) };
      return { json: async () => ({ ok: true, content: '仍然不是 JSON' }) };
    };
    t.after(() => { globalThis.fetch = originalFetch; setAiMode('offline'); });
    setAiMode('auto');
    await checkStatus();
    const result = await callLLM('radio', []);
    assert.equal(result.ok, false);
    assert.equal(result.error, 'invalid_json');
    assert.equal(calls, 3);
  });

  it('建议数组含 null 时由离线分析接管', async (t) => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      if (url === '/api/llm/status') return { json: async () => ({ online: true }) };
      return { json: async () => ({ ok: true, content: JSON.stringify({ reply: '在线回答', suggestions: [null] }) }) };
    };
    t.after(() => { globalThis.fetch = originalFetch; setAiMode('offline'); });
    setAiMode('auto');
    await checkStatus();
    const result = await advisor(createState(1));
    assert.ok(result.reply.length > 0);
    assert.notEqual(result.reply, '在线回答');
  });

  it('并发的旧状态请求不能覆盖较新的请求', async (t) => {
    const originalFetch = globalThis.fetch;
    const requests = [];
    globalThis.fetch = () => {
      const request = deferred();
      requests.push(request);
      return request.promise;
    };
    t.after(() => { globalThis.fetch = originalFetch; setAiMode('offline'); });

    setAiMode('auto');
    const older = checkStatus();
    const newer = checkStatus();
    requests[1].resolve(response(true));
    assert.equal(await newer, true);
    requests[0].resolve(response(false));
    await older;
    assert.equal(isOnline(), true);
  });
});
