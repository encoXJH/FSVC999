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
import { createAudio } from '../src/game/audio.js';
import { createModal } from '../src/game/ui/modal.js';
import { attachTitleFilm } from '../src/game/ui/title-film.js';
import { createChapterPicker } from '../src/game/ui/title-chapters.js';
import { DEMO_CHAPTERS } from '../src/game/demo.js';
import { createTermCard } from '../src/game/ui/term-card.js';
import { createAlmanac } from '../src/game/ui/almanac.js';
import { setSteward } from '../src/game/steward.js';
import { enqueue, getActiveEvent, applyChoice } from '../src/game/events.js';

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

test('使用预写正文时不显示来源标记，AI 润色后才显示', (t) => {
  const { root } = installDom(t);
  const modal = createModal(root, () => {});
  modal.show({ title: '高温', text: '午后很热。', options: [{ key: 'A', label: '暂时停工' }] });
  const badge = root.querySelector('#modal-dress-badge');
  assert.equal(badge.hidden, true);
  assert.equal(root.querySelector('#modal-text').textContent, '午后很热。');
  assert.equal(root.querySelector('.modal-option').textContent, '暂时停工');
  modal.updateText('午后的工地热得发烫。', true);
  assert.equal(badge.hidden, false);
  assert.equal(badge.textContent, 'AI 润色');
  modal.updateText('午后很热。', false);
  assert.equal(badge.hidden, true);
  assert.equal(root.querySelector('#modal-text').textContent, '午后很热。');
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

test('语音识别在指针外部松开、取消、丢失捕获和 onend 后完整复位', (t) => {
  const instances = [];
  class FakeRecognition {
    constructor() { this.starts = 0; this.stops = 0; instances.push(this); }
    start() { this.starts++; }
    stop() { this.stops++; }
  }
  const { root } = installDom(t, { webkitSpeechRecognition: FakeRecognition });
  const radio = createRadio(root, createState(1), () => {}, null);
  const mic = root.querySelector('#radio-mic');
  const rec = instances[0];
  const event = (type, pointerId) => ({ type, pointerId });

  mic.dispatchEvent(event('pointerdown', 7));
  assert.equal(rec.starts, 1);
  assert.equal(mic.hasPointerCapture(7), true);
  assert.equal(mic.getAttribute('aria-pressed'), 'true');
  // 指针捕获把按钮外发生的 pointerup 重定向到按钮。
  mic.dispatchEvent(event('pointerup', 7));
  assert.equal(rec.stops, 1);
  assert.equal(mic.classList.contains('recording'), false);
  assert.equal(mic.getAttribute('aria-pressed'), 'false');
  rec.onend();
  assert.equal(rec.stops, 1);

  mic.dispatchEvent(event('pointerdown', 8));
  mic.dispatchEvent(event('pointercancel', 8));
  assert.equal(rec.stops, 2);
  assert.equal(mic.classList.contains('recording'), false);

  mic.dispatchEvent(event('pointerdown', 9));
  rec.onend();
  assert.equal(rec.stops, 2);
  assert.equal(mic.hasPointerCapture(9), false);
  assert.equal(mic.getAttribute('aria-pressed'), 'false');

  mic.dispatchEvent(event('pointerdown', 10));
  mic.releasePointerCapture(10);
  assert.equal(rec.stops, 3);
  assert.equal(mic.classList.contains('recording'), false);

  mic.dispatchEvent(event('pointerdown', 11));
  rec.onerror();
  assert.equal(mic.classList.contains('recording'), false);
  assert.equal(mic.getAttribute('aria-pressed'), 'false');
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
  reminder.update({ id: 'crane-start', trade: 'crane', target: 10, missing: 3 });
  assert.equal(reminder.el.hidden, false);
  assert.match(reminder.el.textContent, /塔吊建议补到 10 台，还差 3 台/u);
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

test('总音量同步当前朗读，静音和关闭朗读立即取消', (t) => {
  const spoken = [];
  let cancels = 0;
  const speechSynthesis = {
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
  installDom(t, { speechSynthesis: { speak: (utter) => spoken.push(utter), cancel: () => { canceled++; } } });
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

test('六张章节卡只通过选择回调打开对应快照，关弹窗会回焦入口', (t) => {
  const { root } = installDom(t);
  document.body.appendChild(root);
  const picks = [];
  const trigger = createChapterPicker(root, DEMO_CHAPTERS, (id) => picks.push(id));
  root.appendChild(trigger);
  const dialog = root.querySelector('#title-chapters');
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; dialog.dispatchEvent({ type: 'close' }); };
  const cards = root.querySelectorAll('.title-chapter-card');
  assert.equal(cards.length, 6);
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

test('节气卡：选项不带答案，作答后在卡上显示顺时/逆时与讲解，点继续才关闭', (t) => {
  const { root } = installDom(t);
  const state = createState(1);
  state.day = 6;
  enqueue(state, 'J_jingzhe');
  let closed = 0;
  const card = createTermCard(root, (id, key) => applyChoice(state, id, key), { onClose: () => { closed++; } });
  card.show(getActiveEvent(state));
  assert.equal(card.visible, true);
  assert.equal(root.querySelector('.term-name').textContent, '惊蛰');
  assert.equal(root.querySelector('.term-no').textContent, '第 1 / 66 个节气');
  assert.equal(root.querySelector('.term-subject').textContent, '物理');
  const options = root.querySelectorAll('.term-option');
  assert.equal(options.length, 3);
  options.find((button) => button.textContent.includes('漏电保护')).click();
  assert.equal(root.querySelector('.term-verdict').textContent, '顺时');
  assert.match(root.querySelector('.term-explain').textContent, /接地/);
  assert.equal(root.querySelectorAll('.term-option').length, 0, '作答后不能再选');
  assert.equal(state.terms.correct, 1);
  assert.equal(card.visible, true, '讲解期间仍然暂停');
  root.querySelector('.term-next').click();
  assert.equal(card.visible, false);
  assert.equal(closed, 1);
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
