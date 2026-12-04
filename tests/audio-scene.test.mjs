import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { createAudio } from '../src/game/audio.js';
import { createState } from '../src/game/state.js';

const RAIN = 'amb_rain.mp3';
const WIND = 'amb_wind.mp3';
const EFFECT = 'sfx_event.mp3';
const TITLE = 'bgm_title.mp3';
const BUILD = 'bgm_build.mp3';
const TENSION = 'bgm_tension.mp3';

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function audioFixture(t, stalledKeys = []) {
  const opened = [];
  const spoken = [];
  const requests = [];
  const stalls = new Map(stalledKeys.map((key) => [key, deferred()]));
  const documentListeners = new Map();
  let canceled = 0;
  function setGlobal(key, value) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  class FakeAudioContext {
    currentTime = 20;
    state = 'running';
    destination = {};
    decodeAudioData(key) { return key; }
    createGain() {
      return {
        connect: (to) => to,
        disconnect() {},
        gain: {
          value: 1,
          setTargetAtTime(value) { this.value = value; },
          cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {},
        },
      };
    }
    createBufferSource() {
      return {
        connect: (to) => to,
        start() { opened.push(this); },
        stop() { this.stopped = true; },
        disconnect() { this.disconnected = true; },
      };
    }
  }
  const speechSynthesis = {
    getVoices: () => [{ name: '本地中文', lang: 'zh-CN', localService: true }],
    speak(utterance) { spoken.push(utterance.text); },
    cancel() { canceled++; },
  };
  setGlobal('window', { AudioContext: FakeAudioContext, speechSynthesis });
  setGlobal('document', { addEventListener: (event, run) => documentListeners.set(event, run) });
  setGlobal('SpeechSynthesisUtterance', class { constructor(text) { this.text = text; } });
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/manifest.json')) return { ok: true, json: async () => ({ audio: [RAIN, WIND, EFFECT, TITLE, BUILD, TENSION] }) };
    const key = url.split('/').at(-1);
    requests.push(key);
    if (stalls.has(key)) await stalls.get(key).promise;
    return { ok: true, arrayBuffer: async () => key };
  });
  const audio = createAudio({ master: 1, music: 1, sfx: 1, voice: 1, speech: true });
  t.after(() => { audio.setScene('title'); });
  return {
    audio, opened, spoken, requests, stalls, unlock: () => documentListeners.get('pointerdown')(),
    canceled: () => canceled,
  };
}

async function waitFor(condition) {
  for (let n = 0; n < 30 && !condition(); n++) await setImmediate();
  assert.ok(condition(), '预期的音频状态没有出现');
}

function rainState(type = 'light_rain') {
  const state = createState(17);
  state.weather.today.type = type;
  return state;
}

test('返回主页立即结束现场声、建设音乐和语音，只恢复标题音乐', async (t) => {
  const { audio, opened, spoken, canceled, unlock } = audioFixture(t);
  unlock();
  await waitFor(() => audio.getDebug().currentMusic === TITLE);
  audio.setScene('build');
  audio.update(rainState());
  await waitFor(() => opened.some((node) => node.buffer === RAIN));
  await waitFor(() => audio.getDebug().currentMusic === BUILD);
  assert.equal(await audio.play(EFFECT), true);
  audio.speak('li', '正在播放。', { queue: true });
  audio.speak('li', '等待播放。', { queue: true });
  const cancelCount = canceled();
  assert.equal(audio.getDebug().speechPending, 1);
  assert.deepEqual(spoken, ['正在播放。']);

  const activeBefore = opened.filter((node) => !node.stopped);
  audio.setScene('title');
  assert.ok(activeBefore.every((node) => node.stopped && node.disconnected));
  assert.equal(audio.getDebug().ambientNodes, 0);
  assert.equal(audio.getDebug().effectNodes, 0);
  assert.equal(audio.getDebug().speechActive, null);
  assert.equal(audio.getDebug().speechPending, 0);
  assert.equal(canceled(), cancelCount + 1);
  audio.update(rainState('typhoon'));
  audio.speak('li', '迟到的回话。');
  assert.equal(await audio.play(EFFECT), false);
  await waitFor(() => audio.getDebug().currentMusic === TITLE);
  assert.deepEqual(opened.filter((node) => !node.stopped).map((node) => node.buffer), [TITLE]);
  assert.deepEqual(spoken, ['正在播放。']);
});

