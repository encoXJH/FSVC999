// src/game/ui/radio.js — 底栏：对讲记录 + 输入框
const NPC_NAMES = { li: '李工', chen: '老陈', fang: '阿芳', huang: '黄师傅', zhou: '小周', zheng: '郑处长', qian: '钱老板', player: '经理', system: '通知' };

export function createRadio(root, state, onSend, onAvatar, audio = null) {
  const el = document.createElement('div');
  el.id = 'hud-radio';
  el.innerHTML = `
    <div id="radio-log" class="collapse-target"></div>
    <div id="radio-hint" role="status" hidden></div>
    <div id="radio-input-row">
      <input id="radio-input" placeholder="对讲：输入指令或和工友聊聊……" maxlength="120">
      <button id="radio-send">发送</button>
    </div>
  `;
  root.appendChild(el);

  const logEl = el.querySelector('#radio-log');
  const inputEl = el.querySelector('#radio-input');
  const hintEl = el.querySelector('#radio-hint');
  const sendBtn = el.querySelector('#radio-send');

  function send() {
    const text = inputEl.value.trim();
    if (!text) return;
    inputEl.value = '';
    audio?.play('sfx_radio_click.mp3');
    audio?.play('sfx_radio_static.mp3');
    onSend(text);
  }
  sendBtn.addEventListener('click', send);
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') send();
  });

  // 添加一条对讲记录
  // 打字轻响一秒钟三十多下；通知类（system）用更轻的音量，避免连续通知时吵。
  function addLine(speaker, text, opts = {}) {
    const isNotice = speaker === 'system';
    const line = document.createElement('div');
    line.className = 'radio-line';
    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = (NPC_NAMES[speaker] || speaker)[0];
    if (onAvatar && state.npcs[speaker]) {
      avatar.style.cursor = 'pointer';
      avatar.title = `查看${NPC_NAMES[speaker]}的档案`;
      avatar.addEventListener('click', () => onAvatar(speaker));
    }
    const textEl = document.createElement('div');
    textEl.className = 'text';
    const speakerEl = document.createElement('span');
    speakerEl.className = 'speaker';
    speakerEl.textContent = (NPC_NAMES[speaker] || speaker) + '：';
    textEl.appendChild(speakerEl);
    // 打字机效果
    if (opts.typewriter && text.length > 0) {
      let i = 0;
      const contentEl = document.createElement('span');
      textEl.appendChild(contentEl);
      const timer = setInterval(() => {
        contentEl.textContent = text.slice(0, ++i);
        audio?.play('sfx_type.mp3', 'sfx', isNotice ? 0.12 : 0.25);
        if (i >= text.length) clearInterval(timer);
      }, 30);
    } else {
      const contentEl = document.createElement('span');
      contentEl.textContent = text;
      textEl.appendChild(contentEl);
    }
    if (opts.action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'dispatch-locate';
      button.textContent = opts.action.label;
      button.addEventListener('click', opts.action.run);
      textEl.appendChild(button);
    }
    line.appendChild(avatar);
    line.appendChild(textEl);
    logEl.appendChild(line);
    audio?.speak(speaker, text, { queue: true });
    logEl.scrollTop = logEl.scrollHeight;
    // 最多保留 50 条
    while (logEl.children.length > 50) logEl.firstChild.remove();
  }

  // 设置忙碌状态（对讲中……）
  function setBusy(busy) {
    if (busy) {
      sendBtn.disabled = true;
      sendBtn.textContent = '对讲中……';
      inputEl.disabled = true;
    } else {
      sendBtn.disabled = false;
      sendBtn.textContent = '发送';
      inputEl.disabled = false;
    }
  }

  // 添加可点击的建议按钮
  function addSuggestion(text, onClick) {
    const line = document.createElement('div');
    line.className = 'radio-line';
    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = '💡';
    const textEl = document.createElement('div');
    textEl.className = 'text';
    const btn = document.createElement('button');
    btn.className = 'suggestion-btn';
    btn.textContent = text;
    btn.style.cssText = 'background:rgba(243,200,115,.2);border:1px solid var(--gold);color:var(--gold);padding:4px 12px;border-radius:4px;cursor:pointer;font:inherit;';
    btn.addEventListener('click', () => {
      btn.disabled = true;
      btn.style.opacity = '0.5';
      onClick();
    });
    textEl.appendChild(btn);
    line.appendChild(avatar);
    line.appendChild(textEl);
    logEl.appendChild(line);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function setHint(text) {
    hintEl.textContent = text;
    hintEl.hidden = !text;
  }

  return { addLine, inputEl, setBusy, addSuggestion, setHint };
}
