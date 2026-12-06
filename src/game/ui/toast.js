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
    // 记下定时器：提示条被后来的挤掉时一并取消，避免对已脱离页面的节点空转。
    const timers = [
      setTimeout(() => {
        el.style.transition = 'opacity 0.5s';
        el.style.opacity = '0';
        timers.push(setTimeout(() => el.remove(), 500));
      }, duration),
    ];
    while (container.children.length > 5) {
      const old = container.firstChild;
      for (const timer of old.__toastTimers || []) clearTimeout(timer);
      old.remove();
    }
    el.__toastTimers = timers;
  }

  return { show };
}
