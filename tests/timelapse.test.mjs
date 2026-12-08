// 本局延时片（T24）：记录、标记、回放插值
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { TIMELAPSE_EVERY, TIMELAPSE_SECONDS, TIMELAPSE_MARKS, TIMELAPSE_CAM } from '../src/game/data/config.js';
import { recordFrame, recordMark, timelapseDuration, frameAt } from '../src/game/timelapse.js';

function run(days, { typhoonDay = null } = {}) {
  const s = createState(1);
  for (let d = 1; d <= days; d++) {
    s.day = d;
    s._siteDay = d * 0.666;
    s._typhoonToday = d === typhoonDay;
    recordFrame(s, { gym: d * 2, tb_n: d });
    if (d === typhoonDay) recordMark(s, 'typhoon');
  }
  return s;
}

test('每 3 天记一帧；第 1 天也记；同一天不重复', () => {
  const s = run(10);
  assert.deepEqual(s.timelapse.frames.map((f) => f.day), [1, 3, 6, 9]);
  assert.equal(TIMELAPSE_EVERY, 3);
  assert.equal(recordFrame(s, { gym: 1 }), false, '第 9 天已记过');
  assert.equal(s.timelapse.frames.length, 4);
});

test('一帧包含场地日、各楼虚拟日和台风标记', () => {
  const s = run(3, { typhoonDay: 3 });
  const last = s.timelapse.frames.at(-1);
  assert.deepEqual([last.day, last.siteDay, last.typhoon], [3, 3 * 0.666, true]);
  assert.deepEqual(last.vdays, { gym: 6, tb_n: 3 });
  assert.equal(s.timelapse.frames[0].typhoon, false);
});

test('事件标记只记一次；不认识的标记不记', () => {
  const s = createState(1);
  assert.equal(recordMark(s, 'typhoon'), true);
  assert.equal(recordMark(s, 'typhoon'), false);
  assert.equal(recordMark(s, 'nope'), false);
  assert.deepEqual(s.timelapse.marks, [{ kind: 'typhoon', day: 1 }]);
  assert.deepEqual(TIMELAPSE_MARKS, ['typhoon', 'topping', 'semester', 'done']);
});

test('回放时长：帧太少为 0；每帧 0.12 秒；最短 8 秒；30 秒封顶', () => {
  assert.equal(timelapseDuration(createState(1)), 0);
  assert.equal(timelapseDuration(run(1)), 0, '只有 1 帧');
  assert.equal(timelapseDuration(run(2)), 0, '第 2 天不记，仍是 1 帧');
  assert.equal(timelapseDuration(run(3)), 8, '2 帧：0.24 秒按最短 8 秒');
  assert.equal(timelapseDuration(run(10)), 8, '4 帧');
  assert.equal(timelapseDuration(run(90)), 8, '31 帧：3.72 秒仍按最短 8 秒');
  assert.ok(Math.abs(timelapseDuration(run(300)) - 12.12) < 1e-9, '101 帧');
  assert.equal(timelapseDuration(run(750)), TIMELAPSE_SECONDS, '251 帧起封顶');
  assert.equal(timelapseDuration(run(999)), 30);
});

test('回放插值：起点是第 1 帧，终点是最后一帧，中间线性', () => {
  const s = run(9);   // 4 帧：第 1、3、6、9 天
  const d = timelapseDuration(s);
  const first = frameAt(s, 0);
  const last = frameAt(s, d);
  assert.deepEqual([first.day, first.siteDay], [1, 0.666]);
  assert.deepEqual(last.vdays, { gym: 18, tb_n: 9 });
  // 走到一半：第 2 帧和第 3 帧的正中间（第 4.5 天），gym = 9
  const mid = frameAt(s, d / 2);
  assert.ok(Math.abs(mid.day - 4.5) < 1e-9);
  assert.ok(Math.abs(mid.vdays.gym - 9) < 1e-9);
  assert.ok(Math.abs(mid.siteDay - 4.5 * 0.666) < 1e-9);
  // 超出范围按端点算
  assert.deepEqual(frameAt(s, -5).day, 1);
  assert.deepEqual(frameAt(s, 9999).vdays, last.vdays);
  assert.equal(frameAt(createState(1), 5), null);
});

test('回放时事件标记按已发生的显示；台风日画面标记台风', () => {
  const s = run(9, { typhoonDay: 6 });
  const d = timelapseDuration(s);
  const early = frameAt(s, 0), late = frameAt(s, d);
  assert.deepEqual(early.marks, []);
  assert.deepEqual(late.marks, [{ kind: 'typhoon', day: 6 }]);
  // 台风画面标记只在台风日那一帧为 true（第 6 天是第 3 帧，回放到那一帧的起点）
  assert.equal(early.typhoon, false);
  assert.equal(frameAt(s, d * 2 / 3).typhoon, true, '第 3 帧：台风日');
  assert.equal(late.typhoon, false, '第 9 天已过境');
});

test('记录能随存档带走；同种子记录一致', () => {
  const a = run(30), b = run(30);
  assert.equal(JSON.stringify(a.timelapse), JSON.stringify(b.timelapse));
  const copy = JSON.parse(JSON.stringify(a.timelapse));
  assert.deepEqual(copy, a.timelapse);
  assert.ok(!('timelapse' in createState(1)), '新局没有记录，由第一次记录创建');
});

test('回放机位离校园足够近：镜头到校园中心的距离不超过 480 米', () => {
  // 雾按镜头到景物的距离累积。原来的机位是 420 米高、760 米远（到中心约 870 米），整段回放被压成一片灰白。
  // 这里的上限按实测定：230 / 400 时竣工画面清晰，整座校园在画面里。
  const dist = Math.hypot(TIMELAPSE_CAM.height, TIMELAPSE_CAM.radius);
  assert.ok(dist <= 480, `镜头离校园中心 ${dist.toFixed(0)} 米，太远会被雾压灰`);
  assert.ok(TIMELAPSE_CAM.radius >= 360, '镜头也不能太近：要能看全整座校园');
  assert.ok(TIMELAPSE_CAM.sweep > 0 && TIMELAPSE_CAM.sweep <= Math.PI / 3, '回放只做小幅度的缓慢摆动');
});
