import { createExcavatorView } from '../excavator-view.js';
import { firstScoop, advanceScoop } from '../first-scoop.js';
import { bucketPos } from '../excavator.js';
import { fitMachineShot } from '../tower-crane-shot.js';
import { Vector3 } from 'three';

const point = new Vector3(550,0,-350);
const labels = ['下挖收斗','抬臂回转','翻斗装车','第一斗已装车'];
const motor = 'amb_excavator.mp3';

export function beginScoop(core, audio, shell, reduced, done) {
  const view = createExcavatorView(core.scene,point);
  const run = firstScoop();
  view.show();
  view.sync(run.session);
  let held = false, auto = false, settled = 0, active = true;
  const ui = document.createElement('section');
  ui.className = 'scoop';
  ui.innerHTML = `<div class="scoop-meter"><span>第一铲土　 /　挖掘机</span><output></output></div>
    <div class="scoop-dock">
    <div class="scoop-steps"><i></i><i></i><i></i></div>
    <button class="scoop-act" type="button"><kbd>空格</kbd><strong aria-live="polite"></strong><span>→</span></button>
    <small>长按空格连续操作，或点击分步完成</small></div>
    <button class="scoop-pass" type="button">交给工友 ↗</button>`;
  shell.append(ui);
  const act = ui.querySelector('.scoop-act'), pass = ui.querySelector('.scoop-pass');
  const text = ui.querySelector('strong'), readout = ui.querySelector('output');
  const bars = [...ui.querySelectorAll('i')];
  const abort = new AbortController(), opt = {signal:abort.signal};
  function finish() {
    if (!active) return;
    active = false;
    abort.abort();
    audio.motor(motor,0);
    view.hide();
    ui.remove();
    done(run.stage === 3);
  }
  function stop() {
    held = auto = false;
    audio.motor(motor,0);
  }
  pass.onclick = finish;
  act.onclick = () => { if (run.stage < 3) auto = true; };
  document.addEventListener('keydown', e => {
    if (e.code !== 'Space' || e.target === pass || (e.target.closest?.('button') && e.target !== act)) return;
    e.preventDefault();
    if (!e.repeat) held = true;
  }, opt);
  document.addEventListener('keyup', e => {
    if (e.code === 'Space' && held) { held = false; e.preventDefault(); }
  }, opt);
  window.addEventListener('blur',stop,opt);
  document.addEventListener('visibilitychange',stop,opt);
  act.focus({preventScroll:true});
  let width, height, shot;
  const center = new Vector3(0,3,0);
  const points = [[0,0,-14],[0,1,13],[0,8,8],[0,9,-7],[0,11,0],[9,8,0],[8,0,0],[0,0,9]]
    .map(([x,y,z])=>({x,y,z}));
  return {
    finish,
    tick(dt) {
      const before = run.stage;
      const running = (held || auto) && before < 3 && !document.hidden;
      const events = running ? advanceScoop(run, dt) : {};
      if (before !== run.stage) {
        auto = false;
        audio.play(events.dumped ? 'sfx_pump_safe.mp3' : 'sfx_pour_ok.mp3','sfx',.52);
      }
      audio.motor(motor,running ? .45 : 0);
      view.sync(run.session,dt,events);
      if (text.textContent !== labels[run.stage]) text.textContent = labels[run.stage];
      readout.textContent = '斗高 ' + bucketPos(run.session).y.toFixed(1) + ' m';
      bars.forEach((bar,i)=>bar.style.setProperty('--p', (i < run.stage ? 100 : i === run.stage ? run.progress*100 : 0) + '%'));
      if (run.stage === 3) {
        ui.classList.add('loaded');
        settled += dt;
        if (settled > 1.45) finish();
      }
    },
    frame(pos,aim) {
      if (width !== innerWidth || height !== innerHeight) {
        width = innerWidth; height = innerHeight;
        const insets = {left:.04,right:.04,top:Math.min(.23,88/height),bottom:Math.min(.32,132/height)};
        shot = fitMachineShot(41,width/height,insets,points,center,{azimuth:.18,pitch:.42});
      }
      pos.copy(shot.position).add(point);
      aim.copy(shot.target).add(point);
      if (!reduced && width/height > 1.25) {
        const z = bucketPos(run.session).z;
        aim.z += .16*z;
        pos.z += .12*z;
      }
    }
  };
}
