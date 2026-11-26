// src/game/ui/toast.js — 通知
export function createToast(root) {
  const container = document.createElement('div');
  container.id = 'toast-container';
  root.appendChild(container);

  function show(text, duration = 4000) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    container.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity 0.5s';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 500);
    }, duration);
    while (container.children.length > 5) container.firstChild.remove();
  }

  return { show };
}
