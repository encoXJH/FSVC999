import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { createState } from '../src/game/state.js';
import { createHud } from '../src/game/ui/hud.js';
import { packageWu } from '../src/game/effects.js';
import { createRoster } from '../src/game/ui/roster.js';
import { createRadio } from '../src/game/ui/radio.js';
import { showCredits } from '../src/game/ui/credits.js';
import { createMetricsPanel } from '../src/game/ui/metrics.js';
import { createViewerTools } from '../src/game/ui/viewer.js';
import { createDispatchReminder } from '../src/game/ui/dispatch-reminder.js';
import { createToast } from '../src/game/ui/toast.js';
import { createSiteObjectives } from '../src/game/ui/site-objectives.js';
import { SITE_OBJECTIVE_BRIEFS } from '../src/game/data/site-objectives.js';
import { createAudio } from '../src/game/audio.js';
import { createModal } from '../src/game/ui/modal.js';
import { attachTitleFilm } from '../src/game/ui/title-film.js';
import { createChapterPicker } from '../src/game/ui/title-chapters.js';
import { DEMO_CHAPTERS } from '../src/game/demo.js';
import { createTermCard } from '../src/game/ui/term-card.js';
import { createFeaturedChapter } from '../src/game/ui/title.js';
import { showEchoTrial } from '../src/game/ui/echo-trial.js';
import { createCompletionExit, createProjectResults } from '../src/game/ui/project-results.js';
import { showScore } from '../src/game/ui/score.js';
import { createTrailSceneCard } from '../src/game/ui/trail-scene.js';
import { ECHO_TEXT } from '../src/game/data/echo-trial.js';
import { createAlmanac } from '../src/game/ui/almanac.js';
import { createTyphoonPrepPanel } from '../src/game/ui/typhoon-prep.js';
import { createInspectionPanel } from '../src/game/ui/inspection.js';
import { startInspection, findHazard, inspectionResult, inspectionCompleted } from '../src/game/inspection.js';
import { createHandsOnPanel } from '../src/game/ui/hands-on.js';
import { startTyphoonPrep, handleTarget, prepLevel, prepCompleted } from '../src/game/typhoon-prep.js';
import { startAttempts, finishAttempt, attemptStatus } from '../src/game/attempts.js';
import { POUR_TEXT } from '../src/game/data/hands-on-text.js';
import { createCampusBook } from '../src/game/ui/campus-book.js';
import { createCineOverlay } from '../src/game/ui/cine.js';
import { SCHOOL } from '../src/game/data/campus.js';
import { CHAPTERS, INTERLUDE_LIST } from '../src/game/chapters.js';
import { createConsequenceCard } from '../src/game/ui/consequence-card.js';
import { recordTermAnswer } from '../src/game/term-consequences.js';
import { termSummary } from '../src/game/term-cards.js';
import { setSteward } from '../src/game/steward.js';
import { enqueue, getActiveEvent, applyChoice, applyTask } from '../src/game/events.js';

class FakeEventTarget {
  constructor() { this.listeners = new Map(); }
  addEventListener(type, callback, options = {}) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push({ callback, once: options.once === true });
  }
  removeEventListener(type, callback) {
    const entries = this.listeners.get(type) || [];
    this.listeners.set(type, entries.filter((entry) => entry.callback !== callback));
  }
  dispatchEvent(event) {
    event.target ??= this;
    event.currentTarget = this;
    event.preventDefault ??= () => { event.defaultPrevented = true; };
    for (const entry of [...(this.listeners.get(event.type) || [])]) {
      if (entry.once) this.removeEventListener(event.type, entry.callback);
      entry.callback.call(this, event);
    }
    return !event.defaultPrevented;
  }
  listenerCount(type) { return (this.listeners.get(type) || []).length; }
}

class FakeClassList {
  constructor(element) { this.element = element; }
  values() { return this.element.className.split(/\s+/).filter(Boolean); }
  write(values) { this.element.className = [...new Set(values)].join(' '); }
  add(...names) { this.write([...this.values(), ...names]); }
  remove(...names) { this.write(this.values().filter((name) => !names.includes(name))); }
  contains(name) { return this.values().includes(name); }
  toggle(name, force) {
    const enabled = force === undefined ? !this.contains(name) : force;
    if (enabled) this.add(name); else this.remove(name);
    return enabled;
  }
}

function matches(element, selector) {
  if (selector.startsWith('#')) return element.id === selector.slice(1);
  if (selector.startsWith('.')) return element.classList.contains(selector.slice(1));
  const attr = selector.match(/^\[([^\]=]+)(?:=["']?([^\]"']*)["']?)?\]$/);
  if (attr) {
    const value = element.getAttribute(attr[1]);
    return attr[2] === undefined ? value !== null : value === attr[2];
  }
  return element.tagName === selector.toUpperCase();
}

function setAttribute(element, name, value) {
  element.attributes.set(name, String(value));
  if (name === 'id') element.id = String(value);
  else if (name === 'class') element.className = String(value);
  else if (name.startsWith('data-')) {
    const key = name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    element.dataset[key] = String(value);
  } else if (name in element) element[name] = String(value);
}

function parseHtml(element, html) {
  element.children = [];
  element._text = '';
  const stack = [element];
  const tokens = html.match(/<[^>]+>|[^<]+/g) || [];
  for (const token of tokens) {
    if (token.startsWith('</')) { stack.pop(); continue; }
    if (token.startsWith('<')) {
      const match = token.match(/^<([a-zA-Z0-9]+)([\s\S]*?)\/?>$/);
      if (!match) continue;
      const child = new FakeElement(match[1], element.ownerDocument);
      const attrs = match[2].replace(/\/$/, '');
      for (const attr of attrs.matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
        setAttribute(child, attr[1], attr[2] ?? attr[3] ?? attr[4] ?? '');
      }
      stack.at(-1).appendChild(child);
      if (!['INPUT', 'HR', 'IMG', 'BR'].includes(child.tagName) && !token.endsWith('/>')) stack.push(child);
    } else if (token.trim()) {
      stack.at(-1)._text += token;
    }
  }
}

class FakeElement extends FakeEventTarget {
  constructor(tagName, ownerDocument) {
    super();
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.parentNode = null;
    this.attributes = new Map();
    this.dataset = {};
    this.style = {};
    this.className = '';
    this.id = '';
    this._text = '';
    this.value = '';
    this.disabled = false;
    this.hidden = false;
    this.open = false;
    this.scrollTop = 0;
    this.scrollHeight = 0;
    this.offsetHeight = 0;
    this.captures = new Set();
    this.classList = new FakeClassList(this);
  }
  set textContent(value) { this._text = String(value); this.children = []; }
  get isConnected() { return this === this.ownerDocument.body || !!this.parentNode?.isConnected; }
  get textContent() { return this._text + this.children.map((child) => child.textContent).join(''); }
  set innerHTML(value) { parseHtml(this, String(value)); }
  get innerHTML() { return this._text; }
  appendChild(child) {
    child.remove();
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...children) { for (const child of children) this.appendChild(child); }
  replaceChildren(...children) { for (const child of [...this.children]) child.remove(); this._text = ""; this.append(...children); }
  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter((child) => child !== this);
    this.parentNode = null;
  }
  get firstChild() { return this.children[0] || null; }
  querySelectorAll(selector) {
    const result = [];
    for (const child of this.children) {
      if (matches(child, selector)) result.push(child);
      result.push(...child.querySelectorAll(selector));
    }
    return result;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  setAttribute(name, value) { setAttribute(this, name, value); }
  removeAttribute(name) { this.attributes.delete(name); }
  getAttribute(name) {
    if (this.attributes.has(name)) return this.attributes.get(name);
    if (name.startsWith('data-')) {
      const key = name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
      return this.dataset[key] ?? null;
    }
    return null;
  }
  focus() { this.ownerDocument.activeElement = this; }
  click() { this.dispatchEvent({ type: 'click' }); }
  animate() { return { cancel() {} }; }
  // 断言失败时 Node 会把实际值整个打印进错误信息。假元素里全是循环引用（ownerDocument、parentNode、
  // classList.element），打印出来是几十 GB 的对象树，会把内存吃光（实测一条失败的断言分配到 27 GB）。
  // 给出一个简短的自我描述，错误信息里只出现一行标签。
  get [Symbol.for('nodejs.util.inspect.custom')]() {
    return () => `<${this.tagName.toLowerCase()}${this.id ? ` id="${this.id}"` : ''}${this.className ? ` class="${this.className}"` : ''}>`;
  }
  setPointerCapture(pointerId) { this.captures.add(pointerId); }
  hasPointerCapture(pointerId) { return this.captures.has(pointerId); }
  releasePointerCapture(pointerId) {
    if (!this.captures.delete(pointerId)) return;
    this.dispatchEvent({ type: 'lostpointercapture', pointerId });
  }
}

class FakeDocument extends FakeEventTarget {
  constructor() {
    super();
    this.body = new FakeElement('body', this);
    this.activeElement = this.body;
  }
  createElement(tagName) { return new FakeElement(tagName, this); }
  getElementById(id) { return this.body.querySelector(`#${id}`); }
}

function setGlobal(t, key, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, key, previous);
    else delete globalThis[key];
  });
}

function installDom(t, windowProps = {}) {
  const document = new FakeDocument();
  const window = { innerHeight: 768, ...windowProps };
  setGlobal(t, 'document', document);
  setGlobal(t, 'window', window);
  return { document, window, root: document.createElement('div') };
}

