import { toppedCount, BUILDING_PACKAGES } from '../site-status.js';
import { rainStudy } from './rain-study.js';
import { beginScoop } from './scoop.js';
import { allocate } from '../alloc.js';
import { stormPlan, siteShutdown, siteMachinery } from '../site-machinery.js';
import { schoolReel } from './arrival.js';
import { briefOutcome, forecastStorm, createBrief } from '../brief.js';
import { PACKAGES } from '../data/packages.js';
import { TRADES } from '../data/trades.js';
import { getActiveEvent } from '../events.js';
import { dateOf } from '../state.js';
import { siteDay, targetVday } from '../visual-bridge.js';
import { BUILDINGS } from '../../layout.js';
import { Vector3 } from 'three';

const owners = new Map();
for (const [id, pkg] of Object.entries(PACKAGES)) for (const bid of pkg.buildings) owners.set(bid, id);
const clamp = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, f) => a + (b - a) * f;
const el = (tag, cls, text = '') => {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
};

export function startBrief(core, audio, onError) {
  const game = createBrief();
  const { state, history } = game;
  const shell = el('main', 'brief');
  shell.classList.add('preparing');
  const top = el('header', 'brief-head');
  const day = el('strong', 'brief-day');
  const dates = el('span', 'brief-date');
  const time = el('div', 'brief-time');
  time.append(day, dates);
  const progress = el('div', 'brief-progress');
  const line = el('i', '');
  progress.append(line);
  for (const [day, name] of [[99,'芒种'], [148,'防台'], [451,'现场决策']]) {
    const mark = el('span','brief-cue');
    mark.style.left = ((day / 999) * 100) + '%';
    mark.title = name;
    progress.append(mark);
  }
  const panel = el('section', 'brief-panel');
  panel.setAttribute('aria-live', 'polite');
  const caption = el('div', 'brief-caption');
  const tools = el('div', 'brief-controls');
  const button = (root, text, fn, cls = '') => {
    const btn = el('button', cls, text);
    btn.type = 'button';
    btn.addEventListener('click', () => {
      audio.play('sfx_radio_click.mp3', 'sfx', 0.55);
      fn();
    });
    root.append(btn);
    return btn;
  };
  let paused = false,
    skip = false,
    comparing = false,
    carry = 0,
    response = '',
    shown = '',
    lastDay = 0;
  const pause = button(tools, '暂停', () => {
    paused = !paused;
    pause.textContent = paused ? '继续' : '暂停';
  });
  button(tools, '跳到下一幕 →', () => {
    skip = true;
    paused = false;
    pause.textContent = '暂停';
  });
  top.append(time, progress, tools);
  button(top, '回到主页', () => (location.href = location.pathname), 'brief-exit');
  const rehearsal = el('output','rain-preview');
  rehearsal.hidden = true;
  let pumpCount = 0, study;
  shell.append(top, panel, caption, rehearsal);
  document.body.append(shell);
  audio.setScene('build');
  let plans = [], arrival, toggleComparison, filmClock = null;
  const closing = el('section', 'arrival-title');
  closing.append(el('div', '', '福州软件职业技术学院　 /　新学期'), el('strong', '', '第一声上课铃'));
  const closeFilm = () => {
    arrival?.stop();
    filmClock = null;
    closing.hidden = true;
    panel.hidden = top.hidden = false;
    panel.querySelector('button')?.focus({preventScroll:true});
    entered = 0;
    shadow = -1;
  };
  const finishFilm = button(closing, '翻开竣工纪念册  →', closeFilm);
  closing.hidden = true;
  shell.append(closing);
  function showFilm() {
    comparing = false;
    toggleComparison.textContent = '看开工那天';
    arrival ??= schoolReel(core,audio,state.milestones.M4.day || state.day,closing,reduced);
    filmClock = 0;
    closing.hidden = false;
    panel.hidden = top.hidden = true;
    entered = 0;
    shadow = -1;
    finishFilm.focus({preventScroll:true});
    arrival.draw(0);
  }
  let scoop = null;
  let captionDay = -1, constructionLine = '';
  function siteCaption() {
    if (captionDay === state.day) return constructionLine;
    captionDay = state.day;
    const topped = toppedCount(state);
    const crews = allocate(state);
    const working = (phase, trade) => BUILDING_PACKAGES.find(id => {
      const pkg = state.packages[id];
      return !pkg.doneDay && PACKAGES[id].phases[pkg.phaseIdx] === phase && crews[id]?.[trade] > 0;
    });
    const front = working('FA', 'finish'), frame = working('ST', 'structure');
    constructionLine = state.milestones.M3.done ? '教室、宿舍、食堂，都已交到学校手里。'
      : topped === BUILDING_PACKAGES.length ? '最后一栋也封顶了。校园的天际线，终于连成了一片。'
      : front ? `${PACKAGES[front].name}正在做外装。图纸上的颜色，落到了墙上。`
      : frame ? `${PACKAGES[frame].name}一层层长高，脚下的影子也跟着变长了。`
      : topped ? '站在工地外，已经能望见封顶的楼了。'
      : state.milestones.M1.done ? '基础全都出了地面。' : '脚下的地基，日后要托起整座校园。';
    return constructionLine;
  }
  function drive() {
    skip = false;
    tools.hidden = caption.hidden = true;
    shell.classList.add('driving');
    entered = carry = 0;
    shadow = -1;
    scoop = beginScoop(core,audio,shell,reduced,loaded => {
      history.loaded = loaded;
      scoop = null;
      shell.classList.remove('driving');
      tools.hidden = caption.hidden = false;
      response = loaded ? '第一斗装好了。接下来的场平，交给土方队。' : '土方队已接手，开始平整场地。';
      caption.textContent = response;
      entered = carry = 0;
      shadow = -1;
    });
  }
  function proceed(value) {
    if (!game.stop) return;
    if (game.stop === 'storm') {
      game.resume();
      response = '台风还没走，等风力减弱再复工。';
      audio.setScene('build');
    } else {
      const key = game.stop;
      if (!game.choose(value)) return;
      response =
        key === 'start'
          ? history.start + ' 个土方队已出发，第 6 天进场。'
          : key === 'J_mangzhong'
            ? (history[key].correct
                ? '备泵合适。'
                : value < 4
                  ? '泵少了，排水跟不上。'
                  : '泵多了，用电开支可以再省。') + '每小时进水 100 m³，至少 4 台，可多备 1 台。'
            : history[key].reply || '';
      if (key === 'J_mangzhong') {
        rehearsal.hidden = true;
        pumpCount = 0;
        study?.(0,0);
      }
      if (key === 'E04') audio.setScene('tension');
    }
    shown = '';
    carry = 0;
    panel.hidden = true;
    tools.hidden = false;
    caption.hidden = false;
    caption.textContent = response;
    if (shell.classList.contains('preparing')) {
      tools.hidden = true;
      caption.textContent = '已派出 ' + history.start + ' 个土方队。正在准备三维工地…';
    }
  }

  function stage() {
    const id = game.stop;
    shown = id;
    skip = false;
    shell.dataset.step = id;
    panel.replaceChildren();
    panel.scrollTop = 0;
    panel.hidden = false;
    caption.hidden = tools.hidden = true;
    const event = getActiveEvent(state);
    const choices = el('div', 'brief-options');
    const text = (t) => panel.append(el('p', 'brief-story', t));
    function title(no, name) {
      panel.append(el('div', 'brief-no', no), el('h2', '', name));
    }
    const option = (name, sub, fn, primary = false) => {
      const btn = button(choices, name, fn, primary ? 'primary' : '');
      if (sub) btn.append(el('small', '', sub));
    };
    if (id === 'start') {
      title('01   /   开工　·　2023 春', '第一铲土');
      text('“林经理，2025 年 9 月，孩子们就要进校。”\n图纸铺开，脚下还是一片荒地。第一批叫多少人来？');
      for (const n of [4, 2])
        option(
          '派 ' + n + ' 个土方队',
          '进场费 ' + n * TRADES.earth.hireCost + ' 万元',
          () => proceed(n),
          n === 4
        );
      panel.append(el('p', 'brief-fine', '独立试玩 · 场平后李工接手排工，常规事件自动处理。'));
    } else if (id === 'J_mangzhong') {
      title('02   /   芒种　·　梅雨将至', '今晚开几台泵？');
      text(
        '第 ' +
          state.packages.P01.doneDay +
          ' 天，场地交接。\n按每小时降雨 50 毫米做排水预案，坑口 2,000 平方米。每台泵每小时能排 30 立方米。'
      );
      const w = event.card.widget;
      const input = el('input', 'brief-range');
      input.type = 'range';
      input.min = w.min;
      input.max = w.max;
      input.value = w.start;
      input.setAttribute('aria-label', '水泵台数');
      const meter = el('div', 'brief-pumps');
      const gauge = el('div','rain-gauge');
      gauge.innerHTML = '<div><span>每小时进水</span><b>100 m³</b></div><div class="gauge-track"><i></i></div><div class="gauge-track discharge"><i></i></div>';
      const output = el('output', 'brief-output');
      function update() {
        const n = Number(input.value);
        const balance = n * 30 - 100;
        pumpCount = n;
        rehearsal.hidden = false;
        rehearsal.textContent = '降雨预演　/　6 小时后　' + (balance<0 ? '积水 ' + +(-balance*.3).toFixed(1) + ' cm' : '无新增积水');
        output.textContent = n + ' 台　·　每小时排 ' + n * 30 + ' m³';
        gauge.style.setProperty('--flow',(100*n/w.max)+'%');
        gauge.dataset.low = String(balance<0);
        meter.dataset.low = String(balance < 0);
        meter.setAttribute('aria-label', '每小时进水 100 立方米');
        status.textContent = balance < 0 ? '每小时还会积水 ' + -balance + ' m³' : '每小时富余 ' + balance + ' m³ 排量';
        status.dataset.warn = String(balance < 0);
        meter.replaceChildren(...Array.from({ length: w.max }, (_, i) => el('i', i < n ? 'on' : '')));
      }
      const status = el('div', 'brief-flow');
      input.addEventListener('input', update);
      update();
      panel.append(gauge, output, meter, input, status);
      option('确认排水方案', '', () => proceed(Number(input.value)), true);
    } else if (id === 'E04' || id === 'E16') {
      const storm = id === 'E04';
      title(
        storm ? '03   /   盛夏　·　台风预警' : '04   /   第二年　·　高考前夕',
        storm ? '杜苏芮要来了' : '老陈的请假条'
      );
      if (!storm) {
        const letter = el('div','leave-letter');
        letter.append(el('span','','请假事由　/　家事'),el('strong','','六月七号，送女儿小雨去考场。'),el('em','','吊装班　老陈'));
        const scene = el('div','chen-scene');
        scene.append(letter);
        panel.append(scene);
        text('“经理，她妈走得早。我想送她到考场门口。”');
      }
      if (storm) {
        text('“经理，台风快到了。咱们怎么安排防台？”\n小周把防台清单推到了你面前。');
        plans = forecastStorm(state);
        if (plans.length) {
          panel.append(el('div','plan-key','李工推演　 /　每案 ' + plans[0].samples + ' 次 · 同一预报'));
          text('金线越短，预计总花费越少。重伤只计台风直接影响。');
        }
      }
      for (const o of [...event.options].sort((a, b) => a.key.localeCompare(b.key))) {
        if (o.locked) continue;
        const plan = storm && plans.find(p => p.key === o.key);
        if (!plan) option(o.label, o.hint, () => proceed(o.key));
        else {
          const btn = button(choices, o.label, () => proceed(o.key), 'storm-plan');
          const risk = el('small','', '防护 ' + plan.cost + ' 万　均损 ' + plan.average + ' 万　重伤 ' + plan.injuries + '/' + plan.samples + ' 次');
          btn.append(risk);
          btn.style.setProperty('--impact', Math.round(100 * (plan.cost + plan.average) / Math.max(1,...plans.map(p=>p.cost+p.average))) + '%');
        }
      }
    } else if (id === 'storm') {
      const r = history.storm;
      title('03   /   台风登陆　·　第 ' + r.day + ' 天', '过境损失 ' + r.loss + ' 万元');
      text(
        history.E04.label +
          '。\n' +
          (r.severe
            ? '有工友重伤，已启动事故处置。'
            : r.level === 'full'
              ? '小周报来平安。风还没停，现场继续停工。'
              : '本次未发生重伤。损失已经计入账本。')
      );
      const plan = plans.find(p => p.key === history.E04.key);
      if (plan) {
        panel.append(el('div','plan-key','李工复盘　 /　预计均损 ' + plan.average + ' 万'));
        text('防护支出 ' + plan.cost + ' 万，加上实际损失，共 ' + +(plan.cost + r.loss).toFixed(1) + ' 万元。');
      }
      option('继续防台', '', () => proceed(), true);
    } else {
      const result = briefOutcome(state, history);
      const finish = state.milestones.M4.day || state.day;
      const names = {
        safety: '交付背后的代价', unfinished: '还差最后一程', late: '迟到的开学季',
        deficit: '未结清的账单', overtime: '迟交的答卷', care: '留给父女的七天',
        craft: '精工筑校', steady: '如期赴约',
      };
      shell.dataset.outcome = result.kind;
      audio.setScene(result.opening && !result.deficit ? 'ending' : 'title');
      title('05   /   项目纪念册　·　' + dateOf(finish), names[result.kind]);
      const memory = history.E16?.key;
      const stats = el('div', 'brief-stats');
      function metric(label, value, warn) {
        const cell = el('div','');
        cell.dataset.warn = String(!!warn);
        cell.append(el('span','',label), el('strong','',value));
        stats.append(cell);
      }
      const { M3, M4 } = state.milestones;
      metric('开学交付', M3.onTime ? '如期达标' : M3.done ? '延期' : '未达标', !M3.onTime);
      metric('工程验收', M4.done ? '第 ' + finish + ' 天' : '未通过', !M4.onTime);
      metric('重伤 / 重大事故', state.accidents.severe + ' / ' + state.accidents.major + ' 次', !!(state.accidents.severe || state.accidents.major));
      metric('账面现金', +state.cash.toFixed(1) + ' 万', result.deficit);
      panel.append(stats);
      const facts = [(history.loaded ? '第一斗土由你装车。' : '') + history.start + ' 个土方队，第 ' + state.packages.P01.doneDay + ' 天交地。'];
      if (history.J_mangzhong) facts.push(history.J_mangzhong.key + ' 台泵，' + (history.J_mangzhong.correct ? '排水合适。' : history.J_mangzhong.key < 4 ? '排量不足。' : '用电偏多。'));
      if (history.storm) facts.push('杜苏芮过境损失 ' + history.storm.loss + ' 万元。' + (history.storm.severe ? '有工友在台风中重伤。' : ''));
      text(facts.join(''));
      if (history.letter) {
        const letter = el('div','brief-postscript');
        letter.append(el('span','',dateOf(history.letter.day) + '　 /　出分那天'), el('p','',history.letter.text));
        panel.append(letter);
      }
      if (memory && !history.letter)
        panel.append(
          el(
            'blockquote',
            '',
            {
              A: '“那周我陪小雨走到考场门口。经理，答应你的六安瓜片，我带来了。”',
              B: '“两天，够我送她进考场了。谢谢你，经理。”',
              C: '“小雨进考场的时候，我留在工地，没能去送她。”',
            }[memory] + '　— 老陈'
          )
        );
      if (result.opening) button(choices, '听上课铃', showFilm, 'primary');
      toggleComparison = button(
        choices,
        '看开工那天',
        () => {
          comparing = !comparing;
          shadow = -1;
          toggleComparison.textContent = comparing ? '回到今天' : '看开工那天';
        },
        result.opening ? '' : 'primary'
      );
      button(choices, '再试一次', () => (location.href = '?chapter=brief'));
      if (result.opening && !reduced && !result.deficit) showFilm();
    }
    panel.append(choices);
    panel.getAnimations().forEach((a) => a.cancel());
    if (!reduced && id !== 'start')
      panel.animate(
        [
          { opacity: 0, transform: 'translateY(10px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 380 }
      );
    panel.querySelector('input,button')?.focus({ preventScroll: true });
    if (id !== 'start' && id !== 'finish') audio.play(id === 'E04' ? 'sfx_alarm.mp3' : 'sfx_milestone.mp3', 'sfx', 0.6);
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const look = new Vector3(),
    aim = new Vector3(),
    pos = new Vector3();
  const vis = new Map();
  let machineryDay, assignments, stopTime;
  let rain = 0,
    last = performance.now(),
    shadow = -1,
    entered = 0;
  // Keep the same tower in frame during the warning and the landing.
  // Pick visible equipment, not a hard-coded day or a future building.
  let tower, pit, crewShot;
  function focusSite(d) {
    if (game.stop === 'E16') {
      const front = crewShot;
      if (!front) return false;
      const {grp, height, lane} = front;
      // Frame the two stationary workers to the right of the dialogue panel.
      const wide=innerWidth>=900;
      pos.set(.3,height+(wide?2.35:3.1),lane-(wide?5.6:8)).applyQuaternion(grp.quaternion).add(grp.position);
      aim.set(wide?-.9:-2.6,height+(wide?1.18:.15),lane).applyQuaternion(grp.quaternion).add(grp.position);
      return true;
    }
    const pumps = game.stop === 'J_mangzhong';
    const warning = game.stop === 'E04';
    const landing = game.stop === 'storm';
    if (!pumps && !warning && !landing && !(tower && d <= 152)) return false;
    if (pumps) {
      pit ??= BUILDINGS.flatMap(b => b._parts).filter(p => p.exc.visible && p.pit.visible)
        .sort((a,b) => b.pitWalls.scale.y - a.pitWalls.scale.y)[0];
      if (!pit) return false;
      study ??= rainStudy(pit);
      const z=2-pit.pd/2;
      pos.set(8,14,z+22).applyQuaternion(pit.grp.quaternion).add(pit.grp.position);
      aim.set(-6,-1,z+2).applyQuaternion(pit.grp.quaternion).add(pit.grp.position);
    } else {
      tower ??= BUILDINGS.flatMap(b=>b._cranes).filter(c=>c.visible && c.userData.head.visible)
        .sort((a,b)=> b.userData.mast.scale.y-a.userData.mast.scale.y)[0];
      if (!tower) return false;
      const p = tower.position;
      pos.set(p.x+56,61,p.z+86);
      aim.set(p.x-23,22,p.z+10);
    }
    return true;
  }
  let lastFocus = '';
  function draw(now, dt) {
    if (filmClock !== null && !document.hidden) filmClock += dt;
    const filmTime = filmClock ?? 0;
    if (filmTime >= 10) closeFilm();
    if (filmClock !== null) return arrival.draw(filmTime);
    const end = game.stop === 'finish';
    const d = state.day;
    const s = siteDay(state);
    const first = game.stop === 'start' || comparing;
    const ready = end && state.milestones.M4.done && !first;
    const site = first ? 1 : ready ? 666 : s;
    const sun = first || ready;
    // 决策停下时保留现场。施工时沿影片分镜跟随实际工序，竣工、开工共用同一机位。
    const t =
      d < 99
        ? 40 + (9.85 * d) / 99
        : d < 152
          ? 50 + (d - 99) / 9
          : d < 510
            ? 58 + (11.8 * (d - 152)) / 358
            : d < 730
              ? 82 + (5.85 * (d - 510)) / 220
              : 100 + 7.8 * clamp((d - 730) / 200);
    const shot = core.sampleShot(t);
    pos.copy(shot.pos);
    aim.copy(shot.tgt);
    if (sun) {
      pos.set(407, 98, -34);
      aim.set(-40, 23, 115);
    }

    const closeup = !sun && !scoop && focusSite(d);
    const focus = closeup ? game.stop === 'J_mangzhong' ? 'pit' : game.stop === 'E16' ? 'crew' : 'tower' : '';
    if (focus !== lastFocus) {
      lastFocus = focus;
      entered = 0;
      shadow = -1;
    }
    if (scoop) scoop.frame(pos,aim);
    const cam = core.camera;
    const smooth = reduced || !entered ? 1 : 1 - Math.exp(-dt * 2.2);
    if (!entered) {
      cam.position.copy(pos);
      look.copy(aim);
    }
    cam.position.lerp(pos, smooth);
    look.lerp(aim, smooth);
    cam.lookAt(look);
    cam.fov = mix(cam.fov, scoop ? 41 : innerWidth < 700 ? 62 : closeup ? 43 : sun ? 41 : shot.fov, smooth);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    entered++;
    const wet = !scoop && !sun && (game.stop === 'storm' || state.weather.today.type === 'typhoon');
    rain = mix(rain, pumpCount ? .58 : wet ? .85 : 0, smooth);
    const overcast = focus === 'tower' && !wet;
    const env = {
      day: site,
      siteDay: site,
      t: now / 1000,
      tod: focus === 'crew' ? 16.5 : scoop ? 8.7 : sun ? 18.12 : mix(9, 17.3, clamp(d / 900)),
      cloud: overcast ? .74 : .26 + rain * .8,
      wind: wet ? 1 : 0,
      rain,
      wet: rain,
      fog: 0.00046,
    };
    env._derived = core.applyEnvironment(env);
    for (const b of BUILDINGS) {
      const id = owners.get(b.id);
      const next = first
        ? b.sched.ex0 - 1
        : ready
          ? 666
          : id
            ? targetVday(b, state.packages[id], PACKAGES[id])
            : state.packages.P01.doneDay
              ? 666
              : b.sched.ex0 - 1;
      vis.set(b.id, end || first || game.stop === 'E16' ? next : mix(vis.get(b.id) ?? next, next, 1 - Math.exp(-dt * 9)));
    }
    if (machineryDay !== d) {
      machineryDay = d;
      assignments = allocate(state);
      if (!skip || game.stop) audio.update(state, siteMachinery(state, assignments, owners), assignments);
    }
    const machinery = siteMachinery(state, assignments, owners);
    if (ready) machinery.count = 0;
    if (pumpCount) machinery.stopped = true;
    if (machinery.stopped) stopTime ??= now / 1000;
    else stopTime = null;
    if (!scoop || shadow < 0) core.updateScene((b) => vis.get(b.id), stopTime ?? now / 1000, { night: env._derived.night, siteDay: site, machinery });
    if (game.stop === 'E16' && !crewShot) crewShot = core.scene.getObjectByName('field-crew')?.userData.front;
    if (pumpCount && study) {
      pit.exc.visible = false;
      study(pumpCount,reduced ? 0 : now/1000);
    }
    core.rain.material.uniforms.uCam.value.copy(cam.position);
    core.rain.visible = rain > 0.01;
    // The off-campus driving yard uses contact shadows. Don't redraw the
    // full campus shadow atlas while the school construction clock is frozen.
    const updateShadow = shadow < 0 || (!scoop && now - shadow > 230);
    if (updateShadow) shadow = now;
    core.renderFrame(env, {
      usePostProcessing: true,
      updateShadow,
      draw: true,
      bar: 0,
      pano: 0,
      fade: 0,
      endDim: 0,
    });
  }
  function frame(now) {
    try {
      const dt = Math.min(0.15, (now - last) / 1000);
      last = now;
      if (document.hidden || document.getElementById('settings-mask')?.style.display === 'flex') {
        requestAnimationFrame(frame);
        return;
      }
      if (scoop) scoop.tick(dt);
      else if (!game.stop && !paused) {
        const d = state.day;
        const speed = d < 100 ? 8 : d < 148 ? 5 : d < 152 ? 0.9 : d < 451 ? 14 : 18;
        carry += dt * speed;
        const start = performance.now();
        while (!game.stop && (skip || carry >= 1) && performance.now() - start < 12) {
          game.advance();
          if (!game.stop && state.crews.earth.n > 0 && history.loaded == null && !state.packages.P01.doneDay && !siteShutdown(state)) {
            drive();
            break;
          }
          if (!skip) carry--;
        }
        if (!game.stop && !scoop) {
          const lineText = stormPlan(state).stopped ? '防台停工，等待复工。'
            : siteShutdown(state) ? '全场暂停施工。'
            : state.day < 18 ||
            (state.day >= 99 && state.day < 125) ||
            (state.day >= 148 && state.day < 152) ||
            (state.day >= 451 && state.day < 459)
              ? response
              : !state.packages.P01.doneDay
                ? '土方队正在平整场地'
                : state.day < 99
                  ? '场平完成，李工开始安排基础施工'
                  : state.day < 148
                    ? '沿海风力正在增强'
                    : siteCaption();
          if (caption.textContent !== lineText) caption.textContent = lineText;
        }
      }
      if (game.stop && shown !== game.stop) stage();
      const today = comparing ? 1 : game.stop === 'storm' ? history.storm.day : state.milestones.M4.day || state.day;
      if (lastDay !== today) {
        lastDay = today;
        day.textContent = '第 ' + today + ' 天';
        dates.textContent = dateOf(today);
        line.style.width =
          (game.stop === 'finish' && !comparing && state.milestones.M4.done
            ? 100
            : Math.min(100, (100 * today) / 999)) + '%';
      }
      draw(now, dt);
      requestAnimationFrame(frame);
    } catch (error) {
      onError(error);
    }
  }
  stage();
  return () => {
    last = performance.now();
    line.style.width = '';
    if (!game.stop) {
      tools.hidden = false;
      caption.textContent = response;
    }
    frame(last);
    shell.classList.remove('preparing');
  };
}
