import {voiceFace} from '../lip-sync.js';
// src/game/ui/modal.js — 通用事件卡弹窗
import { MANAGER_DECISION_TEXT as DECISION } from '../data/manager-decisions.js';

let assetManifest = { img: [], portraits: [] };
let manifestLoaded = false;
let manifestPromise = null;
const warnedAssets = new Set();
const manifestListeners = new Set();

// 素材清单是异步取的。章节试玩直接跳进游戏时，第一张事件卡可能在清单回来之前就弹出来了
// （原来是同步读清单：清单没到就判成"素材缺失"，插画区只显示首字）。取回后通知正在显示的卡片补图。
function loadManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch('/assets/game/manifest.json')
      .then((r) => r.ok ? r.json() : assetManifest)
      .then((m) => { assetManifest = m; })
      .catch(() => {})
      .then(() => { manifestLoaded = true; for (const fn of [...manifestListeners]) fn(); });
  }
  return manifestPromise;
}

export function createModal(root, onChoice) {
  let mask = null;
  let decisionView = null;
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
    art.dataset.scene = event.art || '';
    // 清单已取回：按清单判断。还没取回：先用首字占位，清单回来后由 onManifest 补图
    const badge=document.createElement('span');
    badge.style.cssText='float:left;width:44px;height:44px;border-radius:50%;margin:0 12px 4px 0';
    const voiced=voiceFace(badge,event.speaker);
    mask.moveJaw=value=>{art.moveJaw?.(value);badge.moveJaw?.(value);};
    const fillArt = () => {
      const hasArt = !!event.art && assetManifest.img.includes(event.art);
      const hasPortrait = !!event.speaker && assetManifest.portraits.includes(event.speaker);
      card.classList.toggle('no-art', !hasArt && !hasPortrait);
      // 有插画：卡片加宽，插画在上方整幅显示（样式在 game.css 的 #modal-card.has-art）
      card.classList.toggle('has-art', hasArt);
      art.replaceChildren();
      if(hasPortrait && !hasArt && voiceFace(art,event.speaker)) return;
      if (hasArt || hasPortrait) {
        const img = document.createElement('img');
        img.src = hasArt ? `/assets/game/img/${event.art}.webp` : `/assets/game/portraits/${event.speaker}.webp`;
        img.alt = '';
        if (hasArt) art.style.setProperty('--art-bg', 'url("' + img.src + '")');
        img.onerror = () => { img.remove(); art.textContent = (event.speaker || '事')[0]; };
        art.appendChild(img);
      } else {
        art.textContent = (event.speaker || '事')[0];
        // 清单还没到不算缺失：等它回来再判断，那时如果仍没有才提示
        const missing = event.art || event.speaker;
        if (manifestLoaded && missing && !warnedAssets.has(missing)) {
          warnedAssets.add(missing);
          console.warn(`[modal] 素材缺失，使用人物首字: ${missing}`);
        }
      }
    };
    fillArt();
    if (!manifestLoaded) {
      const onManifest = () => { manifestListeners.delete(onManifest); if (card.isConnected) fillArt(); };
      manifestListeners.add(onManifest);
    }

    // 右边：正文和选项
    const body = document.createElement('div');
    body.id = 'modal-body';
    const title = document.createElement('div');
    title.id = 'modal-title';
    title.textContent = event.title || '';
    if(voiced && event.art) title.appendChild(badge);
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', title.id);
    if (event.siteObjective) card.classList.add('has-site-objective');
    if (event.decision) {
      card.classList.add('manager-decision');
      card.tabIndex = -1;
    }
    if (event.custom) {
      const ai = document.createElement('span');
      ai.textContent = '工地插曲';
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
      body.append(title, scene, text, prompt);
    }
    if (!event.speech) body.append(title, scene, text);
    if (event.siteObjective) {
      const brief = document.createElement('div');
      brief.className = 'modal-site-brief';
      const name = document.createElement('strong');
      name.textContent = event.siteObjective.title;
      const task = document.createElement('p');
      task.textContent = event.siteObjective.task;
      brief.append(name, task);
      body.appendChild(brief);
    }
    if (event.decision) {
      const briefing = document.createElement('div');
      briefing.className = 'manager-briefing';
      const pending = document.createElement('strong');
      pending.textContent = DECISION.pending;
      const advice = document.createElement('p');
      advice.id = 'manager-advice';
      const help = document.createElement('p');
      help.className = 'manager-help';
      help.textContent = DECISION.help;
      briefing.append(pending, advice, help);
      body.appendChild(briefing);
      decisionView = { advice, marks: new Map() };
    }

    const options = document.createElement('div');
    options.id = 'modal-options';
    (event.options || []).forEach((opt, index) => {
      const btn = document.createElement('button');
      btn.className = 'modal-option';
      btn.type = 'button';
      // 选项顺序由规则层轮换：按钮上的字母是位置（A = 第一个），对讲里说"选 A"选中的就是它
      const place = 'ABC'[index] || '';
      btn.textContent = event.decision ? `${place} · ${opt.label}` : opt.label;
      if (decisionView) {
        const mark = document.createElement('span');
        mark.className = 'manager-recommendation';
        mark.textContent = DECISION.recommended;
        btn.appendChild(mark);
        decisionView.marks.set(opt.key, mark);
      }
      const tradeoff = event.siteObjective?.options[opt.key];
      if (opt.hint && !tradeoff) {
        const hint = document.createElement('span');
        hint.className = 'hint';
        hint.textContent = opt.hint;
        btn.appendChild(hint);
      }
      if (tradeoff) {
        const detail = document.createElement('span');
        detail.className = 'site-option-detail';
        detail.textContent = tradeoff;
        btn.appendChild(detail);
      }
      if (opt.locked) {
        btn.disabled = true;
        const lock = document.createElement('span');
        lock.className = 'lock-hint';
        lock.textContent = opt.lockHint || '未解锁';
        btn.appendChild(lock);
      } else {
        btn.addEventListener('click', () => {
          const result = onChoice(event.id, opt.key, speechInput?.value || '');
          if (result?.ok !== false) hide();
        });
      }
      options.appendChild(btn);
    });

    body.appendChild(options);
    card.appendChild(art);
    card.appendChild(body);
    mask.appendChild(card);
    root.appendChild(mask);
    if (event.decision) {
      updateDecision(event.decision);
      card.focus();
    }
  }

  function updateDecision(decision) {
    if (!decisionView || !decision) return;
    const { advice, marks } = decisionView;
    advice.hidden = !decision.advice;
    advice.textContent = decision.advice ? `${DECISION.byline}：${decision.advice}` : '';
    for (const [key, mark] of marks) mark.hidden = key !== decision.recommendedKey;
  }

  function hide() {
    if (mask) { mask.remove(); mask = null; decisionView = null; }
  }

  return { show, hide, get jaw(){return mask?.moveJaw;}, updateDecision, get visible() { return !!mask; } };
}
