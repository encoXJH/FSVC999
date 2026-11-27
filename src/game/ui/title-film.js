import { FILM_TEXT } from '../data/text.js';

// 原片与标题背景共用媒体元素和已缓冲的数据，不重新打开 3D 页面。
export function attachTitleFilm({ overlay, content, video, onChange, onFallback, resumeBackground }) {
  const tools = document.createElement('div');
  tools.className = 'title-film-tools';
  const back = document.createElement('button');
  const status = document.createElement('p');
  const retry = document.createElement('button');
  const fallback = document.createElement('button');
  back.textContent = FILM_TEXT.back;
  retry.textContent = FILM_TEXT.play;
  fallback.textContent = FILM_TEXT.liveFallback;
  status.setAttribute('role', 'status');
  tools.append(back, status, retry, fallback);
  overlay.appendChild(tools);
  let active = false;
  let trigger = null;
  let playback = 0;

  function setStatus(text, canRetry = false, canFallback = false) {
    status.textContent = text;
    retry.hidden = !canRetry;
    fallback.hidden = !canFallback;
  }

  function play() {
    const request = ++playback;
    video.play().then(() => {
      if (active && request === playback) setStatus('');
    }).catch((error) => {
      if (!active || request !== playback) return;
      if (video.error || error.name === 'NotSupportedError') return failed();
      setStatus(FILM_TEXT.playPrompt, true);
    });
  }
  function failed() {
    if (active) setStatus(FILM_TEXT.unavailable, false, true);
  }
  const onKeydown = (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
  };
  function open(button) {
    if (active) return;
    active = true;
    trigger = button;
    content.inert = true;
    overlay.classList.add('showing-film');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', FILM_TEXT.watch);
    video.removeAttribute('aria-hidden');
    video.autoplay = false;
    video.loop = false;
    video.controls = true;
    video.currentTime = 0;
    video.muted = false;
    if (video.volume === 0) video.volume = 1;
    setStatus(FILM_TEXT.loading);
    document.addEventListener('keydown', onKeydown, true);
    onChange?.(true);
    back.focus();
    play(); // 留在点击事件里，避免跨页后丢失用户激活。
  }
  function leave({ resume = true } = {}) {
    if (!active) return;
    active = false;
    playback++;
    video.pause();
    video.muted = true;
    document.removeEventListener('keydown', onKeydown, true);
    onChange?.(false);
    if (!resume) return;
    overlay.classList.remove('showing-film');
    for (const name of ['role', 'aria-modal', 'aria-label']) overlay.removeAttribute(name);
    content.inert = false;
    video.setAttribute('aria-hidden', 'true');
    video.controls = false;
    video.loop = true;
    video.autoplay = true;
    video.currentTime = 0;
    resumeBackground();
    trigger?.focus();
  }
  function close() { leave(); }
  back.addEventListener('click', close);
  retry.addEventListener('click', () => { setStatus(FILM_TEXT.loading); play(); });
  fallback.addEventListener('click', () => { leave({ resume: false }); onFallback(); });
  video.addEventListener('playing', () => { if (active) setStatus(''); });
  video.addEventListener('error', failed);
  return { open, get active() { return active; } };
}
