import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { DEMO_CHAPTERS, DEMO_SCRIPT } from '../src/game/demo.js';
import { ECHO_TRIAL } from '../src/game/data/echo-trial.js';
import { deserializeState } from '../src/game/save.js';

test('演示脚本覆盖关键分镜和封顶致辞', () => {
  assert.equal(DEMO_SCRIPT.find((entry) => entry.day === 2)?.radio, '招三个土方队，先把场地平了');
  for (const [event, choice] of [['E03', 'A'], ['E04', 'A'], ['E16', 'A'], ['E18', 'C'], ['E20', 'A']]) {
    assert.equal(DEMO_SCRIPT.find((entry) => entry.event === event)?.choice, choice);
  }
  assert.ok(DEMO_SCRIPT.find((entry) => entry.event === 'E20')?.speech.includes('这楼有你们的名字'));
});

test('七个章节存档均可离线反序列化且小于 200 KB', () => {
  assert.deepEqual(DEMO_CHAPTERS.map((chapter) => chapter.id), ['term-echo', 'opening', 'typhoon', 'gaokao', 'truss', 'semester', 'finale']);
  for (const chapter of DEMO_CHAPTERS) {
    const file = `assets/game/demo-saves/${chapter.id}.json`;
    assert.ok(statSync(file).size < 200 * 1024, `${file} 超过 200 KB`);
    const state = deserializeState(readFileSync(file, 'utf8'));
    assert.equal(state.seed, chapter.id === 'term-echo' ? ECHO_TRIAL.seed : 20230301);
    assert.ok(Number.isFinite(state.day) && state.day >= 1 && state.day <= 1199);
    assert.equal(chapter.day, state.day, `${chapter.id} 卡片日期应与存档一致`);
    assert.ok(chapter.name && chapter.description.trim());
  }
});
