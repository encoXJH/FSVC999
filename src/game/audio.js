import {animateVoice,opening,browserJaw} from './lip-sync.js';
import { PACKAGES } from './data/packages.js';
import { WEATHER } from './data/climate.js';
import { speechProfile, pickVoice } from './data/voice.js';

const MUSIC = Object.freeze({ title: 'bgm_title.mp3', build: 'bgm_build.mp3', tension: 'bgm_tension.mp3', ending: 'song_ending.mp3' });
const MAX_QUEUE = 8;
const SPEECH_SEGMENT = 52;
// 离线 TTS 先做响度归一化；语音总线保留适量余量，朗读时给其他声音让位。
const VOICE_BOOST = 1.35;
const DUCKED_MUSIC = 0.22;
const DUCKED_AMBIENCE = 0.3;

// 长文本按标点分段，不必等整段生成就能先读第一句。
function speechSegments(text) {
  const segments = [];
  let chunk = '';
  const phrases = text.split(/(?<=[。！？；，、：.!?;])/u);
  for (const phrase of phrases) {
    if (chunk && chunk.length + phrase.length > SPEECH_SEGMENT) {
      segments.push(chunk);
      chunk = '';
    }
    chunk += phrase;
    while (chunk.length > SPEECH_SEGMENT) {
      segments.push(chunk.slice(0, SPEECH_SEGMENT));
      chunk = chunk.slice(SPEECH_SEGMENT);
    }
  }
  if (chunk.trim()) segments.push(chunk);
  return segments;
}


