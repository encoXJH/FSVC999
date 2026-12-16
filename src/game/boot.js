import {rememberDelivery,deliveryMemories} from './delivery-memory.js';
import { TIMELAPSE_EVERY } from './data/config.js';
// src/game/boot.js — 模式路由：game / film / viewer
import * as THREE from 'three';
import { resolveEntry } from './entry-route.js';
import { createState, dateOf } from './state.js';
import { stepDay } from './sim.js';
import { oralUnlockText, oralUnlockNotice } from './npc.js';
import { siteMachinery } from './site-machinery.js';
import { targetVday, siteDay, envFromState, smoothVday, builtHeight } from './visual-bridge.js';
import { pushCameraOut } from './camera-guard.js';
import { PACKAGES } from './data/packages.js';
import { SPEEDS, DEMO_SPEEDS } from './data/config.js';
import { WEATHER } from './data/climate.js';
import { BUILDINGS } from '../layout.js';
import { createPickBoxes, createPicker } from './picking.js';
import { storyCamera } from './story-camera.js';
import { createCameraRig } from './camera.js';
import { execute } from './commands.js';
import { createHud } from './ui/hud.js';
import { createPackagesPanel } from './ui/packages.js';
import { createMetricsPanel } from './ui/metrics.js';
import { createRadio } from './ui/radio.js';
import { createRoster } from './ui/roster.js';
import { createModal } from './ui/modal.js';
import { createTermCard } from './ui/term-card.js';
import { createAlmanac } from './ui/almanac.js';
import { createTrailSceneView } from './trail-scene-view.js';
import { createTrailSceneCard } from './ui/trail-scene.js';
import { observeTrailSpot, resolveTrailScene, trailSceneStatus } from './trail-scene.js';
import { TRAIL_SPOTS, TRAIL_SCENE_TEXT } from './data/trail-scene.js';
import { createConsequenceCard } from './ui/consequence-card.js';
import { getConsequence, rescueForTerm, rescueSafety, rescueTransplant } from './term-consequences.js';
import { createTermGardenView } from './term-garden-view.js';
import { stewardTick, stewardOn, setSteward, stewardBriefing } from './steward.js';
import { isManagerDecision, managerReceipt } from './manager-decision.js';
import { MANAGER_DECISION_TEXT } from './data/manager-decisions.js';
import { TERM_CARD_TEXT } from './data/solar-terms.js';
import { createToast } from './ui/toast.js';
import { createViewerTools } from './ui/viewer.js';
import { createSiteObjectives } from './ui/site-objectives.js';
import { SITE_OBJECTIVE_BRIEFS } from './data/site-objectives.js';
import { createDispatchReminder } from './ui/dispatch-reminder.js';
import { createDispatchPanel } from './ui/dispatch.js';
import { createTyphoonPrepView, scanTyphoonTargets } from './typhoon-prep-view.js';
import { createTyphoonPrepPanel } from './ui/typhoon-prep.js';
import { prepSummary, startTyphoonPrep, handleTarget, prepLevel, prepCompleted } from './typhoon-prep.js';
import { TYPHOON_PREP_TEXT } from './data/typhoon-prep-text.js';
import { createTrussLiftView } from './truss-lift-view.js';
import { createTrussLiftPanel } from './ui/truss-lift.js';
import { startTrussLift, stepTrussLift, trussStatus, slotOf, trussCompleted } from './truss-lift.js';
import { TRUSS_LIFT_TEXT, trussReport } from './data/truss-lift-text.js';
import { createConcretePourView } from './concrete-pour-view.js';
import { createTowerCraneView } from './tower-crane-view.js';
import { createExcavatorView } from './excavator-view.js';
import { createPitPumpView } from './pit-pump-view.js';
import { startConcretePour, stepConcretePour, pourHint, pourStatus, cellOk, cellAt, pourCompleted } from './concrete-pour.js';
import { startPitPump, stepPitPump, pumpHint, pumpStatus, pumpCompleted } from './pit-pump.js';
import { startTowerCrane, stepTowerCrane, craneHint, craneStatus, craneAim, craneKeysForView, craneCompleted } from './tower-crane.js';
import { startExcavator, stepExcavator, excavatorHint, excavatorStatus, excavatorCompleted } from './excavator.js';
import { createMachinePanel } from './ui/machine.js';
import { fitMachineShot, craneKeyPoints, CRANE_VIEW } from './tower-crane-shot.js';
import { craneViewAxes } from './tower-crane.js';
import { EXC_DIG_REACH, EXC_DUMP_REACH, CRANE_ROOF, CRANE_YARD_FLOOR, CRANE_BEAM_H } from './data/config.js';
import { createHandsOnPanel } from './ui/hands-on.js';
import { startAttempts, finishAttempt, nextAttempt, attemptStatus } from './attempts.js';
import { installClickFeedback } from './ui/click-feedback.js';
import { POUR_TEXT, PUMP_TEXT, CRANE_TEXT, EXC_TEXT } from './data/hands-on-text.js';
import { POUR_MIN, POUR_MAX, POUR_MAX_FILL, POUR_COLD_SECONDS, PUMP_TIME_LIMIT, PUMP_SAFE_LEVEL, POUR_SITE, PUMP_SITE, CRANE_TIME_LIMIT, CRANE_ZOOM_MIN, EXC_TIME_LIMIT } from './data/config.js';
import { createInspectionView } from './inspection-view.js';
import { createInspectionPanel } from './ui/inspection.js';
import { startInspection, findHazard, inspectionResult, inspectionCompleted } from './inspection.js';
import { INSPECTION_TEXT } from './data/inspection-text.js';
import { INSPECTION_SECONDS } from './data/config.js';
import { JUDGE_CHAPTER } from './data/judge-chapter.js';
import { judgeScore, chapterFinished, placeOnBoard } from './judge-chapter.js';
import { createJudgeBar, showJudgeResult } from './ui/judge-chapter.js';
import { recordFrame, recordMark, replayMarks, timelapseDuration, frameAt } from './timelapse.js';
import { TIMELAPSE_TEXT } from './data/timelapse-text.js';
import { readJudgeBoard, writeJudgeBoard } from './save.js';
import { TRUSS_YARD, TRUSS_SEGMENTS, TRUSS_TIME_LIMIT, TIMELAPSE_CAM, FINANCE_TIGHT, FINANCE_CUTOFF } from './data/config.js';
import { FINANCE_TEXT } from './data/finance-text.js';
import { TYPHOON_PREP_SECONDS } from './data/config.js';
import { allocate } from './alloc.js';
import { guidanceLevel, dispatchSignal, recordStall } from './guidance.js';
import { nextDispatchReminder, idleNotices, idleStillCurrent, openFaces } from './dispatch-reminders.js';
import { TRADES } from './data/trades.js';
import { radio as localRadio } from './ai/radio.js';
import { getActiveEvent, applyChoice, applyTask, check as checkEvents, eventById, enqueue, settleHandsOn, skipPastBroadcasts } from './events.js';
import { showTitle } from './ui/title.js';
import { playIntro } from './intro.js';
import { configureTutorial, tutorialCheck } from './tutorial.js';
import { captureCampusComparison } from './completion-view.js';
import { buildEnding } from './ending.js';
import { finalSettlement, earlyLateBonus } from './scoring.js';
import { showEnding } from './ui/ending.js';
import { showCredits } from './ui/credits.js';
import { showScore } from './ui/score.js';
import { offlineStoneCandidates } from './ai/chronicle.js';
import { createSettings } from './ui/settings.js';
import { archiveSave, rememberWell, deliveredWell, readStones, readSave, writeSave, clearSave, clearSaveIfUnchanged, loadSettings, saveSettings, serializeState, deserializeState } from './save.js';
import { createAudio } from './audio.js';
import { ERROR_TEXT, FILM_TEXT } from './data/text.js';
import { createDemo, DEMO_CHAPTERS } from './demo.js';
import { ECHO_CHAPTER, ECHO_SCENE, ECHO_SHOTS, ECHO_TEXT, ECHO_TRIAL } from './data/echo-trial.js';
import { ACCEPTANCE_TEXT } from './data/acceptance-text.js';
import { DISPATCH_TEXT as SCHEDULE_TEXT } from './data/dispatch-text.js';
import { PROGRESS_WITHHOLD_BELOW } from './data/config.js';
import { echoTrialFinished, echoTrialChoice, echoTrialExcerpt } from './echo-trial.js';
import { createEchoSiteView } from './echo-site-view.js';
import { taskFor, faultyTools } from './term-tasks.js';
import { showEchoTrial } from './ui/echo-trial.js';

import { phaseWu, packageWu } from './effects.js';
import { missingWorkTrade } from './alloc.js';
import { COMPACT_PANEL_TEXT, DISPATCH_TEXT, SITE_GUIDANCE, START_TEXT, STEWARD_TEXT } from './data/text.js';
import { CHAPTERS, chapterIndex, chapterAfter, filmSegment, chapterLines } from './chapters.js';
import { PLACES, MOMENT_CAPTIONS, CINE_TEXT, CINE_VIEW } from './data/campus.js';
import { createCampusBook } from './ui/campus-book.js';
import { createCineOverlay } from './ui/cine.js';

const fill = (template, values) => String(template).replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
const development = !!document.querySelector('meta[name="campus-development"][content="enabled"]');
const search = new URLSearchParams(location.search);
if (!development) {
  search.delete('debug');
  search.delete('jump');
}
const entry = resolveEntry(search, performance.getEntriesByType('navigation')[0]?.type);
const q = entry.params;
if (entry.nextSearch !== null || search.toString() !== location.search.slice(1)) {
  const url = new URL(location.href);
  url.search = entry.nextSearch ?? search.toString();
  history.replaceState(null, '', url);
}

let core;
let rendering;
function loadRendering() {
  return rendering ||= import('../main.js').then((module) => {
    core = module.core;
    return module;
  });
}
const mode = q.get('mode') || 'game';
const demoMode = q.get('demo') === '1';
const requestedSeed = Number(q.get('seed') || 20230301);
const seed = demoMode || !Number.isFinite(requestedSeed) ? 20230301 : Math.trunc(requestedSeed) >>> 0;
const debug = development && q.get('debug') === '1';

let activeState = null;
let saveGuard = () => true;
let errorVisible = false;
window.__gameErrors = [];
function showGameError(error) {
  const message = error instanceof Error ? error.message : String(error || '未知错误');
  window.__gameErrors.push({ day: activeState?.day || 0, message });
  if (window.__gameErrors.length > 20) window.__gameErrors.shift();
  try { if (activeState?.phase === 'play' && saveGuard()) writeSave(activeState); } catch { /* 存档失败时仍保留恢复入口 */ }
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
function showStartupFailure(error) {
  window.__gameErrors.push({ day: 0, message: error instanceof Error ? error.message : String(error) });
  const overlay = document.createElement('div');
  overlay.id = 'error-mask';
  const panel = document.createElement('div');
  panel.className = 'error-panel';
  panel.setAttribute('role', 'alertdialog');
  panel.setAttribute('aria-label', START_TEXT.startupFailed);
  const title = document.createElement('h2');
  title.textContent = START_TEXT.startupFailed;
  const hint = document.createElement('p');
  hint.textContent = error?.message === START_TEXT.chapterUnavailable ? `${START_TEXT.chapterUnavailable}${START_TEXT.startupHint}` : START_TEXT.startupHint;
  const home = document.createElement('button');
  home.id = 'startup-home';
  home.type = 'button';
  home.textContent = START_TEXT.startupHome;
  home.addEventListener('click', () => { location.href = location.pathname; });
  panel.append(title, hint, home);
  overlay.appendChild(panel);
  document.body.appendChild(overlay);
  home.focus();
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

const CONFIRMED_NEW = 'campus999.confirmedNew';

function titleChoiceUrl(choice) {
  const params = new URLSearchParams({ mode: ['film', 'viewer'].includes(choice.action) ? choice.action : 'game' });
  if (choice.action === 'start') {
    params.set('new', '1');
    try { sessionStorage.setItem(CONFIRMED_NEW, '1'); } catch { /* 新页面重新确认 */ }
  }
  else if (choice.action === 'continue') params.set('continue', '1');
  else if (choice.action === 'chapter') params.set('chapter', choice.chapter);
  return `?${params}`;
}

function takeNewConfirmation() {
  try {
    const confirmed = sessionStorage.getItem(CONFIRMED_NEW) === '1';
    sessionStorage.removeItem(CONFIRMED_NEW);
    return confirmed;
  } catch { return false; }
}

let renderScale=1;
function renderRatio(quality) {
  return renderScale * (quality === 'low' ? Math.min(.75, Math.sqrt(1100000 / Math.max(1,innerWidth*innerHeight))) : 1);
}
function applyRenderQuality(q) {
  renderScale=Number(loadSettings().resolution)/100;
  const sizes = { high: 4096, mid: 2048, low: 1024 };
  const size = sizes[q] || 2048;
  core.sun.shadow.mapSize.set(size, size);
  if (core.sun.shadow.map) { core.sun.shadow.map.dispose(); core.sun.shadow.map = null; }
  core.bloom.enabled = q !== 'low';
  core.setContactShadows(q === 'high', q === 'low');
  const ratio = renderRatio(q);
  core.renderer.setPixelRatio(ratio);
  core.composer.setPixelRatio(ratio);
  core.renderer.shadowMap.needsUpdate = true;
}
let standaloneSettings = null;
function getStandaloneSettings() {
  if (standaloneSettings) return standaloneSettings;
  const settings = loadSettings();
  standaloneSettings = createSettings(settings, {
    onChange(current) {
      saveSettings(current);
      applyRenderQuality(current.quality);
    },
    onClear: clearSave,
  });
  return standaloneSettings;
}

async function showStandaloneHome(stopMode) {
  stopMode?.();
  document.getElementById('page-home')?.remove();
  const choice = await showTitle({
    panel: getStandaloneSettings(),
    shouldConfirmNew: () => readSave().ok,
    stones: readStones(),
    chapters: DEMO_CHAPTERS,
    onSettings: getStandaloneSettings().open,
  });
  location.href = titleChoiceUrl(choice);
}

function addHomeButton(onHome) {
  const button = document.createElement('button');
  button.id = 'page-home';
  button.className = 'page-home';
  button.textContent = '← 返回主页';
  button.addEventListener('click', () => { if (onHome) void onHome(); else location.href = '?mode=game'; });
  document.body.appendChild(button);
}

function startGameLoading() {
  const layer = document.getElementById('loading');
  if (!layer || document.getElementById('loading-home')) return;
  document.getElementById('loadText').textContent = START_TEXT.loading;
  const home = document.createElement('button');
  home.id = 'loading-home';
  home.type = 'button';
  home.textContent = START_TEXT.startupHome;
  home.addEventListener('click', () => { location.href = location.pathname; });
  layer.appendChild(home);
}

function finishLoading() {
  const loading = document.getElementById('loading');
  if (!loading) return;
  document.getElementById('loadBar').style.width = '100%';
  document.getElementById('loadPct').textContent = '100%';
  document.getElementById('loadText').textContent = '主校园加载完成';
  document.getElementById('loading-home')?.remove();
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 500);
}

// 影片实时播放循环；暂停和播完后只在尺寸变化时重绘。
async function startFilm() {
  await core.init();
  await core.initSurroundings();
  finishLoading();

  const TL = window.TL;
  const requestedT = Number(q.get('t') || 0);
  let t = Number.isFinite(requestedT) ? Math.max(0, Math.min(TL.DURATION, requestedT)) : 0;
  let playing = true;
  let running = true;
  let raf = 0;
  let last = performance.now();
  let renderedT = -1;
  let playPending = false;

  const soundtrack = document.createElement('audio');
  soundtrack.id = 'film-soundtrack';
  soundtrack.src = '/assets/game/video/home.mp4';
  soundtrack.preload = 'auto';
  soundtrack.muted = true;
  soundtrack.hidden = true;
  const soundButton = document.createElement('button');
  soundButton.id = 'film-sound';
  function updateSoundButton() {
    soundButton.textContent = soundtrack.muted ? FILM_TEXT.soundOn : FILM_TEXT.soundOff;
    soundButton.setAttribute('aria-pressed', String(!soundtrack.muted));
  }
  updateSoundButton();
  document.body.append(soundtrack, soundButton);

  function seekSoundtrack() {
    if (soundtrack.readyState < 1 || Math.abs(soundtrack.currentTime - t) <= 0.35) return;
    try { soundtrack.currentTime = t; } catch { /* 元数据就绪后再同步 */ }
  }
  function playSoundtrack(fromGesture = false) {
    if (!running || !playing || !soundtrack.paused || (playPending && !fromGesture)) return;
    playPending = true;
    soundtrack.play().catch(() => {
      if (!soundtrack.muted) {
        soundtrack.muted = true;
        updateSoundButton();
      }
    }).finally(() => { playPending = false; });
  }
  function syncSoundtrack() {
    if (!playing || t >= TL.DURATION) { soundtrack.pause(); return; }
    seekSoundtrack();
    playSoundtrack();
  }
  const onSound = () => {
    soundtrack.muted = !soundtrack.muted;
    updateSoundButton();
    if (!soundtrack.muted) {
      seekSoundtrack();
      playSoundtrack(true);
    }
  };
  soundButton.addEventListener('click', onSound);

  document.getElementById('ui').style.display = '';
  const onKeydown = (e) => {
    if (e.code !== 'Space' || e.target.closest?.('input,textarea,select,button,[contenteditable="true"]')) return;
    playing = !playing;
    e.preventDefault();
  };
  window.addEventListener('keydown', onKeydown);

  function frame(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (playing && t < TL.DURATION) t += dt;
    if (t >= TL.DURATION) { t = TL.DURATION; playing = false; }
    syncSoundtrack();
    if (core.resize() || t !== renderedT) {
      window.renderAt(t, true, true, true);
      renderedT = t;
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return () => {
    running = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKeydown);
    soundButton.removeEventListener('click', onSound);
    soundtrack.pause();
    soundtrack.removeAttribute('src');
    soundtrack.load();
    soundtrack.remove();
    soundButton.remove();
    document.getElementById('ui').style.display = 'none';
  };
}

// 竣工演出：先用 6 秒完成场地，再复用原片 100–127 秒镜头。
// 不再提供"直接看本局成果"的跳过按钮（用户要求去掉）：演出走完整流程，
// 竣工对照和本局纪事改在评分页上显示（见 startEnding 里的 showScore）。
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
    let raf = 0, settled = false;
    function finish() {
      if (settled) return;
      settled = true;
      cancelAnimationFrame(raf);
      filmUi.style.display = 'none';
      resolve('full');
    }
    function frame(now) {
      const elapsed = (now - start) / 1000 * rate;
      if (elapsed < 6) {
        const sd = from + (666 - from) * Math.min(1, elapsed / 6);
        const env = { day: sd, siteDay: sd, tod: 10, cloud: 0.25, rain: 0, wet: 0, fog: 0.0006, t: elapsed };
        const derived = core.applyEnvironment(env);
        env._derived = derived;
        core.updateScene(() => 666, elapsed, { night: derived.night, siteDay: sd });
        core.renderFrame(env, { usePostProcessing: true, updateShadow: true, draw: true });
        raf = requestAnimationFrame(frame);
        return;
      }
      if (elapsed < 33) {
        filmUi.style.display = '';
        core.renderAt(Math.min(127, 100 + elapsed - 6), true, true, true);
        raf = requestAnimationFrame(frame);
        return;
      }
      core.renderAt(127, true, true, true);
      finish();
    }
    raf = requestAnimationFrame(frame);
  });
}

function addCompactPanelControls(gameUi, hudMain) {
  const toolbar = document.createElement('nav');
  toolbar.className = 'compact-panels';
  toolbar.setAttribute('aria-label', COMPACT_PANEL_TEXT.label);
  const buttons = Object.entries({ packages: 'hud-packages', metrics: 'hud-right' }).map(([key, target]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = COMPACT_PANEL_TEXT[key];
    button.setAttribute('aria-controls', target);
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', () => {
      // 两个侧栏各有一个开关：宽屏上可以同时展开（看工程包的同时调队伍）；
      // 窄屏上两个浮层会挤满屏幕，仍然一次只开一个。
      const open = hudMain.dataset[key] === 'open';
      const narrow = window.innerWidth <= 900;
      gameUi.classList.remove('collapsed');
      for (const other of Object.keys({ packages: 1, metrics: 1 })) {
        const want = other === key ? !open : (narrow ? false : undefined);
        if (want !== undefined) hudMain.dataset[other] = want ? 'open' : '';
      }
      sync();
    });
    toolbar.appendChild(button);
    return [key, button];
  });
  function sync() {
    for (const [key, button] of buttons) button.setAttribute('aria-expanded', String(hudMain.dataset[key] === 'open'));
  }
  function selectPanel(next) {
    for (const key of Object.keys({ packages: 1, metrics: 1 })) hudMain.dataset[key] = key === next ? 'open' : '';
    sync();
  }
  hudMain.prepend(toolbar);
  return { selectPanel, metricsButton: buttons.find(([key]) => key === 'metrics')[1] };
}

// 标题选择后才启动 WebGL；预热只做当前入口用得到的场景。
// 镜头飞行与工地即时反馈用的聚焦光圈；光圈只表达指挥目标，不改变施工数值。
// 单独抽出来是因为它要在加载阶段创建，好让它的着色器也一起预热（否则第一次点楼时会编译一次）。
function createFocusMarker() {
  const focusMarker = new THREE.Group();
  focusMarker.name = 'command-focus-marker';
  const markerMat = new THREE.MeshBasicMaterial({ color: 0xf3c873, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false });
  const markerRing = new THREE.Mesh(new THREE.RingGeometry(8, 10, 48), markerMat);
  markerRing.rotation.x = -Math.PI / 2; markerRing.renderOrder = 20; focusMarker.add(markerRing);
  const markerBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 32, 8), markerMat);
  markerBeam.position.y = 16; markerBeam.renderOrder = 20; focusMarker.add(markerBeam);
  focusMarker.visible = false; core.scene.add(focusMarker);
  return { focusMarker, markerRing, markerMat };
}

async function prepareGameScene({ earlySite, warmIntro, applyQuality }) {
  await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  await loadRendering();
  applyQuality();
  await core.init({ earlySite });
  if (!earlySite) await core.initSurroundings();
  core.resize(); // 加载资源期间可能已经有过一次窗口缩放。
  const marker = createFocusMarker();
  // 在加载页把施工各阶段的着色器预热掉，避免游玩中首次出现某种机械或景观时卡一下。
  // 短章只覆盖场平，没有楼和塔吊，预热没有意义。
  if (!earlySite) await core.warmConstructionShaders({ before: 92, after: 98, label: '预热施工画面…', extra: [marker.focusMarker] });
  // 开场倒带会经过早期施工阶段：再按影片的镜头画两帧，倒带途中就不会首次编译。
  if (warmIntro) {
    document.getElementById('loadText').textContent = '预热开场画面…';
    document.getElementById('loadBar').style.width = '99%';
    for (const t of [15, 40]) window.renderAt(t, true, true, true, true);
    window.renderAt(0, true, true, false, false);
  }
  core.renderer.shadowMap.autoUpdate = false;
  finishLoading();
  return marker;
}

