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

const q = new URLSearchParams(location.search);
const mode = q.get('mode') || 'game';
const seed = Number(q.get('seed') || 20230301);
const debug = q.get('debug') === '1';

// 影片实时播放循环
async function startFilm() {
  await core.init();
  const loading = document.getElementById('loading');
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 500);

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

// 游戏模式
async function startGame() {
  await core.init();
  const loading = document.getElementById('loading');
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 500);

  const state = createState(seed);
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
    core.renderer.setPixelRatio(q === 'low' ? 0.75 : 1);
  }

  // 速度档位：0 暂停，1/2/3 对应 SPEEDS
  let speed = 1;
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

  // 简单自动招人（快进时用）
  function autoHire(s) {
    if (s.day === 1) {
      s.crews.earth.incoming.push({ arrive: 6, n: 4 });
    }
    if (s.packages.P01.doneDay && s.crews.structure.n < 8) {
      s.crews.structure.incoming.push({ arrive: s.day + 5, n: 8 });
      s.cranes.incoming.push({ arrive: s.day + 5, n: 10 });
    }
    if (s.day === 330 && s.crews.finish.n < 6) {
      s.crews.finish.incoming.push({ arrive: s.day + 5, n: 6 });
    }
  }

  // 调试接口
  window.__game = {
    state,
    setQuality,
    jump(n) {
      while (state.day < n && state.phase === 'play') {
        autoHire(state);
        stepDay(state);
      }
      // 快进后同步 vis
      for (const b of BUILDINGS) {
        const pkg = bidToPkg.get(b.id);
        vis.set(b.id, pkg ? targetVday(b, state.packages[pkg], PACKAGES[pkg]) : (state.packages.P01?.doneDay ? 666 : b.sched.ex0 - 1));
      }
    },
    setSpeed(k) { speed = k; },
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
      for (const b of BUILDINGS) vis.set(b.id, 666);
    },
  };

  // 快进参数
  const jumpTo = Number(q.get('jump') || 0);
  if (jumpTo > 1) window.__game.jump(jumpTo);

  const clock = new THREE.Clock();
  let lastShadowUpdate = 0;
  // 天气画面参数插值（1.5 秒过渡）
  let envCur = { cloud: 0.3, rain: 0, wet: 0, fog: 0.0006 };

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.1);
    cameraRig.update(dt);
    camFly.update(dt);

    // 按速度档推进 stepDay（累加器处理小数天，一帧最多 3 天）
    if (speed > 0 && state.phase === 'play') {
      acc += dt * SPEEDS[speed];
      let steps = 0;
      while (acc >= 1 && steps < 3) {
        stepDay(state);
        acc -= 1;
        steps++;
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

    requestAnimationFrame(frame);
  }
  frame();
}

if (mode === 'viewer') await startViewer();
else if (mode === 'film') await startFilm();
else await startGame();