test('事件缺少插画时保留 3D 现场标签而不显示人物首字', async (t) => {
  const { root } = installDom(t);
  setGlobal(t, 'fetch', async () => ({ ok: true, json: async () => ({ img: [], portraits: [] }) }));
  const modal = createModal(root, () => {});
  modal.show({ id: 'E01', title: '开工', speaker: 'zheng', text: '开工了', location: '场地准备', options: [] });
  await Promise.resolve();
  assert.equal(root.querySelector('#modal-card').classList.contains('no-art'), true);
  assert.equal(root.querySelector('#modal-scene').textContent, '3D 现场 · 场地准备');
  assert.equal(root.querySelector('#modal-scene').hidden, false);
  assert.equal(root.querySelector('#modal-art').textContent, 'z');
  modal.hide();
  assert.equal(root.querySelector('#modal-card'), null);
});

test('事件直接展示本地原文，旧档插曲没有 AI 或润色入口', (t) => {
  const { root } = installDom(t);
  const modal = createModal(root, () => {});
  modal.show({ title: '高温', text: '午后很热。', custom: true, options: [{ key: 'A', label: '暂时停工' }] });
  assert.equal(root.querySelector('#modal-dress-badge'), null);
  assert.equal(root.querySelector('#modal-text').textContent, '午后很热。');
  assert.equal(root.querySelector('.modal-option').textContent, '暂时停工');
  assert.match(root.querySelector('#modal-title').textContent, /工地插曲/);
});

test('工友档案增量更新保留 details、焦点、滚动和未变化的记忆节点', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  for (const npc of Object.values(state.npcs)) npc.unlocked = 1;
  const roster = createRoster(root, state);
  roster.toggle(true);
  const cards = root.querySelector('.roster-cards');
  const firstCard = cards.querySelector('.roster-card');
  const firstDetails = firstCard.querySelector('details');
  const summary = firstDetails.querySelector('summary');
  const memoryItems = firstCard.querySelectorAll('.roster-mem li');
  firstDetails.open = true;
  summary.focus();
  cards.scrollTop = 48;
  const npcId = Object.keys(state.npcs)[0];
  for (let i = 0; i < 10; i++) roster.update();
  assert.equal(cards.querySelector('.roster-card'), firstCard);
  assert.equal(firstCard.querySelector('details'), firstDetails);
  assert.equal(firstDetails.open, true);
  assert.equal(firstCard.ownerDocument.activeElement, summary);
  assert.equal(cards.scrollTop, 48);
  assert.deepEqual(firstCard.querySelectorAll('.roster-mem li'), memoryItems);

  state.npcs[npcId].aff = 7;
  state.npcs[npcId].mem.push({ day: 2, text: '<img src=x onerror=alert(1)>' });
  state.npcs[npcId].unlocked = 2;
  roster.update();
  assert.equal(firstDetails.open, true);
  assert.equal(firstCard.ownerDocument.activeElement, summary);
  assert.equal(firstCard.querySelectorAll('details')[1].hidden, false);
  assert.match(firstCard.textContent, /好感 7/);
  assert.match(firstCard.textContent, /<img src=x onerror=alert\(1\)>/);
  assert.equal(firstCard.querySelectorAll('img').length, 0);
});

test('对讲只收本地键盘输入，存在浏览器语音识别也不实例化', (t) => {
  let instances = 0;
  class BrowserRecognition { constructor() { instances++; } }
  const { root } = installDom(t, { webkitSpeechRecognition: BrowserRecognition, SpeechRecognition: BrowserRecognition });
  const sent = [];
  const radio = createRadio(root, createState(1), (text) => sent.push(text), null);
  assert.equal(root.querySelector('#radio-mic'), null);
  radio.inputEl.value = '招两个土方队';
  root.querySelector('#radio-send').dispatchEvent({ type: 'click' });
  assert.deepEqual(sent, ['招两个土方队']);
  assert.equal(instances, 0);
  radio.addLine('li', '<img src=x onerror=alert(1)>');
  assert.equal(root.querySelectorAll('img').length, 0);
});

test('片尾结束后清理所有键盘和指针监听器', async (t) => {
  const { document, window } = installDom(t, { innerHeight: 0 });
  const frames = [];
  setGlobal(t, 'requestAnimationFrame', (callback) => { frames.push(callback); return frames.length; });
  setGlobal(t, 'setTimeout', (callback) => { callback(); return 0; });
  const promise = showCredits('字幕', { duration: 1 });
  for (const type of ['keydown', 'keyup', 'pointerup', 'pointercancel']) {
    assert.equal(document.listenerCount(type), 1);
  }
  assert.equal(frames.length, 1);
  frames.shift()(performance.now() + 101);
  await promise;
  for (const type of ['keydown', 'keyup', 'pointerup', 'pointercancel']) {
    assert.equal(document.listenerCount(type), 0);
  }
  assert.equal(document.getElementById('credits-screen'), null);
  assert.equal(window.innerHeight, 0);
});

test('片尾可以直接跳过：点"跳过片尾"或按回车 / Escape，立即结束并清理干净', async (t) => {
  const { document } = installDom(t, { innerHeight: 0 });
  const frames = [];
  setGlobal(t, 'requestAnimationFrame', (callback) => { frames.push(callback); return frames.length; });
  setGlobal(t, 'setTimeout', (callback) => { callback(); return 0; });
  // 1) 点"跳过片尾"：不播直接结束
  let promise = showCredits('字幕', { duration: 60000 });
  const skip = document.getElementById('credits-screen').querySelector('.credits-skip');
  assert.ok(skip, '有"跳过片尾"按钮');
  assert.equal(skip.textContent, '跳过片尾');
  skip.dispatchEvent({ type: 'click' });
  await promise;
  assert.equal(document.getElementById('credits-screen'), null, '跳过后片尾消失');
  assert.equal(document.listenerCount('keydown'), 0, '键盘监听器已清理');
  assert.equal(document.listenerCount('pointerup'), 0, '指针监听器已清理');
  // 2) 按回车和 Escape：同样直接结束
  for (const code of ['Enter', 'Escape']) {
    promise = showCredits('字幕', { duration: 60000 });
    document.dispatchEvent({ type: 'keydown', code, preventDefault() { this.defaultPrevented = true; } });
    await promise;
    assert.equal(document.getElementById('credits-screen'), null, `按 ${code} 后片尾消失`);
    assert.equal(document.listenerCount('keydown'), 0, `按 ${code} 后键盘监听器已清理`);
  }
});

test('片尾播完立即进入评分页，不再有 3 秒的黑屏等待', async (t) => {
  const { document } = installDom(t, { innerHeight: 0 });
  const frames = [];
  setGlobal(t, 'requestAnimationFrame', (callback) => { frames.push(callback); return frames.length; });
  // setTimeout 不执行：如果播完后还要等 3 秒，这个 Promise 就不会完成
  let finished = false;
  setGlobal(t, 'setTimeout', () => 0);
  const promise = showCredits('字幕', { duration: 1 }).then(() => { finished = true; });
  frames.shift()(performance.now() + 101);
  await promise;
  assert.equal(finished, true, '播完立刻结束');
  assert.equal(document.getElementById('credits-screen'), null);
});

test('探探学校标注移动、俯视，天气选择走独立的查看器回调', (t) => {
  const { document } = installDom(t);
  const changed = [];
  const soundChanges = [];
  const remove = createViewerTools((key, audible) => changed.push([key, audible]), (key, audible) => soundChanges.push([key, audible]));
  const panel = document.getElementById('viewer-tools');
  assert.deepEqual(panel.querySelectorAll('kbd').map((node) => node.textContent), ['W', 'A', 'S', 'D', 'T', 'R']);
  assert.match(panel.textContent, /切换俯视/);
  const weather = panel.querySelector('select');
  assert.equal(weather.value, 'sunny');
  assert.ok(weather.querySelectorAll('option').some((option) => option.value === 'storm'));
  weather.value = 'storm';
  weather.dispatchEvent({ type: 'change' });
  assert.deepEqual(changed, [['storm', true]]);
  const sound = panel.querySelector('#viewer-sound');
  sound.click();
  assert.equal(sound.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(soundChanges, [['storm', false]]);
  remove();
  assert.equal(document.getElementById('viewer-tools'), null);
});

test('调度提醒显示当期缺口并将定位和暂不提醒交给调用方', (t) => {
  installDom(t);
  const actions = [];
  const reminder = createDispatchReminder((item) => actions.push(['locate', item.trade]), (item) => actions.push(['dismiss', item.id]));
  assert.equal(reminder.el.hidden, true);
  reminder.update({ id: 'crane-start', trade: 'crane', faces: 10, have: 5, pending: 2, target: 10, missing: 3 });
  assert.equal(reminder.el.hidden, false);
  assert.match(reminder.el.textContent, /主体施工：塔吊还缺 3 台（需求 10 台，已有 5 台，在途 2 台）/u);
  reminder.update({ id: 'earth-work', trade: 'earth', faces: 14, have: 4, pending: 0, target: 6, missing: 2 });
  assert.match(reminder.el.textContent, /土方施工：土方队还缺 2 个（工作面 14 个，已有 4 个）/u);
  reminder.update({ id: 'crane-start', trade: 'crane', faces: 10, have: 5, pending: 2, target: 10, missing: 3 });
  const [locate, dismiss] = reminder.el.querySelectorAll('button');
  locate.click();
  dismiss.click();
  reminder.update(null);
  locate.click();
  assert.equal(reminder.el.hidden, true);
  assert.deepEqual(actions, [['locate', 'crane'], ['dismiss', 'crane-start']]);
});

test('现场调度分别展示在场、在途合计和最早进场日', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.crews.earth.n = 2;
  state.crews.earth.incoming = [{ arrive: 4, n: 3 }, { arrive: 3, n: 1 }];
  state.cranes.n = 1;
  state.cranes.incoming = [{ arrive: 5, n: 4 }];
  const panel = createMetricsPanel(root, state, () => {}, () => {});
  const earth = panel.target('earth').row;
  const crane = panel.target('crane').row;
  assert.equal(earth.querySelector('.n').textContent, '2');
  assert.equal(earth.querySelector('.dispatch-incoming').textContent, '+4 在途 · 最早第 3 天');
  assert.equal(crane.querySelector('.n').textContent, '1');
  assert.equal(crane.querySelector('.dispatch-incoming').textContent, '+4 在途 · 最早第 5 天');
  assert.equal(earth.querySelectorAll('button')[1].disabled, true);

  state.crews.earth.n = 6;
  state.crews.earth.incoming = [];
  panel.update();
  assert.equal(earth.querySelector('.n').textContent, '6');
  assert.equal(earth.querySelector('.dispatch-incoming').hidden, true);
  assert.equal(earth.querySelectorAll('button')[0].disabled, false);
});

