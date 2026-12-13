// tests/npc.test.mjs — 工友记忆、好感、聊天与闲话
import { describe, it } from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert';
import { createState } from '../src/game/state.js';
import { addMemory, relevantMemories } from '../src/game/memory.js';
import { changeAffinity, npcLine, oralUnlockText, oralUnlockNotice } from '../src/game/npc.js';
import { talkToNpc } from '../src/game/ai/talk.js';
import { CHATTER, TALK_LINES } from '../src/game/data/text.js';
import { CHATTER_RULES } from '../src/game/data/config.js';

const freshChatter = () => ({ lastDay: 0, cooldowns: {}, craneIdleDays: 0, pkgPhase: {} });

describe('npc & memory', () => {
  it('每人最多保留 30 条记忆，低权重旧记忆先裁掉', () => {
    const s = createState(1);
    for (let i = 0; i < 35; i++) {
      s.day = i + 1;
      addMemory(s, 'chen', { text: `记忆${i}`, w: i === 0 ? 1 : 3, s: 1 });
    }
    assert.equal(s.npcs.chen.mem.length, 30);
    assert.ok(!s.npcs.chen.mem.some((m) => m.text === '记忆0'));
  });

  it('相关记忆按权重和时间排序', () => {
    const s = createState(1);
    s.day = 10; addMemory(s, 'chen', { text: '低', w: 1 });
    s.day = 20; addMemory(s, 'chen', { text: '高', w: 5 });
    s.day = 30; addMemory(s, 'chen', { text: '中', w: 3 });
    assert.deepEqual(relevantMemories(s, 'chen', 2).map((m) => m.text), ['高', '中']);
  });

  it('跨过 20/50/80 解锁三段口述', () => {
    const s = createState(1);
    changeAffinity(s, 'chen', 20);
    assert.equal(s.npcs.chen.unlocked, 1);
    changeAffinity(s, 'chen', 35);
    assert.equal(s.npcs.chen.unlocked, 2);
    changeAffinity(s, 'chen', 35);
    assert.equal(s.npcs.chen.unlocked, 3);
    assert.equal(s.npcUnlocks.length, 3);
    // 记录只存事实（谁、第几段）；给玩家看的句子由规则层拼
    assert.deepEqual(s.npcUnlocks.map((u) => [u.npc, u.count]), [['chen', 1], ['chen', 2], ['chen', 3]]);
    assert.deepEqual(s.npcUnlocks.map(oralUnlockText), ['老陈的口述 ① 已解锁', '老陈的口述 ② 已解锁', '老陈的口述 ③ 已解锁']);
    // 一个人解锁一段：照实写；几个人同时解锁：合并成一句
    assert.equal(oralUnlockNotice(['老陈的口述 ① 已解锁']), '老陈的口述 ① 已解锁');
    assert.equal(oralUnlockNotice(['老陈的口述 ① 已解锁', '李工的口述 ① 已解锁']), '2 段新口述已解锁');
  });

  it('boot.js 调用的口述提示函数都已导入（漏导入时浏览器里一解锁就报错，单元测试测不到）', async () => {
    const source = await readFile(new URL('../src/game/boot.js', import.meta.url), 'utf8');
    const imported = new Set([...source.matchAll(/^import \{([^}]*)\} from/gm)].flatMap((m) => m[1].split(',').map((n) => n.trim().split(/\s+as\s+/).pop())));
    for (const name of ['oralUnlockText', 'oralUnlockNotice']) {
      assert.ok(source.includes(`import { ${name}`) || imported.has(name), `${name} 没有从 npc.js 导入`);
    }
  });

  it('对话好感同一天累计不超过 ±5', () => {
    const s = createState(1);
    changeAffinity(s, 'chen', 4, { talk: true });
    changeAffinity(s, 'chen', 4, { talk: true });
    assert.equal(s.npcs.chen.aff, 5);
    s.day++;
    changeAffinity(s, 'chen', 4, { talk: true });
    assert.equal(s.npcs.chen.aff, 9);
  });

  it('聊天只说和这一局有关的事：报此刻的数字，不看好感档位', async () => {
    const s = createState(1);
    s.packages.P01.doneDay = 30;
    s.packages.P02.phaseIdx = 2;   // 主体
    s.packages.P02.startDay = 31;
    s.crews.structure.n = 5;
    s.cranes.n = 2;                // 教学主楼要 4 台
    const r = await talkToNpc(s, 'chen');
    assert.equal(r.speaker, 'chen');
    assert.equal(r.text, '教学主楼那边还缺 2 台塔吊。吊料排到下午，我在上面干着急。');
    assert.equal(s.npcs.chen.talks, 1);
    // 旧版按好感分三档各说各的；现在说什么只看工地
    s.npcs.chen.aff = -50;
    assert.equal((await talkToNpc(s, 'chen')).text, r.text);
    s.npcs.chen.aff = 80;
    assert.equal((await talkToNpc(s, 'chen')).text, r.text);
  });

  it('要紧的记忆只说一次；正、负、中性三种说法', async () => {
    const s = createState(2);
    addMemory(s, 'chen', { text: '你让我回去送小雨高考', w: 5, s: 1 });
    addMemory(s, 'chen', { text: '小雨高考那天，我在四十米高的驾驶室里', w: 4, s: -1 });
    addMemory(s, 'chen', { text: '台风前塔吊降了臂', w: 2, s: 1 });
    assert.equal((await talkToNpc(s, 'chen')).text, '你让我回去送小雨高考，我记着呢。');
    assert.equal((await talkToNpc(s, 'chen')).text, '小雨高考那天，我在四十米高的驾驶室里……我没忘。');
    assert.doesNotMatch((await talkToNpc(s, 'chen')).text, /高考|降了臂/, '说过的不再重复');
    const fang = createState(2);
    addMemory(fang, 'fang', { text: '开工第一天，你请大家吃了饭', w: 4, s: 0 });
    assert.equal((await talkToNpc(fang, 'fang')).text, '开工第一天，你请大家吃了饭。这事我记着。');
  });

  it('故事走到这一步的那句话只说一次，说完回到工地上的事', async () => {
    const s = createState(3);
    s.flags.well = 'protected';
    assert.match((await talkToNpc(s, 'huang')).text, /那口井留在原地/);
    assert.doesNotMatch((await talkToNpc(s, 'huang')).text, /井/);
    s.flags.xiaoyu_enrolled = true;
    assert.match((await talkToNpc(s, 'chen')).text, /小雨报的就是咱们这所学校/);
    assert.doesNotMatch((await talkToNpc(s, 'chen')).text, /小雨/);
  });

  it('聊天不用随机数：同一局同一时刻答案相同，也不改变随机数序列', async () => {
    const a = createState(7), b = createState(7);
    for (const s of [a, b]) { s.crews.earth.n = 4; s.crews.structure.n = 6; }
    const before = JSON.stringify(a.rng);
    const ra = await talkToNpc(a, 'fang'), rb = await talkToNpc(b, 'fang');
    assert.equal(ra.text, '吃了没？场上 10 支队伍，士气 70。锅边糊在灶上，自己盛。');
    assert.equal(ra.text, rb.text);
    assert.equal(JSON.stringify(a.rng), before);
  });

  it('闲话在同一种子和操作序列下结果一致', () => {
    const a = createState(42), b = createState(42);
    for (const s of [a, b]) {
      s.day = 100;
      s.metrics.morale = 30;
      s.npcChatter = freshChatter();
    }
    assert.deepEqual(npcLine(a), npcLine(b));
  });

  it('闲话不消耗随机数；两句至少隔 12 天，同一句冷却 120 天，轮着说', () => {
    const s = createState(3);
    s.day = 100;
    s.metrics.morale = 30;
    s.metrics.safety = 40;
    s.npcChatter = freshChatter();
    const before = JSON.stringify(s.rng);
    assert.equal(npcLine(s).text, '士气只剩 30 了。这两天饭剩得多，大家心里有事。');
    assert.equal(JSON.stringify(s.rng), before, '闲话不改随机数序列');
    s.day = 100 + CHATTER_RULES.gapDays - 1;
    assert.equal(npcLine(s), null, '隔不够：状态话不说');
    s.day = 100 + CHATTER_RULES.gapDays;
    assert.equal(npcLine(s).text, '安全只剩 40 了。我今天拦了七个没戴安全帽的。七个！', '轮到另一句');
    s.day = 100 + CHATTER_RULES.cooldownDays - 1;
    assert.equal(npcLine(s), null, '两句都还在冷却期');
    s.day = 100 + CHATTER_RULES.cooldownDays;
    assert.equal(npcLine(s).text, '士气只剩 30 了。这两天饭剩得多，大家心里有事。', '冷却过了，轮回头一句');
  });

  it('今天发生的事不受 12 天间隔限制；同一件事的两种说法只说一次', () => {
    const s = createState(5);
    s.npcChatter = freshChatter();
    s.day = 596;
    assert.match(npcLine(s).text, /有学校的样子了/);
    s.day = 600;
    s.director = { behind: 30 };
    assert.equal(npcLine(s), null, '落后了也不能把同一件事换个说法再说一遍');
  });

  it('封顶那句点名刚封顶的楼，并带上封顶数', () => {
    const s = createState(9);
    s.day = 300;
    s.packages.P01.doneDay = 30;
    s.packages.P06.phaseIdx = 3;   // 今天从主体进了外装
    s.packages.P06.startDay = 31;
    s.npcChatter = { ...freshChatter(), pkgPhase: { P06: 2 } };
    assert.equal(npcLine(s).text, '西北宿舍 最后一斗混凝土吊上去了！这是第 1 栋封顶的楼。');
    assert.equal(npcLine(s), null, '同一件事不连着说两遍（至少隔 3 天）');
  });

  it('塔吊短缺和塔吊空置的闲话带着楼名和台数', () => {
    const short = createState(1);
    short.day = 100;
    short.packages.P01.doneDay = 1;
    short.packages.P02.phaseIdx = 2;
    short.packages.P02.startDay = 1;
    short.crews.structure.n = 5;
    short.npcChatter = freshChatter();
    assert.equal(npcLine(short).text, '经理，教学主楼那边塔吊不够，还缺 4 台。排队吊料都排到下午了。');

    const idle = createState(1);
    idle.day = 100;
    idle.packages.P01.doneDay = 1;
    idle.packages.P02.phaseIdx = 2;
    idle.packages.P02.startDay = 1;
    idle.cranes.n = 10;
    idle.npcChatter = { ...freshChatter(), craneIdleDays: 5 };
    assert.equal(npcLine(idle).text, '有 6 台塔吊闲着晒太阳呢，租金照样在跑。');
  });

  it('纯天气、纯心情的闲话已删掉；闲话和聊天不撞句', () => {
    const removed = ['heat', 'humid', 'night_view', 'morale_high', 'cash_negative', 'cash_very_negative', 'pkg_done', 'fd_done', 'chen_sunny', 'excellent_30d'];
    for (const cond of removed) assert.ok(!CHATTER.some((line) => line.cond === cond), `不该再有 ${cond}`);
    const chatter = new Set(CHATTER.map((line) => line.text));
    for (const lines of Object.values(TALK_LINES)) {
      for (const line of lines) assert.ok(!chatter.has(line.text), `闲话和聊天撞句：${line.text}`);
    }
  });

  it('高质量闲话不重复叠加 qualityAdj', () => {
    const high = createState(1);
    high.day = 100;
    high.metrics.quality = 90;
    high.metrics.qualityAdj = 10;
    high.npcChatter = freshChatter();
    assert.equal(npcLine(high)?.text, '这几栋，拿去评奖都不怕。');
    const low = createState(1);
    low.day = 100;
    low.metrics.quality = 89;
    low.metrics.qualityAdj = 10;
    low.npcChatter = freshChatter();
    assert.equal(npcLine(low), null);
  });
});
