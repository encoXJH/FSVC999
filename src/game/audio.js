import { PACKAGES } from './data/packages.js';
import { speechProfile, pickVoice } from './data/voice.js';

const MUSIC = Object.freeze({ title: 'bgm_title.mp3', build: 'bgm_build.mp3', tension: 'bgm_tension.mp3', ending: 'song_ending.mp3' });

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
  let activeUtterance = null;
  let speechSource = null;
  let speechGain = null;
  let speechRequest = 0;
  let serverTtsAvailable = null;
  let voiceList = [];
  let voicesWatched = false;
  let lastSpeech = null;

  function stopGeneratedSpeech() {
    if (speechSource) {
      try { speechSource.stop(); } catch { /* 已结束 */ }
      speechSource.disconnect();
      speechGain?.disconnect();
      speechSource = null;
      speechGain = null;
    }
  }

  function refreshVoices() {
    if (!window.speechSynthesis) return;
    voiceList = window.speechSynthesis.getVoices?.() || [];
    if (voicesWatched) return;
    voicesWatched = true;
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      voiceList = window.speechSynthesis.getVoices?.() || [];
    });
  }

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
    if (!settings.speech || settings.master <= 0) {
      speechRequest++;
      activeUtterance = null;
      stopGeneratedSpeech();
      window.speechSynthesis?.cancel();
    } else {
      if (activeUtterance) activeUtterance.volume = settings.master;
      if (speechGain) speechGain.gain.setTargetAtTime(settings.master, ctx.currentTime, 0.03);
    }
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
        if (musicNodes.get(previous) === old) musicNodes.delete(previous);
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
  function speakBrowser(speaker, text, profile) {
    if (!window.speechSynthesis) return;
    refreshVoices();
    stopGeneratedSpeech();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'zh-CN';
    utter.rate = profile.rate;
    utter.pitch = profile.pitch;
    const voice = pickVoice(voiceList, speaker);
    if (voice) utter.voice = voice;
    utter.volume = settings.master;
    lastSpeech = { speaker, engine: 'browser', voice: voice?.name || '', rate: profile.rate, pitch: profile.pitch };
    const finish = () => { if (activeUtterance === utter) activeUtterance = null; };
    utter.onend = finish;
    utter.onerror = finish;
    window.speechSynthesis.cancel();
    activeUtterance = utter;
    window.speechSynthesis.speak(utter);
  }

  async function speakOffline(speaker, text, profile, request) {
    try {
      const response = await window.fetch('/api/tts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speaker, text }),
      });
      if (!response.ok || String(response.headers.get('content-type')).includes('json')) throw new Error('tts_unavailable');
      const data = await response.arrayBuffer();
      if (request !== speechRequest || !ensure()) return;
      const buffer = await ctx.decodeAudioData(data);
      if (request !== speechRequest) return;
      stopGeneratedSpeech();
      window.speechSynthesis?.cancel();
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      gain.gain.value = settings.master;
      source.connect(gain).connect(buses.sfx);
      speechSource = source;
      speechGain = gain;
      source.onended = () => {
        if (speechSource === source) { source.disconnect(); gain.disconnect(); speechSource = null; speechGain = null; }
      };
      source.start();
      serverTtsAvailable = true;
      const reference = response.headers.get('x-tts-engine') === 'zipvoice-reference';
      lastSpeech = { speaker, engine: reference ? 'zipvoice-reference' : 'piper-offline', voice: reference ? profile.gender : 'Piper', rate: profile.rate, pitch: profile.pitch };
    } catch {
      serverTtsAvailable = false;
      if (request === speechRequest) speakBrowser(speaker, text, profile);
    }
  }

  function speak(speaker, text) {
    const profile = speechProfile(speaker);
    if (!settings.speech || settings.master <= 0 || !profile || !text) return;
    const canOffline = serverTtsAvailable !== false && typeof window.fetch === 'function' && /^https?:$/.test(window.location?.protocol || '');
    if (canOffline) {
      const request = ++speechRequest;
      void speakOffline(speaker, text, profile, request);
    } else {
      speechRequest++;
      speakBrowser(speaker, text, profile);
    }
  }

  refreshVoices();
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
        loaded: [...buffers.keys()], warnCount, speech: lastSpeech,
        gains: ctx ? { master: master.gain.value, music: buses.music.gain.value, sfx: buses.sfx.gain.value } : null,
      };
    },
  };
}
