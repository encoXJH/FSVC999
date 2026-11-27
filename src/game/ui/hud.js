// src/game/ui/hud.js — 顶栏
import { dateOf } from '../state.js';
import { PACKAGES } from '../data/packages.js';
import { packageWu } from '../effects.js';
import { COMPLETION_STATUS_TEXT as COMPLETION } from '../data/text.js';

const WEATHER_NAMES = { sunny: '晴', cloudy: '多云', overcast: '阴', fog: '雾', light_rain: '小雨', heavy_rain: '大雨', storm: '暴雨', typhoon: '台风', heat: '高温', cold: '寒潮', humid: '回南天' };

export function createHud(root, state, onSpeed, { onSettings, onHome } = {}) {
  const el = document.createElement('div');
  el.id = 'hud-top';
  el.innerHTML = `
    <span class="day"></span>
    <span class="date"></span>
    <span class="weather"></span>
    <span class="cash"></span>
    <span class="progress"></span>
    <span class="speed">
      <button data-s="0" title="暂停（空格）">⏸</button>
      <button data-s="1" title="正常速度（1）">1×</button>
      <button data-s="2" title="二倍速度（2）">2×</button>
      <button data-s="3" title="四倍速度（3）">4×</button>
    </span>
    <span class="hud-nav">
      <button id="hud-settings" title="游戏设置">设置</button>
      <button id="hud-home" title="保存并返回主页">主页</button>
    </span>
  `;
  root.appendChild(el);
  const dayEl = el.querySelector('.day');
  const dateEl = el.querySelector('.date');
  const weatherEl = el.querySelector('.weather');
  const cashEl = el.querySelector('.cash');
  const progressEl = el.querySelector('.progress');
  const speedBtns = [...el.querySelectorAll('.speed button')];
  for (const b of speedBtns) {
    b.addEventListener('click', () => onSpeed(Number(b.dataset.s)));
  }
  el.querySelector('#hud-settings').addEventListener('click', () => onSettings?.());
  el.querySelector('#hud-home').addEventListener('click', () => onHome?.());

  let lastText = {};
  let lastCash = null;
  function flashCash(direction) {
    cashEl._flash?.cancel();
    cashEl._flash = cashEl.animate([
      { color: direction > 0 ? '#91d89d' : '#ef9185' },
      { color: '#f3c873' },
    ], { duration: 450, easing: 'ease-out' });
  }
  function setText(el, key, text) {
    if (lastText[key] === text) return;
    lastText[key] = text;
    el.textContent = text;
  }

  function setSpeed(s) {
    for (const b of speedBtns) b.classList.toggle('on', Number(b.dataset.s) === s);
  }

  function update() {
    setText(dayEl, 'day', `第 ${state.day} / 999 天`);
    setText(dateEl, 'date', dateOf(state.day));
    const w = state.weather.today;
    setText(weatherEl, 'weather', `${WEATHER_NAMES[w.type] || w.type} ${w.temp}℃`);
    const cash = Math.round(state.cash);
    setText(cashEl, 'cash', `资金 ¥ ${cash.toLocaleString()} 万`);
    if (lastCash !== null && cash !== lastCash) flashCash(cash - lastCash);
    lastCash = cash;
    // 总进度 = 已完成 WU / 总 WU
    const ids = Object.keys(PACKAGES);
    const total = ids.reduce((sum, id) => sum + packageWu(state, id), 0);
    const complete = ids.every((id) => state.packages[id].doneDay);
    const percent = complete ? 100 : Math.min(99, Math.round(state.stats.wuDone / total * 100));
    let completion = '';
    if (complete && !state.milestones.M4.done) {
      const passDay = state.flags.E26_passDay;
      if (state.flags.E26_passed || (passDay != null && passDay <= state.day)) completion = COMPLETION.settling;
      else if (passDay != null) completion = COMPLETION.waiting.replace('{days}', passDay - state.day);
      else completion = COMPLETION.pending;
    }
    setText(progressEl, 'progress', `总进度 ${percent}%${completion ? ` · ${completion}` : ''}`);
  }

  return { update, setSpeed };
}
