import {voiceFace} from '../lip-sync.js';
// src/game/ui/radio.js — 对讲：默认收起成底部的一个小按钮，新消息在按钮上方短暂浮现（带按钮的消息也能直接点）；
// 点开（或按 Enter）才显示全部记录和输入框；空闲几秒自动收起，Esc 或"收起"按钮也能收。
// 所有文字用 textContent 写入；按钮上的字来自 data/text.js。界面不判定任何规则。
import { NPCS, SIDE_NPCS } from '../data/npcs.js';
import { RADIO_TEXT as T } from '../data/text.js';

// 说话人的称呼从人物数据取：配角（钱老板、刘大海、小陆、小雨）只在事件回话里出现，
// 写死名单会漏掉他们，对讲里就显示成原始编号。
const NPC_NAMES = {
  ...Object.fromEntries([...Object.values(NPCS), ...Object.values(SIDE_NPCS)].map((npc) => [npc.id, npc.call])),
  player: '经理', system: '通知',
};

const TYPE_MS = 30;           // 打字机每个字 30 毫秒
const MAX_PEEK = 2;           // 收起时最多同时浮几条
const PEEK_LONG = 36;         // 新来的是长句时，只留这一条（两条长句会挡住画面）
const FADE_MS = 450;          // 浮条淡出多久后移除
const MANUAL_HOLD_MS = 12000; // 玩家亲手打开后，空闲这么久才收起
const ACTION_HOLD_MS = 12000; // 带按钮的消息至少停留这么久

// 一条消息停留多久（毫秒）：按字数给阅读时间。
function holdFor(text, needsAction = false) {
  const base = Math.max(4500, Math.min(14000, 3500 + 160 * [...String(text)].length));
  return needsAction ? Math.max(base, ACTION_HOLD_MS) : base;
}

import {craneIdle} from '../site-status.js';

