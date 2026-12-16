import { SITE, ux, uz } from '../../layout.js';
import { WEATHER } from '../data/climate.js';
import { VIEWER_TEXT as TEXT } from '../data/text.js';
import { SCHOOL } from '../data/campus.js';

export function createViewerTools(onWeather, onSound = () => {}, viewer) {
  const panel = document.createElement('aside');
  panel.id = 'viewer-tools';
  panel.setAttribute('aria-labelledby', 'viewer-tools-title');
  const title = document.createElement('h2');
  title.id = 'viewer-tools-title';
  title.textContent = TEXT.title;
  // 这是"探探学校"：先告诉玩家看的是哪所学校
  const school = document.createElement('p');
  school.className = 'viewer-school';
  const schoolName = document.createElement('span');
  schoolName.className = 'viewer-school-name';
  schoolName.textContent = SCHOOL.line;
  const schoolMotto = document.createElement('span');
  schoolMotto.className = 'viewer-school-motto';
  schoolMotto.textContent = SCHOOL.motto;
  school.append(schoolName, schoolMotto);
  const keys = document.createElement('div');
  keys.className = 'viewer-keys';
  for (const [labels, text] of [[['W', 'A', 'S', 'D'], TEXT.move], [['T'], TEXT.top], [['R'], TEXT.reset]]) {
    const row = document.createElement('div');
    const group = document.createElement('span');
    group.className = 'viewer-keycaps';
    for (const label of labels) {
      const key = document.createElement('kbd');
      key.textContent = label;
      group.appendChild(key);
    }
    const hint = document.createElement('span');
    hint.textContent = text;
    row.append(group, hint);
    keys.appendChild(row);
  }

  const weather = document.createElement('label');
  weather.className = 'viewer-weather';
  const caption = document.createElement('span');
  caption.textContent = TEXT.weather;
  const select = document.createElement('select');
  select.id = 'viewer-weather';
  select.setAttribute('aria-describedby', 'viewer-weather-hint');
  for (const { key, name } of Object.values(WEATHER)) {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = name;
    select.appendChild(option);
  }
  select.value = 'sunny';
  let soundEnabled = true;
  select.addEventListener('change', () => onWeather(select.value, soundEnabled));
  weather.append(caption, select);
  const hint = document.createElement('p');
  hint.id = 'viewer-weather-hint';
  hint.textContent = TEXT.weatherHint;
  const sound = document.createElement('button');
  sound.type = 'button';
  sound.id = 'viewer-sound';
  function updateSoundLabel() {
    sound.textContent = soundEnabled ? TEXT.soundOn : TEXT.soundOff;
    sound.setAttribute('aria-pressed', String(soundEnabled));
  }
  updateSoundLabel();
  sound.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    updateSoundLabel();
    onSound(select.value, soundEnabled);
  });
  const fold = document.createElement('button');
  fold.type = 'button';
  fold.className = 'viewer-fold';
  const body = document.createElement('div');
  body.id = 'viewer-options';
  fold.setAttribute('aria-controls', body.id);
  function collapse(value) {
    body.hidden = value;
    fold.textContent = value ? '展开' : '收起';
    fold.setAttribute('aria-expanded', String(!value));
    panel.classList.toggle('folded', value);
  }
  fold.onclick = () => collapse(!body.hidden);
  collapse(innerHeight < 520);
  title.append(fold);
  const views = document.createElement('nav');
  views.className = 'viewer-views';
  views.setAttribute('aria-label','校园取景');
  const gate = SITE.schoolGate, track = SITE.track1;
  const presets = [
    ['校门', [ux(gate.x)-5, 7, uz(gate.y)+42], [ux(gate.x), 6, uz(gate.y)-5]],
    ['教学楼', [36, 22, 155], [0, 11, 81]],
    ['运动场', [ux(track.cx)+57, 52, uz(track.cy)+96], [ux(track.cx), 1, uz(track.cy)]],
  ];
  if (viewer?.landmark) {
    const {name, eye, target} = viewer.landmark;
    presets.push([name,eye,target]);
  }
  const memory=document.createElement('aside');
  memory.className='tour-memory';
  memory.hidden=true;
  memory.setAttribute('aria-live','polite');
  function recall(name){
    const row=viewer.memories?.get(name===viewer.landmark?.name?'古井':name);
    memory.hidden=!row;
    if(!row)return;
    const close=document.createElement('button');
    close.textContent='×';
    close.setAttribute('aria-label','收起建设回忆');
    close.onclick=()=>{memory.hidden=true;};
    const stamp=document.createElement('small');
    stamp.textContent='建设回忆　 /　第 '+row.day+' 天　·　'+row.title;
    const decision=document.createElement('strong');
    decision.textContent=row.decision;
    memory.replaceChildren(close,stamp,decision);
    if(row.quote){
      const quote=document.createElement('p');
      quote.textContent='“'+row.quote+'”';
      memory.append(quote);
    }
  }
  if (viewer) {
    for (const [label, action] of [
      ...presets.map(([name, eye, target]) => [name, () => viewer.visit(eye, target)]),
      ['切换俯视', viewer.toggleTop], ['复位', viewer.reset],
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      const remembered=viewer.memories?.has(label===viewer.landmark?.name?'古井':label);
      if(remembered) button.classList.add('remembered');
      button.onclick=()=>{action();recall(label);};
      views.append(button);
    }
  }
  body.append(school, views, keys, weather, hint, sound);
  panel.append(title, body);
  document.body.append(panel,memory);
  return () => {panel.remove();memory.remove();};
}
