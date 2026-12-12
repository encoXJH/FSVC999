// 工地调度（T24）：指派规则、未指派效率、需求判定
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { PACKAGES } from '../src/game/data/packages.js';
import { DISPATCH_IDLE, DISPATCH_IDLE_CRANE } from '../src/game/data/config.js';
import { allocate } from '../src/game/alloc.js';
import { execute } from '../src/game/commands.js';
import { directWork, directWorkIfDue } from '../src/game/dispatch.js';
import { listNeeds, packageNeed, idleResources } from '../src/game/needs.js';
import { runBot } from './helpers/bot.mjs';
import { CONCRETE_ORDER_WU, CONCRETE_RESERVE_WU } from '../src/game/data/config.js';

// 基础阶段的两栋楼（P02、P03）：前置只要求场平完成，工作面上限 3 + 1。
// P04 要教学主楼进入主体阶段、P05 要教学主楼主体过半，这里不满足，所以不放进场景。
function site(crews = 6, cranes = 0) {
  const s = createState(1);
  s.day = 60;
  s.crews.earth.n = 4;
  s.crews.structure.n = crews;
  s.cranes.n = cranes;
  s.packages.P01.doneDay = 40;
  for (const id of ['P02', 'P03']) { s.packages[id].phaseIdx = 1; s.packages[id].startDay = 45; s.packages[id].prog = 20; }
  return s;
}

test('分配器记下每栋楼有多少是玩家指派的、多少是自己找活的', () => {
  const s = site(6);
  execute(s, { op: 'lock', pkg: 'P02', trade: 'structure', n: 3 });
  const a = allocate(s);
  assert.deepEqual([a.P02.structure, a.P02.directed, a.P02.idle], [3, 3, 0]);
  assert.equal(a.P03.directed, 0, '没指派的记在 idle');
  assert.ok(a.P03.idle > 0);
  assert.equal(a.P02.directed + a.P02.idle, a.P02.structure);
  // 塔吊：玩家指派的记在 cranesDirected
  s.packages.P02.phaseIdx = 2; s.packages.P02.prog = 10; s.cranes.n = 6;
  execute(s, { op: 'assign_crane', pkg: 'P02', n: 2 });
  const b = allocate(s);
  assert.deepEqual([b.P02.cranes, b.P02.cranesDirected, b.P02.cranesIdle], [4, 2, 2], '指派 2 台，其余 2 台是自己调来的');
});

test('指派塔吊：不能超过现有台数；取消指派和解除锁定都归零', () => {
  const s = site(6, 5);
  s.packages.P02.phaseIdx = 2;
  assert.equal(execute(s, { op: 'assign_crane', pkg: 'P02', n: 9 }).ok, true);
  assert.equal(s.packages.P02.craneLock, 5, '按现有台数截断');
  assert.equal(execute(s, { op: 'assign_crane', pkg: 'P02', n: 2 }).ok, true);
  assert.equal(s.packages.P02.craneLock, 2);
  execute(s, { op: 'assign_crane', pkg: 'P02', n: 0 });
  assert.equal(s.packages.P02.craneLock, 0);
  execute(s, { op: 'assign_crane', pkg: 'P02', n: 3 });
  execute(s, { op: 'unlock', pkg: 'P02' });
  assert.equal(s.packages.P02.craneLock, 0, '解除锁定同时取消塔吊指派');
  assert.equal(execute(s, { op: 'assign_crane', pkg: 'P99', n: 1 }).ok, false);
  assert.equal(execute(s, { op: 'assign_crane', pkg: 'P02', n: -1 }).ok, false);
  // 指派数量 0 是合法的（取消指派）
  assert.equal(execute(s, { op: 'lock', pkg: 'P02', trade: 'structure', n: 0 }).ok, true);
  assert.equal(execute(s, { op: 'lock', pkg: 'P02', trade: 'structure', n: 6 }).ok, false, '单条指派上限 5');
});