async function startGame() {
  let state = null;
  let resume = false;
  let chapterTrial = false;
  const assistance = () => guidanceLevel(settings.difficulty, state.day, chapterTrial || demoMode);
  let judgeChapter = false;   // 评委章节：第 210 天结算评星，不写正式存档
  let echoTrial = false, echoShown = false;
  let lastSaveStatus = '可手动保存当前进度', saveFailed = false, clearedLive = false;
  let saveEnabled = !debug && !demoMode && !q.has('jump');
  saveGuard = () => saveEnabled;
  let tutorialAllowed = !debug && !demoMode;
  const settings = loadSettings();
  let scenePrepared = false, appliedQuality;
  let marker = null;   // 加载阶段创建的聚焦光圈，游戏主流程复用它
  async function launchScene({ earlySite = false, warmIntro = false } = {}) {
    startGameLoading();
    marker = await prepareGameScene({ earlySite, warmIntro, applyQuality: () => setQuality(settings.quality) });
    scenePrepared = true;
    if (settings.quality !== appliedQuality) setQuality(settings.quality);
  }
  const audio = createAudio(settings);
  audio.setScene('title');
  const settingsPanel = createSettings(settings, {
    onChange(current) {
      saveSettings(current);
      audio.applySettings(current);
      if (state && assistance() === 'off' && stewardOn(state)) setSteward(state, false);
      if (scenePrepared && (current.quality !== appliedQuality || Number(current.resolution)/100 !== renderScale)) setQuality(current.quality);
      if (state) configureTutorial(state, { allowed: tutorialAllowed, skipInSettings: current.skipTutorial });
    },
    onClear() {
      const result = clearSave();
      if (result.ok && state && saveEnabled) {
        clearedLive = true;
        saveEnabled = false;
        lastSaveStatus = '已停止自动保存，手动保存可恢复';
      }
      return result;
    },
    saveStatus: () => state && (saveEnabled || clearedLive) ? lastSaveStatus : '',
    onArchive: slot=>saveEnabled && state?.phase==='play' && archiveSave(slot,state),
    onSave: () => {
      if (clearedLive) saveEnabled = true;
      const result = saveNow();
      if (result.ok) clearedLive = false;
      else if (clearedLive) saveEnabled = false;
      return result.ok ? lastSaveStatus : '保存失败，请检查浏览器存储空间';
    },
  });

  // 正常模式先标题和开场；其他页面带来的明确选择可直接进入，避免重复点一次。
  if (!debug && !q.has('jump') && !demoMode) {
    const slot=q.has('continue') ? q.get('slot') || '' : '';
    let saved=readSave(undefined,slot);
    if(['1','2','3','backup'].includes(slot)){
      try{
        const key='campus999.restore.'+slot;
        const snapshot=sessionStorage.getItem(key);
        sessionStorage.removeItem(key);
        if(snapshot) saved={ok:true,state:deserializeState(snapshot)};
      }catch { /* Keep the validated on-disk slot. */ }
    }
    let choice;
    const confirmedNew = takeNewConfirmation();
    if (q.has('new') && (!saved.ok || confirmedNew)) choice = { action: 'start' };
    else if (q.has('continue') && saved.ok) choice = { action: 'continue' };
    else if (q.has('chapter')) choice = { action: 'chapter', chapter: q.get('chapter') };
    else {
      const saveError = saved.reason === 'version' ? '存档来自旧版本，请重新开始' : saved.reason === 'corrupt' ? '存档损坏，请重新开始' : '';
      choice = await showTitle({
        panel: settingsPanel,
        shouldConfirmNew: () => readSave().ok,
        stones: readStones(),
        saveError,
        chapters: DEMO_CHAPTERS,
        onSettings: settingsPanel.open,
        onFilmChange: audio.setFilmActive,
      });
    }
    if (['film', 'viewer'].includes(choice.action)) {
      location.href = titleChoiceUrl(choice);
      return;
    }
    startGameLoading();
    if (choice.action === 'chapter' && choice.chapter === 'brief') {
      saveEnabled = false;
      const [, {startBrief}] = await Promise.all([loadRendering(), import('./ui/brief.js')]);
      setQuality(settings.quality);
      document.getElementById('ui').style.display = 'none';
      // 首次选择先用同机位实拍帧承接；资源就绪前只接单，不跳过施工。
      const begin = startBrief(core, audio, showGameError);
      try {
        await core.init();
        core.resize();
        core.renderer.shadowMap.autoUpdate = false;
        // Low quality: finish the optional town build before enabling the
        // excavator. Its synchronous mesh generation otherwise stalls input.
        if (settings.quality === 'low') await core.initSurroundings({reportProgress:false,optional:true});
        begin();
        finishLoading();
      } catch (error) {
        document.querySelector('.brief')?.remove();
        throw error;
      }
      if (settings.quality !== 'low') setTimeout(() => void core.initSurroundings({reportProgress:false,optional:true}), 650);
      return;
    }
    const continued = choice.action === 'continue' && !slot ? readSave() : saved;
    resume = choice.action === 'continue' && continued.ok;
    let chapterState = null;
    if (choice.action === 'chapter' && choice.chapter === JUDGE_CHAPTER.id) {
      // 评委章节：从第 1 天新开一局，不读存档快照
      chapterTrial = true;
      judgeChapter = true;
      resume = true;
      saveEnabled = false;
    } else if (choice.action === 'chapter') {
      if (!DEMO_CHAPTERS.some(({ id }) => id === choice.chapter)) throw new Error(START_TEXT.chapterUnavailable);
      const response = await fetch(`/assets/game/demo-saves/${choice.chapter}.json`);
      if (!response.ok) throw new Error(START_TEXT.chapterUnavailable);
      chapterState = deserializeState(await response.text());
      skipPastBroadcasts(chapterState);
      chapterTrial = true;
      echoTrial = choice.chapter === ECHO_CHAPTER.id;
      resume = true;
      saveEnabled = false;
      tutorialAllowed = false;
    }
    if (!resume && choice.action !== 'chapter') saveEnabled = true;
    if (choice.action === 'chapter' && !echoTrial) startGameLoading();
    await launchScene({ earlySite: echoTrial, warmIntro: !resume });
    if (!resume) await playIntro(core, audio);
    document.getElementById('ui').style.display = 'none';
    state = judgeChapter ? createState(seed) : resume ? (chapterState || continued.state) : createState(seed);
  } else {
    await launchScene();
    document.getElementById('ui').style.display = 'none';
    state = createState(seed);
  }
  activeState = state;
  configureTutorial(state, { allowed: tutorialAllowed, skipInSettings: settings.skipTutorial });
  audio.setScene('build');
  const cameraRig = core.setupControls(core.camera, core.renderer.domElement);
  core.renderer.shadowMap.autoUpdate = false;
  // 游戏默认比查看器更近，让早期场平和机械也能看清。
  core.camera.position.set(240, 170, 380);
  core.camera.lookAt(0, 18, 60);
  core.camera.fov = 50; core.camera.updateProjectionMatrix();
  if (cameraRig.target) cameraRig.target.set(0, 18, 60);

  // 拾取
  const pickBoxes = echoTrial ? [] : createPickBoxes(core.scene);
  const tooltip = document.createElement('div');
  tooltip.style.cssText = 'position:fixed;pointer-events:none;background:rgba(8,12,18,.85);color:#f3c873;padding:6px 12px;border-radius:4px;font:14px/1.5 "Noto Serif SC",serif;display:none;z-index:12';
  document.body.appendChild(tooltip);
  const picker = createPicker(core.camera, pickBoxes, (hit) => {
    if (!hit || taskOpen || prepSession || inspectionSession || cine.active) { tooltip.style.display = 'none'; return; }
    const pkg = hit.pkg ? state.packages[hit.pkg] : null;
    const def = hit.pkg ? PACKAGES[hit.pkg] : null;
    const phase = pkg && def ? def.phases[pkg.phaseIdx] : null;
    const pct = pkg && def && phase ? Math.round((pkg.prog / (phaseWu(state, hit.pkg, phase) || 1)) * 100) : 0;
    tooltip.textContent = pkg ? `${hit.name} · ${def.name} · ${phase || '未开工'} ${pct}%` : `${hit.name} · 未开工`;
    tooltip.style.display = 'block';
  }, { target: core.renderer.domElement });
  document.addEventListener('mousemove', (e) => {
    tooltip.style.left = (e.clientX + 12) + 'px';
    tooltip.style.top = (e.clientY + 12) + 'px';
  });

  // 镜头飞行与工地即时反馈；光圈只表达指挥目标，不改变施工数值。
  // 光圈在加载阶段就建好了（见 createFocusMarker），这里直接复用。
  const camFly = createCameraRig(core.camera, cameraRig.controls || cameraRig);
  // 动手玩法的镜头：塔吊、挖掘机、浇筑、抽水、接线题和网架吊装的作业面是临时摆出来的，
  // 玩法结束后道具收起，镜头要回到玩法开始前的位置，否则玩家对着一片空地。
  // 重来（再试一次）不重新记：回到的始终是第一次开始前的视角。
  // cancelable：回响镜头这样会持续一阵的场景。期间镜头要是被别处接管（点楼、对讲里让镜头带路、
  // 定位工程包），就不再飞回——玩家此刻看的是别的地方。
  const handsOnView = { saved: null, cancelable: false };
  function rememberView(cancelable = false) {
    const dest = camFly.destination;   // 镜头正在飞：记它要去的位置，而不是半路上的位置（属性，不是函数）
    handsOnView.saved = dest
      ? { position: dest.position.clone(), target: dest.target.clone() }
      : { position: core.camera.position.clone(), target: cameraRig.controls.target.clone() };
    handsOnView.cancelable = cancelable;
  }
  function cancelViewReturn() {
    if (handsOnView.cancelable) handsOnView.saved = null;
  }
  function flyBack(onArrive = null) {
    const view = handsOnView.saved;
    handsOnView.saved = null;
    handsOnView.cancelable = false;
    if (!view) { onArrive?.(); return; }
    shadowDirty = true;   // 道具收起来了：地上的影子要跟着重算
    if (view.position.distanceTo(core.camera.position) < 1 && view.target.distanceTo(cameraRig.controls.target) < 1) { onArrive?.(); return; }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    camFly.flyToView(view, reduced ? 0.14 : 0.9, onArrive);
  }
  const { focusMarker, markerRing, markerMat } = marker;
  let markerStart = 0, markerScale = 1;
  const commandBadge = document.createElement('div');
  commandBadge.id = 'command-badge';
  let badgeTimer = null;
  function focusPackage(pkgId, radius = 160) {
    const def = PACKAGES[pkgId];
    if (!def) return;
    cancelViewReturn();
    const b = def.buildings.map((id) => BUILDINGS.find((item) => item.id === id)).find(Boolean);
    const center = b ? new THREE.Vector3(b.parts[0].cx, Math.min(18, b.height * 0.45), b.parts[0].cz) : new THREE.Vector3(0, 8, 80);
    camFly.flyTo(center, b ? radius : radius * 2.2);
    focusMarker.position.set(center.x, 0.25, center.z);
    markerScale = b ? Math.max(1, Math.max(b.parts[0].w, b.parts[0].d) / 24) : 6;
    markerStart = performance.now(); focusMarker.visible = true;
    const pkg = state.packages[pkgId], phase = def.phases[pkg.phaseIdx];
    const status = pkg.doneDay ? '已完工' : pkg.startDay ? `${phase} ${Math.round((pkg.prog / (phaseWu(state, pkgId, phase) || 1)) * 100)}%` : '等待开工';
    commandBadge.textContent = `${def.name} · ${status}`;
    commandBadge.classList.add('show');
    clearTimeout(badgeTimer); badgeTimer = setTimeout(() => commandBadge.classList.remove('show'), 2600);
  }
  function relatedPackage(action) {
    if (action.pkg && PACKAGES[action.pkg]) return action.pkg;
    const requestedTrade = action.trade || (['rent_crane', 'return_crane'].includes(action.op) ? 'structure' : null);
    const trade = requestedTrade === 'crane' ? 'structure' : requestedTrade;
    if (!trade) return null;
    const phases = { earth: ['SITE', 'EX', 'OUT'], structure: ['FD', 'ST', 'TR'], finish: ['FA', 'OUT'] }[trade];
    const candidates = Object.values(PACKAGES).filter((def) => {
      const pkg = state.packages[def.id];
      return pkg?.startDay && !pkg.doneDay && phases.includes(def.phases[pkg.phaseIdx]);
    });
    candidates.sort((a, b) => Number(state.packages[b.id].priority === 'high') - Number(state.packages[a.id].priority === 'high') || a.id.localeCompare(b.id));
    return candidates[0]?.id || (trade === 'earth' && !state.packages.P01.doneDay ? 'P01' : 'P02');
  }
  const EVENT_SCENE_PACKAGES = Object.freeze({ E01: 'P01', E02: 'P02', E18: 'P12', E20: 'P02', E21: 'P15', E22: 'P06', E26: 'P02' });
  function eventScenePackage(event) {
    if (EVENT_SCENE_PACKAGES[event.id]) return EVENT_SCENE_PACKAGES[event.id];
    if (event.pkg && PACKAGES[event.pkg]) return event.pkg;
    if (event.id === 'E23' || event.id === 'E19') {
      const facade = Object.keys(PACKAGES).find(id => {
        const p = state.packages[id];
        return !p.doneDay && PACKAGES[id].phases[p.phaseIdx] === 'FA' && !p.wait;
      });
      if (facade) return facade;
    }
    const active = Object.keys(PACKAGES).filter((id) => state.packages[id].startDay && !state.packages[id].doneDay);
    active.sort((a, b) => Number(state.packages[b].priority === 'high') - Number(state.packages[a].priority === 'high') || a.localeCompare(b));
    return active[0] || (state.packages.P01.doneDay ? 'P02' : 'P01');
  }
  const story=storyCamera(core.camera,cameraRig.controls);
  function updateTrailView(){
    if(!trailView) return;
    const status=trailSceneStatus(state);
    if(story.id==='E03'&&!status.well) status.well='protected';
    trailView.update(status);
  }
  function frameStory(id,pkgId){
    if(demoMode || echoTrial || !pkgId || innerWidth<880 ||
       matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    const b=PACKAGES[pkgId]?.buildings.map(key=>BUILDINGS.find(x=>x.id===key)).find(Boolean);
    const part=b?.parts[0];
    const focus=part ? new THREE.Vector3(part.cx,id==='E20'?b.height:b.height*.38,part.cz) : new THREE.Vector3(0,0,50);
    if(id==='E05'||id==='E08'){
      const table=core.scene.getObjectByName('camp-table');
      if(!table?.parent.visible || siteDay(state)<26 || siteDay(state)>=640)return false;
      table.getWorldPosition(focus);focus.y=1.06;
    }
    if(id==='E03' && trailView){
      updateTrailView();
      focus.copy(trailView.landmark());focus.y=1;
    }
    if(!story.begin(id,focus,document.getElementById('modal-mask'))) return false;
    cameraRig.pan.clear();
    updateTrailView();
    return true;
  }
  const canvas = core.renderer.domElement;
  const gardenView = createTermGardenView(core.scene);
  // 临时配电点：惊蛰动手题的接线现场与雨中回响共用。它是剧情摆件，只在题目和回响镜头里显示；
  // 那块地第 40 天起是校门楼的基坑，所以正式局用完就要收起来。
  const echoView = createEchoSiteView(core.scene);
  let taskOpen = false;
  const trailView = demoMode ? null : createTrailSceneView(core.scene, core.camera, canvas);
  let canvasPointerDown = null;
  core.renderer.domElement.addEventListener('pointerdown', (e) => {
    canvasPointerDown = { x: e.clientX, y: e.clientY, button: e.button };
  });
  document.addEventListener('click', (e) => {
    if (e.target !== canvas || e.button !== 0 || !canvasPointerDown) return;
    // 刚用鼠标点画面退出原片镜头：这一下只负责回到工地，不算点选楼
    if (performance.now() - cineExitedAt < 400) return;
    const down = canvasPointerDown;
    canvasPointerDown = null;
    if (down.button !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;   // 拖动镜头不算点选
    // 巡检进行中：点隐患
    if (inspectionSession && !inspectionPanel.finished) {
      const hit = inspectionView.pick(e.clientX, e.clientY, canvas.getBoundingClientRect(), core.camera);
      if (hit && findHazard(inspectionSession, hit.id)) {
        inspectionView.markFound(hit.id);
        inspectionPanel.found(hit.kind);
        audio.play('sfx_radio_click.mp3', 'sfx', 0.9);   // 点中一处隐患：一声"嗒"
        // 6 处全部找到就出结果，不让玩家干等倒计时走完
        if (inspectionCompleted(inspectionSession)) { finishAttempt(inspectionAttempts, inspectionResult(inspectionSession), true); inspectionPanel.finish(); }
      } else audio.play('sfx_type.mp3', 'sfx', 0.35);   // 点空了：轻轻一声，让点击有回应
      return;
    }
    // 台风抢险进行中：点塔吊、工棚、集合点
    if (prepSession && !prepPanel.finished) {
      const hit = prepView.pick(e.clientX, e.clientY, canvas.getBoundingClientRect(), core.camera);
      if (hit && handleTarget(prepSession, hit.id)) {
        prepView.markDone(hit.id);
        shadowDirty = true;
        prepPanel.handled();
        audio.play('sfx_radio_click.mp3', 'sfx', 0.9);   // 点中一样：一声"嗒"
        // 三样都点完就出结果，不让玩家干等倒计时走完
        if (prepCompleted(prepSession)) { finishAttempt(prepAttempts, prepLevel(prepSession), true); prepPanel.finish(); }
      } else audio.play('sfx_type.mp3', 'sfx', 0.35);   // 点空了：轻轻一声
      return;
    }
    // 接线题进行中：点三维配电箱上的器材或端子，与点面板按钮等效。
    if (taskOpen) {
      // 点中配电箱上的器材或端子：一声"嗒"；没点中、或手里没拿器材点端子：轻轻一声
      if (termCard.pickInScene(echoView.pick(e.clientX, e.clientY, canvas.getBoundingClientRect(), core.camera))) audio.play('sfx_radio_click.mp3', 'sfx', 0.9);
      else audio.play('sfx_type.mp3', 'sfx', 0.35);   // 没点中器材或端子：轻轻一声
      return;
    }
    if (echoTrial) return;
    if (homeVisible || endingStarted || (state.events.active && !deferred()) || modal.visible || camFly.flying) return;
    if (inspectTrailAt(e.clientX, e.clientY)) { audio.play('sfx_radio_click.mp3', 'sfx', 0.9); return; }   // 点中寻迹标记：一声"嗒"
    const hit = picker.lastHit;
    if (!hit || !hit.pkg) { audio.play('sfx_type.mp3', 'sfx', 0.35); return; }   // 点空：轻轻一声
    const b = BUILDINGS.find((x) => x.id === hit.bid);
    if (!b) return;
    const center = new THREE.Vector3(b.parts[0].cx, 10, b.parts[0].cz);
    cancelViewReturn();
    camFly.flyTo(center, 150);
    audio.play('sfx_radio_click.mp3', 'sfx', 0.9);   // 点中一栋楼：一声"嗒"
    // 工地调度（T24）：点楼打开指派面板
    dispatchPanel.open(hit.pkg);
  });

  // 画质档位
  function setQuality(q) {
    appliedQuality = q;
    applyRenderQuality(q);
  }

  // 游戏 UI
  const gameUi = document.createElement('div');
  gameUi.id = 'game-ui';
  let echoCue = null;
  gameUi.classList.toggle('echo-chapter', echoTrial);
  echoCue = document.createElement('div');
  echoCue.id = 'echo-site-cue';
  echoCue.setAttribute('role', 'status');
  echoCue.hidden = true;
  gameUi.appendChild(echoCue);
  document.body.appendChild(gameUi);
  // 影片式的画面文字（章节卡、字幕、竖排标语、原片镜头的底栏）。只显示，不改任何数值。
  // 章节卡亮着的几秒里只留它自己：左下字幕和顶部标签都让开，三处文字不同屏
  const cineOverlay = createCineOverlay(gameUi, { onCard: (on) => gameUi.classList.toggle('cine-card', on) });
  // 点击反馈：界面上所有按钮和可点击的元素，按下时缩小变亮，点击时有一圈波纹和一声"嗒"。
  // 监听器装在 document.body 上：事件卡、结局页、评分页这些弹层有的直接挂在 body 下，不在 gameUi 里面。
  const clickFeedback = installClickFeedback(document.body, audio);
  const objectives = !chapterTrial && !demoMode && !debug && !q.has('jump')
    ? createSiteObjectives(gameUi, state, { focus: (id) => focusPackage(id, 160) }) : null;
  const hudMain = document.createElement('div');
  hudMain.id = 'hud-main';
  const hudScene = document.createElement('div');
  hudScene.id = 'hud-scene';
  hudMain.append(hudScene, commandBadge);
  gameUi.appendChild(hudMain);

  // 宽屏上现场目标条和调度提醒浮在顶栏下面（见 game.css 末尾），要按顶栏的实际高度定位：
  // 顶栏高度随内容变，写死数值会在换行时压到顶栏上。
  // 顶栏在下面才创建（createHud），所以每次都现取元素，不能在创建前缓存。
  let lastHudTopH = -1;
  function syncHudTopHeight() {
    const top = document.getElementById('hud-top');
    const h = top ? Math.round(top.getBoundingClientRect().height) : 0;
    if (h === lastHudTopH || h <= 0) return;
    lastHudTopH = h;
    gameUi.style.setProperty('--hud-top-h', `${h}px`);
  }
  window.addEventListener('resize', syncHudTopHeight);

  const toast = createToast(gameUi);
  let speed = echoTrial ? ECHO_TRIAL.speed : demoMode ? 3 : 1;
  let lastNonZeroSpeed = speed;
  let speedRevision = 0;
  let clearRadioHint = () => {};
  let trailApproach = false;
  let homeVisible = false;
  let homeCamera = null;
  const hud = createHud(gameUi, state, (s) => { changeSpeed(s, true); }, {
    onSettings: settingsPanel.open,
    onHome() {
      void openGameHome();
    },
    onAlmanac() { almanac.toggle(); },
    canDelegate: () => !judgeChapter && assistance() !== 'off',
    onSteward() { toggleSteward(); },
  });
  hud.setSpeed(speed);
  // manual 为 true 表示玩家自己选了速度（顶栏按钮、键盘、调试接口）；
  // 对讲发送、招人引导、动手玩法这些自动暂停不算，否则玩法结束后不会恢复速度。
  function changeSpeed(value, manual = false) {
    speedRevision++;
    if (manual) manualSpeedRevision++;
    speed = value;
    if (value > 0) { lastNonZeroSpeed = value; clearRadioHint(); trailApproach = false; }
    hud.setSpeed(value);
  }
  let manualSpeedRevision = 0;
  // 动手玩法进行中：玩家的速度快捷键不生效（玩法结束后要恢复开始前的速度）
  const handsOnActive = () => !!(prepSession || trussSession || inspectionSession || pourSession || pumpSession || craneSession || excSession);

  const packagesPanel = createPackagesPanel(hudMain, state, (pkgId) => {
    focusPackage(pkgId);
  }, (pkgId, level) => {
    const r = execute(state, { op: 'set_priority', pkg: pkgId, level });
    if (r.ok) { toast.show(r.summary); saveNow(); }
  });

  const metricsPanel = createMetricsPanel(hudMain, state, (trade, delta) => {
    const op = delta > 0 ? (trade === 'crane' ? 'rent_crane' : 'hire') : (trade === 'crane' ? 'return_crane' : 'dismiss');
    const r = execute(state, { op, trade, n: Math.abs(delta) });
    toast.show(r.ok ? r.summary : r.human);
    if (!r.ok) clickFeedback.reject();   // 招满了、钱不够等：按钮抖一下并响一声"不行"，否则点了没反应会像坏了
    if (r.ok) saveNow();
    if (r.ok && delta > 0 && speed === 0) {
      const { incoming } = trade === 'crane' ? state.cranes : state.crews[trade];
      const day = Math.min(...incoming.map((batch) => batch.arrive));
      radio.setHint(SITE_GUIDANCE.resumeHint.replace('{day}', day));
    }
  }, (key, value) => {
    const r = execute(state, { op: 'set_policy', key, value });
    toast.show(r.ok ? r.summary : r.human);
    if (!r.ok) clickFeedback.reject();
    else saveNow();
  }, () => {
    const previous=speed;
    changeSpeed(0);
    const revision=speedRevision;
    return ()=>{if (revision===speedRevision) changeSpeed(previous);};
  }, judgeChapter ? JUDGE_CHAPTER.endDay : Infinity, () => {
    toast.show('已按工程优先级重新指派');
    saveNow();
  });

  // 界面状态类：样式规则靠这些类决定各提示的位置和显隐。
  // 不用 :has() 选择器——它作用于整个界面根节点，界面里任何一处 DOM 变化都会让浏览器
  // 重新检查整棵树，实测造成 0.8–2.3 秒的卡顿。这里每 0.1 秒同步一次，只在变化时改类名。
  const uiStateNames = ['st-almanac', 'st-book', 'st-objectives', 'st-overlay', 'st-judge', 'st-guidance', 'st-metrics', 'st-packages', 'st-handson', 'st-reminder'];
  const uiState = { current: '' };
  function syncUiState() {
    const flags = {
      'st-almanac': !!document.querySelector('#almanac-mask'),
      'st-book': !!document.querySelector('#campus-book-mask'),
      'st-objectives': (() => { const n = document.querySelector('#site-objectives'); return !!n && !n.hidden; })(),
      'st-overlay': !!document.querySelector('#modal-card, #consequence-card, #trail-scene-mask, #term-card.trail'),
      'st-judge': !!judgeBar && !judgeBar.el.hidden,
      'st-guidance': siteGuidance.classList.contains('show'),
      'st-metrics': hudMain.dataset.metrics === 'open',
      'st-packages': hudMain.dataset.packages === 'open',
      'st-handson': !!document.querySelector('#typhoon-prep:not([hidden]), #truss-lift:not([hidden]), #inspection:not([hidden]), #concrete-pour:not([hidden]), #pit-pump:not([hidden]), #tower-crane:not([hidden]), #excavator:not([hidden])'),
      'st-reminder': !!dispatchReminder && !dispatchReminder.el.hidden,
    };
    const next = uiStateNames.filter((name) => flags[name]).join(' ');
    if (next === uiState.current) return;
    uiState.current = next;
    for (const name of uiStateNames) gameUi.classList.toggle(name, flags[name]);
  }
  // 状态类必须跟着界面刷新一起同步：只在玩家点"指派"时同步的话，
  // 打开节气册、弹出事件卡、展开侧栏都不会加上对应的类，各提示会叠在一起。
  function syncUiStateNow() {
    uiState.current = '';
    syncUiState();
  }

  // 工地调度（T24）：点楼指派。指派走 commands.execute，和对讲里的指令同一套规则。
  const dispatchPanel = createDispatchPanel(hudMain, state, {
    onAssign(command) {
      const r = execute(state, command);
      toast.show(r.ok ? r.summary : r.human);
      if (r.ok) { tutorialCheck(state); saveNow(); }
      dispatchPanel.update(allocate(state));
      judgeBar?.update();
      syncUiStateNow();
    },
    onPriority(pkgId, level) {
      const r = execute(state, { op: 'set_priority', pkg: pkgId, level });
      toast.show(r.ok ? r.summary : r.human);
      if (r.ok) saveNow();
      dispatchPanel.update(allocate(state));
    },
  });

  const compactPanels = addCompactPanelControls(gameUi, hudMain);
  // 校园志：这所学校里将来有什么。只读工程包的完工状态，不判定规则。
  const campusBook = createCampusBook({
    toolbar: gameUi.querySelector('.compact-panels'),
    host: gameUi,
    getCampus: () => Object.fromEntries(Object.keys(PACKAGES).map((id) => {
      const pkg = state.packages[id];
      return [id, { done: !!pkg.doneDay, doneDay: pkg.doneDay }];
    })),
    getStones: () => readStones(),
    onCine: () => toggleCine(),
    onOpen: () => syncUiStateNow(),
    onClose: () => syncUiStateNow(),
  });
  const cueTimers = new WeakMap();
  function highlightTutorial(target) {
    if (!target) return;
    clearTimeout(cueTimers.get(target));
    target.classList.add('tutorial-highlight');
    cueTimers.set(target, setTimeout(() => target.classList.remove('tutorial-highlight'), 5000));
  }
  function locateDispatch(target) {
    gameUi.classList.remove('collapsed');
    compactPanels.selectPanel('metrics');
    target.row.scrollIntoView({ block: 'nearest' });
    target.focus.focus({ preventScroll: true });
    highlightTutorial(target.row);
  }
  const dispatchReminder = createDispatchReminder(({ trade }) => {
    const target = metricsPanel.target(trade);
    if (target) locateDispatch({ ...target, focus: target.add || target.focus });
  }, ({ id }) => {
    (state.tutorial.dispatchDismissed ||= []).push(id);
    updateDispatchReminder();
    saveNow();
  });
  hudMain.before(dispatchReminder.el);

  // 引导条的说明：和调度提醒同一个说法——这个工种有几个工作面、已有几个、还缺几个
  function guidanceMessage(trade, missing) {
    const name = TRADES[trade].name;
    if (trade === 'crane') return `有楼在盖主体，塔吊还缺 ${missing} 台。没有塔吊，主体施工的工效要打三折；到“现场调度”租，或点下面的按钮。`;
    const where = { earth: '场平、开挖和室外工程', structure: '基础、主体和网架', finish: '外装' }[trade];
    return `${where}需要${name}，还缺 ${missing} 个。下单后 5 天进场。`;
  }
  // 引导按钮上的字：这次招几个
  function guidanceAction(trade, n) {
    return trade === 'crane' ? `租 ${n} 台塔吊并继续` : `招 ${n} 个${TRADES[trade].name}并继续`;
  }
  function updateDispatchReminder() {
    const reminder = assistance() === 'full' && !chapterTrial && !stewardOn(state) && !modal.visible && !(state.events.active && !deferred()) && !siteGuidance.classList.contains('show')
      ? nextDispatchReminder(state) : null;
    dispatchReminder.update(reminder);
    metricsPanel.setGuide(reminder?.trade ?? null);
  }

  // 动手题：规则层按接线结果判定，结算与选项完全相同；三维配电箱同步画线，通电后按结果亮灯。
  function chooseTask(eventId, wiring) {
    const r = applyTask(state, eventId, wiring);
    if (r.ok) {
      audio.stopSpeech('event');
      radio.addLine('system', [r.quiz.verdict, r.quiz.effect || r.quiz.explain].filter(Boolean).join('：'));
      tutorialCheck(state);
      saveNow();
    }
    return r;
  }

  function chooseEvent(eventId, key, speech = '') {
    const r = applyChoice(state, eventId, key, speech);
    if (r.ok) {
      if(story.id){story.stop();updateTrailView();}
      if (eventId === deferredEventId) deferredEventId = null;
      audio.stopSpeech('event');
      // 弹出角色回话
      if (r.reply) radio.addLine(r.reply.npc, r.reply.text, { typewriter: true });
      if (trailView && r.quiz?.correct && TRAIL_SPOTS.some((spot) => spot.clue === eventId)) {
        r.quiz.followUp = TRAIL_SCENE_TEXT.nextClue;
      }
      // 显示事件结算效果（toast 摘要）；节气卡在卡片上直接讲解，这里只留一条对讲记录
      if (r.quiz) radio.addLine('system', [r.quiz.verdict, r.quiz.effect || r.quiz.explain].filter(Boolean).join('：'));
      else if (r.decision && !demoMode) {
        const receipt = managerReceipt(r.decision);
        toast.show(receipt);
        radio.addLine('system', receipt);
      } else toast.show('已记录你的选择');
      if (eventId === 'E01' || eventId === 'E02' || r.quiz) tutorialCheck(state);
      saveNow();
    } else {
      toast.show(r.error || '选择失败');
    }
    return r;
  }
  // 动手玩法（台风抢险、网架吊装、巡检）开始时都暂停时间，结束后要恢复成开始前的速度。
  // 玩家在玩法期间自己调过速度就不覆盖他的选择（玩法期间快捷键已停用，所以只可能是玩法前后的操作）。
  let handsOnResume = null;
  function pauseForHandsOn() {
    // 已有恢复记录说明上一个玩法还没收尾：不覆盖它，但仍要把时间停住。
    // 不能用 handsOnActive() 判断：调用它的 start*For 已经把自己的会话变量设好了。
    if (!handsOnResume) handsOnResume = { speed, revision: manualSpeedRevision };
    changeSpeed(0);
    radio.collapse();   // 动手玩法期间对讲收起来，不占画面
  }
  function resumeAfterHandsOn() {
    if (handsOnResume && manualSpeedRevision === handsOnResume.revision) changeSpeed(handsOnResume.speed);
    handsOnResume = null;
  }
  // 键盘类动手玩法的按键归玩法所有：焦点停在输入框里也生效。
  // 原来"焦点在输入框里就不抢键"——玩家点过一次对讲输入框之后，A/D/W/S/Q/E 全被输入框吃掉，
  // 画面上看起来就是塔吊完全没反应（实测：点输入框后按 Q，吊钩高度 2 米纹丝不动）。
  // 玩法进行中把焦点从任何控件上拿掉：输入框会吃掉字母，按钮会被空格 / 回车再点一次
  // （空格在浇筑和抽水里是"出料"）。按键照样拦截，字母不会进输入框。
  function blurFieldFocus() {
    const el = document.activeElement;
    if (el && el !== document.body && el !== canvas && typeof el.blur === 'function') el.blur();
  }
  function claimHandsOnKey(e) {
    blurFieldFocus();
    e.preventDefault();
    if (!e.repeat) audio.play('sfx_radio_click.mp3', 'sfx', 0.5);   // 按下按键：一声"嗒"（和界面点击同一个音，轻一点；按住不放的自动重复不响）
  }
  // 玩法进行中又打开了别的面板（设置、事件卡、节气册）时不动机器。
  // 不用 modal.visible：它把节气册、回响队列也算进去，吊装进行中事件本身是激活的，会把按键全拦掉。
  function otherPanelOpen() {
    return homeVisible || settingsPanel.visible || modal.visible;
  }
  // R：回到当前玩法的默认机位（转了视角找不到方向时用）。相机的 R / T 在玩法期间已停用（见 controls.js）。
  function resetHandsOnView() {
    const view = craneSession ? craneView : excSession ? excView : trussSession ? trussView : pourSession ? pourView : pumpSession ? pumpView : null;
    if (!view || camFly.flying) return false;   // 镜头正在飞：按住 R 的重复按键不再打断它
    // 飞行会直接写相机位置，之前加在相机上的跟随偏移随之作废：从这里重新记账，结束时才不会多退一段
    followCam.k = followCam.x * 0.18;
    followCam.applied = 0;
    const shot = view === craneView || view === excView ? machineShot() : { center: view.center, from: view.cameraFrom };
    camFly.flyTo(shot.center, 46, 0.5, shot.from);
    return true;
  }

  // 台风限时抢险（T24）：E04 / E17 不再弹三选一，玩家在限时内处理场景里的塔吊、工棚和撤人。
  // 无人演示和调试快进仍按选项键作答。
  const TYPHOON_EVENTS = Object.freeze({ E04: 'typhoon1', E17: 'typhoon2' });
  const TYPHOON_PREP_OPTION = Object.freeze({ full: 'A', partial: 'B', none: 'C' });   // 三档对应的原选项键
  const prepView = createTyphoonPrepView(core.scene);
  const prepAttempts = startAttempts();   // 机会次数（HANDSON_ATTEMPTS）：限时内没做完时可以"再试一次"
  const prepPanel = createTyphoonPrepPanel(gameUi, {
    onFinish: () => finishTyphoonPrep(),
    onRetry: () => { if (nextAttempt(prepAttempts) !== null) startTyphoonPrepFor(state.events.active, true); },
    attempts: () => attemptStatus(prepAttempts),
  });
  let prepSession = null, prepLeftMs = 0;   // 剩余毫秒，按帧时间递减
  // 台风抢险和巡检要按名字去场景里找塔吊和工棚。读档、章节试玩、调试快进进来时，场景还停在加载时预热用的
  // "全部建成"状态（塔吊已拆、工棚已撤），而玩法在第一帧就开始了——不先同步就会一样都找不到，
  // 面板上只剩"撤人"一项，点一下就算"全面防台"。连续游玩时场景每帧都刷新，不会遇到。
  function syncSceneForScan() {
    core.updateScene((b) => vis.get(b.id), performance.now() / 1000, { night: 0, siteDay: siteDay(state), machinery: siteMachinery(state, allocate(state), bidToPkg, null) });
  }
  function startTyphoonPrepFor(eventId, isRetry = false) {
    if (prepSession && !isRetry) return;   // 同一场台风只启动一次
    if (isRetry) { prepSession = null; prepView.hide(); prepPanel.hide(); }
    else rememberView();
    syncSceneForScan();
    const { cranes, camps } = scanTyphoonTargets(core.scene);
    // 撤人集合点放在校门内、喷泉和校石之间的空地上（z=210）：原来在 (0,60)，那里是教学楼，
    // 第二次台风时教学楼已经建成，集合点被埋在楼里看不到。
    const targets = prepView.start({ cranes, camps, muster: { x: 0, z: 210 } });
    prepSession = startTyphoonPrep(targets);
    prepSession.cranes = Object.fromEntries(cranes.map((c, i) => ['crane' + i, c.userData.siteKey]));
    shadowDirty = true;
    prepLeftMs = TYPHOON_PREP_SECONDS * 1000;
    prepPanel.start(prepSession, TYPHOON_PREP_SECONDS);
    // 抢险时把会挡住目标的界面收起来：调度面板、调试面板
    dispatchPanel.setVisible(false);
    document.querySelector('#debug-panel')?.style.setProperty('display', 'none');
    radio.addLine('zhou', fill(TYPHOON_PREP_TEXT.alarm, { seconds: TYPHOON_PREP_SECONDS }), { typewriter: true });
    audio.play('sfx_alarm.mp3', 'sfx', 1);
    camFly.flyTo(prepView.center(), prepView.radius(), isRetry ? 0.5 : 0.9);
    pauseForHandsOn();
  }
  function finishTyphoonPrep() {
    if (!prepSession) return;
    resumeAfterHandsOn();
    const eventId = state.events.active;
    const session = prepSession;
    prepSession = null;
    prepView.hide();
    prepPanel.hide();   // 两条路径（玩家点"继续"、调试接口）都把面板收起来
    flyBack();
    dispatchPanel.setVisible(true);
    document.querySelector('#debug-panel')?.style.removeProperty('display');
    if (!Object.hasOwn(TYPHOON_EVENTS, eventId)) return;
    // 完成度换算成原来的三档，再按档位对应的原选项键结算：
    // 费用、旗标、记忆、台词全部沿用原事件，游戏数值不变。
    const level = prepLevel(session);
    const settled = settleHandsOn(state, eventId, TYPHOON_PREP_OPTION[level]);
    if (!settled) return;
    state.flags[TYPHOON_EVENTS[eventId] + 'Cranes'] = session.done.map(id => session.cranes[id]).filter(Boolean);
    shadowDirty = true;
    radio.addLine('system', prepSummary(session));
    if (settled.result.reply) radio.addLine(settled.result.reply.npc, settled.result.reply.text, { typewriter: true });
    audio.stopSpeech('event');
    saveNow();
  }

  // 网架吊装（T24）：E18 不再弹三选一，玩家亲手开吊车把 6 段网架吊到位。
  // 结果换算成原来的选项键结算，费用、记忆、台词沿用原事件。无人演示和调试快进仍按选项键作答。
  const trussView = createTrussLiftView(core.scene, { x: 351, z: -133 });
  // 机会次数（TRUSS_ATTEMPTS）：限时内 6 段没放满时玩家可以"再试一次"，从头开始；放满了或机会用完按最后一次的结果结算。
  // lastAttempt 记上一次的结果，重来时面板上说明差在哪。
  let trussAttempt = 1, lastTrussAttempt = null;
  const trussPanel = createTrussLiftPanel(gameUi, {
    onFinish: (key) => finishTrussLift(key),
    onRetry: () => { if (trussSession) { lastTrussAttempt = { result: trussSession.result, placed: trussSession.placed.length, total: TRUSS_SEGMENTS, bumps: trussSession.bumps }; startTrussLiftFor(true); } },
  });
  let trussSession = null;
  const trussKeys = { left: false, right: false, up: false, down: false, lift: false, lower: false };
  const TRUSS_KEYMAP = Object.freeze({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyQ: 'lift', KeyE: 'lower' });
  // 方向键按"当前画面朝向"换算：玩家转动镜头后，按 ↑ 仍然是往画面远处走、→ 往画面右边走。
  // 做法：取镜头在水平面上的前方 f 和右方 r，把四个按键合成一个水平方向 d，
  // 再投影到规则层的两个轴上（规则层 x = 画面初始的右，z = 画面初始的近）。
  // 镜头正俯视时水平前方长度接近 0，退回"不转镜头"的初始方向，避免除以零。
  const trussFwd = new THREE.Vector3(), trussRight = new THREE.Vector3();
  function trussKeysForCamera() {
    if (!trussKeys.up && !trussKeys.down && !trussKeys.left && !trussKeys.right) return trussKeys;
    core.camera.getWorldDirection(trussFwd);
    trussFwd.y = 0;
    if (trussFwd.lengthSq() < 1e-6) return trussKeys;
    trussFwd.normalize();
    trussRight.set(-trussFwd.z, 0, trussFwd.x);   // 水平右方 = 前方绕 y 轴转 90°
    const f = Number(trussKeys.up) - Number(trussKeys.down), r = Number(trussKeys.right) - Number(trussKeys.left);
    const dx = trussFwd.x * f + trussRight.x * r, dz = trussFwd.z * f + trussRight.z * r;
    // 换算成规则层的按键：哪个轴的分量大就按哪个轴（只允许四个正方向，规则层没有斜向按键）
    const T = 0.38;
    return {
      left: dx < -T, right: dx > T, up: dz < -T, down: dz > T,
      lift: trussKeys.lift, lower: trussKeys.lower,
    };
  }
  function startTrussLiftFor(isRetry = false) {
    if (trussSession && !isRetry) return;
    // 风力取当天天气：晴天 0.2，阴天 0.4，雨天 0.8
    const windByWeather = { sunny: 0.2, cloudy: 0.3, overcast: 0.4, fog: 0.3, light_rain: 0.7, heavy_rain: 0.9, storm: 1, typhoon: 1, heat: 0.2, cold: 0.5, humid: 0.3 };
    if (isRetry) {
      // 重来：上一次的会话收掉（不结算），机会次数加一，从头开始
      audio.motor('amb_truss_motor.mp3', 0);
      trussSession = null;
      trussView.hide();
      trussPanel.hide();
      trussAttempt++;
    }
    if (!isRetry) rememberView();
    trussSession = startTrussLift(windByWeather[state.weather.today.type] ?? 0.4, trussAttempt);
    trussView.show();
    trussView.sync(trussSession);
    core.constr.setManualTruss?.(true);
    shadowDirty = true;
    for (const key of Object.keys(trussKeys)) trussKeys[key] = false;
    trussPanel.start(trussSession, { last: isRetry ? lastTrussAttempt : null });
    dispatchPanel.setVisible(false);
    document.querySelector('#debug-panel')?.style.setProperty('display', 'none');
    blurFieldFocus();
    cameraRig.pan?.setKeyboardEnabled(false);   // 方向键归吊钩
    cameraRig.setViewShortcutsEnabled?.(false);   // 相机的 R / T 停用，R 改为回到吊装默认机位
    // 镜头先飞到屋顶南侧上方俯视（规则层的 ↑ = 画面远处）。之后玩家可以自由转动镜头：
    // 方向键按当前画面朝向换算（见 frameBody 里的 trussKeysForCamera），转了视角也不会按反。
    camFly.flyTo(trussView.center, 60, 0.9, trussView.cameraFrom);
    if (!isRetry) radio.addLine('li', TRUSS_LIFT_TEXT.brief, { typewriter: true });
    pauseForHandsOn();
  }
  function finishTrussLift(optionKey) {
    if (!trussSession) return;
    resumeAfterHandsOn();
    const eventId = state.events.active;
    const score = trussStatus(trussSession);
    trussSession = null;
    trussView.hide();
    trussPanel.hide();
    flyBack();
    // 事件结算后这一局的吊装结束；机会次数留给下一次触发时重新开始
    trussAttempt = 1;
    lastTrussAttempt = null;
    audio.motor('amb_truss_motor.mp3', 0);   // 玩法结束：卷扬机声停掉
    core.constr.setManualTruss?.(false);
    shadowDirty = true;
    cameraRig.pan?.setKeyboardEnabled(true);   // 方向键还给相机
    if (!camFly.flying) cameraRig.controls.enabled = true;   // 镜头飞回玩法开始前的位置时，由飞行器到位后放开
    cameraRig.setViewShortcutsEnabled?.(true);
    dispatchPanel.setVisible(true);
    document.querySelector('#debug-panel')?.style.removeProperty('display');
    // 调试接口可能已经结算过（事件不再是 E18）：不重复结算
    if (eventId !== 'E18' || !optionKey) return;
    const settled = settleHandsOn(state, 'E18', optionKey);
    if (!settled) return;
    radio.addLine('system', trussReport(score, settled.key));
    if (settled.result.reply) radio.addLine(settled.result.reply.npc, settled.result.reply.text, { typewriter: true });
    audio.stopSpeech('event');
    saveNow();
  }
  window.addEventListener('keydown', (e) => {
    if (!trussSession || trussPanel.finished) return;
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === 'KeyR') { if (!otherPanelOpen()) { e.preventDefault(); resetHandsOnView(); } return; }
    const key = TRUSS_KEYMAP[e.code];
    if (!key) return;
    // 打开了设置、事件卡或节气册时不动吊钩。
    if (otherPanelOpen()) return;
    claimHandsOnKey(e);   // 按键归吊钩：焦点停在输入框里也生效（输入框失焦）
    trussKeys[key] = true;
  });
  window.addEventListener('keyup', (e) => {
    const key = TRUSS_KEYMAP[e.code];
    if (key) trussKeys[key] = false;
  });
  window.addEventListener('blur', () => { for (const key of Object.keys(trussKeys)) trussKeys[key] = false; });

  // 混凝土浇筑（E24 寒潮）和基坑抽水（E07 梅雨泡坑）：不再弹三选一，玩家用键盘亲手操作。
  // 结果换算成原事件的选项键结算，费用、记忆、台词都沿用原事件。无人演示和调试快进仍按选项键作答。
  // 两个玩法共用一套按键：← → 左右移动，按住空格出料（抽水）。
  const HANDSON_KEYS = Object.freeze({ ArrowLeft: 'left', ArrowRight: 'right', Space: 'pour' });
  const handsOnKeys = { left: false, right: false, pour: false };
  let handsOnGame = null;   // 'pour' | 'pump' | null：当前进行的是哪个玩法
  const pourView = createConcretePourView(core.scene, POUR_SITE);
  const pumpView = createPitPumpView(core.scene, PUMP_SITE);
  // 机会次数（HANDSON_ATTEMPTS）：限时内没做完时可以"再试一次"，从头开始；做完了或机会用完按结果结算
  const pourAttempts = startAttempts(), pumpAttempts = startAttempts();
  const pourPanel = createHandsOnPanel(gameUi, {
    id: 'concrete-pour', text: POUR_TEXT,
    onFinish: (key) => finishHandsOn('E24', key),
    onRetry: () => retryHandsOn('E24'),
    attempts: () => attemptStatus(pourAttempts),
  });
  const pumpPanel = createHandsOnPanel(gameUi, {
    id: 'pit-pump', text: PUMP_TEXT,
    onFinish: (key) => finishHandsOn('E07', key),
    onRetry: () => retryHandsOn('E07'),
    attempts: () => attemptStatus(pumpAttempts),
  });
  let pourSession = null, pumpSession = null;
  // 这一次结束了：记下结果和"限时内做完了没有"。没做完还能重来时面板显示"再试一次"；否则点"继续"照常结算
  const noteHandsOnResult = (attempts, session, completed) => finishAttempt(attempts, session.result, completed);
  function retryHandsOn(eventId) {
    const attempts = eventId === 'E24' ? pourAttempts : pumpAttempts;
    if (nextAttempt(attempts) === null) return;   // 不能重来（做完了或机会用完）
    if (eventId === 'E24') startPourFor(true); else startPumpFor(true);
  }
  function startPourFor(isRetry = false) {
    if (pourSession && !isRetry) return;
    // E24 是寒潮事件：混凝土凝得快，限时更短
    if (isRetry) { pourSession = null; pourView.hide(); }
    if (!isRetry) rememberView();
    pourSession = startConcretePour(true);
    handsOnGame = 'pour';
    pourView.show();
    pourView.sync(pourSession);
    pourPanel.start(pourSession, pourReadout);
    blurFieldFocus();
    startCameraFollow();
    // 重来时界面已经收好、时间已经暂停，镜头不用再飞一遍，也不重复念开场白
    if (isRetry) { camFly.flyTo(pourView.center, 46, 0.3, pourView.cameraFrom); return; }
    beginHandsOn(pourView, 'li', POUR_TEXT.brief);
  }
  function startPumpFor(isRetry = false) {
    if (pumpSession && !isRetry) return;
    // 雨势按当天天气：小雨 0.6，大雨 1.2，暴雨 2。
    // 这个事件是"梅雨泡坑"，玩法期间画面上一定要在下雨。正常对局里它由"连续 3 天下雨"触发，当天就是雨天；
    // 但调试、读档或者别的入口触发时当天可能不是雨天（实测出现过雾天），这时按大雨处理，并把当天的天气设成大雨，
    // 游戏自己的雨丝和阴沉的天色才会出来。只改当天的天气，不改种子和之后的天气预报。
    const rainByWeather = { light_rain: 0.6, heavy_rain: 1.2, storm: 2, typhoon: 2 };
    const rain = rainByWeather[state.weather.today.type];
    if (rain === undefined) {
      state.weather.today = { ...state.weather.today, type: 'heavy_rain' };
    }
    if (isRetry) { pumpSession = null; pumpView.hide(); }
    if (!isRetry) rememberView();
    pumpSession = startPitPump(rain ?? 1.2);
    handsOnGame = 'pump';
    pumpView.show();
    pumpView.sync(pumpSession, performance.now() / 1000, core.camera);
    pumpPanel.start(pumpSession, pumpReadout);
    blurFieldFocus();
    startCameraFollow();
    if (isRetry) { camFly.flyTo(pumpView.center, 46, 0.3, pumpView.cameraFrom); return; }
    beginHandsOn(pumpView, 'li', PUMP_TEXT.brief);
  }

  // 塔吊吊装（E27）和挖掘机出土（E28）：同样是亲手操作，但操控维度更多——
  // 塔吊要同时管回转、变幅、起升三个动作，挖掘机要管回转、大臂、铲斗。
  // 作业面是游戏层自建的临时摆件（塔吊、挖掘机、土堆、卡车），玩法结束后收起。
  // 作业面放在校园南侧的空地上（半径 45 米内没有校园物件的位置，按场景里的物件包围盒查过）。
  // 第一版放在 (60, 180) 和 (-260, 120)，画面里混进了校园里原有的灯杆和围挡。
  const CRANE_SITE = { x: 250, z: -250 }, EXC_SITE = { x: 550, z: -350 };
  const craneView = createTowerCraneView(core.scene, CRANE_SITE);
  const excView = createExcavatorView(core.scene, EXC_SITE);
  const craneAttempts = startAttempts(), excAttempts = startAttempts();
  const cranePanel = createMachinePanel(gameUi, {
    ...machineInput(true),
    id: 'tower-crane', text: CRANE_TEXT,
    onFinish: (key) => finishMachine('E27', key),
    onRetry: () => retryMachine('E27'),
    attempts: () => attemptStatus(craneAttempts),
  });
  const excPanel = createMachinePanel(gameUi, {
    ...machineInput(false),
    id: 'excavator', text: EXC_TEXT,
    onFinish: (key) => finishMachine('E28', key),
    onRetry: () => retryMachine('E28'),
    attempts: () => attemptStatus(excAttempts),
  });
  function retryMachine(eventId) {
    const attempts = eventId === 'E27' ? craneAttempts : excAttempts;
    if (nextAttempt(attempts) === null) return;   // 不能重来（做完了或机会用完）
    if (eventId === 'E27') startCraneFor(true); else startExcFor(true);
  }
  let craneSession = null, excSession = null, settleSeconds = 0;
  let craneZoomWas = null;   // 塔吊开始前的镜头最近距离，结束时还回去
  // 挖掘机的按键：回转 A/D、大臂 W/S、铲斗 Q/E
  const MACHINE_KEYS = Object.freeze({
    KeyA: 'slewLeft', KeyD: 'slewRight', KeyW: 'up', KeyS: 'down', KeyQ: 'close', KeyE: 'open',
  });
  const machineKeys = { slewLeft: false, slewRight: false, up: false, down: false, close: false, open: false };
  // 塔吊的按键：按画面方向走（A / D 左右、W / S 前后）、Q / E 升降。大臂的回转和小车的前后由规则层自己分解
  const CRANE_KEYS = Object.freeze({ KeyA: 'left', KeyD: 'right', KeyW: 'forward', KeyS: 'back', KeyQ: 'hoistUp', KeyE: 'hoistDown' });
  const craneKeys = { left: false, right: false, forward: false, back: false, hoistUp: false, hoistDown: false };
  // 画面方向（世界平面上的单位向量）：按键和读数都按它换算，转了视角之后"左"还是画面左边
  const craneAxes = { right: { x: 1, z: 0 }, forward: { x: 0, z: -1 } };
  const craneFwd = new THREE.Vector3();
  function updateCraneAxes() {
    core.camera.getWorldDirection(craneFwd);
    craneFwd.y = 0;
    if (craneFwd.lengthSq() < 1e-6) return;   // 正俯视：保持上一次的方向
    craneFwd.normalize();
    craneAxes.forward.x = craneFwd.x; craneAxes.forward.z = craneFwd.z;
    craneAxes.right.x = -craneFwd.z; craneAxes.right.z = craneFwd.x;
  }
  function machineShot(top = false) {
    const crane = !!craneSession;
    const site = crane ? CRANE_SITE : EXC_SITE;
    const rect = document.querySelector('.mach:not([hidden]) .mach-rail').getBoundingClientRect();
    const bottom = rect.width > innerWidth * 0.8;
    const insets = {
      left: bottom ? 0.045 : (rect.right + 14) / innerWidth, right: 0.04,
      top: Math.min(0.22, (crane?40:65) / innerHeight), bottom: bottom ? 1 - (rect.top - 12) / innerHeight : (crane ? .102 : .07)
    };
    const points = crane ? craneKeyPoints() : [
      [-1,0,-14],[1,3.6,-14],[0,0,16.5],[0,3,12],[0,7,9],[0,7,-8],
      [0,11,0],[0,10,5],[0,10,-5],[9,1,0],[-9,1,0],[6,9,0]
    ].map(([x,y,z])=>({x,y,z}));
    if (crane && !top) points.push({x:0,y:33,z:0});
    const pivot = crane ? new THREE.Vector3(15,9,6) : new THREE.Vector3(0,3,0);
    const view = crane ? {...CRANE_VIEW,azimuth:1.24} : {azimuth:0.20,pitch:0.51};
    if (top) { view.pitch = 1.36; view.azimuth = crane ? Math.PI / 2 : 0; }
    const frame = fitMachineShot(core.camera.fov,innerWidth/innerHeight,insets,points,pivot,view);
    const base = new THREE.Vector3(site.x,0,site.z);
    return {center:frame.target.add(base),from:frame.position.add(base)};
  }
  function machineInput(crane) {
    // 每个输入源独立记账，松开鼠标时不能把还按着的键盘键一起清掉。
    const held = new Set();
    const map = () => crane ? CRANE_KEYS : MACHINE_KEYS;
    const input = () => crane ? craneKeys : machineKeys;
    return {
      keys: k => input()[map()['Key'+k]],
      clear() {
        held.clear();
        for (const key of Object.keys(input())) input()[key] = false;
      },
      press(k,down,keyboard=false) {
        const id = (keyboard?'k':'p')+k;
        if (down) held.add(id); else held.delete(id);
        input()[map()['Key'+k]]=held.has('k'+k)||held.has('p'+k);
      },
      canPress: () => !otherPanelOpen() && !homeVisible,
      reset:resetHandsOnView,
      overview() {
        const shot = machineShot(true);
        camFly.flyTo(shot.center,46,0.5,shot.from);
      },
      home() {
        (crane ? cranePanel : excPanel).pause();
        audio.motor(crane?'amb_truss_motor.mp3':'amb_excavator.mp3',0);
        void openGameHome();
      }
    };
  }
  function startCraneFor(isRetry = false) {
    if (craneSession && !isRetry) return;
    // 风力取当天天气：晴天 0.2，阴天 0.4，雨天 0.8（和网架吊装同一套）
    const windByWeather = { sunny: 0.2, cloudy: 0.3, overcast: 0.4, fog: 0.3, light_rain: 0.7, heavy_rain: 0.9, storm: 1, typhoon: 1, heat: 0.2, cold: 0.5, humid: 0.3 };
    if (isRetry) { craneSession = null; craneView.hide(); }
    if (!isRetry) rememberView();
    craneSession = startTowerCrane(windByWeather[state.weather.today.type] ?? 0.4);
    handsOnGame = 'crane';
    if (!isRetry) craneZoomWas = cameraRig.controls.minDistance;   // 重来时不覆盖开始前记下的值
    cameraRig.controls.minDistance = CRANE_ZOOM_MIN;   // 平时最近 40 米，塔吊期间放开到 16 米
    cameraRig.controls.enableDamping = false;          // 拖完就停：松手后的阻尼滑行在找落点时让人头晕
    craneView.show();
    craneView.sync(craneSession);
    cranePanel.start(craneSession, craneReadout);
    blurFieldFocus();
    gameUi.classList.add('crane-play');   // 对讲记录收起来，作业面占满画面
    // 塔吊和挖掘机不用"镜头跟随"：那套跟随每帧把相机写回固定机位，鼠标拖不动视角（实测拖 300 像素后被拉回原位）。
    // 玩家可以自由转动视角找落点；按 R 回到默认机位（相机的 R / T 由 beginHandsOn 停用）。
    if (isRetry) { const shot = machineShot(); camFly.flyTo(shot.center, 46, 0.3, shot.from); return; }
    beginHandsOn(craneView, 'chen', CRANE_TEXT.brief, machineShot());
  }
  function startExcFor(isRetry = false) {
    if (excSession && !isRetry) return;
    if (isRetry) { excSession = null; excView.hide(); }
    if (!isRetry) rememberView();
    excSession = startExcavator();
    handsOnGame = 'exc';
    if (!isRetry) craneZoomWas = cameraRig.controls.minDistance;
    cameraRig.controls.minDistance = 10;
    cameraRig.controls.enableDamping = false;
    excView.show();
    excView.sync(excSession);
    excPanel.start(excSession, excReadout);
    blurFieldFocus();
    const shot = machineShot();
    if (isRetry) { camFly.flyTo(shot.center, 46, 0.3, shot.from); return; }
    beginHandsOn(excView, 'liu', EXC_TEXT.brief,shot);
  }
  function finishMachine(eventId, optionKey) {
    const session = eventId === 'E27' ? craneSession : excSession;
    if (!session) return;
    resumeAfterHandsOn();
    const active = state.events.active;
    if (eventId === 'E27') { craneSession = null; craneView.hide(); cameraRig.controls.enableDamping = true; } else { excSession = null; excView.hide(); }
    cameraRig.controls.enableDamping = true;
    handsOnGame = null;
    cameraRig.controls.minDistance = craneZoomWas ?? 40;
    flyBack();
    for (const key of Object.keys(machineKeys)) machineKeys[key] = false;
    for (const key of Object.keys(craneKeys)) craneKeys[key] = false;
    gameUi.classList.remove('crane-play');
    cameraRig.pan?.setKeyboardEnabled(true);
    cameraRig.setViewShortcutsEnabled?.(true);
    if (!camFly.flying) cameraRig.controls.enabled = true;   // 镜头飞回玩法开始前的位置时，由飞行器到位后放开
    dispatchPanel.setVisible(true);
    document.querySelector('#debug-panel')?.style.removeProperty('display');
    if (active !== eventId || !optionKey) return;
    const settled = settleHandsOn(state, eventId, optionKey);
    if (!settled) return;
    const text = eventId === 'E27' ? CRANE_TEXT : EXC_TEXT;
    const actual = eventId === 'E27' ? craneStatus(session) : excavatorStatus(session);
    const detail = eventId === 'E27' ? fill(text.bumps, { n: actual.bumps }) : `洒落 ${actual.spills} 次`;
    radio.addLine('system', fill(text.progress, actual) + '，' + detail + '。' + text.result[settled.key]);
    if (settled.result.reply) radio.addLine(settled.result.reply.npc, settled.result.reply.text, { typewriter: true });
    audio.stopSpeech('event');
    saveNow();
  }
  function craneReadout(session) {
    return { st:craneStatus(session), step:craneHint(session), aim:craneAim(session,craneAxes), axes:craneViewAxes(craneAxes) };
  }
  function excReadout(session) {
    return { st:excavatorStatus(session), step:excavatorHint(session), axes:craneAxes };
  }
  window.addEventListener('keydown', (e) => {
    if (!handsOnGame || (handsOnGame !== 'crane' && handsOnGame !== 'exc')) return;
    const panel = handsOnGame === 'crane' ? cranePanel : excPanel;
    if (panel.finished || panel.paused || homeVisible || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === 'KeyR') { if (!otherPanelOpen()) { e.preventDefault(); resetHandsOnView(); } return; }
    const key = handsOnGame === 'crane' ? CRANE_KEYS[e.code] : MACHINE_KEYS[e.code];
    if (!key) return;
    if (otherPanelOpen()) return;
    claimHandsOnKey(e);
    panel.key(e.code.slice(-1), true);
  });
  window.addEventListener('keyup', (e) => {
    const craneKey = CRANE_KEYS[e.code], machineKey = MACHINE_KEYS[e.code];
    if (craneKey && craneSession) cranePanel.key(e.code.slice(-1),false);
    if (machineKey && excSession) excPanel.key(e.code.slice(-1),false);
  });
  window.addEventListener('blur', () => {
    if (craneSession) cranePanel.pause();
    if (excSession) excPanel.pause();
  });
  window.addEventListener('resize', () => {
    if (craneSession || excSession) resetHandsOnView();
  });
  // 镜头跟随：布料机 / 抽水管左右移动时，镜头的注视点和位置跟着小幅平移，画面有"跟着机器走"的感觉。
  // 偏移量是机器位移的 18%，所以玩家仍然看得全整个作业面。镜头飞到位之后才开始跟随（飞行途中不动）。
  // 跟随量按"这一步比上一步多走了多少"加到相机上，不把相机写回固定机位：
  // 原来每帧都把相机位置设成"基准位置 + 偏移"，玩家拖动视角的成果下一帧就被抹掉，视角转不动。
  // applied 记的是"此刻实际加在相机上的偏移"：玩法中途按 R 复位过视角后，镜头飞行会把之前的偏移抹掉，
  // 结束时只减掉实际还在的那一部分，镜头不会多退一段。
  const followCam = { active: false, x: 0, k: 0, applied: 0, wasFlying: false };
  function startCameraFollow() {
    followCam.active = false;
    followCam.x = 0;
    followCam.k = 0;
    followCam.applied = 0;
    followCam.wasFlying = false;
  }
  function updateCameraFollow(x) {
    if (camFly.flying) { followCam.wasFlying = true; return; }
    if (followCam.wasFlying) { followCam.wasFlying = false; followCam.applied = 0; }
    followCam.active = true;
    followCam.x += (x - followCam.x) * 0.08;   // 平滑地跟上机器
    const k = followCam.x * 0.18;
    const dk = k - followCam.k;
    followCam.k = k;
    followCam.applied += dk;
    core.camera.position.x += dk;
    cameraRig.controls.target.x += dk;
  }
  function stopCameraFollow() {
    if (!followCam.active) return;
    core.camera.position.x -= followCam.applied;
    cameraRig.controls.target.x -= followCam.applied;
    followCam.active = false;
  }
  // 两个玩法开始时共用的收尾：收起会挡画面的界面、锁住相机方向键、飞到机位、暂停时间
  function beginHandsOn(view, speaker, brief, shot = null) {
    const cam = shot || { center: view.center, from: view.cameraFrom };
    dispatchPanel.setVisible(false);
    document.querySelector('#debug-panel')?.style.setProperty('display', 'none');
    cameraRig.pan?.setKeyboardEnabled(false);   // 方向键归布料杆 / 抽水管
    cameraRig.setViewShortcutsEnabled?.(false);   // 相机的 R / T 停用，R 改为回到默认机位
    camFly.flyTo(cam.center, 46, 0.9, cam.from);
    radio.addLine(speaker, brief, { typewriter: true });
    pauseForHandsOn();
  }
  function finishHandsOn(eventId, optionKey) {
    const session = eventId === 'E24' ? pourSession : pumpSession;
    if (!session) return;
    resumeAfterHandsOn();
    const active = state.events.active;
    if (eventId === 'E24') { pourSession = null; pourView.hide(); } else { pumpSession = null; pumpView.hide(); }
    handsOnGame = null;
    stopCameraFollow();   // 先撤掉跟随加在镜头上的偏移，再飞回玩法开始前的位置
    flyBack();
    // 现场的循环声（出料声、水泵声）停掉：两份都归零，不管是哪个玩法
    audio.motor('amb_pour_flow.mp3', 0);
    audio.motor('amb_pump_run.mp3', 0);
    for (const key of Object.keys(handsOnKeys)) handsOnKeys[key] = false;
    cameraRig.pan?.setKeyboardEnabled(true);   // 方向键还给相机
    cameraRig.setViewShortcutsEnabled?.(true);
    if (!camFly.flying) cameraRig.controls.enabled = true;   // 镜头飞回玩法开始前的位置时，由飞行器到位后放开
    dispatchPanel.setVisible(true);
    document.querySelector('#debug-panel')?.style.removeProperty('display');
    // 调试接口可能已经结算过（事件不再是这个事件）：不重复结算
    if (active !== eventId || !optionKey) return;
    const settled = settleHandsOn(state, eventId, optionKey);
    if (!settled) return;
    const text = eventId === 'E24' ? POUR_TEXT : PUMP_TEXT;
    const actual = eventId === 'E24' ? pourStatus(session) : pumpStatus(session);
    radio.addLine('system', fill(text.progress, actual) + '。' + text.result[settled.key]);
    if (settled.result.reply) radio.addLine(settled.result.reply.npc, settled.result.reply.text, { typewriter: true });
    audio.stopSpeech('event');
    saveNow();
  }
  // 面板读数：把规则层的状态换成屏幕上的文字
  function pourReadout(session) {
    const st = pourStatus(session);
    const index = st.cell;
    const r = POUR_TEXT.readout;
    let gaugeText;
    if (index < 0) gaugeText = r.offSlab;
    else {
      const fill = session.cells[index];
      gaugeText = fill > POUR_MAX ? r.over : fill >= POUR_MIN ? r.enough : fill > 0.01 ? r.filling.replace('{pct}', String(Math.round(fill * 100))) : r.empty;
    }
    const warn = index >= 0 && session.cells[index] > POUR_MAX;
    return {
      left: st.left, step: pourHint(session),
      stats: `${fill(POUR_TEXT.progress, { good: st.good, total: st.total })} · ${fill(POUR_TEXT.overflow, { n: st.over })}`,
      gauge: [{ text: gaugeText, ok: index >= 0 && cellOk(session.cells[index]), warn }],
      extra: POUR_TEXT.range,
    };
  }
  function pumpReadout(session) {
    const st = pumpStatus(session);
    const level = st.rain < 0.6 ? PUMP_TEXT.rain.light : st.rain < 1.3 ? PUMP_TEXT.rain.normal : PUMP_TEXT.rain.heavy;
    // 最深的一处积水（还没到安全线的）
    const worst = st.levels.reduce((best, l, i) => (l > best.level ? { level: l, i } : best), { level: -1, i: 0 });
    const safe = worst.level <= PUMP_SAFE_LEVEL;
    return {
      left: st.left, step: pumpHint(session),
      stats: fill(PUMP_TEXT.progress, { safe: st.safe, total: st.total }),
      gauge: [
        { text: level, ok: false },
        { text: fill(PUMP_TEXT.level.high, { pct: Math.round(worst.level * 100) }), ok: safe, warn: !safe },
      ],
    };
  }
  window.addEventListener('keydown', (e) => {
    if (handsOnGame !== 'pour' && handsOnGame !== 'pump') return;
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    const panel = handsOnGame === 'pour' ? pourPanel : pumpPanel;
    if (panel.finished) return;
    if (e.code === 'KeyR') { if (!otherPanelOpen()) { e.preventDefault(); resetHandsOnView(); } return; }
    const key = HANDSON_KEYS[e.code];
    if (!key) return;
    // 打开了设置、事件卡或节气册时不动
    if (otherPanelOpen()) return;
    claimHandsOnKey(e);   // 空格是"暂停"的快捷键，玩法期间归出料（抽水）；焦点在输入框里也归玩法
    handsOnKeys[key] = true;
  });
  window.addEventListener('keyup', (e) => {
    const key = HANDSON_KEYS[e.code];
    if (key) handsOnKeys[key] = false;
  });
  window.addEventListener('blur', () => { for (const key of Object.keys(handsOnKeys)) handsOnKeys[key] = false; });

  // 巡检找茬（T24）：E15 不再弹三选一，玩家在 90 秒内找出工地上的 6 处隐患。
  // 找到几处换算成原 E15 的选项键结算，安全值、费用、记忆都沿用原事件。无人演示和调试快进仍按选项键作答。
  const inspectionView = createInspectionView(core.scene);
  const inspectionAttempts = startAttempts();   // 机会次数（HANDSON_ATTEMPTS）：限时内没做完时可以"再试一次"
  const inspectionPanel = createInspectionPanel(gameUi, {
    onFinish: (key) => finishInspection(key),
    onRetry: () => { if (nextAttempt(inspectionAttempts) !== null) startInspectionFor(true); },
    attempts: () => attemptStatus(inspectionAttempts),
  });
  let inspectionSession = null, inspectionLeftMs = 0;   // 剩余毫秒，按帧时间递减
  function startInspectionFor(isRetry = false) {
    if (inspectionSession && !isRetry) return;
    if (isRetry) { inspectionSession = null; inspectionView.hide(); inspectionPanel.hide(); }
    syncSceneForScan();
    const { camps } = scanTyphoonTargets(core.scene);
    if (!isRetry) rememberView();
    const targets = inspectionView.start(siteDay(state), camps);
    inspectionSession = startInspection(targets);
    inspectionLeftMs = INSPECTION_SECONDS * 1000;
    inspectionPanel.start(inspectionSession, INSPECTION_SECONDS);
    dispatchPanel.setVisible(false);
    document.querySelector('#debug-panel')?.style.setProperty('display', 'none');
    radio.addLine('zhou', INSPECTION_TEXT.brief, { typewriter: true });
    audio.play('sfx_alarm.mp3', 'sfx', 0.6);
    camFly.flyTo(inspectionView.center(), inspectionView.radius(), 1.0);
    pauseForHandsOn();
  }
  function finishInspection(optionKey) {
    if (!inspectionSession) return;
    resumeAfterHandsOn();
    const eventId = state.events.active;
    const score = { found: inspectionSession.found.length, total: inspectionSession.targets.length };
    inspectionSession = null;
    inspectionView.hide();
    inspectionPanel.hide();
    flyBack();
    dispatchPanel.setVisible(true);
    document.querySelector('#debug-panel')?.style.removeProperty('display');
    if (eventId !== 'E15' || !optionKey) return;
    const settled = settleHandsOn(state, 'E15', optionKey);
    if (!settled) return;
    radio.addLine('system', fill(INSPECTION_TEXT.progress, score) + '。' + INSPECTION_TEXT.result[settled.key]);
    if (settled.result.reply) radio.addLine(settled.result.reply.npc, settled.result.reply.text, { typewriter: true });
    audio.stopSpeech('event');
    saveNow();
  }

  // 评委章节（T24）：顶部目标条；第 210 天（或对局失败）结算评星，记入本机排行榜。
  const judgeBar = judgeChapter ? createJudgeBar(gameUi, state) : null;
  let judgeShown = false;
  function finishJudgeChapter() {
    if (judgeShown) return;
    judgeShown = true;
    changeSpeed(0);
    const score = judgeScore(state);
    const previous = readJudgeBoard();
    const { board, rank } = score.total === 0 ? { board: previous, rank: null } : placeOnBoard(previous, { total: score.total, stars: score.stars, day: state.day });
    const saved = !rank || writeJudgeBoard(board).ok;
    judgeBar?.hide();
    showJudgeResult(gameUi, score, saved ? board : previous, saved ? rank : null, {
      saved,
      onReplay: () => { location.href = titleChoiceUrl({ action: 'chapter', chapter: JUDGE_CHAPTER.id }); },
      onHome: () => { location.href = location.pathname; },
    });
  }
  if (judgeBar) { judgeBar.show(); judgeBar.update(); }

  // 剧本事件用原弹窗，节气卡和寻迹线索用节气卡；对外仍是一个 modal
  const eventModal = createModal(gameUi, chooseEvent);
  // 玩家在节气卡上点了"稍后选择"：事件保持待答，但卡片缩成小窗、不再挡住界面。
  let deferredEventId = null;
  const termCard = createTermCard(gameUi, chooseEvent, {
    onTask: chooseTask,
    onDefer(id) { deferredEventId = id; },
    onExpand() { deferredEventId = null; },
    onHidden() { deferredEventId = null; },
    onWiring(wiring, picked, submitted, judged) {
      if (!taskOpen) return;
      echoView.setWiring(wiring, submitted ? judged.faults.map((fault) => fault.tool) : null);
      // 手里拿着器材时亮出可以接的端子；空手时亮出还没用上的器材
      const lit = new Set();
      if (picked && !submitted) for (const terminal of taskTerminals) lit.add(`terminal:${terminal.id}`);
      else for (const tool of taskTools) if (!wiring[tool.id]) lit.add(`tool:${tool.id}`);
      echoView.setHighlight(lit);
      if (submitted) echoView.show(judged.correct ? 'ok' : 'risk');
    },
  });
  const taskTools = [], taskTerminals = [];
  const trailCard = createTrailSceneCard(gameUi, { onClose: () => { trailApproach = false; } });
  const almanac = createAlmanac(gameUi, state, trailView ? {
    onTrailLocate(id) {
      trailView.update(trailSceneStatus(state));
      const center = trailView.pointOf(id);
      if (!center) return;
      changeSpeed(0);
      almanac.close();
      trailApproach = true;
      canvas.tabIndex = 0;
      canvas.setAttribute('aria-label', TRAIL_SCENE_TEXT.map);
      camFly.flyTo(center, 47);
      canvas.focus();
      toast.show(TRAIL_SCENE_TEXT.map);
    },
    onTrailRelation() {
      almanac.close();
      trailCard.relation((choice) => {
        const result = resolveTrailScene(state, choice);
        if (result === 'complete') {
          saveNow();
          radio.addLine('huang', TRAIL_SCENE_TEXT.memory, { typewriter: true });
          toast.show(TRAIL_SCENE_TEXT.done);
          trailView.update(trailSceneStatus(state));
        }
        return result;
      });
    },
  } : {});
  function inspectTrailAt(x, y) {
    const id = trailView?.pick(x, y);
    if (!id) return false;
    const spot = trailSceneStatus(state).spots.find((item) => item.id === id && item.available);
    if (!spot) return false;
    trailCard.observe(spot, () => {
      if (!observeTrailSpot(state, id)) return;
      trailView.update(trailSceneStatus(state));
      saveNow();
      toast.show(TRAIL_SCENE_TEXT.checked);
    });
    return true;
  }
  canvas.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || homeVisible || endingStarted || (state.events.active && !deferred()) || modal.visible || camFly.flying) return;
    const rect = canvas.getBoundingClientRect();
    if (inspectTrailAt(rect.left + rect.width / 2, rect.top + rect.height / 2)) { audio.play('sfx_radio_click.mp3', 'sfx', 0.9); e.preventDefault(); }
  });
  const consequenceQueue = [];
  let consequenceResume = null;
  let echoArriving = false, echoFocused = null;
  let progressWithheld = false;   // 上一次进度款是否被扣发，用来只在状态变化时播报
  const oralUnlocked = [];        // 这一帧解锁的口述，先攒着，汇成一条提示
  let rainPourSaid = false;
  // 队伍和塔吊多出来了、没活干却照付日费：李工对每种提醒一次（退掉之后又多出来才再提醒）。
  // 资金一路透支最常见的原因：引导条按工作面补人，工作面只增不减，主体阶段结构队 14 个、塔吊 17 台，
  // 之后大多数日子用不上这么多。提醒里直接带"退掉"的按钮，对讲收起时也点得到。
  const idleSaid = new Set();
  function dismissIdle(notice) {
    if (!idleStillCurrent(state, notice)) { radio.update(); return; }
    const {trade, extra:n} = notice;
    const r = execute(state, trade === 'crane' ? { op: 'return_crane', n } : { op: 'dismiss', trade, n });
    if (!r.ok) { toast.show(r.human); return r; }
    toast.show(r.summary);
    radio.addLine('system', fill(FINANCE_TEXT.idleDone, { n: r.n, trade: TRADES[trade].name, cost: Math.round(r.n * TRADES[trade].dailyCost * 10) / 10 }), { typewriter: true });
    saveNow();
    return r;
  }
  function updateIdleNotice(assignments) {
    if (demoMode || stewardOn(state) || assistance() !== 'full') return;
    const list = idleNotices(state, assignments);
    // 不再多出来的工种：清掉"已经说过"，之后它再闲置还能再提醒
    const live = new Set(list.map((idle) => idle.trade));
    for (const trade of [...idleSaid]) if (!live.has(trade)) idleSaid.delete(trade);
    for (const idle of list) {
      if (idleSaid.has(idle.trade)) continue;
      idleSaid.add(idle.trade);
      radio.addLine('li', fill(FINANCE_TEXT.idle[idle.trade], { faces: idle.faces, have: idle.have, n: idle.extra, cost: idle.cost }), {
        typewriter: true,
        current: () => assistance() === 'full' && !stewardOn(state) && !prepSession && idleStillCurrent(state,idle),
        action: {
          label: fill(idle.trade === 'crane' ? FINANCE_TEXT.idleAction.crane : FINANCE_TEXT.idleAction.crew, { n: idle.extra, trade: TRADES[idle.trade].name }),
          run: () => dismissIdle(idle),
        },
      });
    }
  }
  const consequenceCard = createConsequenceCard(gameUi, {
    onContinue(output) { showNextConsequence(output); },
    onRemedy(output, remedy) {
      const result = remedy.key === 'safety'
        ? rescueSafety(state, output.term)
        : remedy.key === 'transplant_care' ? rescueTransplant(state)
          : execute(state, { op: 'emergency', key: remedy.key });
      toast.show(result.ok ? result.summary : result.human || result.error);
      if (result.ok) { radio.addLine(output.speaker, '措施收到，我盯着落实。', { typewriter: true }); saveNow(); }
      showNextConsequence(output);
    },
  });
  function closeSceneOverlays() {
    eventModal.hide();
    termCard.hide();
    almanac.close();
    trailCard.close();
    closeTask();
  }
  // 打开动手题：显示配电箱、镜头正对箱体。无人演示按选项键作答，不走这里。
  // 常规镜头最近 40 米；配电点显示期间允许贴近到十几米，接线时点得准端子，雨里也看得清线和闸刀。
  let siteMinDistance = null;
  function allowCloseUp() {
    if (siteMinDistance === null) siteMinDistance = cameraRig.controls.minDistance;
    cameraRig.controls.minDistance = 6;
  }
  function restoreDistance() {
    if (siteMinDistance === null) return;
    cameraRig.controls.minDistance = siteMinDistance;
    siteMinDistance = null;
  }
  function openTask(ev) {
    // 接线题开始前记下镜头：卡片关闭、配电箱收起时飞回。做题期间镜头要是被别处接管（工程包完工的定位等），就不飞回。
    if (!taskOpen) rememberView(true);
    taskOpen = true;
    taskTools.length = 0; taskTerminals.length = 0;
    for (const tool of ev.card.task.tools) taskTools.push(tool);
    for (const terminal of ev.card.task.terminals) taskTerminals.push(terminal);
    echoView.setWiring({});
    echoView.setHighlight(null);
    echoView.showTask();
    shadowDirty = true;
    allowCloseUp();
    const shot = echoView.framing(window.innerWidth < 700 ? ECHO_SHOTS.narrow : ECHO_SHOTS.wide);
    camFly.flyTo(shot.frame, 0, ECHO_SHOTS.wide.seconds, shot.from);
  }
  function closeTask() {
    if (!taskOpen) return;
    taskOpen = false;
    echoView.setHighlight(null);
    if (!echoTrial) echoView.hide();
    shadowDirty = true;
    // 配电箱收起来了：镜头回到做题之前的位置；常规的最近距离等镜头到位再恢复（飞行途中不拦）
    if (echoView.outcome() === undefined) flyBack(restoreDistance);
  }
  // 把玩家当时的接法摆回配电点。隐患未排除时错的线是红色；补救后现场已按补救方案重接，线恢复器材本色，
  // 只留指示灯和闸刀表示结果。返回是否真的显示或换了状态（用来决定要不要重算阴影）。
  function showJingzheSite(outcome) {
    const record = state.termTasks?.jingzhe;
    const before = echoView.outcome();
    const unsafe = record && ['risk', 'miss'].includes(outcome);
    echoView.setWiring(record?.wiring || {}, unsafe ? faultyTools(taskFor('jingzhe'), record.wiring) : null);
    echoView.show(outcome);
    return before !== outcome;
  }
  // 惊蛰回响先落到配电点：显示玩家的接法，镜头转过去，等镜头到了再出回响卡。
  // 每一条回响（先预警、后补救兑现或事故）都重新走一遍；镜头已在配电点时不再飞。
  // 短章有"雨前决定 / 雨中现场 / 记住结果"三步提示；正式局只在回响卡上标出这是现场。
  function stageEchoSite(output) {
    if (echoFocused === output) return true;
    if (echoArriving !== output) {
      // 新的一条回响：先把现场摆成它的结果；镜头已经在配电点时不再飞
      const hadSite = echoView.outcome() !== undefined;
      echoArriving = output;
      closeSceneOverlays();
      allowCloseUp();
      if (showJingzheSite(output.outcome)) shadowDirty = true;
      echoCue.textContent = hadSite ? `${ECHO_TEXT.scene} · ${ECHO_TEXT.statuses[output.outcome].light}` : ECHO_TEXT.arriving;
      echoCue.hidden = false;
      if (hadSite) { echoFocused = output; return true; }
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const shot = echoView.framing(window.innerWidth < 700 ? ECHO_SHOTS.narrow : ECHO_SHOTS.wide);
      rememberView(true);   // 回响镜头结束、摆件收起后，镜头回到这里（期间被别处接管就不回）
      camFly.flyTo(shot.frame, 0, reduced ? 0.14 : ECHO_SCENE.seconds, shot.from);
      return false; // 队列保持未消费，模拟继续暂停，直到镜头实际抵达。
    }
    if (camFly.flying) return false;
    echoFocused = output;
    return true;
  }
  function echoPresentation(output, status) {
    const choice = echoTrialChoice(state);
    const scene = `${ECHO_TEXT.scene} · ${status.light}`;
    echoCue.textContent = scene;
    echoCue.dataset.outcome = output.outcome;
    echoView.show(output.outcome);
    return {
      ...status, scene, step: ECHO_TEXT.phases.site, choice: choice?.label,
      choiceHeading: ECHO_TEXT.before, now: ECHO_TEXT.today, remedyLabel: ECHO_TEXT.repair,
      nextLabel: output.outcome === 'risk' ? ECHO_TEXT.skipRepair : ECHO_TEXT.followSite,
    };
  }
  function showNextConsequence(output) {
    if (consequenceCard.visible) return;
    const queued = consequenceQueue[0];
    const isJingzhe = queued?.term === 'jingzhe' && !demoMode;
    const trialStatus = echoTrial && isJingzhe ? ECHO_TEXT.statuses[queued.outcome] : null;
    if (isJingzhe && !stageEchoSite(queued)) return;
    const next = consequenceQueue.shift();
    if (!next && output && consequenceResume) {
      if (manualSpeedRevision === consequenceResume.revision) changeSpeed(consequenceResume.speed);
      consequenceResume = null;
    }
    if (next) {
      closeSceneOverlays();
      const presentation = trialStatus ? echoPresentation(next, trialStatus) : null;
      if (!presentation && next.kind === 'planting') camFly.flyTo(gardenView.center, 44);
      else if (!presentation && next.pkg && next.term !== 'jingzhe') focusPackage(next.pkg, next.kind === 'drainage' ? 125 : 165);
      // 同一张卡的第二条回响（先预警、后补救兑现）镜头已在配电点，只需把现场摆成新的结果
      if (next.term === 'jingzhe' && !demoMode && !isJingzhe && showJingzheSite(next.outcome)) shadowDirty = true;
      const remedy = ['risk', 'miss'].includes(next.outcome) ? rescueForTerm(state, next.term) : null;
      consequenceCard.show(next, remedy, presentation);
      echoCue.hidden = true;
    } else if (!consequenceQueue.length && !echoTrial && !taskOpen && echoView.outcome() !== undefined) {
      echoView.hide();   // 正式局：回响看完就收起摆件，那块地之后是校门楼的基坑
      shadowDirty = true;
      flyBack(restoreDistance);
    }
  }
  function queueConsequence(output) {
    if (demoMode) {
      radio.addLine(output.speaker, output.text, { typewriter: true });
      return;
    }
    consequenceQueue.push({ ...output, pkgName: PACKAGES[output.pkg]?.name || '' });
    if (!consequenceResume) {
      consequenceResume = { speed, revision: manualSpeedRevision };
      changeSpeed(0);
    }
  }
  const modal = {
    show(event) { (event.kind ? termCard : eventModal).show(event); },
    hide() { deferredEventId = null; eventModal.hide(); termCard.hide(); consequenceCard.hide(); closeTask(); },
    // 缩成小窗的节气卡不算遮挡：遮罩不再拦截鼠标，游戏可以照常操作。
    get visible() { return eventModal.visible || (termCard.visible && !termCard.minimized) || almanac.visible || consequenceCard.visible || trailCard.visible || consequenceQueue.length > 0; },
  };
  // 事件仍在待答、但玩家选了稍后作答：推进、点楼、寻迹都放行；别的待处理事件继续排队。
  const deferred = () => deferredEventId !== null && state.events.active === deferredEventId;
  function updateSceneFocus() {
    if (echoTrial || demoMode) return;
    const active = state.events.active;
    const storm = eventModal.visible && (active === 'E04' || active === 'E17');
    const seenTrail = trailCard.visible || termCard.kind === 'trail';
    const focus = storm || seenTrail || taskOpen || consequenceCard.visible || consequenceQueue.length > 0
      || (trailApproach && !almanac.visible && !eventModal.visible && !termCard.visible);
    gameUi.classList.toggle('scene-focus', !!focus);
  }
  // 托管：新开的正式对局默认由玩家自己派工（T24 工地调度）；想省事随时在顶栏打开，交给李工
  if (state.steward === undefined && !debug && !demoMode && !chapterTrial) setSteward(state, false);
  if (judgeChapter || assistance() === 'off') setSteward(state, false);
  function toggleSteward() {
    if (judgeChapter) return toast.show('限时挑战需亲自调度，可查看李工推演');
    if (assistance() === 'off') return toast.show('挑战模式下由你亲自调度，托管已关闭');
    const on = setSteward(state, !stewardOn(state));
    radio.addLine('li', on ? STEWARD_TEXT.on : STEWARD_TEXT.off, { typewriter: true });
    if (isManagerDecision(state.events.active)) eventModal.updateDecision(stewardBriefing(state, getActiveEvent(state)));
    saveNow();
  }

  const roster = createRoster(gameUi, state);
  const radio = createRadio(gameUi, state, async (text) => {
    radio.addLine('player', text);
    state.stats.radioTotal++;
    // 发送时自动暂停，回话说完再按原来的速度继续。不再自动快进：下完指令就冲出去，玩家来不及看工地的反应。
    const prevSpeed = speed;
    const prevEvent = state.events.active;
    const waitingTrade = prevSpeed === 0 && siteGuidance.classList.contains('show') ? siteGuidance.dataset.trade : null;
    let arrivalDay = null;
    let requestedSpeed = null;
    const requestRevision = speedRevision + 1;
    changeSpeed(0);
    radio.setBusy(true);
    try {
      const result = await localRadio(state, text);
      const speedAction = result.actions.find((action) => action.op === 'speed');
      if (speedAction) requestedSpeed = Math.max(0, Math.min(3, Math.round(Number(speedAction.value) || 0)));
      const cameraAction = result.actions.find((action) => action.op === 'camera');
      const packageAction = result.actions.find((action) => ['set_priority', 'lock', 'unlock'].includes(action.op) && action.pkg);
      if (cameraAction) {
        cancelViewReturn();
        if (PACKAGES[cameraAction.target]) focusPackage(cameraAction.target, 150);
        else if (cameraAction.target === 'stone') camFly.flyTo(new THREE.Vector3(0, 4, 195), 100);
        else camFly.flyTo(new THREE.Vector3(0, 24, 80), 620);
      } else if (packageAction) focusPackage(packageAction.pkg);
      else {
        const resourceAction = result.actions.find((action) => ['hire', 'dismiss', 'set_count', 'rent_crane', 'return_crane'].includes(action.op));
        const pkgId = resourceAction ? relatedPackage(resourceAction) : null;
        if (pkgId) focusPackage(pkgId);
      }
      if (prevEvent && state.events.active !== prevEvent && result.actions.some((action) => action.op === 'answer_event')) {
        audio.stopSpeech('event');
        modal.hide();
        if (isManagerDecision(prevEvent)) saveNow();
      }
      // 每条回话由说话的人自己说；系统通知（节气判定等）用通知的样式
      for (const line of result.lines || [{ speaker: result.speaker, text: result.text }]) {
        radio.addLine(line.speaker, line.text, { typewriter: line.speaker !== 'system' });
      }
      if (result.valid) state.stats.radioValid++;
      if (result.valid && !state.events.active) tutorialCheck(state);
      const pending = waitingTrade === 'crane' ? state.cranes : state.crews[waitingTrade];
      if (pending?.incoming.length) {
        arrivalDay = Math.min(...pending.incoming.map((team) => team.arrive));
      }
      for (const suggestion of result.suggestions || []) {
        if (!suggestion.text || !suggestion.actions.length) continue;
        radio.addSuggestion(suggestion.text, () => {
          if (isManagerDecision(state.events.active)) { toast.show(MANAGER_DECISION_TEXT.clarify); return; }
          for (const action of suggestion.actions) {
            const result = execute(state, action);
            toast.show(result.ok ? result.summary : result.human);
          }
        });
      }
    } finally {
      radio.setBusy(false);
      // 请求期间的手动切速优先，迟到的 AI 回复不能把它覆盖。
      if (speedRevision === requestRevision) changeSpeed(requestedSpeed ?? prevSpeed);

      if (arrivalDay !== null && speed === 0) radio.setHint(SITE_GUIDANCE.resumeHint.replace('{day}', arrivalDay));
    }
  }, () => roster.toggle(), audio);
  if (demoMode) radio.setSticky(true);   // 无人演示：对讲一直展开，观众要看得到对话
  // Enter 打开对讲机。焦点在控件上时留给控件；焦点在画布上时留给寻迹的"Enter 检视"；动手玩法期间不抢按键。
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (radio.expanded || handsOnActive() || homeVisible || endingStarted || echoTrial) return;
    if (e.target === canvas || e.target.closest?.('input,textarea,select,button,summary,a,.crew-row,[contenteditable="true"]')) return;
    e.preventDefault();
    radio.expand();
    radio.inputEl.focus();
  });
  clearRadioHint = () => radio.setHint('');
  const demo = demoMode ? createDemo({
    state,
    radio,
    chooseEvent(id, key, speech = '') {
      const result = chooseEvent(id, key, speech);
      modal.hide();
      return result;
    },
  }) : null;

  // 没有对应工种时给出可执行的现场引导，避免玩家只看剧情让空地空转数百天。
  const siteGuidance = document.createElement('div');
  siteGuidance.id = 'site-guidance';
  siteGuidance.setAttribute('role', 'status');
  siteGuidance.innerHTML = '<strong></strong><span class="site-guidance-text"></span><div class="site-guidance-actions"><button data-mobilize></button><button data-later></button></div>';
  gameUi.appendChild(siteGuidance);
  const guidanceText = siteGuidance.querySelector('.site-guidance-text');
  const mobilizeButton = siteGuidance.querySelector('[data-mobilize]');
  const laterButton = siteGuidance.querySelector('[data-later]');
  siteGuidance.querySelector('strong').textContent = SITE_GUIDANCE.title;
  laterButton.textContent = SITE_GUIDANCE.later;
  let guidanceSnooze = { key: '', until: 0 };
  let guidancePause = { key: '', day: -Infinity };

  const notified = new Map();
  function signalNow() {
    const level = assistance();
    if (level === 'off' || level === 'full' || stewardOn(state) || prepSession) return null;
    return dispatchSignal(level, nextDispatchReminder(state)?.trade, state.stats.dispatchStall);
  }
  function updateSiteGuidance() {
    if (assistance() !== 'full') {
      siteGuidance.classList.remove('show');
      if (modal.visible || settingsPanel.visible || state.events.active) return;
      const signal = signalNow();
      if (!signal || state.day - (notified.get(signal) ?? -Infinity) < 30) return;
      notified.set(signal, state.day);
      const message = signal === 'stall'
        ? '工地已连续至少 7 天没有进展，请核查施工情况。'
        : TRADES[signal].name + '不足，部分工作面还在等待调度。';
      radio.addLine('li', message, { current: () => signalNow() === signal });
      return;
    }
    if (state.tutorial.fastStart === true) return;
    // 托管开着时李工会自己补队伍，不再弹“等施工队伍”
    // 引导和调度提醒用同一个判断：工地上有工作面却缺人（包括塔吊）。提示里带“还缺几个”。
    // 原来只在“这个工种一个队都没有”时才提示，招到 2 / 4 / 4 个之后就再也不提示了。
    const reminder = stewardOn(state) ? null : nextDispatchReminder(state);
    const trade = reminder?.trade || null;
    if (guidanceSnooze.key !== trade) guidanceSnooze = { key: trade, until: 0 };
    const eventReady = !!state.events.fired.E01 || debug || demoMode;
    const visible = !!trade && eventReady && state.phase === 'play' && !modal.visible && state.day >= guidanceSnooze.until;
    siteGuidance.classList.toggle('show', visible);
    if (!visible) return;
    if (siteGuidance.dataset.trade !== trade || Number(siteGuidance.dataset.missing) !== reminder.missing) {
      siteGuidance.dataset.missing = String(reminder.missing);
      siteGuidance.dataset.trade = trade;
      guidanceText.textContent = guidanceMessage(trade, reminder.missing);
      mobilizeButton.textContent = guidanceAction(trade, guidanceCount(trade));
    }
    const shouldPause = guidancePause.key !== trade || state.day - guidancePause.day >= 30;
    if (!debug && !demoMode && speed > 0 && shouldPause) {
      guidancePause = { key: trade, day: state.day };
      changeSpeed(0);
      // 引导条本身已经写明要做什么：不再叠一条 toast、一条楼栋提示（同一时间只让一条提示占用画面上方）
      radio.addLine('system', `${SITE_GUIDANCE.pause}${guidanceMessage(trade, reminder.missing)}`, { typewriter: true });
    }
  }

  // 引导按钮招多少人：按工地上实际的工作面算（一次最多招这么多）。
  // 原来固定招 2 / 4 / 4 个：照着做，到第 1199 天进度只有 36%，必败。
  function guidanceCount(trade) {
    const faces = openFaces(state, trade).total;
    const limit = Math.max(SITE_GUIDANCE[trade]?.n || 1, Math.min(trade === 'crane' ? 6 : 4, faces));
    const reminder = nextDispatchReminder(state);
    return reminder?.trade === trade ? Math.min(limit, reminder.missing) : 0;
  }
  mobilizeButton.addEventListener('click', () => {
    const trade = siteGuidance.dataset.trade;
    if (!trade) return;
    const n = guidanceCount(trade);
    if (!n) { updateSiteGuidance(); return; }
    const result = execute(state, trade === 'crane' ? { op: 'rent_crane', n } : { op: 'hire', trade, n });
    if (!result.ok) { toast.show(result.human); return; }
    toast.show(result.summary);
    radio.addLine('system', SITE_GUIDANCE.arrive, { typewriter: true });
    guidanceSnooze = { key: '', until: 0 };
    changeSpeed(lastNonZeroSpeed || 1);
    updateSiteGuidance();
  });
  laterButton.addEventListener('click', () => {
    guidanceSnooze = { key: siteGuidance.dataset.trade || '', until: state.day + 30 };
    siteGuidance.classList.remove('show');
    changeSpeed(lastNonZeroSpeed || 1);
  });

  async function openGameHome() {
    if (homeVisible || endingStarted || echoShown || judgeShown) return;
    if (cine.active) exitCine();
    homeVisible = true;
    trailApproach = false;
    gameUi.classList.remove('scene-focus');
    trailCard.close();
    trailView?.setVisible(false);
    gardenView.setEnabled(false);
    echoView?.hide();
    consequenceQueue.length = 0;
    consequenceResume = null;
    consequenceCard.hide();
    const resumeSpeed = speed;
    changeSpeed(0);
    saveNow();
    story.stop();
    homeCamera = {
      position: core.camera.position.clone(),
      target: cameraRig.controls.target.clone(),
      fov: core.camera.fov,
    };
    cameraRig.controls.enabled = false;
    cameraRig.pan?.clear();
    gameUi.style.display = 'none';
    tooltip.style.display = 'none';
    commandBadge.classList.remove('show');
    focusMarker.visible = false;
    audio.setScene('title');

    let choice;
    try {
      choice = await showTitle({
        panel: settingsPanel, live: chapterTrial ? null : state,
        shouldConfirmNew: () => readSave().ok,
        stones: readStones(),
        chapters: DEMO_CHAPTERS,
        onSettings: settingsPanel.open,
        onFilmChange: audio.setFilmActive,
      });
    } catch (error) {
      // 标题层出错时不能把游戏留在"界面隐藏、时间暂停"的状态：恢复原状，让玩家能继续。
      showGameError(error);
      core.camera.position.copy(homeCamera.position);
      cameraRig.controls.target.copy(homeCamera.target);
      cameraRig.controls.update();
      cameraRig.controls.enabled = true;
      gameUi.style.display = '';
      homeVisible = false;
      return;
    }
    if (chapterTrial || choice.action !== 'continue') {
      location.href = titleChoiceUrl(choice);
      return;
    }

    core.camera.position.copy(homeCamera.position);
    cameraRig.controls.target.copy(homeCamera.target);
    core.camera.fov = homeCamera.fov;
    core.camera.updateProjectionMatrix();
    cameraRig.controls.update();
    cameraRig.controls.enabled = true;
    core.renderer.shadowMap.needsUpdate = true;
    gameUi.style.display = '';
    homeVisible = false;
    trailView?.setVisible(true);
    gardenView.setEnabled(true);
    audio.setScene('build');
    clock.getDelta();
    changeSpeed(resumeSpeed);
  }

  // 表单控件保留原生 Tab、空格和数字键；画布上 Tab 收起面板，P 键打开档案。
  document.addEventListener('keydown', (e) => {
    if (settingsPanel.visible || homeVisible || endingStarted || e.repeat || e.ctrlKey || e.metaKey || e.altKey || echoTrial || e.target.closest?.('input,textarea,select,button,summary,.crew-row,[contenteditable="true"]')) return;
    if (e.key === 'Tab') {
      if (e.target === canvas || trailCard.visible || gameUi.classList.contains('scene-focus') || e.target.closest?.('.manager-decision')) return;
      e.preventDefault();
      gameUi.classList.toggle('collapsed');
      compactPanels.selectPanel('');
    } else {
      if (handsOnActive()) return;   // 动手玩法期间速度快捷键不生效，结束后恢复原速度
      if (e.code === 'Space') { e.preventDefault(); changeSpeed(speed === 0 ? lastNonZeroSpeed : 0, true); }
      else if (e.key.toLowerCase() === 'p') roster.toggle();
      else if (e.key.toLowerCase() === 'j') almanac.toggle();
      else if (['1', '2', '3'].includes(e.key)) changeSpeed(Number(e.key), true);
    }
  });

  // 速度档位：0 暂停，1/2/3 对应 SPEEDS
  let acc = 0;  // 小数天累加器
  const vis = new Map();
  const renderBuildings = echoTrial ? [] : BUILDINGS;  // b.id → 当前平滑后的 vday

  // 初始化 vis
  for (const b of BUILDINGS) vis.set(b.id, b.sched.ex0 - 1);

  // 建立 bid → pkg 的映射
  // 镜头不进楼：镜头离楼太近（进了楼体，或贴着墙、贴着屋面）时，把镜头挪到离所有楼都够远的位置，
  // 水平方向和注视点不变（沿球面升高，或沿视线后退，取挪动小的那个；见 camera-guard.js）。
  // 楼是逐层长起来的，只按已经建到的高度挡镜头。惊蛰短章不渲染校园里的楼，所以不挡。
  const buildingHeightNow = (b) => (echoTrial ? 0 : builtHeight(b, vis.get(b.id)));
  function keepCameraOutOfBuildings() {
    const c = cameraRig.controls;
    const out = pushCameraOut(c.target, core.camera.position, buildingHeightNow);
    if (!out.moved) return;
    core.camera.position.set(out.x, out.y, out.z);
    core.camera.lookAt(c.target);
  }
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
    if (saveEnabled && (state.phase === 'play' || state.phase === 'failed')) {
      const result = writeSave(state);
      lastSaveStatus = result.ok ? `已保存至第 ${state.day} 天` : '进度未保存';
      if (!result.ok && !saveFailed) toast.show('进度未保存，请检查浏览器存储空间后在设置中重试');
      saveFailed = !result.ok;
      return result;
    }
    return { ok: false };
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
  window.addEventListener('beforeunload', saveNow);

  let endingStarted = false;
  const endingReady = () => state.phase === 'failed' || state.milestones.M4.done;
  async function startEnding() {
    story.stop();
    radio.clearReminders();
    if (endingStarted) return;
    endingStarted = true;
    if (cine.active) exitCine();
    camFly.stop();   // 镜头可能正在飞回某个动手玩法开始前的位置：竣工演出要接管镜头，不能让它接着写
    // 先保存可恢复的终点，评分页成功显示后才收掉本局存档。
    const endingSave = saveNow().ok ? serializeState(state) : null;
    picker.dispose();
    trailCard.close();
    trailView?.setVisible(false);
    tooltip.style.display = 'none';
    commandBadge.classList.remove('show');
    focusMarker.visible = false;
    const failed = state.phase === 'failed';
    if (!failed && !state.flags._finalSettled) {
      finalSettlement(state);
      const bonus = earlyLateBonus(state);
      state.cash += bonus;
      if (bonus >= 0) state.otherIncome = (state.otherIncome || 0) + bonus;
      else state.spent.penalty -= bonus;
      state.flags._finalSettled = true;
    }
    const content = buildEnding(state);
    function wellMemory(){
      if(!trailView || !state.flags.well) return null;
      const status=trailSceneStatus(state);
      trailView.update({...status,plaque:status.well!=='buried',complete:false,
        spots:status.spots.map(spot=>({...spot,available:false}))});
      return {view:trailView,well:status.well};
    }
    content.stoneCandidates = offlineStoneCandidates(state, content);
    sessionTools.endingContent = content;
    sessionTools.endingStage = failed ? 'chronicle-wait' : 'completion';
    state.phase = 'ending';
    audio.setScene('ending');
    changeSpeed(0);
    modal.hide();
    gameUi.style.display = 'none';
    document.getElementById('ui').style.display = 'none';
    // 本局延时片：把这一局每 3 天记下的进度按顺序回放一遍（可跳过）
    if (!failed && timelapseDuration(state) > 0) await playTimelapse();
    // 竣工演出不再提供"直接看本局成果"的捷径按钮（用户要求去掉）；演出走完整流程。
    // 竣工对照图和"这局发生的事"原来只在捷径的评分页上显示，现在在正常流程的评分页上显示。
    if (!failed) await playCompletion(core, state, debug ? 6 : 1);
    if (!failed && state.milestones.M4.done) {
      try {
        if (saveEnabled && !debug && !demoMode && !chapterTrial && !judgeChapter && !q.has('jump')){
          rememberWell(state.flags.well);
          rememberDelivery(state);
        }
        const {playSchoolReel}=await import('./ui/arrival.js');
        await playSchoolReel(core,audio,state.milestones.M4.day || state.day,debug?6:1,wellMemory());
      } catch(error) { console.warn('校门镜头未完成，继续竣工回顾',error); }
    }
    if (!failed) {
      try { content.comparison = captureCampusComparison(core, state); } catch { content.comparison = null; }
    }
    try {
      content.screenshot = content.comparison?.after || core.renderer.domElement.toDataURL('image/png');
    } catch { content.screenshot = null; }
    sessionTools.endingStage = 'ending';

    content.delivery = failed ? null : [
      ['破土动工',1], ['场地交接',state.packages.P01.doneDay],
      ['主体封顶',state.milestones.M2.day], ['校园交付',state.milestones.M4.day]
    ].filter(([,day])=>day>0);
    await showEnding(content);
    sessionTools.endingStage = 'credits';
    // 片尾默认 45 秒（按住空格 10 倍速，回车 / Escape / 按钮直接跳过）；调试模式缩短到 12 秒
    await showCredits(content.credits, { duration: debug ? 12000 : 45000 });
    showScore(content, state, {
      showResults: true,
      onReplay: !failed && timelapseDuration(state)>0 ? async () => {
        await playTimelapse();
        if (state.milestones.M4.done) {
          const {playSchoolReel}=await import('./ui/arrival.js');
          await playSchoolReel(core,audio,state.milestones.M4.day || state.day,debug?6:1,wellMemory(),true);
        }
      } : null,
    });
    sessionTools.endingStage = 'score';
    if (saveEnabled && endingSave !== null) clearSaveIfUnchanged(endingSave);
    saveEnabled = false;
  }

  // 播放本局延时片：隐藏界面，按记录回放各楼进度和场地日，镜头缓慢环绕。
  // 结束后把画面恢复成竣工当天的样子，再交给原来的竣工演出。
  let timelapseAbort = null;
  function playTimelapse() {
    return new Promise((resolve) => {
      const duration = timelapseDuration(state);
      const bar = document.createElement('div');
      bar.id = 'timelapse';
      bar.className = 'timelapse';
      const title = document.createElement('div');
      title.className = 'timelapse-title';
      title.textContent = TIMELAPSE_TEXT.title;
      const day = document.createElement('div');
      day.className = 'timelapse-day';
      const track = document.createElement('div');
      track.className = 'timelapse-track';
      const fill = document.createElement('i');
      track.appendChild(fill);
      const marks = replayMarks(state).map((m) => {
        const dot = document.createElement('span');
        dot.className = 'timelapse-mark';
        dot.style.left = `${Math.min(100, (m.day / state.day) * 100)}%`;
        dot.title = TIMELAPSE_TEXT.markLabel.replace('{name}', TIMELAPSE_TEXT.marks[m.kind] || m.kind).replace('{day}', m.day);
        track.appendChild(dot);
        return { ...m, dot };
      });
      const skip = document.createElement('button');
      skip.className = 'timelapse-skip';
      skip.type = 'button';
      skip.textContent = TIMELAPSE_TEXT.skip;
      bar.append(title, day, track, skip);
      document.body.appendChild(bar);

      const cam = core.camera;
      const startPos = cam.position.clone();
      const startTgt = cameraRig.controls.target.clone();
      // 镜头固定在校园正南侧上空（以校园中心为轴），全程只缓慢摆过一个小角度，不沿用结算前的近景。
      // 上一版从玩家竣工那一刻的方位起绕半圈：多数角度下校园只占画面中间一小块，四周大片空地显得发灰。
      // 距离、高度和摆动幅度写在 data/config.js 的 TIMELAPSE_CAM：镜头离得太远，雾会把整段回放压成灰白。
      const orbitTarget = new THREE.Vector3(0, TIMELAPSE_CAM.lookY, 40);
      const radius = TIMELAPSE_CAM.radius;
      const height = TIMELAPSE_CAM.height;
      // 从正南偏西一点摆到正南偏东一点（0 弧度 = 正南）
      const startAngle = -TIMELAPSE_CAM.sweep / 2;
      const began = performance.now();
      const previousRain = core.rain.visible;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        core.rain.visible = previousRain;
        if (timelapseAbort === finish) timelapseAbort = null;
        bar.remove();
        for (const b of BUILDINGS) vis.set(b.id, b.sched.fa1 + 20);
        shadowDirty = true;
        cam.position.copy(startPos);
        cameraRig.controls.target.copy(startTgt);
        cameraRig.controls.update();
        resolve();
      };
      timelapseAbort = finish;
      skip.addEventListener('click', finish);
      // 阴影是静态缓存：每帧重算要把整个校园画进 4096² 的阴影贴图，30 秒的回放里这是最重的一段。
      // 楼是逐层长高的，阴影隔一小会儿重算一次看不出来；和主循环一样按间隔重算。
      let lastTimelapseShadow = -Infinity;
      const tick = () => {
        if (done) return;
        const now = performance.now();
        const t = (now - began) / 1000;
        const frame = frameAt(state, t);
        if (!frame || t >= duration) { finish(); return; }
        for (const id of Object.keys(frame.vdays)) vis.set(id, frame.vdays[id]);
        // 回放时镜头绕着正南方向缓慢摆过一个小角度
        const angle = startAngle + (t / duration) * TIMELAPSE_CAM.sweep;
        cam.position.set(orbitTarget.x + Math.sin(angle) * radius, height, orbitTarget.z + Math.cos(angle) * radius);
        cameraRig.controls.target.copy(orbitTarget);
        cameraRig.controls.update();
        day.textContent = TIMELAPSE_TEXT.subtitle.replace('{day}', Math.floor(frame.day));
        fill.style.width = `${Math.min(100, (t / duration) * 100)}%`;
        for (const m of marks) m.dot.classList.toggle('on', m.day <= frame.day);
        core.updateScene((b) => vis.get(b.id), now / 1000, { night: 0, siteDay: frame.siteDay, machinery: frame.machinery });
        // 平日用晴天保证远景清晰，登陆日按剧本还原风雨和停工。
        const weather = frame.typhoon ? WEATHER.typhoon.env : WEATHER.sunny.env;
        const env = { day: frame.siteDay, tod: 10, ...weather, night: 0, wind: frame.typhoon ? 1 : 0, t: now / 1000, siteDay: frame.siteDay };
        env._derived = core.applyEnvironment(env);
        core.rain.material.uniforms.uCam.value.copy(cam.position);
        core.rain.visible = env._derived.rainK > 0.01;
        const updateShadow = now - lastTimelapseShadow > SHADOW_MIN_INTERVAL;
        if (updateShadow) lastTimelapseShadow = now;
        core.renderFrame(env, { usePostProcessing: true, updateShadow, draw: true, bar: 0, pano: 0, endDim: 0 });
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  // ===== 影片式的画面文字和原片镜头 =====
  // 章节卡、字幕、竖排标语都只是显示，不改任何数值。原片镜头期间时间暂停、界面收起。
  const film = {
    // 章节只进不退：工地的主要阶段会随包完工而回摆（多数在干的包从外装变回主体），章节卡不跟着回摆。
    chapter: chapterIndex(state),
    // 读档、快进、试玩章节进来时已经在某一章里，不补章节卡；新局从第 1 章的卡开始
    pendingChapter: resume || chapterTrial || debug || demoMode || echoTrial ? null : CHAPTERS[chapterIndex(state)],
    pendingCaption: null, pendingSlogan: null, pendingAt: 0,
    cardItem: null, cardUntil: 0,   // 正在显示的章节卡和它的结束时刻
    calmSince: -1,                  // 画面从什么时候起没被挡住
  };
  const CAPTION_WAIT_MS = 20000;   // 字幕被挡超过这么久（动手玩法一局两三分钟）就不补了；章节卡不设时限
  const CARD_SECONDS = 3.6;        // 章节卡显示多久
  const CARD_SETTLE_MS = 700;      // 画面没被挡着这么久才出章节卡：免得刚亮出来就被事件卡盖住
  const cine = { active: false, t: 0, item: null, lines: null, saved: null, startedAt: 0, track: null, lastShadow: -Infinity };
  let cineExitedAt = -Infinity;   // 最近一次退出原片镜头的时刻（点画面退出的那一下不算点选楼）

  // 事件卡在场（从事件出现到答完）时影片文字让开：开局第 1 章的章节卡要等开工事件答完才出。
  function filmQuiet() {
    return modal.visible || (state.events.active && !deferred()) || handsOnActive() || taskOpen
      || settingsPanel.visible || homeVisible || echoTrial || campusBook.visible;
  }
  // 每 0.1 秒同步一次：被挡住时影片文字让开，解挡后把刚错过的章节卡和字幕补上。
  function syncFilmText() {
    if (cine.active) return;
    const now = performance.now();
    const quiet = filmQuiet();
    cineOverlay.setQuiet(quiet);
    if (film.cardItem && now >= film.cardUntil) film.cardItem = null;
    if (quiet) {
      film.calmSince = -1;
      // 章节卡正亮着就被挡住：收起来，解挡后重新出（它没有时限）
      if (film.cardItem) {
        cineOverlay.hideChapter();
        film.pendingChapter = film.cardItem;
        film.cardItem = null;
      }
      return;
    }
    if (film.calmSince < 0) film.calmSince = now;
    if (film.pendingChapter && now - film.calmSince >= CARD_SETTLE_MS) {
      cineOverlay.showChapter(film.pendingChapter, CARD_SECONDS);
      film.cardItem = film.pendingChapter;
      film.cardUntil = now + CARD_SECONDS * 1000;
      film.pendingChapter = null;
    }
    if (film.pendingCaption && now - film.pendingAt < CAPTION_WAIT_MS) {
      cineOverlay.showCaption(film.pendingCaption);
      if (film.pendingSlogan) cineOverlay.showSlogan(film.pendingSlogan);
    }
    film.pendingCaption = null;
    film.pendingSlogan = null;
  }
  function requestFilmCaption(item, slogan = null) {
    if (!item) return;
    film.pendingCaption = item;
    film.pendingSlogan = slogan;
    film.pendingAt = performance.now();
    syncFilmText();
  }

  function cineBlocked() {
    return state.phase !== 'play' || modal.visible || (state.events.active && !deferred()) || handsOnActive() || taskOpen
      || camFly.flying || homeVisible || endingStarted || echoTrial || consequenceQueue.length > 0
      || settingsPanel.visible || demoMode || campusBook.visible;
  }
  function toggleCine() { if (cine.active) exitCine(); else startCine(); }
  function startCine() {
    if (cine.active) return;
    if (cineBlocked()) { toast.show(CINE_TEXT.unavailable); return; }
    const item = filmSegment(state, film.chapter);
    cine.active = true;
    cine.item = item;
    cine.t = item.t0;
    cine.lines = chapterLines(item);
    cine.saved = {
      position: core.camera.position.clone(), target: cameraRig.controls.target.clone(), fov: core.camera.fov,
      speed, revision: manualSpeedRevision,
    };
    cine.startedAt = performance.now();
    changeSpeed(0);
    cameraRig.controls.enabled = false;
    cameraRig.pan?.clear();
    cameraRig.setViewShortcutsEnabled?.(false);   // 相机的 R / T 在镜头期间停用：镜头每一帧都由原片镜头摆，R 不该把机位重置
    audio.setFilmActive(true);   // 游戏自己的音乐和环境声让位给原片配乐
    gameUi.classList.add('cine-mode');
    film.cardItem = null;
    film.cardUntil = 0;
    film.calmSince = -1;
    cineOverlay.setQuiet(false);
    cineOverlay.clear();
    cineOverlay.setActive(true);
    cineOverlay.showChapter(item);
    tooltip.style.display = 'none';
    focusMarker.visible = false;
    canvasPointerDown = null;
    // 配乐：原片这一章的声音，从这一章的开头播起。浏览器不让出声时静音播放。
    const track = document.createElement('audio');
    track.src = CINE_TEXT.soundtrack;
    track.preload = 'auto';
    track.volume = Math.max(0, Math.min(1, settings.master * 0.8));
    track.currentTime = item.t0;
    track.play().catch(() => { track.muted = true; track.play().catch(() => {}); });
    cine.track = track;
    window.addEventListener('keydown', exitCineFromInput, true);
    window.addEventListener('pointerdown', exitCineFromInput, true);
  }
  // 点一下画面或按任意键就回到工地。单独按修饰键和功能键不算；按住不放的自动重复不算；
  // 带 Ctrl / Alt / Meta 的组合键留给浏览器（刷新、关标签页）；镜头刚开始的 0.25 秒内不算（免得启动的那一下就退出）。
  const CINE_IGNORED_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab', 'ContextMenu']);
  function exitCineFromInput(event) {
    if (!cine.active || performance.now() - cine.startedAt < 250) return;
    if (event.type === 'keydown' && (event.repeat || event.ctrlKey || event.altKey || event.metaKey
      || CINE_IGNORED_KEYS.has(event.key) || /^F\d+$/.test(event.key))) return;
    if (event.type === 'pointerdown' && event.button !== 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    exitCine();
  }
  function exitCine() {
    if (!cine.active) return;
    cine.active = false;
    cineExitedAt = performance.now();
    window.removeEventListener('keydown', exitCineFromInput, true);
    window.removeEventListener('pointerdown', exitCineFromInput, true);
    const track = cine.track;
    cine.track = null;
    if (track) { track.pause(); track.removeAttribute('src'); track.load(); }
    const saved = cine.saved;
    core.camera.up.set(0, 1, 0);
    core.camera.position.copy(saved.position);
    cameraRig.controls.target.copy(saved.target);
    core.camera.fov = saved.fov;
    core.camera.updateProjectionMatrix();
    cameraRig.controls.update();
    cameraRig.controls.enabled = true;
    cameraRig.setViewShortcutsEnabled?.(true);
    shadowDirty = true;
    gameUi.classList.remove('cine-mode');
    cineOverlay.setActive(false);
    cineOverlay.clear();
    tooltip.style.display = 'none';
    audio.setFilmActive(false);
    canvasPointerDown = null;
    if (manualSpeedRevision === saved.revision) changeSpeed(saved.speed);
    clock.getDelta();   // 丢弃镜头期间流逝的时间
  }
  // 原片镜头的一帧：镜头、光影、字幕都取原片这一章；施工状态用此刻的场地日。
  function renderCine(dt) {
    cine.t += dt * CINE_VIEW.rate;
    if (cine.t >= cine.item.t1) { exitCine(); return; }
    const now = performance.now();
    const t = cine.t;
    const shot = core.sampleShot(t);
    core.camera.up.set(0, 1, 0);
    core.camera.position.copy(shot.pos);
    core.camera.lookAt(shot.tgt);
    core.camera.fov = shot.fov;
    core.camera.updateProjectionMatrix();
    core.camera.updateMatrixWorld();
    const sd = siteDay(state);
    const env = { ...window.TL.envAt(t), day: sd, siteDay: sd, t: now / 1000 };
    env._derived = core.applyEnvironment(env);
    core.updateScene((b) => vis.get(b.id), now / 1000, { night: env._derived.night, siteDay: sd });
    core.rain.material.uniforms.uCam.value.copy(core.camera.position);
    core.rain.visible = env._derived.rainK > 0.01;
    // 阴影是整座校园的深度图：镜头里每帧重算太重，和主循环一样按间隔重算
    const updateShadow = now - cine.lastShadow > 250;
    if (updateShadow) cine.lastShadow = now;
    // 进场淡入、收尾淡出（黑边不受影响）
    const k = Math.max(0, Math.min(1, (t - cine.item.t0) / 1.2, (cine.item.t1 - t) / 0.9));
    const fade = 1 - k * k * (3 - 2 * k);
    core.renderFrame(env, { usePostProcessing: true, updateShadow, draw: true, pano: 0, fade, endDim: 0 });
    cineOverlay.setCaption(cine.lines.captions.find((line) => t >= line.t0 && t < line.t1) || null);
    cineOverlay.setSlogan(cine.lines.slogans.find((line) => t >= line.t0 && t < line.t1)?.text || null);
    cineOverlay.setHud({ chapter: cine.item, day: state.day, date: dateOf(state.day), progress: state.day / 999 });
    // 切到别的标签页再回来时配乐会跑在前面：差得多了就拨回来
    const track = cine.track;
    if (track && !track.paused && track.readyState >= 1 && Math.abs(track.currentTime - t) > 0.6) track.currentTime = t;
  }

  // G 校园志、C 原片镜头。焦点停在按钮上时也生效（只避开输入框）；动手玩法期间不抢按键。
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || echoTrial || homeVisible || endingStarted || handsOnActive()
      || settingsPanel.visible || demoMode || cine.active) return;
    if (e.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    const key = e.key.toLowerCase();
    if (key === 'g') campusBook.toggle();
    else if (key === 'c') toggleCine();
  });

  // 调试接口
  const sessionTools = development ? {
    state,
    audio,
    demo,
    cameraRig,
    get speed() { return speed; },
    get modalVisible() { return modal.visible; },
    setQuality,
    openSettings: settingsPanel.open,
    saveNow,
    triggerEvent(id) {
      if (!eventById(id)) { toast.show('事件不存在'); return false; }
      enqueue(state, id);
      return true;
    },
    // 网架吊装进行中：读吊钩位置和落点（调试和自动化测试用）
    trussState() {
      if (!trussSession) return null;
      return { ...trussStatus(trussSession), hook: { ...trussSession.hook }, slot: slotOf(trussSession.placed.length), yard: { x: TRUSS_YARD.x, z: TRUSS_YARD.z } };
    },
    // 把当前这次机会的倒计时拨到只剩 1 秒（调试和自动化测试用）：验证"超时后能再试一次"时不用真等 180 秒
    trussExpireSoon() {
      if (!trussSession || trussSession.phase === 'done') return false;
      trussSession.elapsed = TRUSS_TIME_LIMIT - 1;
      return true;
    },
    // 让当前这次机会按指定的结果结束（调试和自动化测试用）：'A' 放满零碰撞，'C' 放满有碰撞，'B' 只放稳 placed 段后超时。
    // 只结束这一次机会并让面板显示结果，不替玩家结算事件（"继续"或"再试一次"仍由玩家点）。
    trussEndWith(key, placed = TRUSS_SEGMENTS) {
      if (!trussSession || trussSession.phase === 'done') return false;
      const full = key === 'A' || key === 'C';
      trussSession.placed = Array.from({ length: full ? TRUSS_SEGMENTS : Math.max(0, Math.min(TRUSS_SEGMENTS - 1, placed)) }, (_, i) => i);
      trussSession.bumps = key === 'C' ? 2 : 0;
      trussSession.carrying = -1;
      trussSession.phase = 'done';
      trussSession.result = key;
      trussSession.elapsed = full ? trussSession.elapsed : TRUSS_TIME_LIMIT;
      trussView.sync(trussSession);
      trussPanel.finish();
      return true;
    },
    // 混凝土浇筑 / 基坑抽水（调试和自动化测试用）：读当前状态
    handsOnState() {
      if (handsOnGame === 'pour' && pourSession) return { game: 'pour', ...pourStatus(pourSession), x: pourSession.x, cells: [...pourSession.cells] };
      if (handsOnGame === 'pump' && pumpSession) return { game: 'pump', ...pumpStatus(pumpSession), x: pumpSession.x };
      return null;
    },
    // 把当前这一次的倒计时拨到只剩 1 秒（调试和自动化测试用）
    handsOnExpireSoon() {
      if (handsOnGame === 'pour' && pourSession) { pourSession.elapsed = POUR_COLD_SECONDS - 1; return true; }
      if (handsOnGame === 'pump' && pumpSession) { pumpSession.elapsed = PUMP_TIME_LIMIT - 1; return true; }
      return false;
    },
    // 塔吊 / 挖掘机（调试和自动化测试用）：读当前状态
    machineState() {
      if (handsOnGame === 'crane' && craneSession) return { game: 'crane', ...craneStatus(craneSession) };
      if (handsOnGame === 'exc' && excSession) return { game: 'exc', ...excavatorStatus(excSession) };
      return null;
    },
    // 台风抢险 / 巡检（调试和自动化测试用）：把倒计时拨到只剩 1 秒
    prepExpireSoon() { if (!prepSession) return false; prepLeftMs = 1000; return true; },
    inspectionExpireSoon() { if (!inspectionSession) return false; inspectionLeftMs = 1000; return true; },
    machineExpireSoon() {
      if (handsOnGame === 'crane' && craneSession) { craneSession.elapsed = CRANE_TIME_LIMIT - 1; return true; }
      if (handsOnGame === 'exc' && excSession) { excSession.elapsed = EXC_TIME_LIMIT - 1; return true; }
      return false;
    },
    // 把出料口正下方那一格的混凝土设到指定高度（调试和自动化测试用）：验证"刚浇够""刚溢出"的提示音时不用靠按键时长凑
    handsOnSetCell(fill) {
      if (handsOnGame !== 'pour' || !pourSession || !(typeof fill === 'number')) return false;
      const index = cellAt(pourSession.x);
      if (index < 0) return false;
      pourSession.cells[index] = Math.max(0, Math.min(POUR_MAX_FILL, fill));
      return true;
    },
    // 本局延时片：读记录和时长（调试和自动化测试用）；播放中可跳过
    timelapseState() {
      return { frames: state.timelapse?.frames?.length || 0, marks: state.timelapse?.marks || [], duration: timelapseDuration(state), playing: !!timelapseAbort };
    },
    skipTimelapse() { if (timelapseAbort) timelapseAbort(); },
    // 原片镜头（调试和自动化测试用）：读当前状态
    cineState() {
      return {
        active: cine.active, t: cine.t, day: state.day, playing: !!cine.track && !cine.track.paused,
        chapter: cine.item?.no || null, film: cine.item?.film || null, zh: cine.item?.zh || null, kind: cine.item?.tag ? 'interlude' : 'chapter',
      };
    },
    // 镜头（调试和自动化测试用）：当前位置、注视点、是否在飞、动手玩法开始前记下的视角
    cameraState() {
      const list = (v) => [v.x, v.y, v.z];
      return {
        position: list(core.camera.position), target: list(cameraRig.controls.target), flying: camFly.flying,
        saved: handsOnView.saved ? { position: list(handsOnView.saved.position), target: list(handsOnView.saved.target) } : null,
      };
    },
    // 评委章节：读当前得分（调试和自动化测试用）
    judgeState() {
      if (!judgeChapter) return null;
      return { finished: judgeShown, ...judgeScore(state) };
    },
    // 巡检进行中：读隐患位置（调试和自动化测试用）
    inspectionState() {
      if (!inspectionSession) return null;
      return { found: inspectionSession.found.length, total: inspectionSession.targets.length, result: inspectionResult(inspectionSession) };
    },
    answerEvent(key, speech = '') {
      if (!state.events.active) return { ok: false };
      // 巡检进行中：按"全部找到"收尾
      if (inspectionSession && state.events.active === 'E15') {
        for (const t of inspectionSession.targets) findHazard(inspectionSession, t.id);
        finishAttempt(inspectionAttempts, inspectionResult(inspectionSession), true);
        inspectionPanel.finish();
        finishInspection(inspectionResult(inspectionSession));
        return { ok: true };
      }
      // 网架吊装进行中：直接按整体提升收尾（先结算事件，再让面板显示结果）
      if (trussSession && state.events.active === 'E18') {
        trussSession.result = 'A';
        trussSession.phase = 'done';
        trussSession.placed = [0, 1, 2, 3, 4, 5];
        trussView.sync(trussSession);
        const result = applyChoice(state, 'E18', 'A');
        trussPanel.finish();
        if (result.ok && result.reply) radio.addLine(result.reply.npc, result.reply.text, { typewriter: true });
        return { ok: result.ok };
      }
      // 混凝土浇筑 / 基坑抽水 / 塔吊 / 挖掘机进行中：直接按最好的结果收尾（先结算事件，再让面板显示结果）
      for (const [id, session, view, panel, attempts] of [['E24', pourSession, pourView, pourPanel, pourAttempts], ['E07', pumpSession, pumpView, pumpPanel, pumpAttempts], ['E27', craneSession, craneView, cranePanel, craneAttempts], ['E28', excSession, excView, excPanel, excAttempts]]) {
        if (session && state.events.active === id) {
          session.phase = 'done'; session.result = 'A'; session.pumping = false;
          noteHandsOnResult(attempts, session, true);
          view.sync(session);
          const result = applyChoice(state, id, 'A');
          panel.finish();
          if (result.ok && result.reply) radio.addLine(result.reply.npc, result.reply.text, { typewriter: true });
          return { ok: result.ok };
        }
      }
      // 台风抢险进行中：直接按"全面防台"收尾
      if (prepSession && Object.hasOwn(TYPHOON_EVENTS, state.events.active)) {
        for (const t of prepSession.targets) handleTarget(prepSession, t.id);
        finishAttempt(prepAttempts, prepLevel(prepSession), true);
        prepPanel.finish();
        finishTyphoonPrep();
        return { ok: true };
      }
      // 动手题（接线）没有选项键：调试和脚本用正确接法直接提交
      const task = taskFor(getActiveEvent(state)?.card?.term);
      const result = task
        ? chooseTask(state.events.active, { ...task.solution })
        : chooseEvent(state.events.active, key, speech);
      if (result.ok) modal.hide();
      return result;
    },
    addCash(amount) { state.cash += Number(amount) || 0; },
    jump(n) {
      while (state.day < n && state.phase === 'play') {
        autoHire(state);
        stepDay(state);
        // 快进自动答普通剧情，但节气后果属于必须能看清的现场反馈，不在后台吞掉。
        if (state.events.active && state.day < n) {
          const active = getActiveEvent(state);
          applyChoice(state, state.events.active, active?.kind
            ? (eventById(active.id)?.options.find((option) => option.correct)?.key || 'A') : 'A');
        }
      }
      skipPastBroadcasts(state);
      // 到达目标天后补做一次事件检查，确保 jump=147 能弹出当天事件
      checkEvents(state);
      // 快进后同步 vis
      for (const b of BUILDINGS) {
        const pkg = bidToPkg.get(b.id);
        vis.set(b.id, pkg ? targetVday(b, state.packages[pkg], PACKAGES[pkg]) : (state.packages.P01?.doneDay ? 666 : b.sched.ex0 - 1));
      }
    },
    setSpeed(k) { changeSpeed(k); },
    // 仅调试：把已经发生的回响重新排入镜头队列，不重复结算事故。
    replayConsequence(output) { queueConsequence(output); },
    hire(trade, n) { return execute(state, { op: 'hire', trade, n }); },
    finishAll() {
      for (const [id, pkg] of Object.entries(state.packages)) {
        pkg.doneDay = state.day;
        pkg.phaseIdx = PACKAGES[id].phases.length - 1;
        const lastPhase = PACKAGES[id].phases[pkg.phaseIdx];
        pkg.prog = phaseWu(state, id, lastPhase);
        pkg.wuDone = packageWu(state, id);
      }
      state.stats.wuDone = Object.values(state.packages).reduce((a, p) => a + p.wuDone, 0);
      state.flags.E26_passed = true;
      state.milestones.M4 = { done: true, day: state.day, onTime: state.day <= 999 };
      for (const b of BUILDINGS) vis.set(b.id, 666);
    },
  } : {};
  if(development) window.__game=sessionTools;
  const debugPanel = debug ? (await import('./ui/debug.js')).createDebugPanel(gameUi, state, {
    jump: sessionTools.jump,
    addCash: sessionTools.addCash,
    triggerEvent: sessionTools.triggerEvent,
  }) : null;
  if (debugPanel) document.addEventListener('keydown', (event) => {
    if (event.key === 'F2') { event.preventDefault(); debugPanel.toggle(); }
  });

  // 快进参数
  const jumpTo = Number(q.get('jump') || 0);
  if (jumpTo > 1) sessionTools.jump(jumpTo);

  const clock = new THREE.Clock();
  let lastShadowUpdate = -Infinity;
  let lastCompletionFocus = -Infinity;
  let lastShadowSiteDay = null, lastShadowNight = null;
  let shadowDirty = true;
  // 阴影是静态缓存：重算一次要把整个校园画进 4096² 的阴影贴图。
  // 施工推进时它几乎一直在"脏"，所以靠这个最小间隔限频（原来 166 毫秒，4 倍速下每秒重画 4 次以上）。
  const SHADOW_MIN_INTERVAL = 250;
  const shakeBase = new THREE.Vector3();
  // 天气画面参数插值（1.5 秒过渡）
  let envCur = { cloud: 0.3, rain: 0, wet: 0, fog: 0.0006 };
  // 供应商停供期间传给施工场景的时间：停在断供开始的那一刻，机械动作就停了（见下面的渲染部分）
  let siteTime = 0, stoppedLastFrame = false;
  let machineAssignments = allocate(state);
  let machineDay = state.day, lastFleet = state.cranes.n;
  let fps = 0, fpsFrames = 0, fpsMark = performance.now();

  let echoScenePrimed = !echoTrial;
  let renderedArea = innerWidth * innerHeight;
  let capturedDay = -1;
  function captureSiteDay() {
    if (echoTrial || judgeChapter || state.phase !== 'play' || capturedDay === state.day) return;
    capturedDay = state.day;
    if (state.milestones.M2?.done) recordMark(state, 'topping');
    if (state.milestones.M3?.done) recordMark(state, 'semester');
    if (state.day !== 1 && state.day % TIMELAPSE_EVERY !== 0) return;
    const vdays = {};
    for (const b of renderBuildings) {
      const pkg = bidToPkg.get(b.id);
      vdays[b.id] = pkg ? targetVday(b, state.packages[pkg], PACKAGES[pkg]) : (state.packages.P01?.doneDay ? 666 : b.sched.ex0 - 1);
    }
    state._siteDay = siteDay(state);
    recordFrame(state, vdays);
  }


  function suspendHandsOn() {
    for (const keys of [trussKeys, handsOnKeys]) {
      for (const key of Object.keys(keys)) keys[key] = false;
    }
    if (trussSession || craneSession) audio.motor('amb_truss_motor.mp3', 0);
    if (excSession) audio.motor('amb_excavator.mp3', 0);
    if (pourSession) audio.motor('amb_pour_flow.mp3', 0);
    if (pumpSession) audio.motor('amb_pump_run.mp3', 0);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspendHandsOn();
  });
  function frameBody() {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (document.hidden || settingsPanel.visible || homeVisible) {
      if (handsOnActive()) suspendHandsOn();
      cameraRig.pan.clear();
      return;
    }
    if (endingStarted || echoShown || judgeShown) return;
    if (renderedArea !== innerWidth * innerHeight) {
      renderedArea = innerWidth * innerHeight;
      if (appliedQuality === 'low') {
        const ratio = renderRatio('low');
        core.renderer.setPixelRatio(ratio);
        core.composer.setPixelRatio(ratio);
      }
    }
    if (cine.active) { renderCine(dt); return; }
    if(story.id && (!eventModal.visible || state.events.active!==story.id)) story.stop();
    if(!story.update(dt)){
      cameraRig.update(dt);
      camFly.update(dt);
      if (!camFly.flying) keepCameraOutOfBuildings();
    }   // 镜头飞行途中不拦：飞行路径是直线，拦了会在楼里外跳
    if (echoTrial && !modal.visible && echoTrialFinished(state)) {
      echoShown = true;
      echoCue.hidden = true;
      changeSpeed(0);
      const excerpt = echoTrialExcerpt(state);
      if (excerpt.memory) radio.addLine('zhou', excerpt.memory.text, { typewriter: true });
      showEchoTrial(gameUi, excerpt, {
        replay: () => { location.href = titleChoiceUrl({ action: 'chapter', chapter: ECHO_CHAPTER.id }); },
        home: () => { location.href = location.pathname; },
      });
      return;
    }
    if (judgeChapter && !judgeShown && chapterFinished(state)) { finishJudgeChapter(); return; }
    if (!echoTrial && endingReady()) { void startEnding(); return; }
    demo?.tick();
    if (consequenceQueue.length && !consequenceCard.visible) showNextConsequence();
    const blocked = handsOnActive() && otherPanelOpen();
    if (blocked) suspendHandsOn();
    // 限时玩法按"实际在玩的帧时间"计时（和吊装一样用 dt），不用墙上时钟：
    // 切到别的标签页再回来时，墙上时钟已经走完，玩法会直接判负。
    if (!blocked && prepSession && !prepPanel.finished) {
      prepLeftMs -= dt * 1000;
      const left = prepLeftMs / 1000;
      prepPanel.tick(left);
      if (left <= 0) { finishAttempt(prepAttempts, prepLevel(prepSession), false); prepPanel.finish(); }
    }
    if (!blocked && inspectionSession && !inspectionPanel.finished) {
      inspectionLeftMs -= dt * 1000;
      const left = inspectionLeftMs / 1000;
      inspectionPanel.tick(left);
      if (left <= 0) { finishAttempt(inspectionAttempts, inspectionResult(inspectionSession), false); inspectionPanel.finish(); }
    }
    if (!blocked && trussSession && !trussPanel.finished) {
      const events = stepTrussLift(trussSession, trussKeysForCamera(), Math.min(dt, 0.1));
      trussView.sync(trussSession);
      // 面板的"偏左/偏右/偏远/偏近"按当前画面朝向显示，镜头转了读数也跟着变
      trussPanel.update(trussFwd.lengthSq() > 1e-6 ? { fx: trussFwd.x, fz: trussFwd.z, rx: trussRight.x, rz: trussRight.z } : null);
      // 现场声：吊起、放稳、碰撞各一声（原创合成，见 scripts/make-audio.mjs）
      if (events.picked) audio.play('sfx_truss_hoist.mp3', 'sfx', 0.8);
      if (events.placed) audio.play('sfx_truss_place.mp3', 'sfx', 0.9);
      if (events.bumped) audio.play('sfx_truss_clang.mp3', 'sfx', 0.9);
      // 卷扬机运转声：按住方向键或升降键时响，松开就停
      const moving = trussKeys.left || trussKeys.right || trussKeys.up || trussKeys.down || trussKeys.lift || trussKeys.lower;
      audio.motor('amb_truss_motor.mp3', !events.finished && moving ? 0.5 : 0);
      if (events.finished) trussPanel.finish();
    }
    // 混凝土浇筑 / 基坑抽水：按帧推进，刷新画面和面板
    if (!blocked && pourSession && !pourPanel.finished) {
      const events = stepConcretePour(pourSession, handsOnKeys, Math.min(dt, 0.1));
      pourView.sync(pourSession);
      pourPanel.update();
      updateCameraFollow(pourSession.x);
      // 现场声：按住空格出料时响出料声，松开就停；一格刚浇到合格、刚溢出各有一声提示
      audio.motor('amb_pour_flow.mp3', !events.finished && pourSession.pouring ? 0.55 : 0);
      if (events.filled) audio.play('sfx_pour_ok.mp3', 'sfx', 0.9);
      if (events.overflowed) audio.play('sfx_pour_over.mp3', 'sfx', 0.9);
      if (events.finished) { noteHandsOnResult(pourAttempts, pourSession, pourCompleted(pourSession)); pourPanel.finish(); }
    }
    if (!blocked && pumpSession && !pumpPanel.finished) {
      const events = stepPitPump(pumpSession, handsOnKeys, Math.min(dt, 0.1));
      pumpView.sync(pumpSession, performance.now() / 1000, core.camera);
      pumpPanel.update();
      updateCameraFollow(pumpSession.x);
      // 现场声：按住空格抽水时响水泵声，松开就停；一处积水刚降到安全线以下有一声提示
      audio.motor('amb_pump_run.mp3', !events.finished && pumpSession.pumping ? 0.5 : 0);
      if (events.cleared) audio.play('sfx_pump_safe.mp3', 'sfx', 0.9);
      if (events.finished) { noteHandsOnResult(pumpAttempts, pumpSession, pumpCompleted(pumpSession)); pumpPanel.finish(); }
    }
    // 塔吊吊装 / 挖掘机出土：按键按玩法换算成规则层认识的名字
    // 最后一斗仍需落入车厢，末根梁也要完成落座过渡。
    if (craneSession && cranePanel.finished && settleSeconds>0) {craneView.sync(craneSession,dt);settleSeconds-=dt;}
    if (excSession && excPanel.finished && settleSeconds>0) {excView.sync(excSession,dt);settleSeconds-=dt;}
    if (craneSession && !cranePanel.finished) {
      updateCraneAxes();
      const running = !cranePanel.paused && !otherPanelOpen() && (craneSession.elapsed || Object.values(craneKeys).some(Boolean));
      const events = stepTowerCrane(craneSession, craneKeysForView(craneKeys, craneAxes), running ? dt : 0);
      cranePanel.notify(events);
      craneView.sync(craneSession, running ? dt : 0);
      cranePanel.update();
      audio.motor('amb_truss_motor.mp3', running && (craneKeys.left || craneKeys.right || craneKeys.forward || craneKeys.back || craneKeys.hoistUp || craneKeys.hoistDown) ? 0.4 : 0);
      if (events.picked) audio.play('sfx_truss_hoist.mp3', 'sfx', 0.9);
      if (events.placed) audio.play('sfx_truss_place.mp3', 'sfx', 0.9);
      if (events.bumped) audio.play('sfx_truss_clang.mp3', 'sfx', 0.9);
      if (events.finished) { audio.motor('amb_truss_motor.mp3', 0); noteHandsOnResult(craneAttempts, craneSession, craneCompleted(craneSession)); settleSeconds=.65; cranePanel.finish(); }
    }
    if (excSession && !excPanel.finished) {
      const keys = { slewLeft: machineKeys.slewLeft, slewRight: machineKeys.slewRight, boomUp: machineKeys.up, boomDown: machineKeys.down, bucketClose: machineKeys.close, bucketOpen: machineKeys.open };
      updateCraneAxes();
      const running = !excPanel.paused && !otherPanelOpen() && (excSession.elapsed || Object.values(keys).some(Boolean));
      const events = stepExcavator(excSession, keys, running ? dt : 0);
      excPanel.notify(events);
      excView.sync(excSession, running ? dt : 0, events, envCur.wet);
      excPanel.update();
      audio.motor('amb_excavator.mp3', running && (machineKeys.slewLeft || machineKeys.slewRight || machineKeys.up || machineKeys.down || machineKeys.close || machineKeys.open) ? 0.45 : 0);
      if (events.dug) audio.play('sfx_pour_ok.mp3', 'sfx', 0.6);
      if (events.dumped) audio.play('sfx_pump_safe.mp3', 'sfx', 0.6);
      if (events.spilled) audio.play('sfx_pour_over.mp3', 'sfx', 0.7);
      if (events.finished) { audio.motor('amb_excavator.mp3', 0); noteHandsOnResult(excAttempts, excSession, excavatorCompleted(excSession)); settleSeconds=1.45; excPanel.finish(); }
    }

    // 先展示待处理事件，再决定是否推进；活跃事件本身比弹窗可见性更权威。
    // 玩家选了"稍后选择"的节气卡已经缩成小窗，不再重复弹出。
    // 但它不能压住必须按时拍板的决定：台风、春节排班一旦进了队列，就把卡片弹回来，
    // 否则玩家会错过防台决策，台风过境时按"没防"结算。
    if (deferred() && state.events.queue?.some(isManagerDecision)) termCard.expand();
    if (state.events.active && !modal.visible && !deferred() && echoScenePrimed) {
      const ev = getActiveEvent(state);
      if (ev) {
        const scenePkg = eventScenePackage(ev);
        const atCamp=(ev.id==='E05'||ev.id==='E08') && siteDay(state)>=26 && siteDay(state)<640;
        ev.location = ev.id === 'E22' ? '校园正门' : atCamp?'项目部 · 工棚':PACKAGES[scenePkg]?.name || '';
        if (!demoMode) ev.decision = stewardBriefing(state, ev);
        ev.echoGuided = echoTrial && ev.id === ECHO_TRIAL.eventId;
        // 动手题只让玩家亲手做；无人演示、调试快进仍按选项键作答。
        ev.taskInteractive = !demoMode;
        if (objectives && Object.hasOwn(SITE_OBJECTIVE_BRIEFS, ev.id)) ev.siteObjective = SITE_OBJECTIVE_BRIEFS[ev.id];
        objectives?.update(true);
        // 台风抢险或网架吊装进行中：整段事件展示跳过（不弹事件、不重复启动、不抢镜头），
        // 但不能让帧循环 return —— 否则画面停在旧的一帧，场景里新加的吊装平台看不见。
        const isTyphoon = Object.hasOwn(TYPHOON_EVENTS, ev.id) && !demoMode;
        const isTruss = ev.id === 'E18' && !demoMode;
        const isInspection = ev.id === 'E15' && !demoMode;
        const isPour = ev.id === 'E24' && !demoMode;
        const isPump = ev.id === 'E07' && !demoMode;
        const isCrane = ev.id === 'E27' && !demoMode;
        const isExc = ev.id === 'E28' && !demoMode;
        if (prepSession || trussSession || inspectionSession || pourSession || pumpSession || craneSession || excSession) {
          // 动手玩法进行中：什么都不做
        } else if (isTyphoon || isTruss || isInspection || isPour || isPump || isCrane || isExc) {
          if (isTyphoon) startTyphoonPrepFor(ev.id);
          else if (isTruss) startTrussLiftFor();
          else if (isInspection) startInspectionFor();
          else if (isPour) startPourFor();
          else if (isPump) startPumpFor();
          else if (isCrane) startCraneFor();
          else if (isExc) startExcFor();
          // 动手玩法期间不朗读事件正文：玩家此刻在操作，正文是一大段剧情独白，念出来只会干扰。
          // 玩法本身的开场提示由各自的开始函数发一条短句（见 start*For）。
          audio.play('sfx_event.mp3');
        } else {
          modal.show(ev);
          if (ev.card?.task?.kind === 'wiring' && ev.taskInteractive) openTask(ev); else closeTask();
          if (ev.decision) saveNow();
          if (ev.id === 'E01' && state.tutorial.fastStart === true) changeSpeed(0);
          audio.speak(ev.speaker, ev.text, { queue: true, channel: 'event', jaw:ev.kind ? undefined : eventModal.jaw });
          if ((scenePkg || atCamp) && !ev.echoGuided && !taskOpen && !ev.kind) {
            if (!camFly.flying && frameStory(ev.id,scenePkg || 'P01')) markerStart=-Infinity;
            else if (scenePkg && !matchMedia('(prefers-reduced-motion: reduce)').matches) focusPackage(scenePkg, ev.id === 'E01' ? 260 : 190);
          }
          audio.play('sfx_event.mp3');
        }
      }
    }

    updateSceneFocus();
    // 接线题做完、卡片关掉后收起配电箱；它占的那块地第 40 天起是校门楼的基坑。
    if (taskOpen && !termCard.visible) closeTask();

    captureSiteDay();
    // 按速度档推进 stepDay（累加器处理小数天，一帧最多 3 天）
    // 稍后选择的节气卡不挡住推进；其它待处理事件照常排队，等这张卡答完再弹出。
    const blocking = state.events.active && !deferred();
    if (speed > 0 && state.phase === 'play' && !blocking && !modal.visible) {
      acc += dt * (echoTrial || demoMode ? DEMO_SPEEDS : SPEEDS)[speed];
      let steps = 0;
      while (acc >= 1 && steps < 3 && !(judgeChapter && chapterFinished(state)) && !endingReady() && state.phase === 'play' && !(state.events.active && !deferred()) && !consequenceQueue.length && !(echoTrial && echoTrialFinished(state))) {
        const stewardDone = stewardTick(state);
        const changes=stewardDone.filter(item=>item!=='队伍和塔吊已重新排到各工作面');
        if (changes.length) radio.addLine('li', STEWARD_TEXT.report.replace('{list}', changes.join('；')));
        else if (stewardDone.length && !state.flags.reportedAssignment) {
          state.flags.reportedAssignment=true;
          radio.addLine('li','队伍和塔吊已按工作面重新分配。后面我会定期调整，有增减再报。');
        }
        const monitor = assistance() === 'stall';
        const before = state.stats.wuDone;
        const shortage = monitor && !stewardOn(state) && !prepSession && nextDispatchReminder(state);
        const outputs = stepDay(state);
        if (monitor || state.stats.dispatchStall) recordStall(state, before, shortage);
        for (const output of outputs) {
          if (output.type === 'termConsequence') queueConsequence(output);
          // 节气：物候只出通知；工地提示只在工地上有对应的活、且这个节气还没人说过时才说一句
          if (output.type === 'term') toast.show(TERM_CARD_TEXT.passive.replace('{name}', output.name).replace('{hou}', output.hou));
          if (output.type === 'termTip') radio.addLine(output.speaker, output.text, { typewriter: true });
          if (output.type === 'pkgDone') {
            audio.play('sfx_pkg_done.mp3');
            if (!state.events.active && performance.now() - lastCompletionFocus > 4000) {
              lastCompletionFocus = performance.now();
              focusPackage(output.pkg, 190);
              toast.show(`${PACKAGES[output.pkg].name}完工`);
            }
            // 落成的那一刻：画面左下角出字幕，工友在对讲里说一句这座楼以后是干什么的
            const place = PLACES[output.pkg];
            requestFilmCaption(place?.caption);
            if (place?.line) radio.addLine(place.line.speaker, place.line.text, { typewriter: true });
          } else if (output.type === 'milestone') {
            audio.play('sfx_milestone.mp3');
            if (output.id === 'M4') recordMark(state, 'done');
            const moment = MOMENT_CAPTIONS[output.id];
            if (moment) requestFilmCaption(moment, moment.slogan);
          } else if (output.type === 'typhoon') {
            recordMark(state, 'typhoon', state.stats.typhoonReports[output.id].day);
            requestFilmCaption(MOMENT_CAPTIONS.typhoon[output.level] || MOMENT_CAPTIONS.typhoon.none);
          }
          // 资金状态变了（透支、银行收紧、材料断供，或者缓过来了）：李工在对讲里说明情况（文字在 data/finance-text.js）
          else if (output.type === 'finance') {
            const line = output.to === 'tight' ? FINANCE_TIGHT : FINANCE_CUTOFF;
            const text = output.to === 'ok'
              ? FINANCE_TEXT.radio.recovered
              : fill(FINANCE_TEXT.radio[output.to], { cash: Math.round(Math.abs(state.cash)).toLocaleString(), line: Math.abs(line).toLocaleString() });
            radio.addLine('li', text, { typewriter: true });
            // 材料断供是最严重的一档：工地建不下去了，再弹一条醒目的提示（多停留一会儿）
            if (output.to === 'cutoff') { toast.show(FINANCE_TEXT.label.cutoff, 7000); audio.play('sfx_alarm.mp3', 'sfx', 1); }
          }
          // 预警音是柔和的双音（−17 LUFS），按原音量 0.65 播放会被紧张音乐盖住，改为与其他通知音同档
          else if (output.type === 'accident' || output.type === 'weatherWarn') audio.play('sfx_alarm.mp3', 'sfx', 1);
          if (output.type === 'notice' && output.text) radio.addLine('system', output.text, { typewriter: true });
          if (output.type === 'rainPour' && !rainPourSaid) {
            rainPourSaid = true;
            radio.addLine('li', SCHEDULE_TEXT.concrete.rainPour, { typewriter: true });
          }
          if (output.type === 'payment' && output.amount > 0) {
            // 信任低到建设方扣款时明确告诉玩家原因；恢复时也说一声（各只说一次）
            const held = state.metrics.trust < PROGRESS_WITHHOLD_BELOW;
            if (!!held !== !!progressWithheld) radio.addLine('zheng', held ? ACCEPTANCE_TEXT.withheld : ACCEPTANCE_TEXT.withheldOff, { typewriter: true });
            progressWithheld = held;
            toast.show(`进度款到账 ${Math.round(output.amount)} 万${held ? '（扣发一半）' : ''}`);
          }
        }
        tutorialCheck(state);
        captureSiteDay();
        if (state.day % 30 === 0) saveNow();
        acc -= 1;
        steps++;
      }
    }

    if (!echoTrial && endingReady()) {
      void startEnding();
      return;
    }

    // 更新每栋楼的虚拟日（平滑）
    const env = envFromState(state, performance.now() / 1000);
    const sd = env.day;
    // 工地进入新的一章：出这一章的章节卡（只进不退）
    const chapterNow = chapterAfter(film.chapter, state);
    if (chapterNow > film.chapter) {
      film.chapter = chapterNow;
      film.pendingChapter = CHAPTERS[chapterNow];
      syncFilmText();
    }
    for (const b of renderBuildings) {
      const pkg = bidToPkg.get(b.id);
      const target = pkg ? targetVday(b, state.packages[pkg], PACKAGES[pkg]) : (state.packages.P01?.doneDay ? 666 : b.sched.ex0 - 1);
      const cur = vis.get(b.id);
      const next = smoothVday(cur, target, dt);
      if (Math.abs(target - cur) > 0.15) shadowDirty = true;
      vis.set(b.id, next);
    }

    // 天气画面参数 1.5 秒插值过渡
    const k = Math.min(1, dt / 1.5);
    envCur.cloud += (env.cloud - envCur.cloud) * k;
    envCur.rain += (env.rain - envCur.rain) * k;
    envCur.wet += (env.wet - envCur.wet) * k;
    envCur.fog += (env.fog - envCur.fog) * k;

    const now = performance.now();

    const markerAge = (now - markerStart) / 1000;
    focusMarker.visible = markerAge < 2.6;
    if (focusMarker.visible) {
      const pulse = 1 + Math.sin(markerAge * 8) * 0.12;
      focusMarker.scale.set(markerScale * pulse, 1, markerScale * pulse);
      markerRing.rotation.z = markerAge * 0.8;
      markerMat.opacity = Math.max(0, 0.85 * (1 - markerAge / 2.6));
    }

    // 抖动只作用于当前渲染帧，不能反馈进 OrbitControls 造成永久漂移。
    shakeBase.copy(core.camera.position);
    // 塔吊期间镜头不跟着风抖：玩家在对着落点微调，画面晃会看不准，也容易晕（其它玩法不动）
    if (env.wind > 0 && !craneSession && !excSession) {
      core.camera.position.x += Math.sin(now * 0.021) * 0.18;
      core.camera.position.y += Math.cos(now * 0.027) * 0.12;
    }

    // 渲染
    const envRender = { ...env, ...envCur, t: now / 1000, siteDay: sd };
    const derived = core.applyEnvironment(envRender);
    if (excSession || craneSession) {
      core.camera.updateMatrixWorld();
      if (excSession) {
        const dig = excSession.phase === "dig";
        excPanel.locate(new THREE.Vector3(EXC_SITE.x,dig?2.6:3.05,EXC_SITE.z+(dig?EXC_DIG_REACH:-EXC_DUMP_REACH)),core.camera);
      } else {
        craneView.setPitch(-core.camera.getWorldDirection(craneFwd).y);
        const t=craneStatus(craneSession).target;
        cranePanel.locate(t && new THREE.Vector3(CRANE_SITE.x+t.x,t.kind==="slot"?CRANE_ROOF:CRANE_YARD_FLOOR+CRANE_BEAM_H,CRANE_SITE.z+t.z),core.camera);
      }
    }
    envRender._derived = derived;
    if (lastShadowSiteDay === null || Math.abs(sd - lastShadowSiteDay) > 0.15 || Math.abs(derived.night - lastShadowNight) > 0.02) shadowDirty = true;
    if (shadowDirty && now - lastShadowUpdate > (appliedQuality === 'low' ? 500 : SHADOW_MIN_INTERVAL)) {
      core.renderer.shadowMap.needsUpdate = true;
      lastShadowUpdate = now;
      lastShadowSiteDay = sd;
      lastShadowNight = derived.night;
      shadowDirty = false;
    }
    // 供应商停供期间工地上没有材料可干：把机械动作的时间冻结住，塔吊不再转动、挖掘机不再摆动、没有焊接火花。
    // 画面上要看得出来"工地停了"，不能只是顶栏变一个字。
    if (machineDay !== state.day || lastFleet !== state.cranes.n) {
      machineAssignments = allocate(state);
      machineDay = state.day;
      lastFleet = state.cranes.n;
      shadowDirty = true;
    }
    const machinery = siteMachinery(state, machineAssignments, bidToPkg, prepSession);
    if (machinery.stopped !== stoppedLastFrame) shadowDirty = true;
    stoppedLastFrame = machinery.stopped;
    if (!machinery.stopped) siteTime += dt;
    core.updateScene((b) => vis.get(b.id), siteTime, { night: derived.night, siteDay: sd, machinery, holiday:[330,685].some(start=>state.day>=start && state.day<start+15), wet:envCur.wet, rain:envCur.rain, low:settings.quality==='low' });
    // 镜头推近或拉远时挖掘机会换细节级别，阴影缓存要跟着重算一次
    if (core.constr.lodChanged) shadowDirty = true;
    core.rain.material.uniforms.uCam.value.copy(core.camera.position);
    core.rain.visible = derived.rainK > 0.01;
    core.renderFrame(envRender, { story:story.id?1:.32, usePostProcessing: true, updateShadow: false, draw: true, bar: 0, pano: 0, endDim: 0 });
    core.camera.position.copy(shakeBase);
    echoScenePrimed = true;

    // UI 更新（最多 10 次/秒）
    uiAcc += dt;
    if (uiAcc >= 0.1) {
      uiAcc = 0;
      audio.update(state, machinery, machineAssignments,core.constr.crewDistance,envCur.rain);
      radio.update();   // 对讲空闲到点收起；收起的消息浮条到点淡出
      updateTrailView();
      gardenView.update(getConsequence(state, 'guyu'), state.day);
      hud.update();
      // 分配器每次刷新只算一次：工程包面板（塔吊警告）和调度面板共用同一份结果
      const assignments = allocate(state);
      machineAssignments = assignments;
      packagesPanel.update(assignments);
      dispatchPanel.update(assignments);
      metricsPanel.update();
      updateSiteGuidance();
      updateDispatchReminder();
      if (!machinery.stopped && !prepSession) updateIdleNotice(assignments);
      objectives?.update(modal.visible || (!!state.events.active && !deferred()) || settingsPanel.visible);
      syncHudTopHeight();
      syncUiState();
      syncFilmText();
      judgeBar?.update();
      debugPanel?.update(fps, assignments);
      if (roster.visible) roster.update();
      while (!modal.visible && state.tutorialLines?.length) {
        const g = state.tutorialLines.shift();
        if (g.dispatch && assistance() !== 'full' && (g.dispatch !== 'rain' || assistance() === 'off')) continue;
        const target = g.dispatch && metricsPanel.target(g.dispatch);
        if (target) {
          radio.addLine('li', g.text, { current: () => assistance() === 'full' || (g.dispatch === 'rain' && assistance() !== 'off'), action: { label: DISPATCH_TEXT.locate, run: () => locateDispatch(target) } });
          highlightTutorial(target.row);
          highlightTutorial(compactPanels.metricsButton);
        } else {
          radio.addLine('li', g.text, { typewriter: true });
          const selectors = { radio: '#radio-input-row, #radio-toggle', speed: '#hud-top .speed', packages: '#hud-packages', cash: '#hud-top', term: '#hud-top .term', steward: '#hud-steward' };
          if (g.highlight) for (const node of document.querySelectorAll(selectors[g.highlight])) highlightTutorial(node);
        }
      }
      while (state.events.replies?.length) {
        const reply = state.events.replies.shift();
        radio.addLine(reply.npc, reply.text, { typewriter: true });
      }
      while (state.npcLines?.length) {
        const line = state.npcLines.shift();
        radio.addLine(line.speaker, line.text, { typewriter: true });
      }
      // 口述解锁：几个工友同时解锁时右下角会叠一摞，这里汇成一条提示，详情留在对讲记录里
      while (state.npcUnlocks?.length) oralUnlocked.push(oralUnlockText(state.npcUnlocks.shift()));
      if (oralUnlocked.length) {
        for (const text of oralUnlocked) radio.addLine('system', text);
        toast.show(oralUnlockNotice(oralUnlocked));
        oralUnlocked.length = 0;
      }
    }

  }
  let nextRender=0;
  function frame(now = performance.now()) {
    const interval=settings.fps==='auto'?0:1000/Number(settings.fps);
    if(interval && now+.5<nextRender){requestAnimationFrame(frame);return;}
    nextRender=(nextRender>0 && now-nextRender<interval ? nextRender : now)+interval;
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
  if (echoTrial) {
    // 先交给玩家雨前选择；可选远景稍后补齐，失败也不影响现场。
    const surroundings = () => {
      if (!homeVisible) void core.initSurroundings({ reportProgress: false, optional: true });
    };
    setTimeout(surroundings, ECHO_TRIAL.surroundingsDelayMs);
  }
}

if (mode === 'viewer') {
  const { startViewer } = await loadRendering();
  applyRenderQuality(loadSettings().quality);
  const viewer = await startViewer();
  viewer.memories=deliveryMemories();
  const well = deliveredWell();
  if (well) {
    const relic = createTrailSceneView(core.scene, core.camera, core.renderer.domElement);
    const status = trailSceneStatus({flags:{well,_wellFollowup:true}});
    relic.update(status);
    const target = relic.landmark();
    viewer.landmark = { name: { protected:'原址古井', moved:'河边井栏', buried:'回填旧址' }[well],
      eye:[target.x+4, 5.5, target.z+10], target:[target.x,1.1,target.z] };
    viewer.reset();
  }
  const audio = createAudio(loadSettings());
  audio.setScene('viewer');
  window.__viewer.audio = audio;
  const removeTools = createViewerTools((weather, enabled) => {
    viewer.setWeather(weather);
    audio.setViewerWeather(weather, enabled);
  }, audio.setViewerWeather, viewer);
  addHomeButton(() => showStandaloneHome(() => {
    audio.setScene('silent');
    removeTools();
    viewer.stop();
  }));
} else if (mode === 'film') {
  await loadRendering();
  const stop = await startFilm();
  addHomeButton(() => showStandaloneHome(stop));
} else {
  try { await startGame(); }
  catch (error) { showStartupFailure(error); }
}
