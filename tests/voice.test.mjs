import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickVoice, speechProfile, REFERENCE_VOICE } from '../src/game/data/voice.js';
import { createAudio } from '../src/game/audio.js';

const VOICES = [
  { name: 'Microsoft Huihui - Chinese (Simplified, PRC)', lang: 'zh-CN', localService: true },
  { name: 'Microsoft Kangkang - Chinese (Simplified, PRC)', lang: 'zh-CN', localService: true },
  { name: 'Microsoft Yaoyao - Chinese (Simplified, PRC)', lang: 'zh-CN', localService: true },
];

test('参考音频特征已记录为可复核数值', () => {
  assert.ok(REFERENCE_VOICE.f0Median > 90 && REFERENCE_VOICE.f0Median < 200);
  assert.ok(REFERENCE_VOICE.pauseRatio > 0.3);
});

test('男性角色优先系统男声，阿芳优先女声', () => {
  assert.match(pickVoice(VOICES, 'li').name, /Kangkang/);
  assert.match(pickVoice(VOICES, 'zheng').name, /Kangkang/);
  assert.match(pickVoice(VOICES, 'fang').name, /Huihui/);
});

test('无匹配嗓音时回退中文，再回退任意嗓音', () => {
  const generic = { name: 'Chinese Generic', lang: 'zh-CN' };
  assert.equal(pickVoice([generic, ...VOICES.slice(0, 0)], 'li'), generic);
  const english = { name: 'English Only', lang: 'en-US' };
  assert.equal(pickVoice([english], 'li'), english);
  assert.equal(pickVoice([], 'li'), null);
  assert.equal(pickVoice(VOICES, 'unknown'), null);
});

test('角色音高节奏符合参考男声的低慢基调', () => {
  for (const id of ['li', 'chen', 'fang', 'huang', 'zhou', 'zheng']) {
    const p = speechProfile(id);
    assert.ok(p.rate >= 0.5 && p.rate <= 1.2, id);
    assert.ok(p.pitch >= 0.4 && p.pitch <= 1.3, id);
  }
  assert.ok(speechProfile('huang').pitch < speechProfile('li').pitch);
  assert.ok(speechProfile('li').pitch < speechProfile('zhou').pitch);
  assert.equal(speechProfile('fang').gender, 'female');
});

test('朗读实际选用 Kangkang 并应用降调减速参数', (t) => {
  const utterances = [];
  let voices = [{ name: 'Microsoft Kangkang - Cloud', lang: 'zh-CN', localService: false }, ...VOICES];
  const fakeSynthesis = {
    getVoices: () => voices,
    addEventListener() {},
    cancel() {},
    speak(utter) { utterances.push(utter); },
  };
  class FakeUtterance {
    constructor(text) { this.text = text; }
  }
  const previous = new Map();
  for (const [key, value] of [
    ['window', { speechSynthesis: fakeSynthesis }],
    ['document', { addEventListener() {} }],
    ['SpeechSynthesisUtterance', FakeUtterance],
  ]) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  t.after(() => {
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });

  const audio = createAudio({ speech: true, master: 1, music: 0, sfx: 0, quality: 'mid', aiMode: 'offline', skipTutorial: false });
  audio.setScene('build');
  audio.speak('li', '先干活。');
  assert.equal(utterances.length, 1);
  assert.equal(utterances[0].voice.name, VOICES[1].name);
  assert.equal(utterances[0].rate, 0.82);
  assert.equal(utterances[0].pitch, 0.72);
  assert.equal(audio.getDebug().speech.voice, VOICES[1].name);
  audio.stopSpeech();
  voices = [{ name: '仅远程嗓音', lang: 'zh-CN', localService: false }, { name: '未知来源', lang: 'zh-CN' }];
  audio.speak('li', '没有已知本机嗓音时不调用浏览器朗读。');
  assert.equal(utterances.length, 1);
});
