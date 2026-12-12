// 混凝土订单与雨天浇筑（T24）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { PACKAGES } from '../src/game/data/packages.js';
import {
  CONCRETE_ORDER_WU, CONCRETE_LEAD_DAYS, CONCRETE_MAX_ORDERS, CONCRETE_STORAGE_WU,
  CONCRETE_RESERVE_WU, CONCRETE_EMERGENCY_WU, CONCRETE_EMERGENCY_COST, POUR_RAIN_QUALITY,
} from '../src/game/data/config.js';
import { execute } from '../src/game/commands.js';
import { radio } from '../src/game/ai/radio.js';
import { runBot } from './helpers/bot.mjs';
import {
  concreteState, canOrderConcrete, orderConcrete, arriveConcrete, ensureEmergency,
  useConcrete, needsConcrete, concreteStatus, startConcreteDay,
} from '../src/game/concrete.js';

// 一栋在主体阶段的楼：P02，结构队 3 个、塔吊 4 台（都指派）
function pouring(overrides = {}) {
  const s = createState(1);
  s.day = 200;
  s.packages.P01.doneDay = 40;
  s.packages.P02.phaseIdx = PACKAGES.P02.phases.indexOf('ST');
  s.packages.P02.startDay = 100;
  s.packages.P02.prog = 100;
  s.crews.structure.n = 3;
  s.cranes.n = 4;
  s.packages.P02.locks.structure = 3;
  s.packages.P02.craneLock = 4;
  for (const id of Object.keys(PACKAGES)) if (id !== 'P02') s.packages[id].priority = 'paused';
  Object.assign(s, overrides);
  return s;
}

test('只有主体和网架需要混凝土', () => {
  assert.equal(needsConcrete('ST'), true);
  assert.equal(needsConcrete('TR'), true);
  for (const phase of ['SITE', 'EX', 'FD', 'FA', 'OUT']) assert.equal(needsConcrete(phase), false);
});

test('下单：2 天后进场，不扣钱；库存和在途有上限', () => {
  const s = createState(1);
  const cash = s.cash;
  const first = orderConcrete(s);
  assert.deepEqual([first.ok, first.at, first.amount], [true, s.day + CONCRETE_LEAD_DAYS, CONCRETE_ORDER_WU]);
  assert.equal(s.cash, cash, '下单不扣钱');
  assert.deepEqual(s.concrete.orders, [{ at: s.day + CONCRETE_LEAD_DAYS, amount: CONCRETE_ORDER_WU }]);
  // 在途上限
  orderConcrete(s);
  assert.equal(canOrderConcrete(s).reason, 'full');
  assert.equal(orderConcrete(s).ok, false);
  assert.equal(s.concrete.orders.length, CONCRETE_MAX_ORDERS);
  // 到货
  assert.equal(arriveConcrete(s), 0, '还没到货');
  s.day += CONCRETE_LEAD_DAYS;
  assert.equal(arriveConcrete(s), CONCRETE_ORDER_WU * CONCRETE_MAX_ORDERS);
  assert.equal(s.concrete.stock, CONCRETE_RESERVE_WU + CONCRETE_ORDER_WU * CONCRETE_MAX_ORDERS);
  assert.equal(s.concrete.orders.length, 0);
  // 场地堆放上限：库存 + 在途不能超过 CONCRETE_STORAGE_WU
  s.concrete.stock = CONCRETE_STORAGE_WU - CONCRETE_ORDER_WU / 2;
  assert.equal(canOrderConcrete(s).reason, 'storage');
  assert.equal(s.cash, cash);
});

test('指令校验：下单走 commands.execute，失败有原因', () => {
  const s = createState(1);
  const r = execute(s, { op: 'order_concrete' });
  assert.equal(r.ok, true);
  assert.match(r.summary, /第 3 天进场/);
  execute(s, { op: 'order_concrete' });
  const full = execute(s, { op: 'order_concrete' });
  assert.equal(full.ok, false);
  assert.match(full.human, /在途/);
  assert.equal(execute(s, { op: 'order_concrete', n: 2 }).ok, false, '字段不完整');
});

test('旧存档没有 concrete 字段时自动补齐', () => {
  const s = createState(1);
  delete s.concrete;
  const c = concreteState(s);
  assert.deepEqual(c, { stock: CONCRETE_RESERVE_WU, orders: [] });
  s.concrete = { stock: 'x', orders: null };
  assert.equal(concreteState(s).stock, CONCRETE_RESERVE_WU);
  assert.deepEqual(concreteState(s).orders, []);
});

