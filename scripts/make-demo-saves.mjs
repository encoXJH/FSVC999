// 用 balanced 机器人生成章节试玩的六个离线快照
import { mkdirSync, writeFileSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBot } from '../tests/helpers/bot.mjs';
import { serializeState } from '../src/game/save.js';
import { createState } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { SEMESTER_DAY } from '../src/game/data/config.js';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../assets/game/demo-saves');
mkdirSync(OUT, { recursive: true });
const snapshots = new Map([['opening', serializeState(createState(20230301))]]);

let finished = null;
const result = runBot('balanced', 20230301, 1199, {
  beforeEvents(state) {
    finished = state;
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

// 开学交付（E22）固定在第 916 天触发，而稳健机器人往往在第 916 天前就竣工了，游戏不再推进，E22 永远等不到。
// E22 只看日期、不看工程包（events.js 的 triggerKind）。所以把竣工那一刻的存档拨回第 915 天：
// 各包保持完工（画面是建成的校园，和"开学了"对得上），只把 M4 标成未完成、事件队列清空，
// 再推进两天——事件检查在每天开头做、日期在结尾才加一，所以第 916 天那次检查才会触发 E22。
function rewindToSemester(finishedState) {
  const state = JSON.parse(JSON.stringify(finishedState));
  state.phase = 'play';
  state.day = SEMESTER_DAY - 1;
  state.milestones.M4 = { done: false, day: null, onTime: null };
  delete state.flags.E26_passed; delete state.flags.E26_hold; delete state.flags.E26_passDay;
  state.events.queue = []; state.events.active = null; state.events.activeText = null; state.events.activeOptions = null;
  state.concrete.orders = [];
  stepDay(state);
  stepDay(state);
  return state;   // E22 正挂在场上：这就是要截的那一刻，不能答掉
}
if (!snapshots.has('semester') && finished) {
  const state = rewindToSemester(finished);
  if (state.events.active !== 'E22') throw new Error(`回拨后第 ${state.day} 天没有触发 E22（实际事件：${state.events.active || '无'}）`);
  capture('semester', state);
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