test('未指派效率：同样的队伍，指派过的楼干得更快', () => {
  const directed = site(3);
  execute(directed, { op: 'lock', pkg: 'P02', trade: 'structure', n: 3 });
  const idle = site(3);
  for (let i = 0; i < 5; i++) { stepDay(directed); stepDay(idle); }
  const d = directed.packages.P02.prog, n = idle.packages.P02.prog;
  assert.ok(d > 0 && n > 0, '两种情况都在施工');
  assert.ok(Math.abs(n / d - DISPATCH_IDLE) < 0.12, `未指派/指派 = ${(n / d).toFixed(2)}，应接近 ${DISPATCH_IDLE}`);
});

test('指派规则：先清旧指派，再把队伍分到各工作面；塔吊按需求分', () => {
  const s = site(6);
  // 给一个不能施工的包（P04）留了旧指派：重排时要清掉
  s.packages.P04.locks.structure = 1;
  directWork(s);
  const a = allocate(s);
  assert.equal(s.packages.P04.locks.structure, 0, '旧指派已清掉');
  // 6 个结构队分到 P02（上限 3）和 P03（上限 1）共 4 个，剩 2 个没有工作面可放（招多了）；
  // 4 个土方队分到 4 个土方阶段的楼。总共 8 个被指派，2 个闲置。
  const total = Object.values(a).reduce((sum, slot) => sum + slot.directed, 0);
  assert.equal(total, 8);
  assert.equal(a.P02.directed, 3, '工作面上限 3');
  assert.equal(a.P03.directed, 1, '工作面上限 1');
  const idleAfter = Object.values(a).reduce((sum, slot) => sum + slot.idle, 0);
  assert.equal(idleAfter, 0, '指派之后没有队伍在自己找活');
  assert.equal(idleResources(s, a).structure, 2, '没有工作面的结构队算闲置');
  // 塔吊
  s.packages.P02.phaseIdx = 2; s.packages.P02.prog = 10; s.packages.P03.phaseIdx = 2; s.packages.P03.prog = 10;
  s.cranes.n = 6;
  directWork(s);
  const b = allocate(s);
  assert.equal(b.P02.cranesDirected + b.P03.cranesDirected, 6);
  assert.equal(b.P02.cranesDirected, PACKAGES.P02.craneNeed);
});

test('同一天只指派一次；每 10 天重排', () => {
  const s = site(6);
  s.day = 11;
  assert.ok(directWorkIfDue(s) > 0, '第 11 天排一次');
  assert.equal(directWorkIfDue(s), 0, '同一天不重复');
  s.day = 15;
  assert.equal(directWorkIfDue(s), 0);
  s.day = 21;
  assert.ok(directWorkIfDue(s) > 0);
});