export function createAudio(settings) {
  let ctx = null;
  let master = null;
  let buses = null;
  let manifest = null;
  let manifestPromise = null;
  let scene = 'title';
  let desiredMusic = scene;
  let viewerWeather = 'sunny';
  let viewerSound = true;
  let siteAudioRevision = 0;
  let currentMusic = null;
  let musicRequest = 0;
  let warnCount = 0;
  const buffers = new Map();
  const musicNodes = new Set();
  const ambientNodes = new Map();
  const effectNodes = new Set();
  const lastPlay = new Map();
  let activeUtterance = null;
  let speechSource = null;
  let filmActive = false;
  let activeSpeech = null;
  let speechQueue = [];
  let serverTtsAvailable = null;
  let voiceList = [];
  let voicesWatched = false;
  let lastSpeech = null;

  function stopGeneratedSpeech() {
    if (speechSource) {
      try { speechSource.stop(); } catch { /* 已结束 */ }
      speechSource.disconnect();
      speechSource = null;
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
      buses = { music: ctx.createGain(), ambience: ctx.createGain(), sfx: ctx.createGain(), voice: ctx.createGain() };
      for (const bus of Object.values(buses)) bus.connect(master);
      applySettings(settings);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return true;
  }
  const voiceLevel = () => settings.voice ?? 1;
  const speechDucking = () => !!(activeSpeech || activeUtterance || speechSource);
  const siteAudioEnabled = () => scene === 'build' && !filmActive;
  const speechEnabled = () => siteAudioEnabled() && settings.speech && settings.master > 0 && voiceLevel() > 0;
  function updateMix() {
    if (!ctx) return;
    master.gain.setTargetAtTime(filmActive ? 0 : settings.master, ctx.currentTime, 0.03);
    const ducking = speechDucking();
    buses.music.gain.setTargetAtTime(settings.music * (ducking ? DUCKED_MUSIC : 1), ctx.currentTime, 0.06);
    buses.sfx.gain.setTargetAtTime(settings.sfx * (ducking ? DUCKED_AMBIENCE : 1), ctx.currentTime, 0.06);
    buses.ambience.gain.setTargetAtTime(settings.sfx * 0.65 * (ducking ? DUCKED_AMBIENCE : 1), ctx.currentTime, 0.06);
    buses.voice.gain.setTargetAtTime(voiceLevel() * VOICE_BOOST, ctx.currentTime, 0.03);
  }
  function applySettings(next) {
    settings = next;
    if (!speechEnabled()) stopSpeech();
    else if (activeUtterance) activeUtterance.volume = settings.master * voiceLevel();
    updateMix();
  }
  function setFilmActive(active) {
    filmActive = active;
    if (active) stopSpeech();
    master?.gain.setTargetAtTime(active ? 0 : settings.master, ctx.currentTime, 0.03);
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
  function stopNode({ source, gain }) {
    if (!source) return;
    source.onended = null;
    try { source.stop(); } catch { /* 已停止 */ }
    source.disconnect();
    gain.disconnect();
  }
  async function play(key, bus = 'sfx', volume = 1) {
    if (!siteAudioEnabled()) return false;
    const revision = siteAudioRevision;
    const buffer = await load(key);
    if (!buffer || !siteAudioEnabled() || revision !== siteAudioRevision) return false;
    const now = ctx.currentTime;
    if (key === 'sfx_type.mp3' && now - (lastPlay.get(key) || -1) < 0.09) return false;
    lastPlay.set(key, now);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = volume;
    source.connect(gain).connect(buses[bus]);
    const node = { source, gain };
    effectNodes.add(node);
    source.onended = () => {
      effectNodes.delete(node);
      source.disconnect();
      gain.disconnect();
    };
    source.start();
    return true;
  }
  async function startLoop(key, bus, collection, volume = 1) {
    if (collection.has(key)) return collection.get(key);
    const token = { source: null, gain: null, key };
    collection.set(key, token);
    const buffer = await load(key);
    if (collection.get(key) !== token) return null;
    if (!buffer) { collection.delete(key); return null; }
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
    if (!key) return;
    await loadManifest();
    if (request !== musicRequest) return;
    if (desiredMusic === 'ending' && !manifest.audio.includes(key)) key = MUSIC.title;
    if (currentMusic === key) return;
    const buffer = await load(key);
    if (!buffer || request !== musicRequest || currentMusic === key) return;
    const old = [...musicNodes].findLast((node) => node.key === currentMusic);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 2);
    source.connect(gain).connect(buses.music);
    source.start();
    musicNodes.add({ source, gain, key });
    currentMusic = key;
    if (old) {
      old.gain.gain.cancelScheduledValues(ctx.currentTime);
      old.gain.gain.setValueAtTime(old.gain.gain.value, ctx.currentTime);
      old.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 2);
      old.fadeTimer = setTimeout(() => stopMusic(old), 2100);
    }
  }
  function stopMusic(node) {
    clearTimeout(node.fadeTimer);
    stopNode(node);
    musicNodes.delete(node);
  }
  const motors = new Map();
  function stopSiteAudio() {
    // 加载完成后的旧回调即使遇到「继续」也不能复活。
    siteAudioRevision++;
    for (const node of ambientNodes.values()) stopNode(node);
    for (const node of effectNodes) stopNode(node);
    ambientNodes.clear();
    motors.clear();
    effectNodes.clear();
    lastPlay.clear();
    if (activeSpeech || speechQueue.length) stopSpeech();
  }
  async function handover(){
    const keys=['handover0.mp3','handover1.mp3','sfx_radio_static.mp3','sfx_radio_click.mp3'];
    const clips=await Promise.all(keys.map(load));
    if(!ctx || scene!=='ending') return null;
    const nodes=[];
    const start=ctx.currentTime;
    // The last vehicle crosses the frame, then recedes before the second line.
    const pass=ctx.createGain(),pan=ctx.createStereoPanner();
    pass.connect(pan).connect(buses.sfx);
    pan.pan.setValueAtTime(-.18,start);
    pan.pan.linearRampToValueAtTime(.83,start+2.38);
    pass.gain.setValueAtTime(0,start);
    pass.gain.linearRampToValueAtTime(.044,start+1.55);
    pass.gain.exponentialRampToValueAtTime(.0001,start+2.74);
    for(const harmonic of [1,2,3,5]){
      const tone=ctx.createOscillator(),level=ctx.createGain();
      level.gain.value=1/harmonic;
      tone.frequency.setValueAtTime(69*harmonic,start);
      tone.frequency.linearRampToValueAtTime(74*harmonic,start+1.5);
      tone.frequency.linearRampToValueAtTime(60*harmonic,start+2.4);
      tone.connect(level).connect(pass);
      tone.start(start);tone.stop(start+2.8);
      nodes.push(tone);
    }
    const offsets=[.16,2.74,0,4.73];
    const voice=settings.speech && voiceLevel()>0;
    const music=buses.music.gain;
    music.setTargetAtTime(settings.music*.12,start,.16);
    clips.forEach((clip,i)=>{
      if(!clip || (i<2 && !voice)) return;
      const src=ctx.createBufferSource(),gain=ctx.createGain();
      src.buffer=clip;
      gain.gain.value=i<2?.88:.36;
      src.connect(gain).connect(i<2?buses.voice:buses.sfx);
      src.start(start+offsets[i]);
      nodes.push(src);
    });
    return {
      elapsed(){return ctx.state==='running'?ctx.currentTime-start:null;},
      jaw(){
        if(!voice || ctx.state!=='running') return 0;
        const t=ctx.currentTime-start,i=t<offsets[1]?0:1,clip=clips[i];
        return clip?opening(clip.getChannelData(0),clip.sampleRate,t-offsets[i]):0;
      },
      dispose(){
        for(const src of nodes){src.stop();src.disconnect();}
        pass.disconnect();pan.disconnect();
        music.setTargetAtTime(settings.music,ctx.currentTime,.62);
      }
    };
  }
  function schoolBell() {
    if (!ctx || !buses) return;
    [659.25, 523.25, 587.33, 392].forEach((hz, i) => {
      const at = ctx.currentTime + 0.25 + i * 0.62;
      for (const partial of [1, 2.01, 3.98]) {
        const tone = ctx.createOscillator(), level = ctx.createGain();
        tone.frequency.value = hz * partial;
        level.gain.setValueAtTime(0, at);
        level.gain.linearRampToValueAtTime(0.105 / (partial * partial), at + 0.014);
        level.gain.exponentialRampToValueAtTime(0.00001, at + 3.2 / partial);
        tone.connect(level).connect(buses.sfx);
        tone.start(at);
        tone.stop(at + 3.3 / partial);
      }
    });
  }
  function setScene(next) {
    if (scene !== next) {
      const wasAmbient = scene === 'viewer' || scene === 'title';
      scene = next;
      if (scene !== 'build' || wasAmbient) stopSiteAudio();
      if (scene === 'title' || !Object.hasOwn(MUSIC, scene)) {
        for (const node of musicNodes) stopMusic(node);
        currentMusic = null;
      }
    }
    desiredMusic = Object.hasOwn(MUSIC, scene) ? scene : null;
    if (!ctx) return;
    void updateMusic();
    if (scene === 'viewer') mixViewerWeather();
    if (scene === 'title') mixTitle();
  }
  function mixTitle() {
    void setAmbient('amb_wind.mp3', 0.055);
    void setAmbient('amb_site_day.mp3', 0.08);
  }
  async function setAmbient(key, target) {
    if (target <= 0) {
      const node = ambientNodes.get(key);
      if (scene === 'viewer' && node) {
        ambientNodes.delete(key);
        stopNode(node);
      } else if (node?.gain) node.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
      return;
    }
    const node = await startLoop(key, 'ambience', ambientNodes, 0);
    if (node?.gain && ambientNodes.get(key) === node) node.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.5);
  }
  function mixViewerWeather() {
    const rain = viewerSound ? WEATHER[viewerWeather].env.rain : 0;
    void setAmbient('amb_rain.mp3', rain * 0.55);
    void setAmbient('amb_wind.mp3', viewerSound && viewerWeather === 'typhoon' ? 0.65 : 0);
  }
  function setViewerWeather(weather, enabled = viewerSound) {
    if (scene !== 'viewer' || !Object.hasOwn(WEATHER, weather)) return;
    viewerWeather = weather;
    viewerSound = enabled;
    if (ctx || (viewerSound && WEATHER[weather].env.rain > 0 && ensure())) mixViewerWeather();
  }
  function update(state, machinery, assignments, distance=Infinity, rain=null) {
    if (!ctx || !siteAudioEnabled()) return;
    const crews = Object.values(state.crews).reduce((a, c) => a + c.n, 0);
    const active = !machinery?.stopped && !machinery?.preparing && machinery?.staffed!==false && crews > 0;
    const proximity=1/(1+(distance/65)**2);
    const jobs = Object.entries(assignments || {});
    const digging = jobs.some(([id, a]) => a.earth && PACKAGES[id]?.phases[state.packages[id].phaseIdx] === 'EX');
    const hoisting = jobs.reduce((n, [, a]) => n + (a.structure ? a.cranes : 0), 0) > Number(!!machinery?.pausedForRepair);
    const weather = state.weather.today.type;
    void setAmbient('amb_site_day.mp3', active ? .17+.23*proximity : 0);
    void setAmbient('amb_excavator.mp3', active && digging ? .21+.31*proximity : 0);
    void setAmbient('amb_rain.mp3', Math.min(.68,.72*(rain ?? WEATHER[weather]?.env.rain ?? 0)));
    void setAmbient('amb_wind.mp3', weather === 'typhoon' ? 0.65 : 0);
    void setAmbient('amb_night_insects.mp3', state.policies.shift === 'night' && state.day % 4 === 0 ? 0.3 : 0);
    if (active && hoisting && !machinery?.preparing && state.cranes.n > 0 && ctx.currentTime - (lastPlay.get('amb_crane_beep.mp3') || -20) > 12) play('amb_crane_beep.mp3', 'ambience', .16+.2*proximity);
    const tense = weather === 'typhoon' || (state.director?.T || 0) > 70;
    const nextMusic = tense ? 'tension' : 'build';
    if (desiredMusic !== nextMusic) { desiredMusic = nextMusic; void updateMusic(); }
  }
  function finishSpeech(job) {
    if (activeSpeech !== job) return;
    job.closeJaw?.();
    activeSpeech = null;
    if (!speechQueue.length && ctx) applySettings(settings);
    nextSpeech();
  }

  function stopSpeech(channel) {
    speechQueue = channel ? speechQueue.filter((job) => job.channel !== channel) : [];
    if (channel && activeSpeech?.channel !== channel) return;
    const previous = activeSpeech;
    activeSpeech = null;
    previous?.closeJaw?.();
    if(activeUtterance) activeUtterance.onstart=null;
    previous?.controller?.abort();
    activeUtterance = null;
    stopGeneratedSpeech();
    window.speechSynthesis?.cancel();
    if (ctx) updateMix();
    if (channel) nextSpeech();
  }

  function speakBrowser(job) {
    const { speaker, text, profile } = job;
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') { finishSpeech(job); return; }
    refreshVoices();
    const voice = pickVoice(voiceList.filter((item) => item.localService === true), speaker);
    if (!voice) { finishSpeech(job); return; }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'zh-CN';
    utter.rate = profile.rate;
    utter.pitch = profile.pitch;
    utter.voice = voice;
    utter.volume = settings.master * voiceLevel();
    lastSpeech = { speaker, engine: 'browser', voice: voice?.name || '', rate: profile.rate, pitch: profile.pitch };
    const finish = () => {
      if (activeUtterance !== utter) return;
      activeUtterance = null;
      finishSpeech(job);
    };
    browserJaw(job,utter);
    utter.onend = finish;
    utter.onerror = finish;
    activeUtterance = utter;
    window.speechSynthesis.speak(utter);
  }

  async function speakOffline(job) {
    const { speaker, text, profile } = job;
    const controller = new AbortController();
    job.controller = controller;
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const response = await window.fetch('/api/tts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speaker, text }), signal: controller.signal,
      });
      if (!response.ok || String(response.headers.get('content-type')).includes('json')) {
        if (activeSpeech === job && (await response.json().catch(() => null))?.error === 'unavailable') serverTtsAvailable = false;
        throw new Error('tts_unavailable');
      }
      const data = await response.arrayBuffer();
      if (activeSpeech !== job) return;
      if (!ensure()) { speakBrowser(job); return; }
      const buffer = await ctx.decodeAudioData(data);
      if (activeSpeech !== job) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(buses.voice);
      speechSource = source;
      source.onended = () => {
        if (speechSource !== source) return;
        source.disconnect();
        speechSource = null;
        finishSpeech(job);
      };
      const start=ctx.currentTime;
      source.start(start);
      if(job.jaw && buffer.getChannelData){
        const samples=buffer.getChannelData(0);
        animateVoice(job,()=>ctx.state==='suspended'?0:opening(samples,buffer.sampleRate,ctx.currentTime-start));
      }
      serverTtsAvailable = true;
      const reference = response.headers.get('x-tts-engine') === 'zipvoice-reference';
      lastSpeech = { speaker, engine: reference ? 'zipvoice-reference' : 'piper-offline', voice: reference ? profile.gender : 'Piper' };
    } catch {
      if (activeSpeech === job) speakBrowser(job);
    } finally { clearTimeout(timer); }
  }

  function nextSpeech() {
    if (activeSpeech || !speechEnabled() || !speechQueue.length) return;
    const job = speechQueue.shift();
    activeSpeech = job;
    if (ctx) updateMix();
    const canOffline = serverTtsAvailable !== false && typeof window.fetch === 'function' && /^https?:$/.test(window.location?.protocol || '');
    if (canOffline) void speakOffline(job);
    else speakBrowser(job);
  }

  function speak(speaker, text, { queue = false, channel = 'radio', jaw } = {}) {
    const profile = speechProfile(speaker);
    if (!speechEnabled() || !profile || !text) return;
    if (!queue) stopSpeech();
    const jobs = speechSegments(text).map((part) => ({ speaker, text: part, profile, channel, jaw }));
    if (channel === 'event') speechQueue.unshift(...jobs);
    else speechQueue.push(...jobs);
    speechQueue.splice(MAX_QUEUE);
    nextSpeech();
  }

  refreshVoices();
  document.addEventListener('pointerdown', () => {
    if (!desiredMusic && scene !== 'viewer') return;
    if (!ensure()) return;
    if (scene === 'viewer') mixViewerWeather();
    else {
      if (scene === 'title') mixTitle();
      void updateMusic();
    }
  }, { once: true });

  // 限时动手玩法里的机械运转声：按 level 淡入淡出（0 停），玩法结束时调用者传 0。
  // 调用方每帧都会调，所以这里只在音量变化时动音频图；音频解码是异步的，
  // 解码完要按"此刻最新的目标音量"启动，否则每帧的 0 会把它压在静音上（setAmbient 就有这个问题）。

  function motor(key, level) {
    if (!ctx) return;
    const state = motors.get(key) || { level: -1, token: null, loading: false };
    motors.set(key, state);
    if (state.level === level) return;
    state.level = level;
    // 场景切换会清空环境节点：手里的 token 已经停了，当作没启动过，否则下一局电机声是哑的
    if (state.token && ambientNodes.get(key) !== state.token) { state.token = null; state.loading = false; }
    if (state.token?.gain) { state.token.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.12); return; }
    if (level <= 0 || state.loading) return;
    state.loading = true;
    void startLoop(key, 'ambience', ambientNodes, 0).then((token) => {
      state.loading = false;
      state.token = token;
      // 加载期间目标音量可能又变了（玩家松手了）：按最新的来
      if (token?.gain && ambientNodes.get(key) === token) token.gain.gain.setTargetAtTime(state.level, ctx.currentTime, 0.12);
    });
  }

  return {
    play, update, schoolBell, handover, setScene, setViewerWeather, speak, stopSpeech, setFilmActive, applySettings, motor,
    getDebug() {
      return {
        unlocked: !!ctx, state: ctx?.state || 'uninitialized', desiredMusic, currentMusic,
        musicNodes: musicNodes.size, ambientNodes: ambientNodes.size, effectNodes: effectNodes.size,
        music: [...musicNodes].map((node) => node.key), ambient: [...ambientNodes.keys()],
        motors: [...motors.entries()].map(([key, state]) => ({ key, level: state.level, gain: state.token?.gain?.gain?.value ?? null })),
        loaded: [...buffers.keys()], warnCount, speech: lastSpeech, speechActive: activeSpeech?.channel ?? null, speechPending: speechQueue.length,
        speechSourceActive: !!speechSource, speechUtteranceActive: !!activeUtterance,
        gains: ctx ? { master: master.gain.value, music: buses.music.gain.value, sfx: buses.sfx.gain.value, voice: buses.voice.gain.value } : null,
      };
    },
  };
}
