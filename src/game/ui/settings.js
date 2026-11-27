import { VOICE_SETTINGS_TEXT } from '../data/text.js';

export function createSettings(settings, { onChange, onClear } = {}) {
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
  mask.appendChild(panel);
  document.body.appendChild(mask);

  const change = () => onChange?.(settings);
  function select(label, key, values) {
    const row = document.createElement('label');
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
    row.append(name, input);
    panel.appendChild(row);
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
    panel.appendChild(row);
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
    panel.appendChild(row);
  }

  select('画质', 'quality', [['high', '高'], ['mid', '中'], ['low', '低']]);
  range('总音量', 'master');
  range('音乐', 'music');
  range('音效', 'sfx');
  range(VOICE_SETTINGS_TEXT.level, 'voice');
  select('AI 模式', 'aiMode', [['auto', '自动'], ['offline', '强制离线']]);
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
      status.textContent = '此操作只清除本局进度，保留校石题字';
      return;
    }
    onClear?.();
    confirming = false;
    clear.textContent = '清除存档';
    status.textContent = '存档已清除';
  });
  panel.append(clear, status);

  const open = () => { mask.style.display = 'flex'; };
  const hide = () => { mask.style.display = 'none'; confirming = false; clear.textContent = '清除存档'; };
  close.addEventListener('click', hide);
  mask.addEventListener('click', (e) => { if (e.target === mask) hide(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.repeat || e.defaultPrevented) return;
    e.preventDefault();
    if (mask.style.display === 'none') open(); else hide();
  });
  return { open, close: hide, get visible() { return mask.style.display !== 'none'; } };
}