test('旧工地音效载入晚于返回再继续时被丢弃，新的雨声仅启动一次', async (t) => {
  const { audio, opened, requests, stalls, unlock } = audioFixture(t, [RAIN, EFFECT]);
  unlock();
  audio.setScene('build');
  audio.update(rainState());
  const pending = audio.play(EFFECT);
  await waitFor(() => requests.includes(RAIN) && requests.includes(EFFECT));
  audio.setScene('title');
  audio.setScene('build');
  audio.update(rainState());
  stalls.get(RAIN).resolve();
  stalls.get(EFFECT).resolve();
  assert.equal(await pending, false);
  await waitFor(() => opened.some((node) => node.buffer === RAIN));
  assert.equal(opened.filter((node) => node.buffer === RAIN).length, 1);
  assert.equal(audio.getDebug().ambientNodes, 1);
  assert.equal(opened.filter((node) => node.buffer === EFFECT).length, 0);
  assert.equal(await audio.play(EFFECT), true);
});


test('游览只播放所选天气声，关闭或返回主页会立即停止', async (t) => {
  const { audio, opened } = audioFixture(t);
  audio.setScene('viewer');
  audio.setViewerWeather('heavy_rain');
  await waitFor(() => opened.some((node) => node.buffer === RAIN));
  assert.deepEqual(audio.getDebug().ambient, [RAIN]);
  assert.equal(await audio.play(EFFECT), false);
  audio.setViewerWeather('typhoon');
  await waitFor(() => opened.some((node) => node.buffer === WIND));
  assert.deepEqual(audio.getDebug().ambient, [RAIN, WIND]);
  assert.deepEqual(audio.getDebug().music, []);
  audio.setViewerWeather('typhoon', false);
  assert.ok(opened.every((node) => node.stopped && node.disconnected));
  audio.setViewerWeather('typhoon', true);
  await waitFor(() => opened.filter((node) => !node.stopped).length === 2);
  audio.setViewerWeather('sunny');
  assert.deepEqual(audio.getDebug().ambient, []);
  audio.setViewerWeather('typhoon');
  await waitFor(() => opened.filter((node) => !node.stopped).length === 2);
  audio.setScene('silent');
  assert.ok(opened.every((node) => node.stopped));
});

test('朗读开始压低背景声，结束恢复；独立语音滑杆仍控制实际增益', async (t) => {
  const { audio, unlock } = audioFixture(t);
  unlock();
  audio.setScene('build');
  audio.update(rainState());
  audio.speak('li', '请检查临时用电。');
  await waitFor(() => audio.getDebug().gains?.voice > 1);
  assert.equal(audio.getDebug().gains.voice, 1.35);
  assert.ok(Math.abs(audio.getDebug().gains.music - 0.22) < 1e-9);
  assert.equal(audio.getDebug().speechActive, 'radio');
  audio.applySettings({ master: 1, music: 1, sfx: 1, voice: 0.5, speech: true });
  assert.equal(audio.getDebug().gains.voice, 0.675);
  assert.ok(Math.abs(audio.getDebug().gains.music - 0.22) < 1e-9);
  audio.stopSpeech();
  assert.equal(audio.getDebug().gains.music, 1);
  assert.equal(audio.getDebug().gains.voice, 0.675);
});
test('下雨素材未载入时切回晴天，迟到的音轨不开始播放', async (t) => {
  const { audio, opened, stalls, requests } = audioFixture(t, [RAIN]);
  audio.setScene('viewer');
  audio.setViewerWeather('heavy_rain');
  await waitFor(() => requests.includes(RAIN));
  audio.setViewerWeather('sunny');
  stalls.get(RAIN).resolve();
  await setImmediate();
  assert.deepEqual(opened, []);
  assert.deepEqual(audio.getDebug().ambient, []);
});
