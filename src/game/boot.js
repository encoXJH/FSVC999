// src/game/boot.js — 模式路由：game / film / viewer
import * as THREE from 'three';
import { core, startViewer } from '../main.js';
import { createState, dateOf } from './state.js';
import { stepDay } from './sim.js';
import { targetVday, siteDay, envFromState, smoothVday } from './visual-bridge.js';
import { PACKAGES } from './data/packages.js';
import { SPEEDS } from './data/config.js';
import { BUILDINGS } from '../layout.js';
import { createPickBoxes, createPicker } from './picking.js';
import { createCameraRig } from './camera.js';
import { execute } from './commands.js';
import { createHud } from './ui/hud.js';
import { createPackagesPanel } from './ui/packages.js';
import { createMetricsPanel } from './ui/metrics.js';
import { createRadio } from './ui/radio.js';
import { createRoster } from './ui/roster.js';
import { createModal } from './ui/modal.js';
import { createToast } from './ui/toast.js';
import { radio as aiRadio } from './ai/radio.js';
import { advisor as aiAdvisor } from './ai/advisor.js';
import { checkStatus, isOnline, setAiMode } from './ai/llm.js';
import { dressEvent } from './ai/dress.js';
import { generateAiEvent } from './ai/director-gen.js';
import { getActiveEvent, applyChoice, check as checkEvents } from './events.js';
import { showTitle } from './ui/title.js';
import { playIntro } from './intro.js';
import { tutorialCheck } from './tutorial.js';
import { buildEnding } from './ending.js';
import { finalSettlement, earlyLateBonus } from './scoring.js';
import { showEnding } from './ui/ending.js';
import { showCredits } from './ui/credits.js';
import { showScore } from './ui/score.js';
import { generateChronicle, offlineStoneCandidates } from './ai/chronicle.js';
import { waitForChronicle } from './ui/chronicle.js';
import { createSettings } from './ui/settings.js';
import { readStones, readSave, writeSave, clearSave, loadSettings, saveSettings, deserializeState } from './save.js';
import { createAudio } from './audio.js';
import { ERROR_TEXT } from './data/text.js';
import { createDemo, DEMO_CHAPTERS } from './demo.js';
import { createDebugPanel } from './ui/debug.js';

// 注入游戏 CSS（原生 ESM 不支持 import css）
const cssLink = document.createElement('link');
cssLink.rel = 'stylesheet';
cssLink.href = '/src/game/ui/game.css';
document.head.appendChild(cssLink);

const q = new URLSearchParams(location.search);
const mode = q.get('mode') || 'game';
const demoMode = q.get('demo') === '1';
const seed = demoMode ? 20230301 : Number(q.get('seed') || 20230301);
const debug = q.get('debug') === '1';

let activeState = null;
let errorVisible = false;
window.__gameErrors = [];
function showGameError(error) {
  const message = error instanceof Error ? error.message : String(error || '未知错误');
  window.__gameErrors.push({ day: activeState?.day || 0, message });
  if (window.__gameErrors.length > 20) window.__gameErrors.shift();
  try { if (activeState?.phase === 'play') writeSave(activeState); } catch { /* 存档失败时仍保留恢复入口 */ }
  if (document.getElementById('error-mask')) { errorVisible = true; return; }
  errorVisible = true;
  const mask = document.createElement('div');
  mask.id = 'error-mask';
  const panel = document.createElement('div');
  panel.className = 'error-panel';
  const title = document.createElement('h2');
  title.textContent = ERROR_TEXT.title;
  const description = document.createElement('p');
  description.textContent = ERROR_TEXT.description;
  const button = document.createElement('button');
  button.textContent = ERROR_TEXT.button;
  button.addEventListener('click', () => { mask.remove(); errorVisible = false; });
  panel.append(title, description, button);
  mask.appendChild(panel);
  document.body.appendChild(mask);
}
window.addEventListener('error', (event) => showGameError(event.error || event.message));
window.addEventListener('unhandledrejection', (event) => showGameError(event.reason));

