// tests/npc.test.mjs — 工友记忆、好感、聊天与闲话
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createState } from '../src/game/state.js';
import { addMemory, relevantMemories } from '../src/game/memory.js';
import { changeAffinity, npcLine } from '../src/game/npc.js';
import { talkToNpc } from '../src/game/ai/talk.js';
import { setAiMode } from '../src/game/ai/llm.js';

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
    assert.ok(s.npcUnlocks[2].text.includes('③'));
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

  it('离线聊天按档位返回模板并增加聊天次数', async () => {
    setAiMode('offline');
    const s = createState(1);
    s.npcs.fang.aff = 65;
    const r = await talkToNpc(s, 'fang', '最近伙食怎么样');
    assert.equal(r.speaker, 'fang');
    assert.ok(r.text.length > 0);
    assert.equal(s.npcs.fang.talks, 1);
    setAiMode('auto');
  });

  it('闲话在同一种子和操作序列下结果一致', () => {
    const a = createState(42), b = createState(42);
    for (const s of [a, b]) {
      s.day = 100;
      s.metrics.morale = 30;
      s.npcChatter = { lastDay: 0, cooldowns: {}, craneIdleDays: 0, excellentDays: 0, pkgPhase: {} };
    }
    assert.deepEqual(npcLine(a), npcLine(b));
  });

  it('高质量闲话不重复叠加 qualityAdj', () => {
    let high = null;
    let seed = 1;
    for (; seed < 200 && !high; seed++) {
      const s = createState(seed);
      s.day = 100;
      s.metrics.quality = 90;
      s.metrics.qualityAdj = 10;
      high = npcLine(s);
    }
    assert.ok(high?.text.includes('评奖'));
    const low = createState(seed - 1);
    low.day = 100;
    low.metrics.quality = 89;
    low.metrics.qualityAdj = 10;
    assert.equal(npcLine(low), null);
  });

  it('塔吊短缺闲话来自当前 ST 和实际分配', () => {
    let line = null;
    let seed = 1;
    for (; seed < 200 && !line; seed++) {
      const s = createState(seed);
      s.day = 100;
      s.packages.P01.doneDay = 1;
      s.packages.P02.phaseIdx = 2;
      s.packages.P02.startDay = 1;
      s.crews.structure.n = 5;
      line = npcLine(s);
    }
    assert.ok(line?.text.includes('塔吊不够'));
  });
});
