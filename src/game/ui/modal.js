// src/game/ui/modal.js — 通用事件卡弹窗
import { EVENT_DRESSED_LABEL } from '../data/text.js';

let assetManifest = { img: [], portraits: [] };
let manifestPromise = null;
const warnedAssets = new Set();

function loadManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch('/assets/game/manifest.json')
      .then((r) => r.ok ? r.json() : assetManifest)
      .then((m) => { assetManifest = m; })
      .catch(() => {});
  }
  return manifestPromise;
}

export function createModal(root, onChoice) {
  let mask = null;
  loadManifest();

  function show(event) {
    hide();
    mask = document.createElement('div');
    mask.id = 'modal-mask';
    const card = document.createElement('div');
    card.id = 'modal-card';

    // 左边：插画 → 人物头像 → 名字首字。素材清单不存在的文件不发起 404 请求。
    const art = document.createElement('div');
    art.id = 'modal-art';
    const hasArt = event.art && assetManifest.img.includes(event.art);
    const hasPortrait = event.speaker && assetManifest.portraits.includes(event.speaker);
    card.classList.toggle('no-art', !hasArt && !hasPortrait);
    if (hasArt || hasPortrait) {
      const img = document.createElement('img');
      img.src = hasArt ? `/assets/game/img/${event.art}.webp` : `/assets/game/portraits/${event.speaker}.webp`;
      img.onerror = () => { img.remove(); art.textContent = (event.speaker || '事')[0]; };
      art.appendChild(img);
    } else {
      art.textContent = (event.speaker || '事')[0];
      const missing = event.art || event.speaker;
      if (missing && !warnedAssets.has(missing)) {
        warnedAssets.add(missing);
        console.warn(`[modal] 素材缺失，使用人物首字: ${missing}`);
      }
    }

    // 右边：正文和选项
    const body = document.createElement('div');
    body.id = 'modal-body';
    const title = document.createElement('div');
    title.id = 'modal-title';
    title.textContent = event.title || '';
    if (event.custom) {
      const ai = document.createElement('span');
      ai.textContent = 'AI 导演';
      ai.style.cssText = 'float:right;font-size:11px;border:1px solid var(--gold);padding:1px 5px;color:var(--gold);';
      title.appendChild(ai);
    }
    const scene = document.createElement('div');
    scene.id = 'modal-scene';
    scene.textContent = event.location ? `3D 现场 · ${event.location}` : '';
    scene.hidden = !event.location;
    const text = document.createElement('div');
    text.id = 'modal-text';
    text.textContent = event.text || '';
    const dressBadge = document.createElement('div');
    dressBadge.id = 'modal-dress-badge';
    dressBadge.textContent = EVENT_DRESSED_LABEL;
    dressBadge.hidden = true;
    dressBadge.style.cssText = 'align-self:flex-end;font-size:11px;color:var(--text-dim);margin-bottom:8px;';
    let speechInput = null;
    if (event.speech) {
      const prompt = document.createElement('label');
      prompt.id = 'modal-speech-label';
      prompt.textContent = event.speech.prompt;
      speechInput = document.createElement('textarea');
      speechInput.id = 'modal-speech';
      speechInput.maxLength = event.speech.maxLen || 50;
      speechInput.rows = 2;
      prompt.appendChild(speechInput);
      body.append(title, scene, text, dressBadge, prompt);
    }
    const options = document.createElement('div');
    options.id = 'modal-options';
    for (const opt of event.options || []) {
      const btn = document.createElement('button');
      btn.className = 'modal-option';
      btn.textContent = opt.label;
      if (opt.hint) {
        const hint = document.createElement('span');
        hint.className = 'hint';
        hint.textContent = opt.hint;
        btn.appendChild(hint);
      }
      if (opt.locked) {
        btn.disabled = true;
        const lock = document.createElement('span');
        lock.className = 'lock-hint';
        lock.textContent = opt.lockHint || '未解锁';
        btn.appendChild(lock);
      } else {
        btn.addEventListener('click', () => {
          onChoice(event.id, opt.key, speechInput?.value || '');
          hide();
        });
      }
      options.appendChild(btn);
    }

    if (!event.speech) body.append(title, scene, text, dressBadge);
    body.appendChild(options);
    card.appendChild(art);
    card.appendChild(body);
    mask.appendChild(card);
    root.appendChild(mask);
  }

  function hide() {
    if (mask) { mask.remove(); mask = null; }
  }

  function updateText(text, dressed) {
    if (!mask) return;
    const textEl = mask.querySelector('#modal-text');
    const badge = mask.querySelector('#modal-dress-badge');
    if (textEl) textEl.textContent = text;
    if (badge) badge.hidden = !dressed;
  }

  return { show, hide, updateText, get visible() { return !!mask; } };
}
