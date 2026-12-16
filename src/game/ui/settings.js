import {readSave} from '../save.js';
import { VOICE_SETTINGS_TEXT } from '../data/text.js';

export function createSettings(settings, { onChange, onClear, saveStatus, onSave, onArchive } = {}) {
  const mask = document.createElement('div');
  mask.id = 'settings-mask';
  mask.className = 'settings-mask';
  mask.style.display = 'none';
  const panel = document.createElement('section');
  panel.className = 'settings-panel';
  const head = document.createElement('div');
  head.className = 'settings-head';
  const title = document.createElement('h2');
  title.textContent = '设置';
  const close = document.createElement('button');
  close.textContent = '×';
  close.setAttribute('aria-label', '关闭设置');
  head.append(title, close);
  panel.appendChild(head);
  title.textContent = '游戏设置';
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-label', title.textContent);
  function group(label) {
    const section = document.createElement('section');
    const h = document.createElement('h3');
    h.textContent = label;
    section.append(h);
    panel.append(section);
    return section;
  }
  const play = group('经营与画面');
  const sound = group('声音与语音');
  mask.appendChild(panel);
  document.body.appendChild(mask);

  const change = () => onChange?.(settings);
  function select(label, key, values) {
    const row = document.createElement('div');
    row.className = 'settings-row';
    const name = document.createElement('span');
    name.textContent = label;
    const input = document.createElement('select');
    input.id = `setting-${key}`;
    for (const [value, text] of values) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = text;
      input.appendChild(option);
    }
    input.value = settings[key];
    input.addEventListener('change', () => { settings[key] = input.value; change(); });
    input.hidden = true;
    const choices = document.createElement('div');
    choices.className = 'settings-choices';
    choices.setAttribute('role','group');
    choices.setAttribute('aria-label',label);
    for (const [value,text] of values) {
      const button = document.createElement('button');
      button.textContent = text.replace('模式','');
      button.value = value;
      button.onclick = () => {
        input.value = value;
        input.dispatchEvent(new Event('change'));
      };
      choices.append(button);
    }
    const sync = () => Array.from(choices.children).forEach(b=>b.setAttribute('aria-pressed',String(b.value===input.value)));
    input.addEventListener('change',sync);
    sync();
    row.append(name,input,choices);
    play.append(row);
  }
  function range(label, key) {
    const row = document.createElement('label');
    row.className = 'settings-row';
    const name = document.createElement('span');
    name.textContent = label;
    const input = document.createElement('input');
    input.id = `setting-${key}`;
    input.type = 'range';
    input.min = '0'; input.max = '1'; input.step = '0.05'; input.value = settings[key];
    const output = document.createElement('output');
    output.textContent = `${Math.round(settings[key] * 100)}%`;
    input.addEventListener('input', () => {
      settings[key] = Number(input.value);
      output.textContent = `${Math.round(settings[key] * 100)}%`;
      change();
    });
    row.append(name, input, output);
    input.setAttribute('aria-label',label);
    const paint = () => input.style.setProperty('--percent',output.textContent);
    input.addEventListener('input',paint);
    paint();
    sound.append(row);
  }
  function toggle(label, key) {
    const row = document.createElement('label');
    row.className = 'settings-row';
    const name = document.createElement('span');
    name.textContent = label;
    const input = document.createElement('input');
    input.id = `setting-${key}`;
    input.type = 'checkbox';
    input.checked = settings[key];
    input.addEventListener('change', () => { settings[key] = input.checked; change(); });
    row.append(name, input);
    row.classList.add('settings-switch');
    (key==='speech'?sound:play).append(row);
  }

  select('经营难度', 'difficulty', [['experience', '体验模式'], ['standard', '标准模式'], ['challenge', '挑战模式']]);
  const detail = document.createElement('div');
  detail.className = 'difficulty-detail';
  const mode = panel.querySelector('#setting-difficulty');
  const describe = () => {
    detail.textContent = '仅影响完整经营 · ' + ({
      experience: '全程提示缺口数量，可一键招募或退租。',
      standard: '前 30 天详细教学，之后只提示缺少的工种。第 101 天起，仅在连续 7 天无进展且缺人或设备时预警。',
      challenge: '关闭主动调度提示与托管。仍可主动向李工查询推演。',
    })[mode.value];
  };
  mode.addEventListener('change', describe);
  describe();
  play.appendChild(detail);
  select('画质', 'quality', [['high', '高'], ['mid', '中'], ['low', '低']]);
  select('渲染比例','resolution',[['70','70%'],['85','85%'],['100','100%']]);
  select('经营帧率','fps',[['30','30'],['60','60'],['auto','不限']]);
  const full=document.createElement('button');
  full.className='display-full';
  full.textContent='切换全屏';
  full.onclick=async()=>{
    try { if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen(); }
    catch { status.textContent='请使用 F11 切换全屏'; }
  };
  play.append(full);
  range('总音量', 'master');
  range('音乐', 'music');
  range('音效', 'sfx');
  range(VOICE_SETTINGS_TEXT.level, 'voice');
  toggle(VOICE_SETTINGS_TEXT.enabled, 'speech');
  toggle('跳过教程', 'skipTutorial');

  const clear = document.createElement('button');
  clear.id = 'settings-clear';
  clear.className = 'settings-clear';
  clear.textContent = '清除存档';
  const status = document.createElement('div');
  status.className = 'settings-status';
  status.setAttribute('role', 'status');
  let confirming = false;
  clear.addEventListener('click', () => {
    if (!confirming) {
      confirming = true;
      clear.textContent = '再点一次确认清除';
      status.textContent = '清除本局及自动备份，保留手动档案和题字';
      return;
    }
    const result = onClear?.();
    confirming = false;
    clear.textContent = '清除存档';
    status.textContent = result?.ok ? '存档已清除' : '清除失败，原存档保留';
    if (result?.ok && !save.hidden) status.textContent = '已清除，手动保存可恢复自动保存';
  });
  const foot = document.createElement('footer');
  const done = document.createElement('button');
  done.textContent = '完成';
  const save = document.createElement('button');
  save.textContent = '保存进度';
  save.onclick = () => {
    confirming = false;
    clear.textContent = '清除存档';
    status.textContent = onSave();
  };
  foot.append(clear,status,save,done);
  const archive=document.createElement('details');
  archive.style.gridColumn='1/-1';
  function slots(){
    archive.replaceChildren();
    const label=document.createElement('summary');
    label.textContent='建设档案 · 手动存档与自动备份';
    archive.append(label);
    for(const slot of [1,2,3,'backup']){
      const entry=readSave(undefined,slot);
      const row=document.createElement('div');
      row.className='settings-row archive-row';
      const name=slot==='backup'?'自动备份':'档案 '+slot;
      const heading=document.createElement('span');
      heading.textContent=name;
      const info=document.createElement('span');
      info.textContent=entry.ok?'第 '+entry.state.day+' 天':entry.reason==='none'?'空档案':'无法读取';
      row.append(heading,info);
      const restore=document.createElement('button');
      restore.disabled=!entry.ok;
      restore.textContent='读取';
      restore.setAttribute('aria-label','读取'+name);
      restore.onclick=()=>{
        if(!confirm('读取'+name+'？继续游玩后会更新自动存档。')) return;
        try {
          // A departing game's final autosave can rotate the backup during navigation.
          sessionStorage.setItem('campus999.restore.'+slot,JSON.stringify(entry.state));
          location.assign('?mode=game&continue=1&slot='+slot);
        } catch {status.textContent='暂时无法读取，请检查浏览器存储空间';}
      };
      row.append(restore);
      if(slot!=='backup' && !save.hidden && onArchive){
        const write=document.createElement('button');
        write.textContent='写入';
        write.setAttribute('aria-label','写入'+name);
        write.onclick=()=>{
          if(entry.ok && !confirm('覆盖'+name+'？')) return;
          status.textContent=onArchive(slot)?'已写入'+name:'写入失败';
          slots();
        };
        row.append(write);
      }
      archive.append(row);
    }
  }
  panel.append(archive,foot);
  done.onclick = () => hide();

  let afterClose;
  const open = (done) => {
    status.textContent = saveStatus?.() || '';
    save.hidden = !status.textContent || !onSave;
    archive.open=false; slots(); panel.scrollTop=0;
    afterClose = typeof done === 'function' ? done : null; mask.style.display = 'flex'; close.focus({preventScroll:true}); };
  const hide = () => { mask.style.display = 'none'; status.textContent = ''; afterClose?.(); afterClose = null; confirming = false; clear.textContent = '清除存档'; };
  close.addEventListener('click', hide);
  mask.addEventListener('click', (e) => { if (e.target === mask) hide(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && mask.style.display !== 'none') {
      const items = [...panel.querySelectorAll('input,button,select,[tabindex="0"]')].filter(el => !el.disabled && el.getClientRects().length);
      if (document.activeElement === (e.shiftKey ? items[0] : items.at(-1))) {
        e.preventDefault();
        (e.shiftKey ? items.at(-1) : items[0])?.focus();
      }
    }
    if (e.key !== 'Escape' || e.repeat || e.defaultPrevented) return;
    e.preventDefault();
    if (mask.style.display === 'none') open(); else hide();
  });
  return { open, close: hide, get difficulty() { return settings.difficulty; }, setDifficulty(value) { mode.value = value; mode.dispatchEvent(new Event('change')); }, get visible() { return mask.style.display !== 'none'; } };
}
