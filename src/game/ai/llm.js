// src/game/ai/llm.js — LLM 调用封装（02 §7.1）
// 超时、JSON 修复、重试（只有 radio 重试）

const TIMEOUTS = { radio: 8000, talk: 10000, advisor: 10000, dress: 6000, event: 15000, chronicle: 25000, stone: 8000 };
const TEMPERATURES = { radio: 0.2, talk: 0.8, advisor: 0.4, dress: 0.7, event: 0.9, chronicle: 0.9, stone: 0.9 };
const MAX_TOKENS = { radio: 400, talk: 300, advisor: 500, dress: 300, event: 800, chronicle: 1200, stone: 150 };

let aiMode = 'auto'; // auto | offline
let online = false;
let lastError = null;
let statusSequence = 0;
const llmLog = [];
function record(kind, result) {
  llmLog.push({ kind, ok: result.ok, error: result.error || '', latencyMs: result.latencyMs || 0, at: new Date().toISOString() });
  if (llmLog.length > 20) llmLog.shift();
  return result;
}
export function getLlmLog() { return llmLog.map((entry) => ({ ...entry })); }

export function setAiMode(mode) {
  aiMode = mode;
  statusSequence++;
  if (mode === 'offline') online = false;
}
export function getAiMode() { return aiMode; }
export function isOnline() { return aiMode === 'auto' ? online : false; }
export function getLastError() { return lastError; }

// 检查在线状态
export async function checkStatus() {
  const sequence = ++statusSequence;
  const modeSnapshot = aiMode;
  if (modeSnapshot === 'offline') { online = false; return false; }
  const commit = (value) => {
    if (sequence !== statusSequence || aiMode !== modeSnapshot || aiMode === 'offline') return isOnline();
    online = value;
    return online;
  };
  try {
    const res = await fetch('/api/llm/status', { signal: AbortSignal.timeout(3000) });
    const data = await res.json();
    return commit(data.online === true);
  } catch {
    return commit(false);
  }
}

// 调用 LLM
export async function callLLM(kind, messages, { json = true, timeoutMs, temperature, maxTokens, canRetry = true } = {}) {
  const timeout = timeoutMs ?? TIMEOUTS[kind] ?? 12000;
  const temp = temperature ?? TEMPERATURES[kind] ?? 0.7;
  const tokens = maxTokens ?? MAX_TOKENS[kind] ?? 600;

  if (!isOnline()) {
    return record(kind, { ok: false, error: 'offline', latencyMs: 0 });
  }

  const start = Date.now();
  try {
    const res = await fetch('/api/llm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, messages, temperature: temp, max_tokens: tokens, json }),
      signal: AbortSignal.timeout(timeout),
    });
    const data = await res.json();
    const latencyMs = Date.now() - start;
    if (!data.ok) {
      lastError = data.error;
      return record(kind, { ok: false, error: data.error, latencyMs });
    }
    if (json) {
      const parsed = parseJson(data.content);
      if (!parsed.ok) {
        // radio 重试一次
        if (kind === 'radio' && canRetry) {
          const retryMessages = [...messages, { role: 'user', content: '你上一次的输出不是合法 JSON，请只输出 JSON。' }];
          return callLLM(kind, retryMessages, { json, timeoutMs: timeout, temperature: temp, maxTokens: tokens, canRetry: false });
        }
        return record(kind, { ok: false, error: 'invalid_json', latencyMs, raw: data.content });
      }
      return record(kind, { ok: true, data: parsed.data, latencyMs, raw: data.content });
    }
    return record(kind, { ok: true, text: data.content, latencyMs, raw: data.content });
  } catch (e) {
    const latencyMs = Date.now() - start;
    lastError = e.message;
    return record(kind, { ok: false, error: e.message, latencyMs });
  }
}

// JSON 解析：去掉 Markdown 代码围栏，截取第一个 { 到最后一个 }
function parseJson(text) {
  let s = text.trim();
  // 去掉 Markdown 代码围栏
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  // 截取第一个 { 到最后一个 }
  const first = s.indexOf('{');
  const last = s.lastIndexOf('}');
  if (first < 0 || last < 0 || last <= first) return { ok: false };
  s = s.slice(first, last + 1);
  try {
    return { ok: true, data: JSON.parse(s) };
  } catch {
    return { ok: false };
  }
}
