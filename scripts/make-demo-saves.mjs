// 用 balanced 机器人生成评委通道的六个离线章节快照
import { mkdirSync, writeFileSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBot } from '../tests/helpers/bot.mjs';
import { serializeState } from '../src/game/save.js';
import { createState } from '../src/game/state.js';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../assets/game/demo-saves');
mkdirSync(OUT, { recursive: true });
const snapshots = new Map([['opening', serializeState(createState(20230301))]]);

const result = runBot('balanced', 20230301, 1199, {
  beforeEvents(state) {
    if (state.events.active === 'E04') capture('typhoon', state);
    if (state.events.active === 'E16') capture('gaokao', state);
    if (state.events.active === 'E18') capture('truss', state);
    if (state.events.active === 'E22') capture('semester', state);
    if (state.events.active === 'E26') capture('finale', state);
  },
});
function capture(id, state) {
  if (!snapshots.has(id)) snapshots.set(id, serializeState(state));
}

for (const id of ['opening', 'typhoon', 'gaokao', 'truss', 'semester', 'finale']) {
  const text = snapshots.get(id);
  if (!text) throw new Error(`未生成章节 ${id}；竣工结果：${result.summary}`);
  const file = resolve(OUT, `${id}.json`);
  writeFileSync(file, text);
  const bytes = statSync(file).size;
  if (bytes >= 200 * 1024) throw new Error(`${id}.json 超过 200 KB：${bytes}`);
  const state = JSON.parse(text);
  console.log(`${id}.json｜第 ${state.day} 天｜事件 ${state.events.active || '无'}｜${(bytes / 1024).toFixed(1)} KB`);
}
