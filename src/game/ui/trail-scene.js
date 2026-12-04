import { TRAIL_RELATION, TRAIL_SCENE_TEXT as T } from '../data/trail-scene.js';

function node(tag, text) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  return el;
}

export function createTrailSceneCard(root, { onClose } = {}) {
  let mask = null;
  let focusBefore = null;
  function close() {
    if (!mask) return;
    mask.remove();
    mask = null;
    focusBefore?.focus?.();
    onClose?.();
  }
  function button(label, fn) {
    const el = node('button', label);
    el.type = 'button';
    el.addEventListener('click', fn);
    return el;
  }
  function open(title, hint) {
    close();
    focusBefore = document.activeElement;
    mask = node('div');
    mask.id = 'trail-scene-mask';
    const box = node('section');
    box.className = 'trail-scene-card';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', title);
    const back = button(T.back, close);
    mask.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.stopPropagation(); close(); }
    });
    mask.addEventListener('click', (event) => { if (event.target === mask) close(); });
    box.append(node('h2', title), node('p', hint), back);
    mask.appendChild(box);
    root.appendChild(mask);
    back.focus();
    return box;
  }
  return {
    close,
    get visible() { return !!mask; },
    observe(spot, onConfirm) {
      const box = open(spot.title, spot.hint);
      mask.classList.add('trail-observation');
      if (!spot.observed) box.appendChild(button(T.observe, () => { close(); onConfirm(); }));
    },
    relation(onChoice) {
      const box = open(T.relation, T.relationHint);
      const feedback = node('p');
      feedback.setAttribute('role', 'status');
      const answers = node('div');
      answers.className = 'trail-scene-options';
      for (const option of TRAIL_RELATION.options) {
        answers.appendChild(button(option.label, () => {
          if (onChoice(option.id) === 'retry') feedback.textContent = T.relationRetry;
          else close();
        }));
      }
      box.append(answers, feedback);
    },
  };
}