test('待办：工作面空着报缺人；主体阶段报缺塔吊；未指派只在有闲置队伍时列入', () => {
  const brief = (n) => listNeeds(n.state, n.assignments).map((x) => `${x.id}/${x.level}/${x.text}/${x.fix}`);
  const snap = (state) => ({ state, assignments: allocate(state) });

  // 默认场景：6 个结构队、4 个土方队、没有任何指派
  const s = site(6);
  const a = allocate(s);
  // 土方阶段的楼多于土方队：空着的报"缺土方队"，要"从别处调"
  const earth = listNeeds(s, a).filter((n) => n.level === 'empty');
  assert.ok(earth.length >= 1 && earth.every((n) => n.text === '缺土方队' && n.fix === 'pull'), '土方队都在别处干活');
  // 结构队 6 个分到 4 个工作面，剩 2 个闲置：P02、P03 都报"未指派"且可派
  assert.deepEqual(listNeeds(s, a).filter((n) => n.level === 'idle').map((n) => `${n.id}/${n.text}/${n.fix}`),
    ['P02/结构队 0/3 未指派/assign', 'P03/结构队 0/1 未指派/assign']);
  assert.equal(idleResources(s, a).structure, 2);

  // 指派 P02 的 3 个：P02 不再报；P03 仍然报
  const locked = site(6);
  execute(locked, { op: 'lock', pkg: 'P02', trade: 'structure', n: 3 });
  const la = allocate(locked);
  assert.equal(packageNeed(locked, 'P02', la), null, 'P02 已全部指派');
  assert.equal(packageNeed(locked, 'P03', la).text, '结构队 0/1 未指派');

  // 锁定 1 个：报 1/3
  const one = site(6);
  execute(one, { op: 'lock', pkg: 'P02', trade: 'structure', n: 1 });
  assert.equal(packageNeed(one, 'P02', allocate(one)).text, '结构队 1/3 未指派');

  // 结构队 3 个：P02 拿满 3 个，P03 空着；没人闲置，所以 P03 报"缺结构队、要从别处调"，没有"未指派"
  const tight = snap(site(3));
  const p03 = packageNeed(tight.state, 'P03', tight.assignments);
  assert.deepEqual([p03.level, p03.text, p03.fix], ['empty', '缺结构队', 'pull']);
  assert.deepEqual(listNeeds(tight.state, tight.assignments).filter((n) => n.level === 'idle'), [], '没有闲置队伍时不报未指派');

  // 一个结构队都没有：只能招
  const none = snap(site(0));
  assert.equal(packageNeed(none.state, 'P02', none.assignments).fix, 'hire');
  assert.equal(packageNeed(none.state, 'P02', none.assignments).text, '缺结构队');

  // 主体阶段缺塔吊：P02 需求 4、P03 需求 2
  const st = site(6);
  st.packages.P02.phaseIdx = 2; st.packages.P02.prog = 10;
  st.packages.P03.phaseIdx = 2; st.packages.P03.prog = 10;
  st.cranes.n = 1;
  const oneCrane = allocate(st);
  assert.deepEqual([packageNeed(st, 'P02', oneCrane).level, packageNeed(st, 'P02', oneCrane).text, packageNeed(st, 'P02', oneCrane).fix], ['short', '塔吊 1/4', 'pull']);
  assert.deepEqual([packageNeed(st, 'P03', oneCrane).level, packageNeed(st, 'P03', oneCrane).text], ['short', '塔吊 0/2']);
  // 5 台：P02 拿满 4 台，P03 拿 1 台；都没有闲置塔吊，都要"从别处调"
  st.cranes.n = 5;
  const five = allocate(st);
  assert.equal(idleResources(st, five).crane, 0);
  assert.equal(packageNeed(st, 'P03', five).text, '塔吊 1/2');
  assert.equal(packageNeed(st, 'P03', five).fix, 'pull');
  // 8 台：两栋都拿满，剩 2 台闲置；塔吊不再缺，楼上报的是"结构队未指派"
  st.cranes.n = 8;
  const eight = allocate(st);
  assert.equal(idleResources(st, eight).crane, 2);
  assert.equal(packageNeed(st, 'P03', eight).level, 'idle');
  // 塔吊够用后不再报缺：8 台时两栋都拿满，剩 2 台闲置
  // （现有工程包里只有 P02、P03 需要塔吊，分配器总能把它们分满，所以"塔吊闲置且还缺"不会出现；
  //   这也是之后界面文案不写"塔吊可派"的原因）
  st.cranes.n = 8;
  const enough = allocate(st);
  assert.equal(idleResources(st, enough).crane, 2);
  assert.equal(packageNeed(st, 'P02', enough).level, 'idle', '塔吊够了，报的是结构队未指派');
  assert.equal(packageNeed(st, 'P03', enough).level, 'idle');

  // 等验收、已完工、等前置的楼不算待办
  const wait = site(6);
  wait.packages.P02.wait = 5;
  assert.equal(packageNeed(wait, 'P02', allocate(wait)), null);
  assert.equal(packageNeed(wait, 'P01', allocate(wait)), null);
  assert.equal(packageNeed(wait, 'P16', allocate(wait)), null);

  // 排序：缺人 > 缺塔吊 > 未指派
  const mixed = site(6);
  mixed.packages.P02.phaseIdx = 2; mixed.packages.P02.prog = 10; mixed.cranes.n = 1;
  const levels = listNeeds(mixed, allocate(mixed)).map((n) => n.level);
  const order = ['empty', 'short', 'idle'];
  assert.deepEqual(levels, [...levels].sort((x, y) => order.indexOf(x) - order.indexOf(y)), '按缺人、缺塔吊、未指派排序');
  void brief;
});