export function createRadio(root, state, onSend, onAvatar, audio = null) {
  const el = document.createElement('div');
  el.id = 'hud-radio';
  el.className = 'folded';
  el.innerHTML = `
    <div id="radio-log" class="collapse-target"></div>
    <div id="radio-hint" role="status" hidden></div>
    <div id="radio-input-row">
      <input id="radio-input" placeholder="对讲：输入指令或和工友聊聊……" maxlength="120">
      <button id="radio-send">发送</button>
      <button id="radio-fold" type="button"></button>
    </div>
    <div id="radio-peek" aria-live="polite"></div>
    <button id="radio-toggle" type="button" aria-controls="radio-log" aria-expanded="false"></button>
  `;
  root.appendChild(el);

  const logEl = el.querySelector('#radio-log');
  const inputEl = el.querySelector('#radio-input');
  const hintEl = el.querySelector('#radio-hint');
  const sendBtn = el.querySelector('#radio-send');
  const foldBtn = el.querySelector('#radio-fold');
  const toggleBtn = el.querySelector('#radio-toggle');
  const peekEl = el.querySelector('#radio-peek');
  toggleBtn.textContent = T.open;
  toggleBtn.title = T.openTitle;
  foldBtn.textContent = T.fold;
  foldBtn.title = T.foldTitle;

  const doc = el.ownerDocument;
  const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  let expanded = false;
  let sticky = false;       // 无人演示：一直展开
  let busy = false;         // 对讲中（等回话）
  let hovering = false;     // 鼠标停在浮条上：正在读的字先不淡出（不阻止对讲收起）
  let lastActivity = -Infinity;
  let hold = MANUAL_HOLD_MS;
  let hint = '';
  let hintPeek = null;
  // 每条消息在按钮上方都有一条浮条（展开时藏着）：left 剩余毫秒，typing 打字中（先不走表），out 正在淡出
  const peeks = [];

  const touch = (ms = nowMs()) => { lastActivity = ms; };
  const inputFocused = () => !!doc && doc.activeElement === inputEl;

  function send() {
    const text = inputEl.value.trim();
    if (!text) return;
    inputEl.value = '';
    audio?.play('sfx_radio_click.mp3');
    audio?.play('sfx_radio_static.mp3');
    touch();
    onSend(text);
  }
  sendBtn.addEventListener('click', send);
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') send();
  });
  inputEl.addEventListener('input', () => touch());

  // ---- 浮在按钮上方的消息 ----
  function fade(item, now = nowMs()) {
    if (item.out) return;
    item.out = true;
    item.line.classList.add('out');
    item.removedAt = now + FADE_MS;
  }
  function drop(item) {
    item.line.remove();
    const at = peeks.indexOf(item);
    if (at >= 0) peeks.splice(at, 1);
  }
  function clearPeek() {
    peeks.length = 0;
    hintPeek = null;
    peekEl.replaceChildren();
  }
  // 普通的浮条只留最近的 max 条，更早的先淡出（新来的是长句时只留一条，免得挡住画面）。
  // 带按钮的浮条单独算，最多一条最新的：它不能被后来的消息挤掉——玩家可能正要伸手去点。
  function trimPeek(max = MAX_PEEK, longText = null) {
    const live = peeks.filter((p) => !p.out && p !== hintPeek);
    const keep = longText && [...longText].length > PEEK_LONG ? 1 : max;
    const plain = live.filter((p) => !p.needsAction);
    for (const old of plain.slice(0, Math.max(0, plain.length - keep))) fade(old);
    const actions = live.filter((p) => p.needsAction);
    for (const old of actions.slice(0, Math.max(0, actions.length - 1))) fade(old);
  }
  function pushPeek(line, text, { typing = false, needsAction = false } = {}) {
    peekEl.appendChild(line);
    const item = { line, text, needsAction, left: holdFor(text, needsAction) + (typing ? [...text].length * TYPE_MS : 0), last: nowMs(), typing, out: false, removedAt: 0 };
    peeks.push(item);
    trimPeek(MAX_PEEK, text);
    return item;
  }
  function peekAvatar(speaker) {
    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = speaker === 'tip' ? '💡' : (NPC_NAMES[speaker] || speaker)[0];
    voiceFace(avatar,speaker);
    return avatar;
  }
  // 一条对讲消息的浮条（带它自己的按钮）；返回计时记录，打字机同步文字时写 item.content
  function addPeek(speaker, text, opts = {}) {
    const line = document.createElement('div');
    // 带按钮的浮条不截断文字（最多两行）：数字和按钮都要看得见
    line.className = opts.action ? 'radio-peek-line has-action' : 'radio-peek-line';
    const textEl = document.createElement('div');
    textEl.className = 'text';
    // 截断只作用在文字上：说话人和内容放进一个内层元素，按钮留在外面，不会被裁掉
    const words = document.createElement('span');
    words.className = 'words';
    const speakerEl = document.createElement('span');
    speakerEl.className = 'speaker';
    speakerEl.textContent = (NPC_NAMES[speaker] || speaker) + '：';
    const content = document.createElement('span');
    words.append(speakerEl, content);
    textEl.append(words);
    const face=peekAvatar(speaker);
    line.append(face, textEl);
    const typing = !!opts.typewriter && text.length > 0;
    if (!typing) content.textContent = text;
    const item = pushPeek(line, text, { typing, needsAction: !!opts.action });
    item.face=face;
    item.content = content;
    if (opts.action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'dispatch-locate';
      button.textContent = opts.action.label;
      button.addEventListener('click', opts.action.run);
      textEl.appendChild(button);
    }
    return item;
  }
  // 提示语（如"预计第 N 天进场"）：收起时放在按钮上方，一直显示到提示撤掉
  function showHint() {
    if (hintPeek) drop(hintPeek);
    hintPeek = null;
    if (!hint) return;
    const line = document.createElement('div');
    line.className = 'radio-peek-line hint';
    const textEl = document.createElement('div');
    textEl.className = 'text';
    textEl.textContent = hint;
    line.appendChild(textEl);
    peekEl.appendChild(line);
    hintPeek = { line, text: hint, needsAction: false, left: Infinity, last: 0, typing: false, out: false, removedAt: 0 };
    peeks.push(hintPeek);
  }

  // ---- 收起 / 展开 ----
  function setExpanded(next) {
    if (expanded === next) return;
    expanded = next;
    el.classList.toggle('folded', !expanded);
    root.classList.toggle('radio-folded', !expanded);
    toggleBtn.setAttribute('aria-expanded', String(expanded));
    if (next) {
      clearPeek();   // 展开时记录区里全有，浮条用不上
    } else {
      // 收起：把展开期间攒下的浮条重新计时（刚出现的几条），旧的淡出；提示语放上去
      const now = nowMs();
      for (const item of peeks) { item.left = holdFor(item.text, item.needsAction); item.last = now; item.typing = false; }
      trimPeek();
      if (inputFocused()) inputEl.blur?.();
      showHint();
    }
    touch();
  }
  function expand() { hold = Math.max(hold, MANUAL_HOLD_MS); setExpanded(true); }
  function collapse() { setExpanded(false); }

  toggleBtn.addEventListener('click', () => { if (expanded) collapse(); else expand(); });
  foldBtn.addEventListener('click', collapse);
  peekEl.addEventListener('pointerenter', () => { hovering = true; });
  peekEl.addEventListener('pointerleave', () => { hovering = false; });

  // Esc 收起（展开时）。设置面板开着、焦点在里面时 Esc 归设置面板。
  // 只 preventDefault、不拦传播：设置面板自己的监听器会检查 defaultPrevented，不会被顺带打开。
  const onKeydown = (e) => {
    if (!expanded || e.key !== 'Escape' || e.repeat) return;
    if (e.target?.closest?.('#settings-mask')) return;
    e.preventDefault();
    collapse();
  };
  doc?.addEventListener?.('keydown', onKeydown, true);

  // 添加一条对讲记录
  // 打字轻响一秒钟三十多下；通知类（system）用更轻的音量，避免连续通知时吵。
  const transient = new Map();
  let serial = 0;
  function prune(clear = false) {
    for (const [line, item] of transient) {
      if (!clear && item.current() && line.parentNode) continue;
      transient.delete(line);
      clearInterval(line.__typeTimer);
      drop(line.__peek);
      line.remove();
      audio?.stopSpeech?.(item.channel);
    }
  }
  function addLine(speaker, text, opts = {}) {
    // Old save files and direct conversation both carry rendered NPC text.
    const idle = speaker === 'chen' && text.match(/^(?:有\s*)?(\d+)\s*台塔吊(?:还没派上活|没活干)/);
    const current = opts.current || (idle ? () => state.phase === 'play' && state.cranes.n > 0 && craneIdle(state) === Number(idle[1]) : null);
    if (current && !current()) return;
    const isNotice = speaker === 'system';
    const line = document.createElement('div');
    line.className = 'radio-line';
    const avatar = peekAvatar(speaker);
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
    const contentEl = document.createElement('span');
    textEl.append(speakerEl, contentEl);
    // 任何一条新消息都算"有动静"：刷新空闲计时；带按钮的行多留一会儿
    touch();
    hold = holdFor(text, !!opts.action);
    // 浮条（展开时藏着）：带按钮的行收起后按钮还在浮条里，点得到
    const peek = addPeek(speaker, text, opts);
    line.__peek = peek;
    // 打字机效果
    if (opts.typewriter && text.length > 0) {
      let i = 0;
      const timer = setInterval(() => {
        contentEl.textContent = text.slice(0, ++i);
        peek.content.textContent = contentEl.textContent;
        audio?.play('sfx_type.mp3', 'sfx', isNotice ? 0.12 : 0.25);
        if (i >= text.length) {
          clearInterval(timer);
          line.__typeTimer = 0;
          peek.typing = false;
          peek.last = nowMs();
        }
      }, TYPE_MS);
      // 这一行被"最多保留 50 条"挤掉时，定时器要一并停掉：否则它会对着已脱离页面的节点继续打字并出声。
      line.__typeTimer = timer;
    } else {
      contentEl.textContent = text;
    }
    if (opts.action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'dispatch-locate';
      button.textContent = opts.action.label;
      button.addEventListener('click', opts.action.run);
      textEl.appendChild(button);
    }
    line.append(avatar, textEl);
    logEl.appendChild(line);
    const channel = current ? 'dispatch-' + (++serial) : 'radio';
    if (current) transient.set(line,{current,channel});
    audio?.speak(speaker, text, { queue: true, channel, jaw:value=>{
      avatar.moveJaw?.(value);
      peek?.face?.moveJaw?.(value);
    }});
    logEl.scrollTop = logEl.scrollHeight;
    // 最多保留 50 条
    while (logEl.children.length > 50) {
      const old = logEl.firstChild;
      if (old.__typeTimer) clearInterval(old.__typeTimer);
      if (old.__peek && !old.__peek.out) { old.__peek.typing = false; old.__peek.last = nowMs(); }   // 浮条不再等打字结束
      old.remove();
    }
  }

  // 设置忙碌状态（对讲中……）
  function setBusy(value) {
    busy = !!value;
    touch();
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

  // 添加可点击的建议按钮：记录里一条，浮条里也一条（收起后点得到）
  function addSuggestion(text, onClick) {
    touch();
    hold = Math.max(hold, ACTION_HOLD_MS);
    const make = () => {
      const button = document.createElement('button');
      button.className = 'suggestion-btn';
      button.textContent = text;
      button.style.cssText = 'background:rgba(243,200,115,.2);border:1px solid var(--gold);color:var(--gold);padding:4px 12px;border-radius:4px;cursor:pointer;font:inherit;';
      button.addEventListener('click', () => {
        button.disabled = true;
        button.style.opacity = '0.5';
        onClick();
      });
      return button;
    };
    const logText = document.createElement('div');
    logText.className = 'text';
    logText.appendChild(make());
    const line = document.createElement('div');
    line.className = 'radio-line';
    line.append(peekAvatar('tip'), logText);
    logEl.appendChild(line);
    logEl.scrollTop = logEl.scrollHeight;
    const peekLine = document.createElement('div');
    peekLine.className = 'radio-peek-line has-action';
    const peekText = document.createElement('div');
    peekText.className = 'text';
    peekText.appendChild(make());
    peekLine.append(peekAvatar('tip'), peekText);
    pushPeek(peekLine, text, { needsAction: true });
  }

  function setHint(text) {
    hint = text || '';
    hintEl.textContent = hint;
    hintEl.hidden = !hint;
    if (!expanded) showHint();
  }

  // 每 0.1 秒由主循环调用一次（不自己起定时器）：空闲到点收起对讲；浮条到点淡出（鼠标停在浮条上时先不走表）
  function update(now = nowMs()) {
    prune();
    // 焦点在输入框里、鼠标停在栏上都不阻止收起：发完消息后焦点还留在输入框、鼠标还停在"发送"上，不放行就会一直开着。
    if (expanded && !sticky && !busy && now - lastActivity > hold && !inputEl.value.trim()) setExpanded(false);
    for (const item of [...peeks]) {
      if (item === hintPeek) continue;
      if (!item.out) {
        if (!hovering && !item.typing) item.left -= now - item.last;
        item.last = now;
        if (item.left <= 0) fade(item, now);
      } else if (now >= item.removedAt) drop(item);
    }
  }

  root.classList.add('radio-folded');
  return {
    clearReminders: () => prune(true), addLine, inputEl, setBusy, addSuggestion, setHint, update, expand, collapse,
    // 无人演示：一直展开，不自动收起
    setSticky(value) { sticky = !!value; if (sticky) setExpanded(true); },
    get expanded() { return expanded; },
  };
}
