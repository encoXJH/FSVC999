import test from 'node:test';
import assert from 'node:assert/strict';
import { nextStarText } from '../src/game/ui/judge-chapter.js';
import { judgeScore } from '../src/game/judge-chapter.js';
import { createState } from '../src/game/state.js';

test('挑战反馈分别列出基础和总分缺口，保留小数进度', () => {
  const score = judgeScore(createState());
  score.total = 499;
  score.work.ratio = .219;
  assert.match(nextStarText(score), /总分差 1 分，基础差 0.1 个百分点/);
  score.total = 500;
  assert.doesNotMatch(nextStarText(score), /总分差/);
});

test('三星同时核对安全与分数，失败局不提示追分', () => {
  const score = judgeScore(createState());
  score.stars = 2;
  score.work.ratio = .36;
  score.total = 780;
  score.parts.safety.value = 61;
  assert.match(nextStarText(score), /距三星，安全差 1 点/);
  const state = createState();
  state.phase = 'failed';
  assert.match(nextStarText(judgeScore(state)), /提前失败/);
});