test('会指派的玩法比从不指派快得多；不指派也能建成', () => {
  let directed = 0, passive = 0, passiveDone = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const a = runBot('balanced', seed);
    const b = runBot('passive', seed);
    directed += a.finishDay || 1199;
    passive += b.finishDay || 1199;
    if (b.completed) passiveDone++;
  }
  assert.equal(passiveDone, 8, '从不指派也要能建成');
  assert.ok(directed / 8 < passive / 8 - 60, `指派平均第 ${Math.round(directed / 8)} 天，不指派第 ${Math.round(passive / 8)} 天`);
});

test('同种子、同样的指派得到完全一致的结果', () => {
  const a = runBot('balanced', 5), b = runBot('balanced', 5);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

void DISPATCH_IDLE_CRANE;

// 调度面板：只显示规则层给的待办，把玩家的加减回调出去，不自己判定。
// 这里的假 DOM 只实现面板用到的那几样（创建元素、文本、类名、属性、事件、替换子节点）。
import { createDispatchPanel } from '../src/game/ui/dispatch.js';

class FakeClassList {
  constructor(node) { this.node = node; }
  values() { return this.node.className.split(/\s+/).filter(Boolean); }
  add(...names) { this.node.className = [...new Set([...this.values(), ...names])].join(' '); }
  remove(...names) { this.node.className = this.values().filter((n) => !names.includes(n)).join(' '); }
  contains(name) { return this.values().includes(name); }
  toggle(name, force) {
    const on = force === undefined ? !this.contains(name) : !!force;
    if (on) this.add(name); else this.remove(name);
    return on;
  }
}
class FakeNode {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.id = '';
    this.children = [];
    this.parentNode = null;
    this.className = '';
    this.dataset = {};
    this.attributes = new Map();
    this.listeners = new Map();
    this.style = {};
    this.disabled = false;
    this.hidden = false;
    this._text = '';
    this.classList = new FakeClassList(this);
  }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this._text = String(v); this.children = []; }
  appendChild(child) { child.remove(); child.parentNode = this; this.children.push(child); return child; }
  append(...nodes) { for (const n of nodes) this.appendChild(n); }
  replaceChildren(...nodes) { for (const c of [...this.children]) c.remove(); this._text = ''; this.append(...nodes); }
  remove() { if (!this.parentNode) return; this.parentNode.children = this.parentNode.children.filter((c) => c !== this); this.parentNode = null; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(fn); }
  click() { for (const fn of [...(this.listeners.get('click') || [])]) fn({ type: 'click', target: this }); }
  matches(selector) {
    if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
    if (selector.startsWith('#')) return this.id === selector.slice(1);
    return this.tagName === selector.toUpperCase();
  }
  querySelectorAll(selector) {
    const out = [];
    for (const c of this.children) { if (c.matches(selector)) out.push(c); out.push(...c.querySelectorAll(selector)); }
    return out;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}
function installDom(t) {
  const document = { createElement: (tag) => new FakeNode(tag) };
  const root = new FakeNode('div');
  // 面板用 document.createElement 创建元素：装成全局，测试结束后还原
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { value: document, configurable: true, writable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else delete globalThis.document;
  });
  return { root, document };
}

