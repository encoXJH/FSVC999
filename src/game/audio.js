import { PACKAGES } from './data/packages.js';

const MUSIC = Object.freeze({ title: 'bgm_title.mp3', build: 'bgm_build.mp3', tension: 'bgm_tension.mp3', ending: 'song_ending.mp3' });
const VOICE = Object.freeze({
  li: [0.9, 0.8], chen: [1.1, 1.0], fang: [1.05, 1.2],
  huang: [0.85, 0.7], zhou: [1.0, 1.3], zheng: [0.95, 0.9],
});

export function createAudio(settings) {
  let ctx = null;
  let master = null;
  let buses = null;
  let manifest = null;
  let manifestPromise = null;
  let desiredMusic = 'title';
  let currentMusic = null;
  let musicRequest = 0;
  let warnCount = 0;
  const buffers = new Map();
  const musicNodes = new Map();
  const ambientNodes = new Map();
  const lastPlay = new Map();

  function warn() {
    if (warnCount > 0) return;
    warnCount = 1;
    console.warn('[audio] 音频素材缺失，静音运行');
  }
  function ensure() {
    if (!ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.connect(ctx.destination);
      buses = { music: ctx.createGain(), ambience: ctx.createGain(), sfx: ctx.createGain() };
      buses.music.connect(master);
      buses.ambience.connect(master);
      buses.sfx.connect(master);
      applySettings(settings);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return true;
  }
  function applySettings(next) {
    settings = next;
    if (!ctx) return;
    master.gain.setTargetAtTime(settings.master, ctx.currentTime, 0.03);
    buses.music.gain.setTargetAtTime(settings.music, ctx.currentTime, 0.03);
    buses.sfx.gain.setTargetAtTime(settings.sfx, ctx.currentTime, 0.03);
    buses.ambience.gain.setTargetAtTime(settings.sfx * 0.65, ctx.currentTime, 0.03);
  }
  function loadManifest() {
    if (!manifestPromise) {
      manifestPromise = fetch('/assets/game/manifest.json')
        .then((r) => r.ok ? r.json() : {})
        .then((m) => { manifest = m; if (!Array.isArray(m.audio)) manifest.audio = []; })
        .catch(() => { manifest = { audio: [] }; });
    }
    return manifestPromise;
  }
  async function load(key) {
    if (buffers.has(key)) return buffers.get(key);
    if (!ensure()) return null;
    await loadManifest();
    if (!manifest.audio.includes(key)) { warn(); return null; }
    const promise = fetch(`/assets/game/audio/${key}`)
      .then((r) => { if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); })
      .then((data) => ctx.decodeAudioData(data))
      .catch(() => { warn(); return null; });
    buffers.set(key, promise);
    return promise;
  }
  async function play(key, bus = 'sfx', volume = 1) {
    const buffer = await load(key);
    if (!buffer || !ctx) return false;
    const now = ctx.currentTime;
    if (key === 'sfx_type.mp3' && now - (lastPlay.get(key) || -1) < 0.09) return false;
    lastPlay.set(key, now);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = volume;
    source.connect(gain).connect(buses[bus]);
    source.start();
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    return true;
  }
  async function startLoop(key, bus, collection, volume = 1) {
    if (collection.has(key)) return collection.get(key);
    const token = { source: null, gain: null, key };
    collection.set(key, token);
    const buffer = await load(key);
    if (!buffer || collection.get(key) !== token) { collection.delete(key); return null; }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = volume;
    source.connect(gain).connect(buses[bus]);
    source.start();
    token.source = source;
    token.gain = gain;
    return token;
  }
  async function updateMusic() {
    const request = ++musicRequest;
    let key = MUSIC[desiredMusic];
    await loadManifest();
    if (desiredMusic === 'ending' && !manifest.audio.includes(key)) key = MUSIC.title;
    if (currentMusic === key) return;
    const buffer = await load(key);
    if (!buffer || request !== musicRequest || currentMusic === key) return;
    const previous = currentMusic;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 2);
    source.connect(gain).connect(buses.music);
    source.start();
    musicNodes.set(key, { source, gain, key });
    currentMusic = key;
    if (previous && musicNodes.has(previous)) {
      const old = musicNodes.get(previous);
      old.gain.gain.cancelScheduledValues(ctx.currentTime);
      old.gain.gain.setValueAtTime(old.gain.gain.value, ctx.currentTime);
      old.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 2);
      setTimeout(() => {
        try { old.source?.stop(); } catch { /* 已停止 */ }
        old.source?.disconnect(); old.gain?.disconnect();
        musicNodes.delete(previous);
      }, 2100);
    }
  }
  function setScene(scene) {
    desiredMusic = scene;
    if (ctx) void updateMusic();
  }
  async function setAmbient(key, target) {
    if (target <= 0) {
      const node = ambientNodes.get(key);
      if (node?.gain) node.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
      return;
    }
    const node = await startLoop(key, 'ambience', ambientNodes, 0);
    if (node?.gain) node.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.5);
  }
  function update(state) {
    if (!ctx) return;
    const crews = Object.values(state.crews).reduce((a, c) => a + c.n, 0);
    const phases = Object.entries(state.packages).map(([id, p]) => PACKAGES[id]?.phases[p.phaseIdx]);
    const weather = state.weather.today.type;
    void setAmbient('amb_site_day.mp3', crews > 0 ? 0.3 : 0);
    void setAmbient('amb_excavator.mp3', phases.includes('EX') && crews > 0 ? 0.45 : 0);
    void setAmbient('amb_rain.mp3', ['light_rain', 'heavy_rain', 'storm', 'typhoon'].includes(weather) ? 0.55 : 0);
    void setAmbient('amb_wind.mp3', weather === 'typhoon' ? 0.65 : 0);
    void setAmbient('amb_night_insects.mp3', state.policies.shift === 'night' && state.day % 4 === 0 ? 0.3 : 0);
    if (phases.includes('ST') && state.cranes.n > 0 && ctx.currentTime - (lastPlay.get('amb_crane_beep.mp3') || -20) > 12) play('amb_crane_beep.mp3', 'ambience', 0.35);
    const tense = weather === 'typhoon' || (state.director?.T || 0) > 70;
    const scene = tense ? 'tension' : 'build';
    if (desiredMusic !== scene) { desiredMusic = scene; void updateMusic(); }
  }
  function speak(speaker, text) {
    if (!settings.speech || !window.speechSynthesis || !VOICE[speaker] || !text) return;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'zh-CN';
    [utter.rate, utter.pitch] = VOICE[speaker];
    utter.volume = settings.master;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  }

  document.addEventListener('pointerdown', () => {
    if (!ensure()) return;
    void updateMusic();
  }, { once: true });

  return {
    play, update, setScene, speak, applySettings,
    getDebug() {
      return {
        unlocked: !!ctx, state: ctx?.state || 'uninitialized', desiredMusic, currentMusic,
        musicNodes: musicNodes.size, ambientNodes: ambientNodes.size,
        music: [...musicNodes.keys()], ambient: [...ambientNodes.keys()],
        loaded: [...buffers.keys()], warnCount,
        gains: ctx ? { master: master.gain.value, music: buses.music.gain.value, sfx: buses.sfx.gain.value } : null,
      };
    },
  };
}
