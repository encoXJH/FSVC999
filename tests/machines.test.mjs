import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  startExcavator,
  excavatorHint,
  excavatorStatus,
  stepExcavator,
  excavatorAim,
} from '../src/game/excavator.js';
import {
  startTowerCrane,
  craneHint,
  craneAim,
  craneStatus,
  craneKeysForView,
  stepTowerCrane,
  LANE_X,
  YARD_SEAT,
} from '../src/game/tower-crane.js';
import { createBucket, bucketPose, bucketPinHeight, bucketLip } from '../src/game/excavator-bucket.js';
import { pileScale, soilAtBucket } from '../src/game/excavator-soil.js';
import { machineGuide } from '../src/game/ui/machine.js';
import { deserializeState } from '../src/game/save.js';
import { getActiveEvent } from '../src/game/events.js';
import { EXC_TRUCK_ANGLE, EXC_DIG_ANGLE } from '../src/game/data/config.js';

for (const [name, id] of [
  ['crane', 'E27'],
  ['excavator', 'E28'],
]) {
  test(name + ' 可从章节存档进入对应的真实施工事件', () => {
    const s = deserializeState(
      readFileSync(new URL('../assets/game/demo-saves/' + name + '.json', import.meta.url), 'utf8'),
    );
    assert.equal(getActiveEvent(s).id, id);
    assert.equal(s.events.activeOptions.length, 3);
  });
}

test('长按回转能在土堆方向制动，松开可微调', () => {
  const s = startExcavator();
  for (let i = 0; i < 120; i++) stepExcavator(s, { slewLeft: true }, 0.04);
  assert.ok(Math.abs(s.angle - EXC_DIG_ANGLE) < 0.001);
  assert.equal(s.w, 0);
  stepExcavator(s, {}, 0.04);
  stepExcavator(s, { slewLeft: true }, 0.04);
  assert.ok(s.angle < EXC_DIG_ANGLE);
});
test('高度达标但横向没对准，禁止点亮卸料灯，误卸计一次', () => {
  const s = {
    ...startExcavator(),
    phase: 'haul',
    load: 1,
    angle: EXC_TRUCK_ANGLE + 0.27,
    boom: 0.2,
    bucket: 0.74,
  };
  assert.equal(excavatorAim(s).ready, false);
  assert.equal(stepExcavator(s, { bucketOpen: true }, 0.05).spilled, true);
  assert.equal(excavatorStatus(s).spills, 1);
  assert.equal(s.truck, 0);
});
test('换到另一根钢梁上方时，料位标注、按键引导和实际吊起同一根', () => {
  const s = { ...startTowerCrane(), x: LANE_X[3], h: YARD_SEAT + 0.16 };
  assert.equal(craneStatus(s).target.index, 3);
  assert.equal(craneAim(s).sideOk, true);
  assert.equal(stepTowerCrane(s, { hoistDown: true }, 0.05).picked, true);
  assert.equal(s.carrying, 3);
});
test('刚吊起时不能低空横穿建筑，升起加速时负载向后滞后', () => {
  const s = { ...startTowerCrane(), h: YARD_SEAT };
  stepTowerCrane(s, { hoistDown: true }, 0.05);
  for (let i = 0; i < 40; i++) stepTowerCrane(s, { forward: true }, 0.05);
  assert.ok(s.z >= 9.5);
  for (let i = 0; i < 40; i++) stepTowerCrane(s, { hoistUp: true }, 0.05);
  stepTowerCrane(s, { right: true }, 0.05);
  assert.ok(s.sway.x < 0);
});
for (const dt of [1 / 60, 1 / 25, 0.1]) {
  test('按界面指引装满两车，零洒落 dt=' + dt, () => {
    const s = startExcavator();
    while (s.phase !== 'done') {
      const [k] = machineGuide(excavatorStatus(s), excavatorHint(s));
      stepExcavator(
        s,
        {
          slewLeft: k === 'A',
          slewRight: k === 'D',
          boomUp: k === 'W',
          boomDown: k === 'S',
          bucketClose: k === 'Q',
          bucketOpen: k === 'E',
        },
        dt,
      );
    }
    assert.equal(s.result, 'A');
    assert.equal(s.spilled, 0);
  });
  test('旋转视角后按指引吊装五梁，零碰撞 dt=' + dt, () => {
    const s = startTowerCrane(0.9);
    const view = { right: { x: 0, z: 1 }, forward: { x: 1, z: 0 } };
    while (s.phase !== 'done') {
      const [k] = machineGuide(craneStatus(s), craneHint(s), craneAim(s, view));
      const keys = {
        left: k.includes('A'),
        right: k.includes('D'),
        forward: k.includes('W'),
        back: k.includes('S'),
        hoistUp: k === 'Q',
        hoistDown: k === 'E',
      };
      stepTowerCrane(s, craneKeysForView(keys, view), dt);
    }
    assert.equal(s.result, 'A');
    assert.equal(s.bumps, 0);
  });
}
test('铲斗两段连杆在抬臂、翻斗全程保持原长', () => {
  for (let angle = -65; angle <= 0; angle++) {
    for (let i = 0; i <= 100; i++) {
      const p = bucketPose((angle * Math.PI) / 180, i / 100);
      assert.ok(Math.abs(Math.hypot(p.x - p.baseX, p.y) - 0.83) < 1e-6);
      assert.ok(Math.abs(Math.hypot(p.bx - p.x, p.by - p.y) - 1.03) < 1e-6);
    }
  }
});