test('主体没料就停工；有料时正常施工并扣库存', () => {
  const stocked = pouring();
  const before = stocked.packages.P02.prog;
  stepDay(stocked);
  const gained = stocked.packages.P02.prog - before;
  assert.ok(gained > 0, '有料时在施工');
  assert.ok(Math.abs(stocked.concrete.stock - (CONCRETE_RESERVE_WU - gained)) < 1e-6, '库存按实际工作量扣');

  const empty = pouring();
  empty.concrete.stock = 0;
  const frozen = empty.packages.P02.prog;
  const out = stepDay(empty);
  assert.equal(empty.packages.P02.prog, frozen, '没料：主体停工');
  assert.equal(out.some((o) => o.type === 'concreteShort' && o.pkg === 'P02'), true, '报缺料');
  // 紧急采购：当天进场、量小、另收加急费（走事件支出）
  assert.equal(empty.concrete.stock, CONCRETE_EMERGENCY_WU);
  assert.equal(empty.concrete.emergencyCount, 1);
  assert.equal(empty.concrete.emergencyCost, CONCRETE_EMERGENCY_COST);
  assert.equal(empty.spent.event, CONCRETE_EMERGENCY_COST);
  assert.equal(out.some((o) => o.type === 'concreteEmergency' && o.cost === CONCRETE_EMERGENCY_COST), true);
  assert.equal(empty.concrete.orders.length, 0, '紧急采购不进在途订单');

  // 库存只够一部分：干到用完为止；用完后紧急采购当天进场
  const partial = pouring();
  partial.concrete.stock = 0.5;
  const start = partial.packages.P02.prog;
  stepDay(partial);
  assert.ok(Math.abs(partial.packages.P02.prog - start - 0.5) < 1e-6, '只干到库存用完');
  assert.equal(partial.concrete.stock, CONCRETE_EMERGENCY_WU, '用完后紧急采购进场');
  assert.equal(partial.concrete.emergencyCount, 1);
});

test('非主体阶段不受影响', () => {
  const s = pouring();
  s.packages.P02.phaseIdx = PACKAGES.P02.phases.indexOf('FD');
  s.concrete.stock = 0;
  const before = s.packages.P02.prog;
  const out = stepDay(s);
  assert.ok(s.packages.P02.prog > before, '基础阶段不用混凝土');
  assert.equal(out.some((o) => o.type === 'concreteShort'), false, '不报缺料');
  // 库存本来就是 0：紧急采购照常触发（只看库存，不看阶段），当天进场
  assert.equal(s.concrete.stock, CONCRETE_EMERGENCY_WU);
});

test('大雨及以上浇筑主体扣质量；小雨和晴天不扣', () => {
  // 同一栋楼、同样的队伍，连浇 6 天，比较这 6 天计入的平均质量
  const averageQ = (type) => {
    const s = pouring();
    const qBefore = s.packages.P02.qSum;
    const wuBefore = s.packages.P02.wuDone;
    for (let i = 0; i < 6; i++) {
      s.weatherOverride = [{ type, until: s.day + 5 }];
      s.concrete.stock = CONCRETE_RESERVE_WU;
      stepDay(s);
    }
    const wu = s.packages.P02.wuDone - wuBefore;
    assert.ok(wu > 0, `${type} 下仍在施工`);
    return (s.packages.P02.qSum - qBefore) / wu;
  };
  const sunny = averageQ('sunny');
  const heavy = averageQ('heavy_rain');
  const light = averageQ('light_rain');
  assert.ok(heavy < sunny - 5, `大雨浇筑的质量明显更低（晴天 ${sunny.toFixed(1)}，大雨 ${heavy.toFixed(1)}）`);
  assert.ok(Math.abs(light - sunny) < 6, `小雨不扣（晴天 ${sunny.toFixed(1)}，小雨 ${light.toFixed(1)}）`);
  assert.ok(Number.isFinite(POUR_RAIN_QUALITY) && POUR_RAIN_QUALITY < 0);
});

test('文字对讲能下单；"混凝土做好保温"仍然是保温指令', async () => {
  const s = createState(1);
  const order = await radio(s, '订混凝土');
  assert.equal(order.valid, true);
  assert.equal(s.concrete.orders.length, 1);
  const cure = await radio(s, '混凝土做好保温');
  assert.equal(cure.actions[0].op, 'emergency');
  assert.equal(cure.actions[0].key, 'winter_cure');
});