test('调度面板：待办标牌列出待办，点一条弹出指派小卡，加减回调出指令', (t) => {
  const { root } = installDom(t);
  const s = site(6);
  const a = allocate(s);
  const located = [], assigned = [];
  const panel = createDispatchPanel(root, s, {
    onLocate: (id) => located.push(id),
    onAssign: (command) => assigned.push(command),
  });
  panel.update(a);
  // 场景里共 8 条待办（6 条缺人、2 条未指派）：标牌只显示最要紧的 5 条，其余提示"还有 N 处"
  const items = root.querySelectorAll('.dispatch-need');
  assert.equal(items.length, 5, '最多显示 5 条');
  assert.match(root.querySelector('.dispatch-more').textContent, /还有 3 处/);
  // 第一条是缺人的（排序：缺人 > 缺塔吊 > 未指派）
  assert.equal(items[0].querySelector('.dispatch-need-level').textContent, '缺人');
  assert.equal(items[0].title, '要从别处调');
  // 没点之前指派小卡不出现
  assert.equal(root.querySelector('#dispatch-panel').hidden, true);
  // 点了楼（面板的 open）也能弹出小卡
  panel.open('P02');
  assert.equal(root.querySelector('#dispatch-panel').hidden, false);
  panel.close();
  assert.equal(root.querySelector('#dispatch-panel').hidden, true);
  // 点标牌：弹出小卡并定位。P02 是"未指派"那类，被截在 5 条之外，所以这里点第一条
  items[0].click();
  assert.equal(panel.openPkg, items[0].dataset.pkg);
  // 再点楼（和游戏里点三维楼栋走同一条路）：切到教学主楼
  panel.open('P02');
  assert.equal(panel.openPkg, 'P02');
  assert.equal(root.querySelector('#dispatch-panel').hidden, false);
  assert.equal(root.querySelector('.dispatch-pkg').textContent, '教学主楼');
  // 结构队一行：在干 3（都是自己找活的）、闲置 2、已指派 0。
  // 上限是工作面上限 3：指派的就是这 3 个本身，不需要先把工作面腾出来。
  const rows = root.querySelectorAll('.dispatch-row');
  const struct = rows.find((row) => row.querySelector('.dispatch-label').textContent.startsWith('结构队'));
  assert.match(struct.querySelector('.dispatch-label').textContent, /在干 3，闲置 2/);
  assert.equal(struct.querySelector('.dispatch-value').textContent, '0');
  assert.equal(struct.querySelectorAll('.dispatch-step')[1].disabled, false, '加号可用');
  struct.querySelectorAll('.dispatch-step')[1].click();
  assert.deepEqual(assigned, [{ op: 'lock', pkg: 'P02', trade: 'structure', n: 1 }]);
  // 基础阶段只需要结构队：土方队、装饰队不在这一阶段，小卡上不显示
  assert.equal(rows.length, 2, '结构队一行 + 塔吊一行');
  assert.equal(rows.filter((row) => row.querySelector('.dispatch-label').textContent.startsWith('土方队')).length, 0);
  assert.equal(rows.filter((row) => row.querySelector('.dispatch-label').textContent.startsWith('装饰队')).length, 0);
  // 塔吊：基础阶段不用塔吊，加号不可用
  const crane = rows.find((row) => row.querySelector('.dispatch-label').textContent.startsWith('塔吊'));
  assert.equal(crane.querySelectorAll('.dispatch-step')[1].disabled, true);
  // 关闭
  root.querySelector('.dispatch-close').click();
  assert.equal(panel.openPkg, null);
  assert.equal(root.querySelector('#dispatch-panel').hidden, true);
});

test('调度面板：施工推进时指派小卡和待办标牌不重建，按钮还是同一个节点', (t) => {
  const { root } = installDom(t);
  const s = site(6);
  const assigned = [];
  const panel = createDispatchPanel(root, s, { onAssign: (command) => assigned.push(command) });
  panel.update(allocate(s));
  panel.open('P02');
  const structRow = () => root.querySelectorAll('.dispatch-row').find((row) => row.querySelector('.dispatch-label').textContent.startsWith('结构队'));
  const plusBefore = structRow().querySelectorAll('.dispatch-step')[1];
  const needBefore = root.querySelectorAll('.dispatch-need')[0];

  // 施工在推进：进度变了、闲置数变了。浏览器只在按下和松开落在同一个元素上时才触发点击，
  // 元素被换掉的话这次点击就丢了，所以刷新前后必须是同一个节点。
  s.packages.P02.prog += 3.7;
  s.crews.structure.n = 5;
  panel.update(allocate(s));

  assert.equal(structRow().querySelectorAll('.dispatch-step')[1], plusBefore, '加号还是同一个节点');
  assert.equal(root.querySelectorAll('.dispatch-need')[0], needBefore, '待办标牌还是同一个节点');
  // 文字照常更新
  assert.match(structRow().querySelector('.dispatch-label').textContent, /闲置 1/);
  assert.match(root.querySelector('.dispatch-phase').textContent, /基础/);
  // 节点没换，绑定的点击仍然有效，并且读的是当前值
  plusBefore.click();
  assert.deepEqual(assigned, [{ op: 'lock', pkg: 'P02', trade: 'structure', n: 1 }]);
});

