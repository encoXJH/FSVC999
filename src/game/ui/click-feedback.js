// src/game/ui/click-feedback.js — 界面上所有可点击元素的点击反馈
// 鼠标按下去的那一下要有反应：按钮立刻缩小、变亮；松开时从点击的位置荡开一圈金色波纹；同时响一声"嗒"。
// 界面里有七十多处按钮，不去逐个改：这里用一个全局监听器处理波纹和声音，
// 按下时的动画由 game.css 里一条通用规则（.clickable:active）负责。
// 不接入任何在线服务；点击音是项目里已有的原创合成音效 sfx_radio_click.mp3。
const CLICKABLE = 'button, [role="button"], summary, .dispatch-need, .almanac-cell, .modal-option, .term-option, .title-chapter-card, .stone-candidate';

// 找到被点的元素：从事件目标往上找，直到遇到可点击的元素。
// 遇到禁用的按钮就返回 null：它点了没反应，给它反馈会误导人。
export function clickableAt(target) {
  for (let el = target; el && el !== document; el = el.parentElement) {
    if (el.matches?.(CLICKABLE)) return el.disabled ? null : el;
  }
  return null;
}

export function installClickFeedback(root, audio, { enabled = () => true } = {}) {
  // 波纹放在一个固定的全屏层里，不塞进按钮内部：有的按钮的样式会被内部结构影响（比如用 :has 或子元素定位的）
  const layer = document.createElement('div');
  layer.id = 'click-ripple-layer';
  layer.setAttribute('aria-hidden', 'true');
  root.appendChild(layer);

  function ripple(clientX, clientY) {
    const size = 64;
    const el = document.createElement('span');
    el.className = 'click-ripple';
    el.style.left = `${clientX - size / 2}px`;
    el.style.top = `${clientY - size / 2}px`;
    el.style.width = el.style.height = `${size}px`;
    layer.appendChild(el);
    el.addEventListener('animationend', () => el.remove(), { once: true });
    // 动画被打断（比如切换页面）时也要清掉，免得越积越多
    setTimeout(() => el.remove(), 900);
  }

  // 记下最近一次被按的按钮：指令被规则拒绝时，调用方用 reject() 给它"不行"的反馈。
  // 必须在 pointerdown 里记：按钮自己的点击回调（业务逻辑）先于 body 上的 click 监听器执行，
  // 等到 click 再记就晚了——reject() 被调用时还不知道刚点的是哪个按钮。
  let lastPressed = null;

  // 按下：立刻给被点的元素加上"正在按"的状态（禁用按钮除外）
  root.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const target = clickableAt(event.target);
    lastPressed = target;
    if (!target) return;
    target.classList.add('is-pressed');
    const release = () => target.classList.remove('is-pressed');
    window.addEventListener('pointerup', release, { once: true });
    window.addEventListener('pointercancel', release, { once: true });
  });

  // 点击：波纹 + 声音
  root.addEventListener('click', (event) => {
    if (!enabled()) return;
    const target = clickableAt(event.target);
    if (!target) return;
    const rect = target.getBoundingClientRect();
    // 键盘触发（Enter / 空格）的点击没有坐标：把波纹放在按钮正中间
    const x = event.clientX === 0 && event.clientY === 0 ? rect.left + rect.width / 2 : event.clientX;
    const y = event.clientX === 0 && event.clientY === 0 ? rect.top + rect.height / 2 : event.clientY;
    ripple(x, y);
    audio?.play?.('sfx_radio_click.mp3', 'sfx', 0.55);
  });

  // 指令被规则拒绝时的反馈（招满了、钱不够、塔吊到上限……）：
  // 按钮横向抖一下，并响一声低沉的"不行"，和成功时的"嗒"区分开。
  // 不新增音频文件：用已有的对讲机电流声压低音量播放。
  // 用键盘（回车 / 空格）触发的点击没有 pointerdown，没有按钮可抖，这时只响声音。
  function reject() {
    const el = lastPressed;
    lastPressed = null;
    audio?.play?.('sfx_radio_static.mp3', 'sfx', 0.35);
    if (!el || !el.isConnected) return;
    el.classList.remove('is-rejected');
    void el.offsetWidth;                      // 重新触发动画：连续两次被拒绝也要再抖一次
    el.classList.add('is-rejected');
    el.addEventListener('animationend', () => el.classList.remove('is-rejected'), { once: true });
    setTimeout(() => el.classList.remove('is-rejected'), 700);
  }

  return { CLICKABLE, reject };
}