test('状态显示：库存、在途、还能用几天', () => {
  const s = pouring();
  orderConcrete(s);
  const st = concreteStatus(s);
  assert.deepEqual([st.stock, st.inTransit, st.canOrder, st.daysLeft], [CONCRETE_RESERVE_WU, CONCRETE_ORDER_WU, true, null]);
  assert.deepEqual(st.orders.map((o) => o.daysLeft), [CONCRETE_LEAD_DAYS]);
  s.concrete.lastUse = 30;
  assert.equal(concreteStatus(s).daysLeft, Math.floor(CONCRETE_RESERVE_WU / 30));
  assert.equal(useConcrete(s, 1000000), CONCRETE_RESERVE_WU, '最多用掉库存');
  assert.equal(s.concrete.stock, 0);
  // 库存为 0 但有在途订单：等订单进场，不重复紧急采购
  assert.equal(ensureEmergency(s), false, '有在途订单时不重复紧急采购');
  // 在途订单清空（已进场）后仍为 0：紧急采购
  s.concrete.orders = [];
  assert.equal(ensureEmergency(s), true, '库存用完且没有在途订单：紧急采购');
  assert.equal(s.concrete.stock, CONCRETE_EMERGENCY_WU);
  assert.equal(ensureEmergency(s), false, '刚采购过、有库存时不重复');
});

test('会下单的玩法比不下单快得多；不下单也能建成', () => {
  let ordering = 0, passive = 0, passiveDone = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const a = runBot('balanced', seed);
    const b = runBot('passive', seed);
    ordering += a.finishDay || 1199;
    passive += b.finishDay || 1199;
    if (b.completed) passiveDone++;
  }
  assert.equal(passiveDone, 6, '不指派也不下单也要能建成');
  assert.ok(ordering / 6 < passive / 6 - 100, `下单平均第 ${Math.round(ordering / 6)} 天，不下单第 ${Math.round(passive / 6)} 天`);
});

test('同种子结果一致', () => {
  assert.equal(JSON.stringify(runBot('balanced', 3)), JSON.stringify(runBot('balanced', 3)));
});


test('库存条的估算（runway）：按昨天和今天已用量里较大的那个；没用过料才写"还没开始用"', () => {
  const s = pouring();
  // 从没用过料：没有估算值，也没用过的标记（存档里不加字段）
  let st = concreteStatus(s);
  assert.deepEqual([st.runway, st.low, st.usedEver, st.daysLeft], [null, false, false, null]);
  assert.deepEqual(Object.keys(s.concrete).sort(), ['orders', 'stock'], '没用过料时不往存档里加字段');
  // 今天用了 10：库存 50 → 够用 5 天
  useConcrete(s, 10);
  st = concreteStatus(s);
  assert.deepEqual([st.runway, st.low, st.usedEver, st.daysLeft], [5, false, true, 5]);
  // 第二天：昨天用了 10，今天还没用料 → 仍按 10 算，不写"还没开始用"
  startConcreteDay(s);
  st = concreteStatus(s);
  assert.deepEqual([st.runway, st.usedEver, st.daysLeft], [5, true, null]);
  assert.deepEqual([s.concrete.lastUse, s.concrete.prevUse], [0, 10]);
  // 今天刚开始用料（0.1）：按昨天的 10 算（库存 49.9 → 4 天），不高估；daysLeft 按今天的 0.1 算会高得离谱
  useConcrete(s, 0.1);
  st = concreteStatus(s);
  assert.equal(st.runway, 4);
  assert.ok(st.daysLeft > 100, 'daysLeft 仍按当天用量算（托管的下单条件没改）');
  // 今天用料更多（15）：按今天的算（库存 35 → 2 天）
  useConcrete(s, 14.9);
  assert.equal(concreteStatus(s).runway, 2);
  // 只够一天：紧张
  s.concrete.stock = 15; s.concrete.lastUse = 10; s.concrete.prevUse = 10;
  st = concreteStatus(s);
  assert.deepEqual([st.runway, st.low], [1, true]);
  // 今天会用完：紧张
  s.concrete.stock = 5;
  assert.deepEqual([concreteStatus(s).runway, concreteStatus(s).low], [0, true]);
  // 库存用完：不再算紧张（显示"已用完"）
  s.concrete.stock = 0;
  assert.equal(concreteStatus(s).low, false);
  // 连续两天没用料：没有估算值，但"用过料"的标记还在
  s.concrete.stock = 60; s.concrete.lastUse = 10;
  startConcreteDay(s); startConcreteDay(s);
  st = concreteStatus(s);
  assert.deepEqual([st.runway, st.low, st.usedEver], [null, false, true]);
  // 在途订单不影响估算（补货是另一回事）
  s.concrete.prevUse = 10;
  orderConcrete(s);
  assert.equal(concreteStatus(s).runway, 6);
  // 昨天用过、今天还没用：daysLeft 为空（原样），runway 有值
  startConcreteDay(s);
  st = concreteStatus(s);
  assert.deepEqual([st.daysLeft, st.runway], [null, null]);
  s.concrete.prevUse = 10; s.concrete.lastUse = 0.1;
  st = concreteStatus(s);
  assert.equal(st.runway, 6);
  assert.ok(st.daysLeft > 100);
});