test('调度面板：没有待办时整列不显示', (t) => {
  const { root } = installDom(t);
  const s = createState(1);
  for (const pkg of Object.values(s.packages)) pkg.doneDay = 1;
  const panel = createDispatchPanel(root, s);
  panel.update(allocate(s));
  assert.equal(root.querySelectorAll('.dispatch-need').length, 0);
  assert.equal(root.querySelector('#dispatch-todo').hidden, true, '没有待办就不占画面');
  assert.equal(root.querySelector('#dispatch-panel').hidden, true);
});

test('调度面板：混凝土条显示库存、够用几天和下单按钮；不能下单时禁用', (t) => {
  const { root } = installDom(t);
  const s = site(6);
  const ordered = [];
  const panel = createDispatchPanel(root, s, { onOrder: () => ordered.push(1) });
  panel.update(allocate(s));
  assert.match(root.querySelector('.dispatch-concrete-text').textContent, new RegExp(`混凝土 库存 ${CONCRETE_RESERVE_WU} · 还没开始用`));
  assert.equal(root.querySelector('.dispatch-order').disabled, false);
  root.querySelector('.dispatch-order').click();
  assert.deepEqual(ordered, [1]);
  // 下单后（在途 1 张）：显示在途，按钮仍可用（上限 2 张）
  s.concrete.orders.push({ at: s.day + 2, amount: CONCRETE_ORDER_WU });
  panel.update(allocate(s));
  assert.match(root.querySelector('.dispatch-concrete-text').textContent, new RegExp(`在途 ${CONCRETE_ORDER_WU}`));
  // 在途满 2 张：按钮禁用
  s.concrete.orders.push({ at: s.day + 2, amount: CONCRETE_ORDER_WU });
  panel.update(allocate(s));
  assert.equal(root.querySelector('.dispatch-order').disabled, true);
  // 用过料之后显示"够用几天"：库存 60、昨天用 20 → 3 天
  s.concrete.lastUse = 20;
  panel.update(allocate(s));
  assert.match(root.querySelector('.dispatch-concrete-text').textContent, /够用 3 天/);
  // 只够一天：标为紧张
  s.concrete.lastUse = 50;
  panel.update(allocate(s));
  assert.equal(root.querySelector('#dispatch-concrete').classList.contains('low'), true);
  // 库存用完：显示"已用完"
  s.concrete.stock = 0;
  panel.update(allocate(s));
  assert.match(root.querySelector('.dispatch-concrete-text').textContent, /已用完/);
  assert.equal(root.querySelector('#dispatch-concrete').classList.contains('out'), true);
});


test('待办：队伍已经在路上时写"等进场"，不再写"要招人"', () => {
  const s = site(0);
  assert.equal(packageNeed(s, 'P02', allocate(s)).fix, 'hire', '一个队都没有：要招人');
  s.crews.structure.incoming = [{ n: 2, arrive: 66 }];
  const need = packageNeed(s, 'P02', allocate(s));
  assert.deepEqual([need.level, need.text, need.fix], ['empty', '缺结构队', 'coming']);
});