test('现场调度操作走命令回调，能定位工种和具名的政策控件', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  const calls = [];
  const panel = createMetricsPanel(root, state, (id, delta) => calls.push([id, delta]), (id, value) => {
    calls.push([id, value]);
    state.policies[id] = value;
  });
  const { row: structureRow, add } = panel.target('structure');
  const [minus, plus] = structureRow.querySelectorAll('button');
  assert.equal(add, plus);
  panel.setGuide('structure');
  assert.equal(structureRow.classList.contains('dispatch-guided'), true);
  panel.setGuide(null);
  assert.equal(structureRow.classList.contains('dispatch-guided'), false);
  assert.equal(minus.disabled, true);
  plus.click();
  const { row, focus } = panel.target('rain');
  assert.equal(row.tagName, 'LABEL');
  assert.equal(row.querySelector('.label').textContent, '雨天');
  assert.equal(focus.value, 'stop');
  focus.value = 'continue';
  focus.dispatchEvent({ type: 'change' });
  assert.deepEqual(calls, [['structure', 1], ['rain', 'continue']]);
  assert.equal(state.crews.structure.n, 0);
  assert.equal(focus.value, 'continue');
  assert.equal(root.querySelector('summary').textContent, '使用说明');
  assert.match(root.querySelector('.dispatch-plan').textContent, /第 330 天.*装饰队招到 8 个/u);
  assert.equal(root.querySelectorAll('meter').length, 4);
});

test('剧情对讲的调度定位按钮保留在台词旁并可重复点击', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  const radio = createRadio(root, state, () => {}, null);
  let calls = 0;
  radio.addLine('li', '到现场调度看看。', { action: { label: '定位到调度', run: () => calls++ } });
  const line = root.querySelector('.radio-line');
  const button = line.querySelector('.dispatch-locate');
  assert.match(line.textContent, /到现场调度看看。定位到调度/);
  assert.equal(calls, 0);
  button.click();
  button.click();
  assert.equal(calls, 2);
});

test('顶栏不把未完工的整体进度提前显示成 100%', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  const ids = Object.keys(state.packages);
  for (const id of ids) state.packages[id].doneDay = id === 'P16' ? null : 917;
  state.stats.wuDone = ids.reduce((sum, id) => sum + packageWu(state, id), 0) - 1;
  const hud = createHud(root, state, () => {});
  hud.update();
  assert.equal(root.querySelector('.progress').textContent, '总进度 99%');
  state.packages.P16.doneDay = 918;
  state.stats.wuDone++;
  hud.update();
  assert.equal(root.querySelector('.progress').textContent, '总进度 100% · 待竣工验收');
  state.flags.E26_passDay = state.day + 7;
  hud.update();
  assert.equal(root.querySelector('.progress').textContent, '总进度 100% · 验收中 · 剩 7 天');
  state.day += 7;
  hud.update();
  assert.equal(root.querySelector('.progress').textContent, '总进度 100% · 验收结算中');
  state.milestones.M4.done = true;
  hud.update();
  assert.equal(root.querySelector('.progress').textContent, '总进度 100%');
});

test('顶栏在验收卡住时说明卡在哪一项、还有几天复核', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  for (const id of Object.keys(state.packages)) state.packages[id].doneDay = 900;
  state.day = 910;
  state.flags.E26_passDay = 930;
  state.flags.E26_hold = { reasons: ['trust'], since: 900 };
  const hud = createHud(root, state, () => {});
  hud.update();
  assert.equal(root.querySelector('.progress').textContent, '总进度 100% · 验收整改中 · 建设方未签字 · 剩 20 天');
  state.flags.E26_hold = { reasons: ['quality'], since: 900 };
  hud.update();
  assert.equal(root.querySelector('.progress').textContent, '总进度 100% · 验收整改中 · 返工 · 剩 20 天');
  state.flags.E26_hold = { reasons: ['trust', 'quality'], since: 900 };
  state.day = 925;
  hud.update();
  assert.equal(root.querySelector('.progress').textContent, '总进度 100% · 验收整改中 · 返工且未签字 · 剩 5 天');
  // 复核通过后回到结算
  state.flags.E26_passed = true;
  state.flags.E26_hold = null;
  hud.update();
  assert.equal(root.querySelector('.progress').textContent, '总进度 100% · 验收结算中');
});

test('总音量同步当前朗读，静音和关闭朗读立即取消', (t) => {
  const spoken = [];
  let cancels = 0;
  const speechSynthesis = {
    getVoices: () => [{ name: '本地中文', lang: 'zh-CN', localService: true }],
    speak(utterance) { spoken.push(utterance); },
    cancel() { cancels++; },
  };
  installDom(t, { speechSynthesis });
  class FakeUtterance {
    constructor(text) { this.text = text; }
  }
  setGlobal(t, 'SpeechSynthesisUtterance', FakeUtterance);
  const settings = { master: 0.8, music: 0.5, sfx: 0.5, speech: true };
  const audio = createAudio(settings);
  audio.setScene('build');
  audio.speak('chen', '第一句');
  audio.speak('chen', '第二句');
  const first = spoken[0];
  const second = spoken[1];
  assert.equal(spoken.length, 2);
  assert.equal(cancels, 2);
  first.onend();
  audio.applySettings({ ...settings, master: 0.4 });
  assert.equal(first.volume, 0.8);
  assert.equal(second.volume, 0.4);
  assert.equal(cancels, 2);

  audio.applySettings({ ...settings, master: 0 });
  assert.equal(cancels, 3);
  audio.speak('chen', '静音时不读');
  assert.equal(spoken.length, 2);

  audio.applySettings({ ...settings, master: 0.5, speech: true });
  audio.speak('li', '第三句');
  assert.equal(spoken.length, 3);
  assert.equal(spoken[2].volume, 0.5);
  audio.applySettings({ ...settings, master: 0.5, speech: false });
  assert.equal(cancels, 5);
  audio.speak('li', '关闭后不读');
  assert.equal(spoken.length, 3);
});

test('角色语音有独立音量、串行播放，关闭事件时不会丢掉待播回话', (t) => {
  const spoken = [];
  let canceled = 0;
  installDom(t, { speechSynthesis: { getVoices: () => [{ name: '本地中文', lang: 'zh-CN', localService: true }], speak: (utter) => spoken.push(utter), cancel: () => { canceled++; } } });
  setGlobal(t, 'SpeechSynthesisUtterance', class { constructor(text) { this.text = text; } });
  const settings = { master: 0.8, voice: 0.5, music: 0, sfx: 0, speech: true };
  const audio = createAudio(settings);
  audio.setScene('build');
  audio.speak('zheng', '开工事件', { queue: true, channel: 'event' });
  audio.speak('li', '第一条回话', { queue: true });
  audio.speak('fang', '第二条回话', { queue: true });
  assert.deepEqual(spoken.map((utter) => utter.text), ['开工事件']);
  assert.equal(spoken[0].volume, 0.4);
  assert.equal(audio.getDebug().speechPending, 2);
  audio.applySettings({ ...settings, voice: 0.25, sfx: 1 });
  assert.equal(spoken[0].volume, 0.2);
  audio.stopSpeech('event');
  assert.equal(canceled, 1);
  assert.equal(spoken[1].text, '第一条回话');
  spoken[0].onend(); // 被取消的旧语音回调不能提前推进队列。
  assert.equal(spoken.length, 2);
  spoken[1].onend();
  assert.equal(spoken[2].text, '第二条回话');
  assert.equal(spoken[2].volume, 0.2);
  audio.speak('li', '不该播放的排队语音', { queue: true });
  audio.applySettings({ ...settings, voice: 0 });
  assert.equal(canceled, 2);
  assert.equal(audio.getDebug().speechPending, 0);
  spoken[2].onend();
  assert.equal(spoken.length, 3);
});

test('原片只在点击后载入，从头有声播放，退出释放视频并恢复菜单', async (t) => {
  const { root } = installDom(t);
  const content = document.createElement('section');
  const video = document.createElement('video');
  const trigger = document.createElement('button');
  root.append(content, video);
  let focused = false, paused = false, released = false;
  trigger.focus = () => { focused = true; };
  video.currentTime = 14;
  video.loop = video.muted = true;
  video.pause = () => { paused = true; };
  video.load = () => { released = !video.src; };
  Object.defineProperty(video, 'src', { get: () => video.getAttribute('src'), set: (value) => video.attributes.set('src', value) });
  let played;
  video.play = () => { played = { muted: video.muted, time: video.currentTime, loop: video.loop }; return Promise.resolve(); };
  const changes = [];
  const film = attachTitleFilm({ overlay: root, content, video, src: '/assets/game/video/home.mp4', onChange: (active) => changes.push(active) });
  assert.equal(video.src, null);
  assert.equal(played, undefined);
  film.open(trigger);
  assert.equal(video.src, '/assets/game/video/home.mp4');
  assert.deepEqual(played, { muted: false, time: 0, loop: false });
  assert.equal(video.controls, true);
  assert.equal(content.inert, true);
  assert.equal(root.getAttribute('role'), 'dialog');
  document.dispatchEvent({ type: 'keydown', key: 'Escape', stopImmediatePropagation() {} });
  assert.equal(document.listenerCount('keydown'), 0);
  assert.equal(video.muted, true);
  assert.equal(video.controls, false);
  assert.equal(content.inert, false);
  assert.ok(paused && released && focused);
  assert.deepEqual(changes, [true, false]);
});