// 后创建的按钮也自动获得悬停提示；图标按钮可在自身代码里提供更准确的 title。
function addButtonTitles(root) {
  if (root.nodeType !== 1) return;
  const buttons = root.matches('button') ? [root] : [...root.querySelectorAll('button')];
  for (const button of buttons) {
    if (!button.title) button.title = button.getAttribute('aria-label') || button.textContent.trim() || '操作';
  }
}
addButtonTitles(document.body);
new MutationObserver((records) => {
  for (const record of records) for (const node of record.addedNodes) addButtonTitles(node);
}).observe(document.body, { childList: true, subtree: true });

function finishLoading() {
  const loading = document.getElementById('loading');
  if (!loading) return;
  document.getElementById('loadBar').style.width = '100%';
  document.getElementById('loadPct').textContent = '100%';
  document.getElementById('loadText').textContent = '主校园加载完成';
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 500);
}

// 影片实时播放循环
async function startFilm() {
  await core.init();
  finishLoading();

  const TL = window.TL;
  const startT = Number(q.get('t') || 0);
  let t = startT;
  let playing = true;
  let last = performance.now();

  document.getElementById('ui').style.display = '';

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { playing = !playing; e.preventDefault(); }
  });

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (playing && t < TL.DURATION) t += dt;
    if (t >= TL.DURATION) { t = TL.DURATION; playing = false; }
    window.renderAt(t, true, true, true);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// 竣工演出：先用 6 秒完成场地，再复用原片 100–127 秒镜头。
function playCompletion(core, state, rate = 1) {
  return new Promise((resolve) => {
    const filmUi = document.getElementById('ui');
    const big = document.querySelector('#big666 .n');
    const label = document.querySelector('#big666 .l');
    const n = state.milestones.M4.day || state.day;
    big.textContent = String(n);
    label.textContent = `它用了 ${n} 天`;
    filmUi.style.display = 'none';
    const from = Math.min(630, siteDay(state));
    const start = performance.now();
    function frame(now) {
      const elapsed = (now - start) / 1000 * rate;
      if (elapsed < 6) {
        const sd = from + (666 - from) * Math.min(1, elapsed / 6);
        const env = { day: sd, siteDay: sd, tod: 10, cloud: 0.25, rain: 0, wet: 0, fog: 0.0006, t: elapsed };
        const derived = core.applyEnvironment(env);
        env._derived = derived;
        core.updateScene(() => 666, elapsed, { night: derived.night, siteDay: sd });
        core.renderFrame(env, { usePostProcessing: true, updateShadow: true, draw: true });
        requestAnimationFrame(frame);
        return;
      }
      if (elapsed < 33) {
        filmUi.style.display = '';
        core.renderAt(Math.min(127, 100 + elapsed - 6), true, true, true);
        requestAnimationFrame(frame);
        return;
      }
      core.renderAt(127, true, true, true);
      filmUi.style.display = 'none';
      resolve();
    }
    requestAnimationFrame(frame);
  });
}

