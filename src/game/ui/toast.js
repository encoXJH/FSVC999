// src/game/ui/toast.js — 通知
export function createToast(root) {
  const container = document.createElement('div');
  container.id = 'toast-container';
  root.appendChild(container);

  // 同一条通知不重复堆：连着点几次"招一个人"会弹五条一样的，右边糊成一片。
  // 已有同样文字时，把旧的那条换成新的（重新计时），而不是再加一条。
  function removeToast(el) {
    for (const timer of el.__toastTimers || []) clearTimeout(timer);
    el.remove();
  }

  function show(text, duration = 4000) {
    const same = [...container.children].find((n) => n.textContent === text);
    if (same) removeToast(same);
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
    el.__toastTimers = timers;
    while (container.children.length > 5) removeToast(container.firstChild);
  }

  return { show };
}
