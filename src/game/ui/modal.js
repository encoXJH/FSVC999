// src/game/ui/modal.js — 通用事件卡弹窗
export function createModal(root, onChoice) {
  let mask = null;

  function show(event) {
    hide();
    mask = document.createElement('div');
    mask.id = 'modal-mask';
    const card = document.createElement('div');
    card.id = 'modal-card';

    // 左边：插画或人物名字
    const art = document.createElement('div');
    art.id = 'modal-art';
    if (event.art) {
      const img = document.createElement('img');
      img.src = `/assets/game/img/${event.art}.webp`;
      img.onerror = () => { img.remove(); art.textContent = (event.speaker || '事')[0]; };
      art.appendChild(img);
    } else {
      art.textContent = (event.speaker || '事')[0];
    }

    // 右边：正文和选项
    const body = document.createElement('div');
    body.id = 'modal-body';
    const title = document.createElement('div');
    title.id = 'modal-title';
    title.textContent = event.title || '';
    const text = document.createElement('div');
    text.id = 'modal-text';
    text.textContent = event.text || '';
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
          onChoice(event.id, opt.key);
          hide();
        });
      }
      options.appendChild(btn);
    }

    body.appendChild(title);
    body.appendChild(text);
    body.appendChild(options);
    card.appendChild(art);
    card.appendChild(body);
    mask.appendChild(card);
    root.appendChild(mask);
  }

  function hide() {
    if (mask) { mask.remove(); mask = null; }
  }

  return { show, hide, get visible() { return !!mask; } };
}