test('待办：塔吊一台都没有时写"要租"，不写"要招人"', () => {
  const s = site(6);
  s.packages.P02.phaseIdx = 2; s.packages.P02.prog = 10;
  let need = packageNeed(s, 'P02', allocate(s));
  assert.deepEqual([need.level, need.text, need.fix], ['short', '塔吊 0/4', 'rent']);
  s.cranes.incoming = [{ n: 2, arrive: 66 }];
  assert.equal(packageNeed(s, 'P02', allocate(s)).fix, 'coming');
  s.cranes.incoming = [];
  s.cranes.n = 1;
  assert.equal(packageNeed(s, 'P02', allocate(s)).fix, 'pull');
});

test('待办：室外阶段两种队伍共用工作面——有人干就不报缺人；空着时报能立刻补上的那个', () => {
  const s = createState(1);
  s.day = 760;
  s.packages.P01.doneDay = 40;
  s.flags.E21_done = true;
  for (const [id, pkg] of Object.entries(s.packages)) {
    if (id === 'P01') continue;
    if (id === 'P15' || id === 'P16') { pkg.phaseIdx = PACKAGES[id].phases.indexOf('OUT'); pkg.startDay = 700; pkg.prog = 10; continue; }
    pkg.doneDay = 740; pkg.phaseIdx = PACKAGES[id].phases.length - 1; pkg.startDay = 100;
  }
  // 土方队在干：不再报"缺装饰队"
  s.crews.earth.n = 4;
  const a = allocate(s);
  assert.deepEqual([a.P15.earth, a.P16.earth], [3, 1]);
  assert.deepEqual(listNeeds(s, a, { includeAll: true }).filter((n) => n.level === 'empty'), []);
  // 一个队都没有：报第一种（和招人引导的口径一致），要招人
  s.crews.earth.n = 0;
  assert.deepEqual(listNeeds(s, allocate(s)).map((n) => `${n.id}/${n.text}/${n.fix}`), ['P15/缺土方队/hire', 'P16/缺土方队/hire']);
  // 只有 2 个装饰队：它们都在 P15 上，P16 空着——报装饰队、从别处调
  s.crews.finish.n = 2;
  assert.deepEqual(listNeeds(s, allocate(s)).map((n) => `${n.id}/${n.text}/${n.fix}`), ['P16/缺装饰队/pull']);
});


test('调度面板：混凝土条按较大的日用量估算；紧张时写"只够 N 天"并标为紧张；用过料后没料的日子不再写"还没开始用"', (t) => {
  const { root } = installDom(t);
  const s = site(6);
  const panel = createDispatchPanel(root, s, { onOrder: () => {} });
  const text = () => root.querySelector('.dispatch-concrete-text').textContent;
  const bar = () => root.querySelector('#dispatch-concrete');
  const order = () => root.querySelector('.dispatch-order');
  // 从没用过料
  panel.update(allocate(s));
  assert.match(text(), /库存 60 · 还没开始用/);
  assert.equal(bar().classList.contains('low'), false);
  assert.equal(order().classList.contains('urgent'), false);
  // 昨天用了 10、今天还没用：按 10 算
  s.concrete.lastUse = 0; s.concrete.prevUse = 10; s.concrete.totalUsed = 100;
  panel.update(allocate(s));
  assert.match(text(), /库存 60 · 够用 6 天/);
  // 只够 1 天：写"只够 1 天"，标为紧张，"订一批"变成实心按钮
  s.concrete.stock = 15;
  panel.update(allocate(s));
  assert.match(text(), /库存 15 · 只够 1 天/);
  assert.equal(bar().classList.contains('low'), true);
  assert.equal(order().classList.contains('urgent'), true);
  // 今天会用完
  s.concrete.stock = 5;
  panel.update(allocate(s));
  assert.match(text(), /库存 5 · 今天会用完/);
  // 用过料、这两天没用：写"这两天没用料"，不再写"还没开始用"
  s.concrete.stock = 4; s.concrete.lastUse = 0; s.concrete.prevUse = 0;
  panel.update(allocate(s));
  assert.match(text(), /库存 4 · 这两天没用料/);
  assert.doesNotMatch(text(), /还没开始用/);
  assert.equal(bar().classList.contains('low'), false);
});
