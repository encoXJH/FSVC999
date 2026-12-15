// src/game/ui/hud.js — 顶栏
import { dateOf } from '../state.js';
import { PACKAGES } from '../data/packages.js';
import { packageWu } from '../effects.js';
import { COMPLETION_STATUS_TEXT as COMPLETION } from '../data/text.js';
import { ACCEPTANCE_TEXT as ACCEPTANCE } from '../data/acceptance-text.js';
import { TERM_HUD_TEXT as TERM_TEXT, ALMANAC_TEXT } from '../data/solar-terms.js';
import { termStatus } from '../term-cards.js';
import { stewardOn } from '../steward.js';
import { financeState } from '../finance.js';
import { FINANCE_TEXT } from '../data/finance-text.js';

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

const WEATHER_NAMES = { sunny: '晴', cloudy: '多云', overcast: '阴', fog: '雾', light_rain: '小雨', heavy_rain: '大雨', storm: '暴雨', typhoon: '台风', heat: '高温', cold: '寒潮', humid: '回南天' };

export function createHud(root, state, onSpeed, { onSettings, onHome, onAlmanac, onSteward, canDelegate = () => true } = {}) {
  const el = document.createElement('div');
  el.id = 'hud-top';
  el.innerHTML = `
    <span class="day"></span>
    <span class="date"></span>
    <span class="weather"></span>
    <button class="term" type="button"></button>
    <span class="cash"></span>
    <span class="progress"></span>
    <span class="speed">
      <button data-s="0" title="暂停（空格）">⏸</button>
      <button data-s="1" title="1×（按 1）：每秒 1 天，从容地看工地">1×</button>
      <button data-s="2" title="2×（按 2）：每秒 2 天">2×</button>
      <button data-s="3" title="4×（按 3）：每秒 4 天，最快">4×</button>
    </span>
    <span class="hud-nav">
      <button id="hud-almanac"></button>
      <button id="hud-steward"></button>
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
  const termEl = el.querySelector('.term');
  const almanacBtn = el.querySelector('#hud-almanac');
  const stewardBtn = el.querySelector('#hud-steward');
  almanacBtn.textContent = ALMANAC_TEXT.button;
  almanacBtn.title = ALMANAC_TEXT.buttonTitle;
  termEl.title = ALMANAC_TEXT.buttonTitle;
  stewardBtn.title = TERM_TEXT.stewardTitle;
  almanacBtn.addEventListener('click', () => onAlmanac?.());
  stewardBtn.addEventListener('click', () => onSteward?.());
  termEl.addEventListener('click', () => onAlmanac?.());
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
    const term = termStatus(state.day);
    const chip = fill(term.no ? TERM_TEXT.chip : TERM_TEXT.chipEarly, term);
    setText(termEl, 'term', term.next ? `${chip} · ${fill(TERM_TEXT.next, term.next)}` : chip);
    const steward = stewardOn(state);
    const manual = !canDelegate();
    stewardBtn.title = manual ? '自主调度，仍可查看李工推演' : TERM_TEXT.stewardTitle;
    setText(stewardBtn, 'steward', manual ? '自主调度' : steward ? TERM_TEXT.stewardOn : TERM_TEXT.stewardOff);
    stewardBtn.classList.toggle('on', steward);
    const cash = Math.round(state.cash);
    // 资金为负后越亏越紧：透支（橙）、银行收紧（红）、材料断供（红 + 闪烁），并标注状态文字
    const finance = financeState(state.cash);
    const label = FINANCE_TEXT.label[finance];
    setText(cashEl, 'cash', `资金 ¥ ${cash.toLocaleString()} 万${label ? ` · ${label}` : ''}`);
    cashEl.classList.toggle('overdrawn', finance === 'overdrawn');
    cashEl.classList.toggle('tight', finance === 'tight');
    cashEl.classList.toggle('cutoff', finance === 'cutoff');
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
      const hold = state.flags.E26_hold;
      if (hold && !state.flags.E26_passed) {
        // 验收卡在门槛上：告诉玩家卡在哪一项、还有几天复核（T22）
        const reasons = hold.reasons || [];
        const kind = reasons.includes('trust') && reasons.includes('quality') ? 'holdBoth' : reasons.includes('trust') ? 'holdTrust' : 'holdQuality';
        completion = fill(ACCEPTANCE.status[kind], { days: Math.max(0, (passDay ?? state.day) - state.day) });
      } else if (state.flags.E26_passed || (passDay != null && passDay <= state.day)) completion = COMPLETION.settling;
      else if (passDay != null) completion = COMPLETION.waiting.replace('{days}', passDay - state.day);
      else completion = COMPLETION.pending;
    }
    if (progressEl.dataset.percent !== String(percent)) {
      progressEl.dataset.percent = percent;
      progressEl.style.setProperty('--built',percent+'%');
    }
    setText(progressEl, 'progress', `总进度 ${percent}%${completion ? ` · ${completion}` : ''}`);
  }

  return { update, setSpeed, el };
}