test('七张章节卡只通过选择回调打开对应快照，关弹窗会回焦入口', (t) => {
  const { root } = installDom(t);
  document.body.appendChild(root);
  const picks = [];
  const trigger = createChapterPicker(root, DEMO_CHAPTERS, (id) => picks.push(id));
  root.appendChild(trigger);
  const dialog = root.querySelector('#title-chapters');
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; dialog.dispatchEvent({ type: 'close' }); };
  const cards = root.querySelectorAll('.title-chapter-card');
  assert.equal(cards.length, 7);
  trigger.dispatchEvent({ type: 'click' });
  assert.ok(dialog.open);
  const dismissed = !dialog.dispatchEvent({ type: 'keydown', key: 'Escape', stopPropagation() {} });
  assert.ok(dismissed && !dialog.open);
  assert.equal(document.activeElement, trigger);
  assert.deepEqual(picks, []);
  for (const card of cards) {
    trigger.dispatchEvent({ type: 'click' });
    card.dispatchEvent({ type: 'click' });
    assert.equal(dialog.open, false);
  }
  assert.deepEqual(picks, DEMO_CHAPTERS.map((chapter) => chapter.id));
});

test('UI 的 innerHTML 仅为无插值静态模板，动态文本安全写入', async () => {
  const dir = new URL('../src/game/ui/', import.meta.url);
  const files = (await readdir(dir)).filter((name) => name.endsWith('.js'));
  for (const name of files) {
    const source = await readFile(new URL(name, dir), 'utf8');
    assert.doesNotMatch(source, /outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new\s+Function/, name);
    const assignments = source.match(/\.innerHTML\s*=/g) || [];
    const templates = [...source.matchAll(/\.innerHTML\s*=\s*`([^`]*)`/g)];
    assert.equal(templates.length, assignments.length, `${name} 只能使用静态模板`);
    for (const template of templates) {
      assert.equal(template[1].includes('${'), false, `${name} 的模板不能插值`);
    }
  }
});

test('顶栏显示当前节气、序号和距下个节气的天数，托管按钮反映开关', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  let almanacOpened = 0;
  const hud = createHud(root, state, () => {}, { onAlmanac: () => { almanacOpened++; } });
  hud.update();
  assert.equal(root.querySelector('.term').textContent, '雨水 · 距惊蛰 5 天');
  assert.equal(root.querySelector('#hud-steward').textContent, '托管：关');
  state.day = 300;
  setSteward(state, true);
  hud.update();
  assert.equal(root.querySelector('.term').textContent, '冬至 · 第 20/66 节气 · 距小寒 12 天');
  assert.equal(root.querySelector('#hud-steward').textContent, '托管：开');
  assert.equal(root.querySelector('#hud-steward').classList.contains('on'), true);
  root.querySelector('.term').click();
  root.querySelector('#hud-almanac').click();
  assert.equal(almanacOpened, 2);
});

test('选择题：选项不带答案，作答后在卡上显示顺时/逆时与讲解，点继续才关闭', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.day = 797;
  enqueue(state, 'J_lixia');
  let closed = 0;
  const card = createTermCard(root, (id, key) => applyChoice(state, id, key), { onClose: () => { closed++; } });
  card.show(getActiveEvent(state));
  assert.equal(card.visible, true);
  assert.equal(root.querySelector('.term-name').textContent, '立夏');
  assert.equal(root.querySelector('.term-no').textContent, '第 53 / 66 个节气');
  assert.equal(root.querySelector('.term-subject').textContent, '数学');
  const options = root.querySelectorAll('.term-option');
  assert.equal(options.length, 3);
  options.find((button) => button.textContent.includes('96 分钟')).click();
  assert.equal(root.querySelector('.term-verdict').textContent, '顺时');
  assert.match(root.querySelector('.term-explain').textContent, /240.*16.*15.*8.*12.*96/s);
  assert.equal(root.querySelectorAll('.term-option').length, 0, '作答后不能再选');
  assert.equal(state.terms.correct, 1);
  assert.equal(card.visible, true, '讲解期间仍然暂停');
  root.querySelector('.term-next').click();
  assert.equal(card.visible, false);
  assert.equal(closed, 1);
});

test('稍后选择：卡片缩成小窗、不再挡住界面；点开可继续作答，答完正常结算', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.day = 797;
  enqueue(state, 'J_lixia');
  const deferred = [];
  let closed = 0;
  const card = createTermCard(root, (id, key) => applyChoice(state, id, key), {
    onClose: () => { closed++; },
    onDefer: (id) => deferred.push(id),
  });
  card.show(getActiveEvent(state));
  assert.equal(card.visible, true);
  assert.equal(card.minimized, false);
  const chip = root.querySelector('.term-chip');
  assert.ok(chip, '有小窗按钮');
  assert.equal(chip.hidden, true, '展开时小窗不显示');

  // 点"稍后选择"：缩成小窗，事件仍然待答
  root.querySelector('.term-defer').click();
  assert.equal(card.visible, true, '卡片还在（小窗）');
  assert.equal(card.minimized, true);
  assert.equal(chip.hidden, false, '小窗显示出来');
  assert.equal(chip.querySelector('.term-chip-name').textContent, '立夏');
  assert.deepEqual(deferred, ['J_lixia'], '通知主循环');
  assert.equal(state.events.active, 'J_lixia', '事件保持待答');
  assert.equal(root.querySelector('#term-mask').classList.contains('minimized'), true);

  // 点小窗：恢复成完整卡片
  chip.click();
  assert.equal(card.minimized, false);
  assert.equal(chip.hidden, true);

  // 再缩小一次，然后直接从小窗展开后作答：照常结算
  root.querySelector('.term-defer').click();
  assert.equal(card.minimized, true);
  // 主循环在必须拍板的决定排队时也会调用 expand()（不能被稍后选择的卡压住）
  card.expand();
  assert.equal(card.minimized, false);
  assert.equal(chip.hidden, true);
  root.querySelectorAll('.term-option').find((button) => button.textContent.includes('96 分钟')).click();
  assert.equal(root.querySelector('.term-verdict').textContent, '顺时');
  assert.equal(state.terms.correct, 1);
  assert.equal(card.visible, true, '讲解期间仍然显示');
  root.querySelector('.term-next').click();
  assert.equal(card.visible, false);
  assert.equal(card.minimized, false);
  assert.equal(closed, 1);
});

test('稍后选择：动手题、寻迹线索卡和引导卡不提供', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.day = 6;
  enqueue(state, 'J_jingzhe');
  const card = createTermCard(root, (id, key) => applyChoice(state, id, key), { onTask: (id, wiring) => applyTask(state, id, wiring) });
  card.show(getActiveEvent(state));
  assert.equal(root.querySelector('.term-defer'), null, '动手题没有稍后选择');
  assert.equal(root.querySelector('.term-chip'), null);
  card.hide();

  const guided = { ...getActiveEvent(createState(1, '测试')), echoGuided: true };
  const guidedState = createState(1, '测试');
  guidedState.day = 6;
  enqueue(guidedState, 'J_jingzhe');
  const guideCard = createTermCard(root, (id, key) => applyChoice(guidedState, id, key), { onTask: (id, wiring) => applyTask(guidedState, id, wiring) });
  guideCard.show({ ...getActiveEvent(guidedState), echoGuided: true });
  assert.equal(root.querySelector('.term-defer'), null, '引导卡没有稍后选择');
});

// 接线：先点器材再点端子；面板把接线交给规则层，接对了才是顺时。
function wire(root, pairs) {
  const tools = root.querySelectorAll('.term-task-tool');
  const terminals = root.querySelectorAll('.term-task-terminal');
  for (const [tool, terminal] of pairs) {
    tools.find((button) => button.querySelector('strong').textContent === tool).click();
    terminals.find((button) => button.querySelector('strong').textContent === terminal).click();
  }
}
const RIGHT_WIRING = [['接地线', '接地极'], ['漏电保护器', '箱体外壳'], ['绝缘垫', '用电设备']];

test('惊蛰动手题：亲手接线后由规则层判定，接对为顺时并显示实际接法与讲解，点继续才关闭', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.day = 6;
  enqueue(state, 'J_jingzhe');
  let closed = 0;
  const seen = [];
  const card = createTermCard(root, (id, key) => applyChoice(state, id, key), {
    onClose: () => { closed++; },
    onTask: (id, wiring) => applyTask(state, id, wiring),
    onWiring: (wiring, picked, submitted, judged) => seen.push({ wiring, picked, submitted, faults: judged?.faults?.map((f) => f.tool) || null }),
  });
  const shown = getActiveEvent(state);
  card.show(shown);
  assert.equal(card.visible, true);
  assert.equal(root.querySelector('.term-name').textContent, '惊蛰');
  assert.equal(root.querySelector('.term-no').textContent, '第 1 / 66 个节气');
  assert.equal(root.querySelectorAll('.term-option').length, 0, '动手题不再出选项');
  assert.equal(root.querySelectorAll('.term-task-tool').length, 3);
  assert.equal(root.querySelectorAll('.term-task-terminal').length, 3);
  // 卡面数据里没有答案：没有正确接法，也没有错接现象
  assert.deepEqual(Object.keys(shown.card.task).sort(), ['goal', 'kind', 'terminals', 'tools']);
  assert.ok(shown.options.every((option) => !('correct' in option)));
  // 没接完不能通电
  const submit = root.querySelector('.term-next');
  assert.equal(submit.disabled, true);
  wire(root, RIGHT_WIRING.slice(0, 2));
  assert.match(root.querySelector('.term-task-status').textContent, /还有 1 个端子空着/);
  assert.equal(submit.disabled, true);
  wire(root, RIGHT_WIRING.slice(2));
  assert.match(root.querySelector('.term-task-status').textContent, /可以通电/);
  assert.equal(seen.at(-1).submitted, false, '通电前不表态对错');
  submit.click();
  assert.equal(root.querySelector('.term-verdict').textContent, '顺时');
  assert.match(root.querySelector('.term-picked').textContent, /接地线→接地极.*漏电保护器→箱体外壳.*绝缘垫→用电设备/);
  assert.match(root.querySelector('.term-task-summary').textContent, /三处都接对了/);
  assert.match(root.querySelector('.term-answer').textContent, /接地线→接地极/);
  assert.match(root.querySelector('.term-explain').textContent, /接地/);
  assert.match(root.querySelector('.term-followup').textContent, /防雷接地已交底.*30 天/);
  assert.equal(root.querySelectorAll('.term-task-tool').length, 0, '通电后不能再改');
  assert.equal(state.terms.correct, 1);
  assert.equal(state.termConsequences.jingzhe.correct, true);
  assert.equal(seen.at(-1).submitted, true);
  assert.deepEqual(seen.at(-1).faults, []);
  assert.equal(card.visible, true, '讲解期间仍然暂停');
  root.querySelector('.term-next').click();
  assert.equal(card.visible, false);
  assert.equal(closed, 1);
});

test('惊蛰动手题：接错位置为逆时并说明看到的现象；没接完时不结算，可以拆掉重接', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.day = 6;
  enqueue(state, 'J_jingzhe');
  const seen = [];
  const card = createTermCard(root, (id, key) => applyChoice(state, id, key), {
    onTask: (id, wiring) => applyTask(state, id, wiring),
    onWiring: (wiring, picked, submitted, judged) => seen.push({ wiring, submitted, faults: judged?.faults?.map((f) => f.tool) || null }),
  });
  card.show(getActiveEvent(state));
  // 接地线接在箱体外壳上，漏电保护器接在用电设备上，绝缘垫接在接地极上
  wire(root, [['接地线', '箱体外壳'], ['漏电保护器', '用电设备'], ['绝缘垫', '接地极']]);
  root.querySelector('.term-next').click();
  assert.equal(root.querySelector('.term-verdict').textContent, '逆时');
  assert.match(root.querySelector('.term-task-summary').textContent, /雷电流顺着箱体走/);
  assert.match(root.querySelector('.term-task-summary').textContent, /箱体外壳带电时没人管/);
  assert.equal(state.terms.log.jingzhe.ok, false);
  assert.equal(state.termConsequences.jingzhe.correct, false);
  assert.deepEqual(seen.at(-1).faults, ['ground', 'rcd', 'mat']);

  // 另一个局：接了两根就点通电，规则层不结算，事件仍然待答；拆掉最后一根后重接
  const second = createState(1);
  second.day = 6;
  enqueue(second, 'J_jingzhe');
  const card2 = createTermCard(root, (id, key) => applyChoice(second, id, key), { onTask: (id, wiring) => applyTask(second, id, wiring) });
  card2.show(getActiveEvent(second));
  wire(root, RIGHT_WIRING.slice(0, 2));
  root.querySelector('.term-next').click();
  assert.match(root.querySelector('.term-task-status').textContent, /还有 1 个端子空着/);
  assert.equal(second.events.active, 'J_jingzhe');
  assert.equal(termSummary(second).answered, 0, '没接完时不算作答');
  root.querySelectorAll('.term-task-undo')[0].click();
  assert.match(root.querySelector('.term-task-status').textContent, /还有 2 个端子空着/);
  wire(root, RIGHT_WIRING.slice(1));
  assert.match(root.querySelector('.term-task-status').textContent, /可以通电/);
  root.querySelector('.term-next').click();
  assert.equal(root.querySelector('.term-verdict').textContent, '顺时');
});

// 配位题（清明、小暑、立秋、立冬、大雪）：就在卡片上做，用"东西 / 位置 / 提交"的说法
function match(root, pairs) {
  const tools = root.querySelectorAll('.term-task-tool');
  const terminals = root.querySelectorAll('.term-task-terminal');
  for (const [tool, terminal] of pairs) {
    tools.find((button) => button.querySelector('strong').textContent === tool).click();
    terminals.find((button) => button.querySelector('strong').textContent === terminal).click();
  }
}

test('配位题：卡片留在画面中间（不收起侧栏），用"东西 / 位置 / 提交"的说法，没有稍后选择', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.day = 36;
  enqueue(state, 'J_qingming');
  let closed = 0;
  const card = createTermCard(root, (id, key) => applyChoice(state, id, key), { onClose: () => { closed++; }, onTask: (id, wiring) => applyTask(state, id, wiring) });
  const shown = getActiveEvent(state);
  card.show(shown);
  assert.equal(card.visible, true);
  assert.equal(root.querySelector('.term-name').textContent, '清明', '侧栏还在：节气名可见');
  assert.equal(root.querySelector('#term-mask').classList.contains('task-open'), false, '不收起侧栏：只有接线题才退到一侧');
  assert.equal(root.querySelector('#term-card').classList.contains('on-card'), true);
  assert.equal(root.querySelector('.term-task-label').textContent, '要安排的东西');
  assert.equal(root.querySelectorAll('.term-task-label')[1].textContent, '位置');
  assert.equal(root.querySelector('.term-next').textContent, '提交');
  assert.equal(root.querySelectorAll('.term-task-undo')[0].textContent, '撤回最后一处');
  assert.equal(root.querySelector('.term-defer'), null, '动手题没有稍后选择');
  assert.equal(root.querySelectorAll('.term-option').length, 0, '不再出选项');
  // 卡面数据里没有答案
  assert.deepEqual(Object.keys(shown.card.task).sort(), ['goal', 'kind', 'terminals', 'tools']);
  assert.equal(shown.card.task.kind, 'match');
  // 没配完不能提交
  const submit = root.querySelector('.term-next');
  assert.equal(submit.disabled, true);
  match(root, [['截水沟', '坑顶'], ['集水井', '坑底']]);
  assert.match(root.querySelector('.term-task-status').textContent, /还有 1 个位置空着/);
  submit.click();
  assert.equal(state.events.active, 'J_qingming', '没配完不结算');
  assert.match(root.querySelector('.term-task-status').textContent, /还有位置空着，先配完再提交/);
  // 配完提交：顺时
  match(root, [['挖出的土', '远离坑边']]);
  assert.match(root.querySelector('.term-task-status').textContent, /三处都配好了，可以提交/);
  submit.click();
  assert.equal(root.querySelector('.term-verdict').textContent, '顺时');
  assert.match(root.querySelector('.term-picked').textContent, /截水沟→坑顶.*集水井→坑底.*挖出的土→远离坑边/);
  assert.match(root.querySelector('.term-task-summary').textContent, /三处都配对了/);
  assert.match(root.querySelector('.term-explain').textContent, /滑塌|排水/);
  assert.equal(state.terms.correct, 1);
  assert.equal(state.termTasks.qingming.correct, true);
  root.querySelector('.term-next').click();
  assert.equal(card.visible, false);
  assert.equal(closed, 1);
});

test('配位题：配错位置为逆时，说明错在哪里', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.day = 36;
  enqueue(state, 'J_qingming');
  const card = createTermCard(root, (id, key) => applyChoice(state, id, key), { onTask: (id, wiring) => applyTask(state, id, wiring) });
  card.show(getActiveEvent(state));
  // 截水沟挖在坑底、集水井留在远处、挖出的土堆在坑顶：三样东西各占一个位置，且都放错了
  match(root, [['截水沟', '坑底'], ['集水井', '远离坑边'], ['挖出的土', '坑顶']]);
  root.querySelector('.term-next').click();
  assert.equal(root.querySelector('.term-verdict').textContent, '逆时');
  assert.match(root.querySelector('.term-task-summary').textContent, /雨水早就顺着坑壁流进来了/);
  assert.match(root.querySelector('.term-task-summary').textContent, /坑里的水得等它自己流过去/);
  assert.match(root.querySelector('.term-task-summary').textContent, /坑壁被压得更容易滑塌/);
  assert.match(root.querySelector('.term-task-summary').textContent, /土吸饱了水又重又软，坑壁被压得更容易滑塌/);
  assert.equal(state.termTasks.qingming.correct, false);
  assert.equal(state.terms.log.qingming.ok, false);
});

test('配位题：后放的顶掉先放的，并说明换了什么', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.day = 36;
  enqueue(state, 'J_qingming');
  const card = createTermCard(root, (id, key) => applyChoice(state, id, key), { onTask: (id, wiring) => applyTask(state, id, wiring) });
  card.show(getActiveEvent(state));
  match(root, [['截水沟', '坑顶']]);
  match(root, [['集水井', '坑顶']]);
  assert.match(root.querySelector('.term-task-notice').textContent, /坑顶上原来放的是截水沟，已换成集水井/);
});

test('惊蛰动手题：三维配电箱上的点选与面板按钮等效', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.day = 6;
  enqueue(state, 'J_jingzhe');
  const card = createTermCard(root, (id, key) => applyChoice(state, id, key), { onTask: (id, wiring) => applyTask(state, id, wiring) });
  assert.equal(card.pickInScene({ kind: 'tool', id: 'ground' }), false, '没有打开的题时不响应');
  card.show(getActiveEvent(state));
  assert.equal(card.taskActive, true);
  assert.equal(card.pickInScene({ kind: 'terminal', id: 'earth' }), false, '手里没拿器材时点端子无效');
  assert.equal(card.pickInScene({ kind: 'tool', id: 'ground' }), true);
  assert.equal(card.pickInScene({ kind: 'terminal', id: 'earth' }), true);
  assert.equal(card.pickInScene(null), false);
  assert.match(root.querySelector('.term-task-tool').textContent, /已接到 接地极/);
});

test('滑块题：读数随滑块变化，按读数落入的区间结算', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.day = 98;
  enqueue(state, 'J_mangzhong');
  const card = createTermCard(root, (id, key) => applyChoice(state, id, key));
  card.show(getActiveEvent(state));
  const slider = root.querySelector('.term-slider');
  assert.equal(root.querySelector('.term-readout').textContent, '1 台泵 × 30 = 每小时排水 30 立方米');
  slider.value = '2';
  slider.dispatchEvent({ type: 'input' });
  assert.equal(root.querySelector('.term-readout').textContent, '2 台泵 × 30 = 每小时排水 60 立方米');
  root.querySelector('.term-next').click();
  assert.equal(root.querySelector('.term-verdict').textContent, '逆时');
  assert.match(root.querySelector('.term-answer').textContent, /4–5 台/);
  assert.equal(state.terms.log.mangzhong.ok, false);
});

test('节气册：未答的卡只显示出现日期，答过的能回看讲解；寻迹手记随进度解锁', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.day = 40;
  const almanac = createAlmanac(root, state);
  almanac.open();
  assert.equal(root.querySelectorAll('.almanac-cell').length, 24);
  assert.match(root.querySelector('.almanac-detail').textContent, /这张节气卡将在/);
  assert.doesNotMatch(root.querySelector('.almanac-detail').textContent, /压在舱底|接地能把/);
  assert.match(root.querySelector('.almanac-trail').textContent, /挖出古井之后/);
  almanac.close();
  state.terms = { answered: 1, correct: 1, streak: 1, best: 1, log: { jingzhe: { day: 6, ok: true } } };
  state.flags.well = 'protected';
  state.trail = { found: ['X1'], tries: 1 };
  almanac.open();
  root.querySelectorAll('.almanac-cell').find((cell) => cell.textContent.includes('惊蛰')).click();
  assert.match(root.querySelector('.almanac-detail').textContent, /接地能把雷电流/);
  assert.equal(root.querySelector('.almanac-score').textContent, '顺时 1 / 已答 1 · 最长连对 1');
  const clues = root.querySelector('.almanac-clues').querySelectorAll('li');
  assert.equal(clues.length, 5);
  assert.match(clues[0].textContent, /压舱石/);
  assert.equal(clues[1].textContent, '？？？');
  almanac.toggle();
  assert.equal(almanac.visible, false);
});

test('现场回响卡显示实际工程包和补救按钮，点击后才交给主循环继续', (t) => {
  const { root } = installDom(t);
  const seen = [];
  const card = createConsequenceCard(root, {
    onContinue: (output) => seen.push(['continue', output.term]),
    onRemedy: (output, remedy) => seen.push(['remedy', output.term, remedy.key]),
  });
  card.show({ term: 'mangzhong', termName: '芒种', outcome: 'risk', title: '暴雨进基坑', speaker: 'li', text: '雨要来了。', detail: '泵不够。', pkgName: '教学主楼' }, { key: 'pump', label: '立即抽排加固' });
  assert.equal(card.visible, true);
  assert.match(root.querySelector('.consequence-scene').textContent, /教学主楼/);
  assert.match(root.querySelector('.consequence-kicker').textContent, /芒种 · 工地回响/);
  root.querySelector('.consequence-remedy').click();
  assert.equal(card.visible, false);
  card.show({ term: 'mangzhong', termName: '芒种', outcome: 'ok', title: '雨里的抽水泵', speaker: 'li', text: '泵开起来了。', pkgName: '教学主楼' });
  root.querySelector('.consequence-next').click();
  assert.deepEqual(seen, [['remedy', 'mangzhong', 'pump'], ['continue', 'mangzhong']]);
});

test('节气册把后续风险与实际补救分开记录', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.day = 101;
  state.terms = { answered: 1, correct: 0, streak: 0, best: 0, log: { mangzhong: { day: 98, ok: false } } };
  recordTermAnswer(state, 'mangzhong', false);
  state.termConsequences.mangzhong.rescue = 'pump';
  const almanac = createAlmanac(root, state);
  almanac.open();
  root.querySelectorAll('.almanac-cell').find((cell) => cell.textContent.includes('芒种')).click();
  const text = root.querySelector('.almanac-detail').textContent;
  assert.match(text, /泵没配够/);
  assert.match(text, /补救：基坑抽排/);
  assert.match(root.querySelector('.almanac-verdict').textContent, /逆时/);
});

test('关键决策弹窗独立标注李工建议，开关不结算，失败不关卡', (t) => {
  const { root } = installDom(t);
  const picked = [];
  const modal = createModal(root, (...args) => {
    picked.push(args);
    return { ok: picked.length > 1 };
  });
  modal.show({ id: 'E08', title: '春节', text: '工棚开始登记返乡。',
    options: [{ key: 'A', label: '全员返乡' }, { key: 'B', label: '轮流返乡' }],
    decision: { advice: '轮流返乡，施工不断线。', recommendedKey: 'B' } });
  assert.match(root.querySelector('.manager-briefing').textContent, /待经理拍板/);
  assert.match(root.querySelector('#manager-advice').textContent, /李工建议/);
  const options = root.querySelectorAll('.modal-option');
  assert.equal(options[0].querySelector('.manager-recommendation').hidden, true);
  assert.equal(options[1].querySelector('.manager-recommendation').hidden, false);
  assert.deepEqual(picked, []);
  modal.updateDecision({ advice: '', recommendedKey: null });
  assert.equal(root.querySelector('#manager-advice').hidden, true);
  assert.equal(options[1].querySelector('.manager-recommendation').hidden, true);
  options[0].dispatchEvent({ type: 'click' });
  assert.equal(modal.visible, true);
  options[0].dispatchEvent({ type: 'click' });
  assert.equal(modal.visible, false);
  assert.deepEqual(picked, [['E08', 'A', ''], ['E08', 'A', '']]);
});

test('首页推荐卡直接打开惊蛰试玩，不冒用正式开工操作', (t) => {
  const { root } = installDom(t);
  const picked = [];
  const button = createFeaturedChapter((id) => picked.push(id));
  root.appendChild(button);
  assert.match(button.getAttribute('aria-label'), /推荐试玩.*不影响正式存档.*惊蛰/);
  button.dispatchEvent({ type: 'click' });
  assert.deepEqual(picked, ['term-echo']);
});

test('惊蛰指导版先说明要做的决定，接完线后明确前往雨中现场', (t) => {
  const { document, root } = installDom(t);
  const state = createState(7);
  state.day = 6;
  enqueue(state, 'J_jingzhe');
  const card = createTermCard(root, (event, key) => applyChoice(state, event, key), { onTask: (id, wiring) => applyTask(state, id, wiring) });
  card.show({ ...getActiveEvent(state), echoGuided: true });
  assert.equal(document.activeElement, root.querySelector('.echo-choice'));
  assert.match(root.querySelector('.echo-briefing').textContent, /大雨要来了/);
  assert.match(root.querySelector('.term-task-brief').textContent, /雷雨天也能安全送电/);
  wire(root, RIGHT_WIRING);
  root.querySelector('.term-next').dispatchEvent({ type: 'click' });
  assert.equal(root.querySelector('.term-next').textContent, ECHO_TEXT.visit);
  assert.equal(root.querySelector('.term-result').querySelector('.term-effect'), null);
  assert.equal(state.terms.correct, 1);
});

test('雨中回响对照真实的先前选择，键盘首焦落在可执行的补救上', (t) => {
  const { document, root } = installDom(t);
  const picked = [];
  const card = createConsequenceCard(root, { onContinue: (o) => picked.push(['continue', o.term]), onRemedy: (o, item) => picked.push([o.term, item.key]) });
  const presentation = { title: '临电已停用', step: ECHO_TEXT.phases.site, scene: ECHO_TEXT.scene,
    choiceHeading: ECHO_TEXT.before, choice: '之前选了方案 A', now: ECHO_TEXT.today, text: '真实风险说明',
    remedyLabel: ECHO_TEXT.repair, nextLabel: ECHO_TEXT.skipRepair };
  card.show({ term: 'jingzhe', outcome: 'risk', speaker: 'zhou' }, { key: 'safety', label: '原补救' }, presentation);
  assert.match(root.querySelector('.echo-prior-choice').textContent, /之前选了方案 A/);
  assert.equal(document.activeElement, root.querySelector('.consequence-remedy'));
  root.querySelector('.consequence-remedy').dispatchEvent({ type: 'click' });
  assert.deepEqual(picked, [['jingzhe', 'safety']]);
});

test('试玩纪念册只列实际的雨前动作、补救与结果，不伪造未结算事实', (t) => {
  const { root } = installDom(t);
  const hud = root.ownerDocument.createElement('div');
  root.appendChild(hud);
  showEchoTrial(root, { choice: { day: 6, label: '选择 A', rescueDay: 7 }, fact: { day: 7, text: '记录里的结果' },
    memory: { day: 7, text: '小周的真记忆' } }, { replay() {}, home() {} });
  assert.equal(hud.inert, true);
  assert.equal(root.querySelector('.echo-memory').textContent, '小周的真记忆');
  root.querySelector('.echo-button').dispatchEvent({ type: 'click' });
  const rows = root.querySelectorAll('.echo-ledger-row');
  assert.equal(rows.length, 3);
  assert.match(rows[0].textContent, /雨前.*第 6 天.*选择 A/);
  assert.match(rows[1].textContent, /雨中.*第 7 天.*补做/);
  assert.match(rows[2].textContent, /结果.*第 7 天.*记录里的结果/);
  const pending = root.ownerDocument.createElement('div');
  showEchoTrial(pending, { choice: { day: 6, label: '选择 B', rescueDay: null } }, { replay() {}, home() {} });
  pending.querySelector('.echo-button').dispatchEvent({ type: 'click' });
  assert.equal(pending.querySelectorAll('.echo-ledger-row').length, 2);
  assert.match(pending.textContent, /尚未结算/);
});

test('现场目标可展开定位真实工区，不截走其他事件界面', (t) => {
  const { root } = installDom(t);
  const state = createState(7);
  const located = [];
  const goals = createSiteObjectives(root, state, { focus: (id) => located.push(id) });
  const board = root.querySelector('#site-objectives');
  assert.match(board.querySelector('.site-goal-short').textContent, /场平 0%/);
  state.packages.P01.doneDay = 25;
  state.packages.P02.startDay = 26;
  state.events.lastChoices.E02 = 'A';
  goals.update();
  assert.match(board.querySelector('.site-goal-short').textContent, /教学主楼开工/);
  board.open = true;
  board.querySelector('button').dispatchEvent({ type: 'click' });
  assert.deepEqual(located, ['P02']);
  assert.equal(board.open, false);
  goals.update(true);
  assert.equal(board.hidden, true);
});

test('第一次防台的取舍写在原事件选项内，不改变回调的事件键', (t) => {
  const { root } = installDom(t);
  const state = createState(7);
  state.day = 147;
  enqueue(state, 'E04');
  const chosen = [];
  const modal = createModal(root, (id, key) => { chosen.push([id, key]); return { ok: true }; });
  modal.show({ ...getActiveEvent(state), siteObjective: SITE_OBJECTIVE_BRIEFS.E04 });
  assert.match(root.querySelector('.modal-site-brief').textContent, /结果会单独记录/);
  const buttons = root.querySelectorAll('.modal-option');
  assert.equal(buttons.length, 3);
  // 选项顺序由规则层轮换：按界面上的位置找到"只降塔吊"（键 B）
  const at = buttons.findIndex((button) => button.querySelector('.site-option-detail').textContent.includes('仍可能有直接损失'));
  assert.ok(at >= 0, '界面上应有"仍可能有直接损失"的选项说明');
  assert.equal(buttons[at].querySelector('.hint'), null);
  buttons[at].dispatchEvent({ type: 'click' });
  assert.deepEqual(chosen, [['E04', 'B']]);
});

test('快速成果同时保留真实开工/竣工图与可读作品声明，普通结果不重复声明', (t) => {
  const { root } = installDom(t);
  const content = { days: 876, comparison: { before: 'data:image/jpeg;base64,a', after: 'data:image/jpeg;base64,b' },
    projectMoments: ['第 150 天 · 风后清点完成'], credits: '完整片尾文字' };
  let exits = 0;
  const skip = createCompletionExit(root, () => { exits++; });
  assert.equal(skip.textContent, '直接看本局成果');
  skip.dispatchEvent({ type: 'click' });
  skip.dispatchEvent({ type: 'click' });
  assert.equal(exits, 1);
  const summary = createProjectResults(content, { quick: true, onBook: () => {} });
  assert.deepEqual(summary.querySelectorAll('img').map((image) => image.src), [content.comparison.before, content.comparison.after]);
  assert.match(summary.querySelectorAll('figcaption')[1].textContent, /第 876 天/);
  assert.match(summary.querySelector('.project-moments').textContent, /风后清点完成/);
  assert.match(summary.querySelector('.project-declaration').textContent, /人物、口述与名录均为虚构/);
  assert.equal(summary.querySelector('pre').textContent, '完整片尾文字');
  assert.equal(createProjectResults(content).querySelector('.project-declaration'), null);
  const noCapture = createProjectResults({ ...content, comparison: null }, { quick: true });
  assert.equal(noCapture.querySelectorAll('img').length, 0);
  assert.notEqual(noCapture.querySelector('.project-declaration'), null);
});

test('竣工演出去掉"直接看本局成果"按钮后，正常流程的评分页仍显示竣工对照和本局纪事', (t) => {
  const { root } = installDom(t);
  const content = { days: 876, comparison: { before: 'data:image/jpeg;base64,a', after: 'data:image/jpeg;base64,b' },
    projectMoments: ['第 150 天 · 风后清点完成'], credits: '完整片尾文字', grade: 'A', title: '如期而至',
    score: { total: 817, duration: 290, quality: 200, safety: 180, cost: 100, heart: 47 }, achievements: [], result: { id: 'A' } };
  // 正常流程（不走捷径）：评分页要有竣工对照和纪事。
  // 测试用的假 DOM 只支持单层选择器，所以先取到成果区再在里面查。
  const { page } = showScore(content, createState(1), { showResults: true });
  const results = page.querySelector('.project-results');
  assert.ok(results, '评分页显示竣工成果');
  assert.deepEqual(results.querySelectorAll('img').map((image) => image.src), [content.comparison.before, content.comparison.after]);
  assert.match(results.querySelector('.project-moments').textContent, /风后清点完成/);
  // 正常流程不再重复显示作品声明和完整片尾（那两项在结局页和片尾已经展示过）
  assert.equal(results.querySelector('.project-declaration'), null);
  // 没有竣工成果的局（比如对照图没截到）不显示这一块
  const plain = showScore({ ...content, comparison: null, projectMoments: [] }, createState(1), { showResults: true });
  assert.equal(plain.page.querySelector('.project-results'), null);
});

test('寻迹作答后仍保留现场类别，观察关闭才还原面板', (t) => {
  const { root } = installDom(t);
  const state = createState(8);
  state.flags.well = 'protected';
  state.day = 120;
  enqueue(state, 'X1');
  const quiz = createTermCard(root, (id, key) => applyChoice(state, id, key));
  quiz.show(getActiveEvent(state));
  root.querySelector('.term-option').dispatchEvent({ type: 'click' });
  assert.equal(state.events.active, null);
  assert.equal(quiz.kind, 'trail');
  root.querySelector('.term-next').dispatchEvent({ type: 'click' });
  assert.equal(quiz.kind, null);

  let returned = 0;
  const observe = createTrailSceneCard(root, { onClose: () => { returned++; } });
  observe.observe({ title: '水系边', hint: '查看槽口', observed: false }, () => {});
  assert.equal(returned, 0);
  root.querySelector('#trail-scene-mask').querySelector('button').dispatchEvent({ type: 'click' });
  assert.equal(returned, 1);
  assert.equal(observe.visible, false);
});

test('校园志列出 16 个工程包：校名、校训、总图编号；落成字幕要盖好才写上去', (t) => {
  const { root } = installDom(t);
  const toolbar = root.ownerDocument.createElement('div');
  const host = root.ownerDocument.createElement('div');
  root.append(toolbar, host);
  let opened = 0, closed = 0, cine = 0;
  const book = createCampusBook({
    toolbar, host,
    getCampus: () => ({ P05: { done: true, doneDay: 88 } }),
    getStones: () => [{ text: '楼记得' }],
    onCine: () => { cine++; }, onOpen: () => { opened++; }, onClose: () => { closed++; },
  });
  assert.equal(toolbar.querySelectorAll('button').length, 2);
  assert.equal(book.bookButton.textContent, '校园志');
  book.bookButton.click();
  assert.equal(opened, 1);
  const box = host.querySelector('#campus-book');
  assert.ok(box, '校园志打开');
  const items = box.querySelectorAll('.campus-book-item');
  assert.equal(items.length, 16);
  const done = items.find((item) => item.dataset.pkg === 'P05');
  const pending = items.find((item) => item.dataset.pkg === 'P02');
  assert.equal(done.classList.contains('done'), true);
  assert.match(done.textContent, /第 88 天落成/);
  assert.match(done.textContent, /A-1 主入口/);
  assert.match(done.textContent, /城门上的校名/);
  assert.equal(pending.classList.contains('done'), false);
  assert.match(pending.textContent, /未开工/);
  assert.match(pending.textContent, /城堡式的教学楼群/);
  assert.doesNotMatch(pending.textContent, /城堡式建筑群/, '没盖好的楼不提前写落成字幕');
  assert.equal(box.querySelector('.campus-book-school-name').textContent, SCHOOL.name);
  assert.equal(box.querySelector('.campus-book-motto').textContent, SCHOOL.motto);
  assert.match(box.textContent, /已落成 1 \/ 16/);
  assert.match(box.textContent, /楼记得/);
  book.toggle();
  assert.equal(host.querySelector('#campus-book'), null);
  assert.equal(closed, 1);
  book.cineButton.click();
  assert.equal(cine, 1);
});

test('影片文字：章节卡亮着时只留它自己（字幕、标语让开，外部也收到通知）；收起或清空后恢复', (t) => {
  const { root } = installDom(t);
  const cards = [];
  const overlay = createCineOverlay(root, { onCard: (on) => cards.push(on) });
  const layer = root.querySelector('#cine-overlay');
  const only = () => layer.classList.contains('card-only');
  assert.equal(only(), false);

  overlay.showChapter(CHAPTERS[1], 60);
  assert.equal(only(), true, '章节卡亮着：这一层只留章节卡');
  assert.deepEqual(cards, [true], '外部也收到通知（顶栏标签让开）');
  // 章节卡亮着时新来的字幕照常记下内容，只是被样式藏住
  overlay.showCaption({ zh: '正门 · 城门上的校名' });
  assert.equal(layer.querySelector('.cine-caption').classList.contains('show'), true);
  assert.equal(only(), true, '字幕亮着但章节卡还在：仍然只留章节卡');

  overlay.hideChapter();
  assert.equal(only(), false, '章节卡提前收起：字幕恢复显示');
  assert.deepEqual(cards, [true, false]);

  overlay.showChapter(CHAPTERS[2], 60);
  assert.equal(only(), true);
  overlay.clear();
  assert.equal(only(), false, '清空后恢复');
  assert.deepEqual(cards, [true, false, true, false]);
});

test('影片文字：章节卡和插曲卡、字幕、竖排标语分两列；收起后还能再显示', (t) => {
  const { root } = installDom(t);
  const overlay = createCineOverlay(root);
  const layer = root.querySelector('#cine-overlay');
  const chapter = layer.querySelector('.cine-chapter');
  const caption = layer.querySelector('.cine-caption');
  const slogan = layer.querySelector('.cine-slogan');
  assert.equal(chapter.classList.contains('show'), false);

  overlay.showChapter(CHAPTERS[2]);
  assert.equal(chapter.classList.contains('show'), true);
  assert.equal(chapter.querySelector('.no').textContent, 'CHAPTER 03');
  assert.equal(chapter.querySelector('.zh').textContent, '主体结构');
  overlay.showChapter(INTERLUDE_LIST.truss);
  assert.equal(chapter.querySelector('.no').textContent, 'INTERLUDE');
  assert.equal(chapter.querySelector('.zh').textContent, '钢网架吊装');
  overlay.hideChapter();
  assert.equal(chapter.classList.contains('show'), false, '章节卡可以提前收起');

  overlay.showCaption({ zh: '正门 · 城门上的校名', en: 'THE MAIN GATE' });
  assert.equal(caption.classList.contains('show'), true);
  assert.equal(caption.querySelector('.zh').textContent, '正门 · 城门上的校名');
  assert.equal(caption.querySelector('.en').textContent, 'THE MAIN GATE');
  overlay.showSlogan(SCHOOL.motto);
  assert.equal(slogan.classList.contains('show'), true);
  assert.deepEqual(slogan.querySelectorAll('span').map((node) => node.textContent), ['厚德笃行', '励学强技']);

  overlay.setHud({ chapter: CHAPTERS[0], day: 7, date: '2023.03.07', progress: 0.007 });
  assert.equal(layer.querySelector('.cine-hud-l').querySelector('.no').textContent, '01');
  assert.equal(layer.querySelector('.cine-hud-r').querySelector('b').textContent, '007');

  overlay.clear();
  for (const node of [chapter, caption, slogan]) assert.equal(node.classList.contains('show'), false);
  // 收起之后，同一条字幕还能再显示出来
  overlay.showCaption({ zh: '正门 · 城门上的校名', en: 'THE MAIN GATE' });
  assert.equal(caption.classList.contains('show'), true);
  overlay.clear();

  overlay.setQuiet(true);
  assert.equal(layer.classList.contains('quiet'), true);
  overlay.setActive(true);
  assert.equal(layer.classList.contains('active'), true);
});

test('台风抢险面板：限时内做完只显示"继续"；超时没做完才显示"再试一次"', (t) => {
  const { root } = installDom(t);
  const targets = [{ id: 'crane0', kind: 'crane' }, { id: 'camp0', kind: 'camp' }, { id: 'muster0', kind: 'muster' }];
  const make = (name) => {
    const host = root.ownerDocument.createElement('div');
    host.id = name;
    root.appendChild(host);
    const session = startTyphoonPrep(targets);
    const run = startAttempts();
    const seen = { finished: 0, retried: 0 };
    const panel = createTyphoonPrepPanel(host, { onFinish: () => { seen.finished++; }, onRetry: () => { seen.retried++; }, attempts: () => attemptStatus(run) });
    panel.start(session, 60);
    return { session, run, seen, panel, host };
  };
  const retryOf = (host) => host.querySelector('.typhoon-prep-retry');
  // "再试一次"和"继续"共用 typhoon-prep-next 这个类名，取不带 retry 的那个才是"继续"
  const nextOf = (host) => host.querySelectorAll('.typhoon-prep-next').find((node) => !node.classList.contains('typhoon-prep-retry'));

  // 三样都点完：游戏完成，没有"再试一次"
  const done = make('done');
  assert.equal(retryOf(done.host).hidden, true, '进行中不显示');
  assert.equal(done.host.querySelector('.hands-on-attempt').textContent, '第 1 / 2 次');
  for (const target of targets) handleTarget(done.session, target.id);
  finishAttempt(done.run, prepLevel(done.session), prepCompleted(done.session));
  done.panel.finish();
  assert.equal(done.panel.finished, true);
  assert.match(done.host.querySelector('.typhoon-prep-result').textContent, /全部收拾妥当/);
  assert.equal(retryOf(done.host).hidden, true, '做完了：没有"再试一次"');
  assert.equal(nextOf(done.host).textContent, '继续');
  retryOf(done.host).dispatchEvent({ type: 'click' });
  assert.equal(done.seen.retried, 0, '点不到"再试一次"');

  // 限时到了还漏着一样：没完成，有"再试一次"
  const late = make('late');
  handleTarget(late.session, 'crane0');
  finishAttempt(late.run, prepLevel(late.session), false);
  late.panel.finish();
  assert.equal(retryOf(late.host).hidden, false, '没做完：有"再试一次"');
  assert.equal(retryOf(late.host).textContent, '再试一次（还剩 1 次）');
  assert.equal(nextOf(late.host).textContent, '就这样结算');
  retryOf(late.host).dispatchEvent({ type: 'click' });
  assert.equal(late.seen.retried, 1);
  nextOf(late.host).dispatchEvent({ type: 'click' });
  assert.equal(late.seen.finished, 1);
  assert.equal(late.panel.visible, false, '点"继续"后面板收起');
});

test('键盘类动手玩法的面板：做完了只显示"继续"（有溢出也是）；没做完才显示"再试一次"', (t) => {
  const { root } = installDom(t);
  const make = (name) => {
    const host = root.ownerDocument.createElement('div');
    host.id = name;
    root.appendChild(host);
    const run = startAttempts();
    const session = { result: null };
    const seen = { retried: 0 };
    const panel = createHandsOnPanel(host, {
      id: name, text: POUR_TEXT, onFinish() {}, onRetry: () => { seen.retried++; }, attempts: () => attemptStatus(run),
    });
    panel.start(session, () => ({ left: 30, step: 'pourHere', stats: '', gauge: [] }));
    return { run, session, seen, panel, host };
  };
  const retryOf = (host) => host.querySelector('.hands-on-retry');
  const nextOf = (host) => host.querySelector('.hands-on-next');

  const done = make('pour-done');
  assert.equal(retryOf(done.host).hidden, true, '进行中不显示');
  done.session.result = 'B';   // 每一格都浇够了，但有溢出
  finishAttempt(done.run, 'B', true);
  done.panel.finish();
  assert.match(done.host.querySelector('.hands-on-result').textContent, /有几格不合格/);
  assert.equal(retryOf(done.host).hidden, true, '做完了：没有"再试一次"');
  assert.equal(nextOf(done.host).textContent, POUR_TEXT.next);

  const late = make('pour-late');
  late.session.result = 'C';
  finishAttempt(late.run, 'C', false);
  late.panel.finish();
  assert.equal(retryOf(late.host).hidden, false, '没做完：有"再试一次"');
  assert.equal(nextOf(late.host).textContent, '就这样结算');
  assert.equal(late.host.querySelector('.hands-on-actions').classList.contains('retrying'), true);
  retryOf(late.host).dispatchEvent({ type: 'click' });
  assert.equal(late.seen.retried, 1);
});

test('安全巡检面板：隐患全找到只显示"继续"；限时到了没找全才显示"再试一次"', (t) => {
  const { root } = installDom(t);
  const targets = Array.from({ length: 6 }, (_, i) => ({ id: `hazard${i}`, kind: 'edge' }));
  const make = (name) => {
    const host = root.ownerDocument.createElement('div');
    host.id = name;
    root.appendChild(host);
    const session = startInspection(targets);
    const run = startAttempts();
    const seen = { finished: 0, retried: 0 };
    const panel = createInspectionPanel(host, { onFinish: () => { seen.finished++; }, onRetry: () => { seen.retried++; }, attempts: () => attemptStatus(run) });
    panel.start(session, 90);
    return { session, run, seen, panel, host };
  };
  const retryOf = (host) => host.querySelector('.inspection-retry');
  // "再试一次"和"继续"共用 inspection-next 这个类名，取不带 retry 的那个才是"继续"
  const nextOf = (host) => host.querySelectorAll('.inspection-next').find((node) => !node.classList.contains('inspection-retry'));

  const done = make('inspection-done');
  assert.equal(retryOf(done.host).hidden, true, '进行中不显示');
  for (const target of targets) findHazard(done.session, target.id);
  finishAttempt(done.run, inspectionResult(done.session), inspectionCompleted(done.session));
  done.panel.finish();
  assert.equal(done.panel.finished, true);
  assert.equal(retryOf(done.host).hidden, true, '全找到了：没有"再试一次"');
  assert.equal(nextOf(done.host).textContent, '继续');

  const late = make('inspection-late');
  for (let i = 0; i < 5; i++) findHazard(late.session, `hazard${i}`);   // 找到 5 处：结算已经是最好的一档，但还有一处没找到
  finishAttempt(late.run, inspectionResult(late.session), false);
  late.panel.finish();
  assert.equal(retryOf(late.host).hidden, false, '限时到了还有没找到的：有"再试一次"');
  assert.equal(retryOf(late.host).textContent, '再试一次（还剩 1 次）');
  assert.equal(nextOf(late.host).textContent, '就这样结算');
  retryOf(late.host).dispatchEvent({ type: 'click' });
  assert.equal(late.seen.retried, 1);
});

test('通知同时最多 3 条：连弹 7 条只留最新的 3 条；同样文字不重复堆', (t) => {
  const { root } = installDom(t);
  const toast = createToast(root);
  const texts = () => root.querySelector('#toast-container').querySelectorAll('.toast').map((n) => n.textContent);
  for (let i = 1; i <= 7; i++) toast.show(`提示 ${i}`, 60000);
  assert.deepEqual(texts(), ['提示 5', '提示 6', '提示 7'], '画面上只剩最新的 3 条');
  // 同样的文字再弹一次：换掉旧的那条，不加一条
  toast.show('提示 7', 60000);
  assert.deepEqual(texts(), ['提示 5', '提示 6', '提示 7']);
  toast.show('提示 8', 60000);
  assert.deepEqual(texts(), ['提示 6', '提示 7', '提示 8']);
});