// 游戏模式
async function startGame() {
  await core.init();
  finishLoading();

  let state = null;
  let resume = false;
  let tutorialEnabled = !debug && !demoMode;
  const settings = loadSettings();
  setAiMode(settings.aiMode);
  const audio = createAudio(settings);
  audio.setScene('title');
  const settingsPanel = createSettings(settings, {
    onChange(current) {
      saveSettings(current);
      audio.applySettings(current);
      setQuality(current.quality);
      setAiMode(current.aiMode);
      if (state) void updateAiStatus();
      if (state?.tutorial) state.tutorial.enabled = !current.skipTutorial;
    },
    onClear() { clearSave(); },
  });
  setQuality(settings.quality);

  // 正常模式先标题和开场；debug/jump 直通，便于自动化验收
  if (!debug && !q.has('jump') && !demoMode) {
    const saved = readSave();
    const saveError = saved.reason === 'version' ? '存档来自旧版本，请重新开始' : saved.reason === 'corrupt' ? '存档损坏，请重新开始' : '';
    const choice = await showTitle(core, {
      hasSave: saved.ok,
      stones: readStones(),
      saveError,
      chapters: DEMO_CHAPTERS,
      onSettings: settingsPanel.open,
    });
    resume = choice.action === 'continue' && saved.ok;
    tutorialEnabled = !choice.skipTutorial && !settings.skipTutorial;
    let chapterState = null;
    if (choice.action === 'chapter') {
      const response = await fetch(`/assets/game/demo-saves/${choice.chapter}.json`);
      if (!response.ok) throw new Error(`章节存档不存在: ${choice.chapter}`);
      chapterState = deserializeState(await response.text());
      resume = true;
      tutorialEnabled = false;
    }
    if (!resume) await playIntro(core);
    document.getElementById('ui').style.display = 'none';
    state = resume ? (chapterState || saved.state) : createState(seed);
  } else {
    document.getElementById('ui').style.display = 'none';
    state = createState(seed);
  }
  activeState = state;
  state.tutorial ||= { enabled: tutorialEnabled, seen: [] };
  state.tutorial.enabled = tutorialEnabled;
  audio.setScene('build');
  const cameraRig = core.setupControls(core.camera, core.renderer.domElement);
  core.renderer.shadowMap.autoUpdate = false;
  // 初始相机位置：和 viewer 一样，俯瞰整个校园
  core.camera.position.set(300, 215, 480);
  core.camera.lookAt(0, 24, 80);
  if (cameraRig.target) cameraRig.target.set(0, 24, 80);

  // 拾取
  const pickBoxes = createPickBoxes(core.scene);
  const tooltip = document.createElement('div');
  tooltip.style.cssText = 'position:fixed;pointer-events:none;background:rgba(8,12,18,.85);color:#f3c873;padding:6px 12px;border-radius:4px;font:14px/1.5 "Noto Serif SC",serif;display:none;z-index:99';
  document.body.appendChild(tooltip);
  const picker = createPicker(core.camera, pickBoxes, (hit) => {
    if (!hit) { tooltip.style.display = 'none'; return; }
    const pkg = hit.pkg ? state.packages[hit.pkg] : null;
    const def = hit.pkg ? PACKAGES[hit.pkg] : null;
    const phase = pkg && def ? def.phases[pkg.phaseIdx] : null;
    const pct = pkg && def ? Math.round((pkg.wuDone / Object.values(def.wu).reduce((a, b) => a + b, 0)) * 100) : 0;
    tooltip.textContent = pkg ? `${hit.name} · ${def.name} · ${phase || '未开工'} ${pct}%` : `${hit.name} · 未开工`;
    tooltip.style.display = 'block';
  });
  document.addEventListener('mousemove', (e) => {
    tooltip.style.left = (e.clientX + 12) + 'px';
    tooltip.style.top = (e.clientY + 12) + 'px';
  });

  // 镜头飞行
  const camFly = createCameraRig(core.camera, cameraRig.controls || cameraRig);
  document.addEventListener('click', (e) => {
    const hit = picker.lastHit;
    if (!hit || !hit.pkg) return;
    const b = BUILDINGS.find((x) => x.id === hit.bid);
    if (!b) return;
    const center = new THREE.Vector3(b.parts[0].cx, 10, b.parts[0].cz);
    camFly.flyTo(center, 150);
  });

  // 画质档位
  function setQuality(q) {
    const sizes = { high: 4096, mid: 2048, low: 1024 };
    const size = sizes[q] || 2048;
    core.sun.shadow.mapSize.set(size, size);
    if (core.sun.shadow.map) { core.sun.shadow.map.dispose(); core.sun.shadow.map = null; }
    core.bloom.enabled = q !== 'low';
    const ratio = q === 'low' ? 0.75 : 1;
    core.renderer.setPixelRatio(ratio);
    core.composer.setPixelRatio(ratio);
    core.renderer.shadowMap.needsUpdate = true;
  }

  // 游戏 UI
  const gameUi = document.createElement('div');
  gameUi.id = 'game-ui';
  document.body.appendChild(gameUi);
  const hudMain = document.createElement('div');
  hudMain.id = 'hud-main';
  const hudScene = document.createElement('div');
  hudScene.id = 'hud-scene';
  hudMain.appendChild(hudScene);
  gameUi.appendChild(hudMain);

  const toast = createToast(gameUi);
  let speed = demoMode ? 3 : 1;
  let lastNonZeroSpeed = speed;
  const hud = createHud(gameUi, state, (s) => changeSpeed(s));
  hud.setSpeed(speed);
  function changeSpeed(value) {
    speed = value;
    if (value > 0) lastNonZeroSpeed = value;
    hud.setSpeed(value);
  }

  const packagesPanel = createPackagesPanel(hudMain, state, (pkgId) => {
    // 选中工程包，镜头飞过去
    const def = PACKAGES[pkgId];
    if (def.buildings.length > 0) {
      const b = BUILDINGS.find((x) => x.id === def.buildings[0]);
      if (b) camFly.flyTo(new THREE.Vector3(b.parts[0].cx, 10, b.parts[0].cz), 180);
    }
  }, (pkgId, level) => {
    const r = execute(state, { op: 'set_priority', pkg: pkgId, level });
    if (r.ok) toast.show(r.summary);
  });

  const metricsPanel = createMetricsPanel(hudMain, state, (trade, delta) => {
    const op = delta > 0 ? (trade === 'crane' ? 'rent_crane' : 'hire') : (trade === 'crane' ? 'return_crane' : 'dismiss');
    const r = execute(state, { op, trade, n: Math.abs(delta) });
    if (r.ok) toast.show(r.summary);
    else toast.show(r.human);
  }, (key, value) => {
    const r = execute(state, { op: 'set_policy', key, value });
    if (r.ok) toast.show(r.summary);
    else toast.show(r.human);
  });

  const dressRequests = new Map();
  function chooseEvent(eventId, key, speech = '') {
    const r = applyChoice(state, eventId, key, speech);
    if (r.ok) {
      // 弹出角色回话
      if (r.reply) radio.addLine(r.reply.npc, r.reply.text, { typewriter: true });
      // 显示事件结算效果（toast 摘要）
      toast.show('已记录你的选择');
      if (state.phase === 'play') writeSave(state);
    } else {
      toast.show(r.error || '选择失败');
    }
    return r;
  }
  const modal = createModal(gameUi, chooseEvent);

  const roster = createRoster(gameUi, state);
  const radio = createRadio(gameUi, state, async (text) => {
    radio.addLine('player', text);
    state.stats.radioTotal++;
    // 发送时自动暂停
    const prevSpeed = speed;
    changeSpeed(0);
    radio.setBusy(true);
    try {
      const result = await aiRadio(state, text);
      radio.addLine(result.speaker, result.text, { typewriter: true });
      if (result.actions.some((action) => action.op === 'answer_event') && !state.events.active) modal.hide();
      if (result.actions.length > 0) state.stats.radioValid++;
      // 处理 ask_advice
      if (result.actions.some((a) => a.op === 'ask_advice')) {
        const adv = await aiAdvisor(state);
        radio.addLine('li', adv.reply, { typewriter: true });
        for (const s of adv.suggestions) {
          if (s.actions.length > 0) {
            radio.addSuggestion(s.text, async () => {
              for (const a of s.actions) {
                const r = execute(state, a);
                if (r.ok) toast.show(r.summary);
              }
            });
          }
        }
      }
    } finally {
      radio.setBusy(false);
      changeSpeed(prevSpeed);
    }
  }, () => roster.toggle(), audio);
  const demo = demoMode ? createDemo({
    state,
    radio,
    chooseEvent(id, key, speech = '') {
      const result = chooseEvent(id, key, speech);
      modal.hide();
      return result;
    },
  }) : null;

  // AI 状态显示
  const aiStatus = document.createElement('div');
  aiStatus.id = 'ai-status';
  aiStatus.style.cssText = 'position:fixed;top:8px;right:8px;z-index:100;font:12px/1.5 sans-serif;color:#aaa;';
  document.body.appendChild(aiStatus);
  async function updateAiStatus() {
    const online = await checkStatus();
    state.aiOnline = online;
    aiStatus.textContent = online ? '● AI 在线' : '○ AI 离线';
    aiStatus.style.color = online ? '#7f7' : '#777';
  }
  updateAiStatus();
  setInterval(updateAiStatus, 30000);

  // Tab 键收起面板，P 键工友档案
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      gameUi.classList.toggle('collapsed');
    } else if (!['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
      if (e.code === 'Space') { e.preventDefault(); changeSpeed(speed === 0 ? lastNonZeroSpeed : 0); }
      else if (e.key.toLowerCase() === 'p') roster.toggle();
      else if (['1', '2', '3'].includes(e.key)) changeSpeed(Number(e.key));
    }
  });

  // 速度档位：0 暂停，1/2/3 对应 SPEEDS
  let acc = 0;  // 小数天累加器
  const vis = new Map();  // b.id → 当前平滑后的 vday

  // 初始化 vis
  for (const b of BUILDINGS) vis.set(b.id, b.sched.ex0 - 1);

  // 建立 bid → pkg 的映射
  function pkgOf(bid) {
    for (const [id, def] of Object.entries(PACKAGES)) {
      if (def.buildings.includes(bid)) return id;
    }
    return null;
  }
  const bidToPkg = new Map();
  for (const b of BUILDINGS) bidToPkg.set(b.id, pkgOf(b.id));
  if (resume) {
    for (const b of BUILDINGS) {
      const pkg = bidToPkg.get(b.id);
      vis.set(b.id, pkg ? targetVday(b, state.packages[pkg], PACKAGES[pkg]) : (state.packages.P01?.doneDay ? 666 : b.sched.ex0 - 1));
    }
  }

  // 调试快进也走指令校验，并把在途资源计入目标，避免每天重复招募。
  function autoHire(s) {
    if (s.day === 1) execute(s, { op: 'hire', trade: 'earth', n: 4 });
    if (s.packages.P01.doneDay) {
      const structure = s.crews.structure.n + s.crews.structure.incoming.reduce((sum, item) => sum + item.n, 0);
      const cranes = s.cranes.n + s.cranes.incoming.reduce((sum, item) => sum + item.n, 0);
      if (structure < 8) execute(s, { op: 'hire', trade: 'structure', n: 8 - structure });
      if (cranes < 10) execute(s, { op: 'rent_crane', n: 10 - cranes });
    }
    const finish = s.crews.finish.n + s.crews.finish.incoming.reduce((sum, item) => sum + item.n, 0);
    if (s.day === 330 && finish < 6) execute(s, { op: 'hire', trade: 'finish', n: 6 - finish });
  }

  function saveNow() {
    if (state.phase === 'play') return writeSave(state);
    return { ok: false };
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
  window.addEventListener('beforeunload', saveNow);

  let endingStarted = false;
  async function startEnding() {
    if (endingStarted) return;
    endingStarted = true;
    const failed = state.phase === 'failed';
    if (!failed && !state.flags._finalSettled) {
      finalSettlement(state);
      const bonus = earlyLateBonus(state);
      state.cash += bonus;
      if (bonus >= 0) state.received += bonus;
      else state.spent.penalty -= bonus;
      state.flags._finalSettled = true;
    }
    const content = buildEnding(state);
    const chronicleFallback = { chronicle: content.chronicle, stoneCandidates: offlineStoneCandidates(state, content), online: false };
    // 与竣工演出并行；skip/超时只决定本局展示模板，迟到结果不再覆盖。
    const chronicleRequest = generateChronicle(state, content);
    window.__game.endingContent = content;
    window.__game.endingStage = failed ? 'chronicle-wait' : 'completion';
    state.phase = 'ending';
    audio.setScene('ending');
    changeSpeed(0);
    modal.hide();
    gameUi.style.display = 'none';
    document.getElementById('ui').style.display = 'none';
    if (!failed) await playCompletion(core, state, debug ? 6 : 1);
    const chronicle = await waitForChronicle(chronicleRequest, chronicleFallback);
    content.chronicle = chronicle.chronicle;
    content.stoneCandidates = chronicle.stoneCandidates;
    try { content.screenshot = core.renderer.domElement.toDataURL('image/png'); } catch { content.screenshot = null; }
    window.__game.endingStage = 'ending';
    await showEnding(content);
    window.__game.endingStage = 'credits';
    await showCredits(content.credits, { duration: debug ? 12000 : 90000 });
    showScore(content, state);
    window.__game.endingStage = 'score';
  }

  // 调试接口
  window.__game = {
    state,
    audio,
    demo,
    get speed() { return speed; },
    get modalVisible() { return modal.visible; },
    setQuality,
    openSettings: settingsPanel.open,
    saveNow,
    triggerEvent(id) {
      state.events.active = id;
    },
    generateAiEvent() {
      state.pendingAiEvent = { day: state.day, tension: state.director?.T || 50, recent: (state.events.recent || []).slice(-5).map((e) => e.title) };
    },
    answerEvent(key, speech = '') {
      if (!state.events.active) return { ok: false };
      const result = chooseEvent(state.events.active, key, speech);
      modal.hide();
      return result;
    },
    addCash(amount) { state.cash += Number(amount) || 0; },
    setAiOnline(online) { setAiMode(online ? 'auto' : 'offline'); void updateAiStatus(); },
    jump(n) {
      while (state.day < n && state.phase === 'play') {
        autoHire(state);
        stepDay(state);
        // 快进时自动回答事件（选第一个选项），但到达目标天数后不再自动回答，让事件弹出
        if (state.events.active && state.day < n) applyChoice(state, state.events.active, 'A');
      }
      // 到达目标天后补做一次事件检查，确保 jump=147 能弹出当天事件
      checkEvents(state);
      // 快进后同步 vis
      for (const b of BUILDINGS) {
        const pkg = bidToPkg.get(b.id);
        vis.set(b.id, pkg ? targetVday(b, state.packages[pkg], PACKAGES[pkg]) : (state.packages.P01?.doneDay ? 666 : b.sched.ex0 - 1));
      }
    },
    setSpeed(k) { changeSpeed(k); },
    hire(trade, n) {
      const def = { earth: 10, structure: 10, finish: 8 }[trade] || 10;
      state.cash -= def * n;
      state.crews[trade].incoming.push({ arrive: state.day + 5, n });
    },
    finishAll() {
      for (const [id, pkg] of Object.entries(state.packages)) {
        pkg.doneDay = state.day;
        pkg.phaseIdx = PACKAGES[id].phases.length - 1;
        const lastPhase = PACKAGES[id].phases[pkg.phaseIdx];
        pkg.prog = PACKAGES[id].wu[lastPhase] || 0;
        pkg.wuDone = Object.values(PACKAGES[id].wu).reduce((a, b) => a + b, 0);
      }
      state.stats.wuDone = Object.values(state.packages).reduce((a, p) => a + p.wuDone, 0);
      state.flags.E26_passed = true;
      state.milestones.M4 = { done: true, day: state.day, onTime: state.day <= 999 };
      for (const b of BUILDINGS) vis.set(b.id, 666);
    },
  };
  const debugPanel = debug ? createDebugPanel(gameUi, state, {
    jump: window.__game.jump,
    addCash: window.__game.addCash,
    triggerEvent: window.__game.triggerEvent,
    setAiOnline: window.__game.setAiOnline,
  }) : null;
  if (debugPanel) document.addEventListener('keydown', (event) => {
    if (event.key === 'F2') { event.preventDefault(); debugPanel.toggle(); }
  });

  // 快进参数
  const jumpTo = Number(q.get('jump') || 0);
  if (jumpTo > 1) window.__game.jump(jumpTo);

  const clock = new THREE.Clock();
  let aiEventRequest = null;
  let lastShadowUpdate = 0;
  // 天气画面参数插值（1.5 秒过渡）
  let envCur = { cloud: 0.3, rain: 0, wet: 0, fog: 0.0006 };
  let fps = 0, fpsFrames = 0, fpsMark = performance.now();

  function frameBody() {
    const dt = Math.min(clock.getDelta(), 0.1);
    cameraRig.update(dt);
    camFly.update(dt);
    if (endingStarted) return;
    demo?.tick();

    // 按速度档推进 stepDay（累加器处理小数天，一帧最多 3 天）
    if (speed > 0 && state.phase === 'play' && !modal.visible) {
      acc += dt * SPEEDS[speed];
      let steps = 0;
      while (acc >= 1 && steps < 3 && state.phase === 'play') {
        const outputs = stepDay(state);
        for (const output of outputs) {
          if (output.type === 'pkgDone') audio.play('sfx_pkg_done.mp3');
          else if (output.type === 'milestone') audio.play('sfx_milestone.mp3');
          else if (output.type === 'accident' || output.type === 'weatherWarn') audio.play('sfx_alarm.mp3', 'sfx', 0.65);
        }
        tutorialCheck(state);
        if (state.day % 30 === 0) saveNow();
        acc -= 1;
        steps++;
      }
    }

    if ((state.phase === 'failed' || state.milestones.M4.done) && !endingStarted) {
      void startEnding();
      return;
    }

    // AI 动态事件：模拟层先下单，UI 层异步到货；失败自动回退随机池
    if (state.pendingAiEvent && !aiEventRequest) {
      aiEventRequest = generateAiEvent(state).finally(() => { aiEventRequest = null; });
    }

    // 事件弹窗：有活跃事件且未显示时弹出
    if (state.events.active && !modal.visible) {
      const ev = getActiveEvent(state);
      if (ev) {
        modal.show(ev);
        audio.play('sfx_event.mp3');
        if (!dressRequests.has(ev.id)) {
          const request = dressEvent(state, ev.speaker, ev.text)
            .then((r) => { if (state.events.active === ev.id) modal.updateText(r.text, r.dressed); })
            .catch(() => {});
          dressRequests.set(ev.id, request);
        }
      }
    }

    // 更新每栋楼的虚拟日（平滑）
    const env = envFromState(state, performance.now() / 1000);
    const sd = siteDay(state);
    let anyVdayChanged = false;
    for (const b of BUILDINGS) {
      const pkg = bidToPkg.get(b.id);
      const target = pkg ? targetVday(b, state.packages[pkg], PACKAGES[pkg]) : (state.packages.P01?.doneDay ? 666 : b.sched.ex0 - 1);
      const cur = vis.get(b.id);
      const next = smoothVday(cur, target, dt);
      if (Math.abs(next - cur) > 0.5) anyVdayChanged = true;
      vis.set(b.id, next);
    }

    // 天气画面参数 1.5 秒插值过渡
    const k = Math.min(1, dt / 1.5);
    envCur.cloud += (env.cloud - envCur.cloud) * k;
    envCur.rain += (env.rain - envCur.rain) * k;
    envCur.wet += (env.wet - envCur.wet) * k;
    envCur.fog += (env.fog - envCur.fog) * k;

    // 阴影节流：vday 变化超过 0.5 或天气变化时，每秒最多 6 次
    const now = performance.now();
    if (anyVdayChanged && now - lastShadowUpdate > 166) {
      core.renderer.shadowMap.needsUpdate = true;
      lastShadowUpdate = now;
    }

    // 台风时镜头轻微抖动（振幅 0.3 m）
    if (env.wind > 0) {
      core.camera.position.x += (Math.random() - 0.5) * 0.3;
      core.camera.position.y += (Math.random() - 0.5) * 0.3;
    }

    // 渲染
    const envRender = { ...env, ...envCur, t: performance.now() / 1000, siteDay: sd };
    const derived = core.applyEnvironment(envRender);
    envRender._derived = derived;
    core.updateScene((b) => vis.get(b.id), performance.now() / 1000, { night: derived.night, siteDay: sd });
    core.renderFrame(envRender, { usePostProcessing: true, updateShadow: false, draw: true });

    // UI 更新（最多 10 次/秒）
    uiAcc += dt;
    if (uiAcc >= 0.1) {
      uiAcc = 0;
      audio.update(state);
      hud.update();
      packagesPanel.update();
      metricsPanel.update();
      debugPanel?.update(fps);
      if (roster.visible) roster.update();
      while (state.tutorialLines?.length) {
        const g = state.tutorialLines.shift();
        radio.addLine('li', g.text, { typewriter: true });
        const selectors = { radio: '#radio-input-row', speed: '#hud-speed', packages: '#hud-packages', crane: '#hud-packages', policies: '#hud-right', cash: '#hud-top', crews: '#hud-right' };
        const target = g.highlight && document.querySelector(selectors[g.highlight] || '#radio-input-row');
        if (target) {
          target.classList.add('tutorial-highlight');
          setTimeout(() => target.classList.remove('tutorial-highlight'), 5000);
        }
      }
      while (state.npcLines?.length) {
        const line = state.npcLines.shift();
        radio.addLine(line.speaker, line.text, { typewriter: true });
      }
      while (state.npcUnlocks?.length) {
        const unlock = state.npcUnlocks.shift();
        toast.show(unlock.text);
        radio.addLine('system', unlock.text);
      }
    }

  }
  function frame(now = performance.now()) {
    fpsFrames++;
    if (now - fpsMark >= 500) {
      fps = fpsFrames * 1000 / (now - fpsMark);
      fpsFrames = 0;
      fpsMark = now;
    }
    if (!errorVisible) {
      try { frameBody(); } catch (error) { showGameError(error); }
    }
    requestAnimationFrame(frame);
  }
  let uiAcc = 0;
  frame();
}

if (mode === 'viewer') await startViewer();
else if (mode === 'film') await startFilm();
else await startGame();