test('铲斗从收斗到卸料不穿地，土从切削刃处落下', () => {
  const { bucket } = createBucket();
  const vertices = bucket.children.map((m) => m.geometry.attributes.position);
  for (let i = 0; i <= 100; i++) {
    const open = i / 100;
    const { rotation } = bucketPose(0, open);
    const sin = Math.sin(rotation), cos = Math.cos(rotation);
    const height = bucketPinHeight(0, open);
    let min = Infinity;
    for (const p of vertices) {
      for (let j = 0; j < p.count; j++) {
        min = Math.min(min, height + sin * p.getX(j) + cos * p.getY(j));
      }
    }
    assert.ok(min >= 0.05 && min < 0.21);
    const lip = bucketLip({ reach: 8, y: 0 }, 0, open);
    assert.ok(Math.abs(lip.y - (height - 0.92 * sin - 1.018 * cos)) < 1e-6);
    assert.ok(Math.abs(lip.x - (8 - 0.92 * cos + 1.018 * sin)) < 1e-6);
  }
});
test('装了四斗洒了一斗，最后两斗仍有土可挖，装满后才清空', () => {
  const s = { ...startExcavator(), trucks: 1, truck: 1/3, spilled: 1/3, boom: 0.877, bucket: 1, angle: EXC_DIG_ANGLE };
  for (const n of [4, 5]) {
    const st = excavatorStatus(s);
    assert.ok(soilAtBucket(s, st.bucketPos) > st.bucketPos.y, '装车进度 ' + n);
    assert.ok(st.aim.ready);
    for (let i = 0; i < 6; i++) stepExcavator(s, { bucketClose: true }, 0.1);
    assert.equal(s.load, 1);
    s.boom = 0.25;
    s.angle = EXC_TRUCK_ANGLE;
    for (let i = 0; i < 6; i++) stepExcavator(s, { bucketOpen: true }, 0.1);
    s.boom = 0.877;
    s.angle = EXC_DIG_ANGLE;
  }
  assert.equal(s.result, 'A');
  assert.equal(pileScale(s), 0);
});

test('最后一斗偏离土坡时不能隔空取土，多次洒落后回到堆心仍可装车', () => {
  const s = { ...startExcavator(), trucks: 1, truck: 2/3, spilled: 3, boom: 0.877, angle: EXC_DIG_ANGLE + 0.22 };
  assert.equal(excavatorAim(s).ready, false);
  assert.equal(stepExcavator(s, {}, 0.05).dug, false);
  s.angle = EXC_DIG_ANGLE;
  s.boom = 1;
  assert.equal(stepExcavator(s, {}, 0.05).dug, true);
});
