// 原创合成游戏音频：node scripts/make-audio.mjs
// 仅生成素材时使用 lamejs 编码 MP3；运行时仍由 Web Audio 解码，不引入任何前端依赖。
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Mp3Encoder } from '@breezystack/lamejs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = join(ROOT, 'assets/game/audio');
mkdirSync(OUT, { recursive: true });
const SR = 44100;
const midi = (n) => 440 * 2 ** ((n - 69) / 12);
const rngFor = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

class Track {
  constructor(seconds, stereo = true) {
    this.l = new Float32Array(Math.ceil(seconds * SR));
    this.r = stereo ? new Float32Array(this.l.length) : null;
    this.stereo = stereo;
  }
  get duration() { return this.l.length / SR; }
}

function panGains(pan) {
  const p = (pan + 1) / 2;
  return [Math.cos(p * Math.PI / 2), Math.sin(p * Math.PI / 2)];
}
function push(track, i, value, pan) {
  if (i < 0 || i >= track.l.length) return;
  if (!track.stereo) { track.l[i] += value; return; }
  const [l, r] = panGains(pan);
  track.l[i] += value * l;
  track.r[i] += value * r;
}

function tone(track, { at, dur, freq, type = 'piano', vol = 0.2, pan = 0, attack = 0.01, vibrato = 0 }) {
  const start = Math.floor(at * SR), n = Math.floor(dur * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR, k = i / n;
    let env;
    if (type === 'pad' || type === 'cello') env = Math.min(1, t / Math.max(0.2, attack)) * Math.min(1, (dur - t) / Math.max(0.25, dur * 0.3));
    else if (type === 'beep' || type === 'square') env = Math.min(1, t / 0.01) * Math.min(1, (dur - t) / 0.05);
    else env = Math.min(1, t / attack) * Math.exp(-4 * k) * Math.min(1, (dur - t) / 0.08);
    const vib = vibrato ? 1 + vibrato * Math.sin(2 * Math.PI * 5 * t) : 1;
    const phase = 2 * Math.PI * freq * vib * t;
    let s;
    if (type === 'pad') s = Math.sin(phase) * 0.6 + Math.sin(phase * 1.005) * 0.3 + Math.sin(phase * 0.5) * 0.2;
    else if (type === 'cello') s = Math.sin(phase) * 0.7 + Math.sin(phase * 2) * 0.2 + Math.sin(phase * 3) * 0.1;
    else if (type === 'bass') s = Math.sin(phase) * 0.85 + Math.sin(phase * 2) * 0.15;
    else if (type === 'marimba') s = Math.sin(phase) * 0.8 + Math.sin(phase * 4) * 0.2 * Math.exp(-12 * t);
    else if (type === 'pluck') s = Math.sin(phase) * 0.65 + Math.sin(phase * 2) * 0.25 + Math.sin(phase * 3) * 0.1;
    else if (type === 'bell') s = Math.sin(phase) * 0.7 + Math.sin(phase * 2.76) * 0.2 + Math.sin(phase * 5.4) * 0.1;
    else if (type === 'beep' || type === 'square') s = Math.sign(Math.sin(phase)) * 0.5 + Math.sin(phase) * 0.3;
    else s = Math.sin(phase) * 0.75 + Math.sin(phase * 2) * 0.18 + Math.sin(phase * 3) * 0.07;
    push(track, start + i, s * env * vol, pan);
  }
}

function noise(track, { at, dur, vol = 0.2, pan = 0, seed = 1, color = 'white', cutoff = 1 }) {
  const rand = rngFor(seed), start = Math.floor(at * SR), n = Math.floor(dur * SR);
  let brown = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    const w = rand() * 2 - 1;
    brown = (brown + 0.02 * w) / 1.02;
    let s = color === 'brown' ? brown * 3.5 : w;
    if (cutoff < 1) { prev += cutoff * (s - prev); s = prev; }
    const env = Math.min(1, i / (0.02 * SR)) * Math.min(1, (n - i) / (0.05 * SR));
    push(track, start + i, s * env * vol, pan);
  }
}
function kick(track, at, vol = 0.5) {
  const start = Math.floor(at * SR), n = Math.floor(0.35 * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = 120 * Math.exp(-18 * t) + 45;
    push(track, start + i, Math.sin(2 * Math.PI * f * t) * Math.exp(-12 * t) * vol, 0);
  }
}
function hat(track, at, vol = 0.12, seed = 7) { noise(track, { at, dur: 0.05, vol, seed, pan: 0.25 }); }
function taiko(track, at, vol = 0.55) {
  kick(track, at, vol);
  tone(track, { at, dur: 0.3, freq: 82, type: 'bass', vol: vol * 0.5 });
}
function snare(track, at, vol = 0.2, seed = 11) {
  noise(track, { at, dur: 0.18, vol, seed });
  tone(track, { at, dur: 0.12, freq: 190, type: 'bass', vol: vol * 0.6 });
}
function echo(track, delaySec, feedback, mix) {
  const d = Math.floor(delaySec * SR);
  for (let i = d; i < track.l.length; i++) {
    track.l[i] += track.l[i - d] * feedback * mix;
    if (track.stereo) track.r[i] += track.r[i - d] * feedback * mix;
  }
}
function seamless(track, ms = 50) {
  const n = Math.floor(ms / 1000 * SR), len = track.l.length;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    track.l[i] = track.l[i] * k + track.l[len - n + i] * (1 - k);
    if (track.stereo) track.r[i] = track.r[i] * k + track.r[len - n + i] * (1 - k);
  }
  track.l = track.l.slice(0, len - n);
  if (track.stereo) track.r = track.r.slice(0, len - n);
}
function normalize(track, peak = 0.89) {
  let max = 0;
  for (const arr of [track.l, track.r]) if (arr) for (const v of arr) max = Math.max(max, Math.abs(v));
  const gain = max > 0 ? peak / max : 1;
  for (const arr of [track.l, track.r]) if (arr) for (let i = 0; i < arr.length; i++) arr[i] *= gain;
}

const CHORDS = {
  C: [48, 52, 55], Cmaj7: [48, 52, 55, 59], G: [43, 47, 50], Am: [45, 48, 52], Am7: [45, 48, 52, 55],
  F: [41, 45, 48], Fmaj7: [41, 45, 48, 52], Em: [40, 43, 47], Dm: [38, 41, 45],
  Bb: [34, 38, 41], Gm: [31, 34, 38], A: [33, 37, 40],
};

function music(style) {
  const cfg = {
    title: { bpm: 70, bars: 32, repeats: 2, chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G'] },
    build: { bpm: 100, bars: 16, repeats: 3, chords: ['C', 'G', 'Am', 'F'] },
    tension: { bpm: 120, bars: 16, repeats: 3, chords: ['Dm', 'Bb', 'Gm', 'A'] },
    ending: { bpm: 72, bars: 24, repeats: 2, chords: ['C', 'G', 'Am', 'Em', 'F', 'C', 'F', 'G'] },
  }[style];
  const beat = 60 / cfg.bpm, bar = beat * 4;
  const track = new Track(bar * cfg.bars * cfg.repeats + 0.1, true);
  const pent = [60, 62, 64, 67, 69, 72, 74, 76];
  for (let rep = 0; rep < cfg.repeats; rep++) {
    for (let b = 0; b < cfg.bars; b++) {
      const at = (rep * cfg.bars + b) * bar;
      const chord = CHORDS[cfg.chords[b % cfg.chords.length]];
      const root = chord[0];
      if (style === 'title') {
        chord.forEach((n, i) => tone(track, { at, dur: bar, freq: midi(n + 12), type: 'pad', vol: 0.055, pan: (i - 1.5) * 0.3, attack: 0.8 }));
        tone(track, { at, dur: bar, freq: midi(root - 12), type: 'bass', vol: 0.16 });
        for (let s = 0; s < 8; s++) {
          const n = chord[[0, 1, 2, 3, 2, 1, 2, 3][s] % chord.length] + 12;
          tone(track, { at: at + s * beat / 2, dur: beat * 0.9, freq: midi(n), type: 'piano', vol: 0.12, pan: -0.15 });
        }
        if (b % 2 === 0) {
          const n = pent[(b / 2) % pent.length];
          tone(track, { at, dur: bar * 1.6, freq: midi(n - 12), type: 'cello', vol: 0.1, pan: 0.25, attack: 0.5, vibrato: 0.004 });
        }
      } else if (style === 'build') {
        for (let s = 0; s < 8; s++) {
          const n = chord[[0, 1, 2, 1, 0, 1, 2, 1][s] % chord.length] + 12;
          tone(track, { at: at + s * beat / 2, dur: beat * 0.35, freq: midi(n), type: 'marimba', vol: 0.12, pan: s % 2 ? 0.25 : -0.25 });
          hat(track, at + s * beat / 2, s % 2 ? 0.05 : 0.08, b * 8 + s);
          tone(track, { at: at + s * beat / 2, dur: beat * 0.4, freq: midi(root - 12), type: 'bass', vol: 0.1 });
        }
        chord.forEach((n) => tone(track, { at: at + beat, dur: beat * 0.3, freq: midi(n + 12), type: 'pluck', vol: 0.07, pan: 0.3 }));
        chord.forEach((n) => tone(track, { at: at + beat * 3, dur: beat * 0.3, freq: midi(n + 12), type: 'pluck', vol: 0.07, pan: -0.3 }));
        kick(track, at, 0.28); kick(track, at + beat * 2, 0.22);
        snare(track, at + beat * 2, 0.05, b);
      } else if (style === 'tension') {
        for (let s = 0; s < 8; s++) {
          tone(track, { at: at + s * beat / 2, dur: beat * 0.45, freq: midi(root - 12), type: 'cello', vol: 0.13, attack: 0.02 });
          if (s % 2 === 0) tone(track, { at: at + s * beat / 2, dur: beat * 0.4, freq: midi(root), type: 'bass', vol: 0.08 });
        }
        taiko(track, at, 0.4); taiko(track, at + beat * 1.5, 0.25); taiko(track, at + beat * 2, 0.35); taiko(track, at + beat * 3.5, 0.3);
        chord.forEach((n, i) => tone(track, { at, dur: bar, freq: midi(n + 12), type: 'pad', vol: 0.04 + 0.02 * (b % 4) / 3, pan: (i - 1) * 0.4, attack: bar * 0.6 }));
        if (b % 4 === 3) tone(track, { at: at + beat * 3, dur: beat, freq: midi(root + 24), type: 'bell', vol: 0.05, pan: 0.4 });
      } else {
        chord.forEach((n, i) => tone(track, { at, dur: bar, freq: midi(n + 12), type: 'pad', vol: 0.05, pan: (i - 1) * 0.35, attack: 0.7 }));
        for (let s = 0; s < 8; s++) {
          const n = chord[[0, 1, 2, 1, 0, 1, 2, 1][s] % chord.length] + 12;
          tone(track, { at: at + s * beat / 2, dur: beat * 0.7, freq: midi(n), type: 'pluck', vol: 0.11, pan: s % 2 ? 0.2 : -0.2 });
        }
        tone(track, { at, dur: bar, freq: midi(root - 12), type: 'bass', vol: 0.13 });
        if (b % 2 === 0) tone(track, { at: at + beat, dur: bar, freq: midi(pent[(b / 2 + 2) % pent.length]), type: 'piano', vol: 0.1, pan: 0.15 });
        kick(track, at, 0.16);
      }
    }
  }
  echo(track, style === 'tension' ? 0.22 : 0.32, 0.35, style === 'build' ? 0.12 : 0.25);
  seamless(track, 60);
  normalize(track, style === 'tension' ? 0.85 : 0.8);
  return track;
}

function ambience(kind) {
  const seconds = kind === 'crane' ? 3 : 30;
  const track = new Track(seconds, false);
  if (kind === 'rain') {
    noise(track, { at: 0, dur: seconds, vol: 0.35, seed: 21, cutoff: 0.35 });
    const rand = rngFor(99);
    for (let i = 0; i < 220; i++) tone(track, { at: rand() * seconds, dur: 0.03, freq: 1800 + rand() * 2500, type: 'piano', vol: 0.02 });
  } else if (kind === 'wind') {
    noise(track, { at: 0, dur: seconds, vol: 0.5, seed: 31, color: 'brown', cutoff: 0.12 });
    for (let i = 0; i < 6; i++) tone(track, { at: i * 5, dur: 5, freq: 180 + i * 30, type: 'pad', vol: 0.05, attack: 2, vibrato: 0.05 });
  } else if (kind === 'excavator') {
    for (let i = 0; i < seconds * 8; i++) tone(track, { at: i / 8, dur: 0.13, freq: 42, type: 'bass', vol: 0.4 });
    noise(track, { at: 0, dur: seconds, vol: 0.12, seed: 41, color: 'brown' });
  } else if (kind === 'site') {
    noise(track, { at: 0, dur: seconds, vol: 0.16, seed: 51, color: 'brown' });
    tone(track, { at: 0, dur: seconds, freq: 65, type: 'pad', vol: 0.05, attack: 3 });
    const rand = rngFor(52);
    for (let i = 0; i < 18; i++) tone(track, { at: rand() * seconds, dur: 0.4, freq: 700 + rand() * 1200, type: 'bell', vol: 0.03 });
  } else if (kind === 'insects') {
    const rand = rngFor(61);
    for (let i = 0; i < 90; i++) {
      const at = rand() * seconds, f = 3200 + rand() * 1200;
      for (let p = 0; p < 3; p++) tone(track, { at: at + p * 0.09, dur: 0.05, freq: f, type: 'piano', vol: 0.025 });
    }
    noise(track, { at: 0, dur: seconds, vol: 0.04, seed: 62, color: 'brown' });
  } else if (kind === 'crane') {
    for (let i = 0; i < 3; i++) tone(track, { at: i * 0.85, dur: 0.3, freq: 880, type: 'beep', vol: 0.22 });
  }
  if (kind !== 'crane') seamless(track, 80);
  normalize(track, kind === 'wind' ? 0.7 : 0.6);
  return track;
}

function sfx(kind) {
  const seconds = { click: 0.16, static: 0.45, type: 0.06, event: 0.8, done: 1.8, milestone: 3, alarm: 1.3, hoist: 0.7, place: 0.9, clang: 0.8, motor: 2.0, pourFlow: 2.4, pourOk: 0.7, pourOver: 0.8, pumpRun: 2.4, pumpSafe: 0.9 }[kind];
  const track = new Track(seconds, false);
  if (kind === 'click') {
    noise(track, { at: 0, dur: 0.05, vol: 0.4, seed: 71 });
    tone(track, { at: 0.02, dur: 0.06, freq: 1400, type: 'piano', vol: 0.15 });
  } else if (kind === 'static') noise(track, { at: 0, dur: seconds, vol: 0.25, seed: 72, cutoff: 0.5 });
  else if (kind === 'type') noise(track, { at: 0, dur: seconds, vol: 0.18, seed: 73 });
  else if (kind === 'event') {
    noise(track, { at: 0, dur: 0.35, vol: 0.1, seed: 74, cutoff: 0.2 });
    tone(track, { at: 0.12, dur: 0.5, freq: midi(60), type: 'bell', vol: 0.12 });
    tone(track, { at: 0.2, dur: 0.5, freq: midi(67), type: 'bell', vol: 0.08 });
  } else if (kind === 'done') {
    [60, 64, 67, 72].forEach((n, i) => tone(track, { at: i * 0.18, dur: 1.1, freq: midi(n), type: 'bell', vol: 0.18 }));
  } else if (kind === 'milestone') {
    [48, 60, 64, 67].forEach((n) => tone(track, { at: 0, dur: 2.2, freq: midi(n), type: 'pad', vol: 0.12, attack: 0.05 }));
    [60, 64, 67, 72].forEach((n, i) => tone(track, { at: 0.25 + i * 0.22, dur: 1.4, freq: midi(n), type: 'bell', vol: 0.16 }));
    taiko(track, 0, 0.35); taiko(track, 1.1, 0.25);
  } else if (kind === 'alarm') {
    for (let i = 0; i < 2; i++) {
      tone(track, { at: i * 0.6, dur: 0.22, freq: 660, type: 'beep', vol: 0.18 });
      tone(track, { at: i * 0.6 + 0.26, dur: 0.22, freq: 520, type: 'beep', vol: 0.16 });
    }
  } else if (kind === 'hoist') {
    // 吊起：吊钩咬合的"咔"一声 + 钢丝绳受力的一小段上扬
    noise(track, { at: 0, dur: 0.06, vol: 0.35, seed: 81 });
    tone(track, { at: 0.01, dur: 0.1, freq: 190, type: 'piano', vol: 0.25 });
    tone(track, { at: 0.12, dur: 0.45, freq: 320, type: 'cello', vol: 0.12, attack: 0.08 });
    tone(track, { at: 0.12, dur: 0.45, freq: 480, type: 'cello', vol: 0.06, attack: 0.08 });
  } else if (kind === 'place') {
    // 放稳：钢构件落在支座上的一声闷响 + 一下确认音
    kick(track, 0, 0.5);
    noise(track, { at: 0, dur: 0.14, vol: 0.25, seed: 82, cutoff: 0.35 });
    tone(track, { at: 0.02, dur: 0.5, freq: 150, type: 'bass', vol: 0.3 });
    tone(track, { at: 0.16, dur: 0.6, freq: midi(76), type: 'bell', vol: 0.1 });
  } else if (kind === 'clang') {
    // 碰撞：钢撞钢的"当"一声，不带旋律（不是通知音，是现场声）
    noise(track, { at: 0, dur: 0.08, vol: 0.3, seed: 83, cutoff: 0.6 });
    tone(track, { at: 0, dur: 0.7, freq: 410, type: 'bell', vol: 0.22 });
    tone(track, { at: 0, dur: 0.55, freq: 1130, type: 'bell', vol: 0.12 });
    tone(track, { at: 0, dur: 0.4, freq: 1870, type: 'bell', vol: 0.06 });
  } else if (kind === 'motor') {
    // 卷扬机运转：低频嗡声 + 齿轮啮合的细微颗粒，首尾淡入淡出，可循环
    for (let i = 0; i < seconds; i++) {
      const t = i / SR, env = Math.min(1, t / 0.15) * Math.min(1, (seconds - t) / 0.15);
      const hum = Math.sin(2 * Math.PI * 92 * t) * 0.5 + Math.sin(2 * Math.PI * 184 * t) * 0.25 + Math.sin(2 * Math.PI * 276 * t) * 0.08;
      const gear = Math.sin(2 * Math.PI * 23 * t) > 0.6 ? 1 : 0.55;
      push(track, i, hum * gear * env * 0.35, 0);
    }
    noise(track, { at: 0, dur: seconds, vol: 0.05, seed: 84, cutoff: 0.12 });
  } else if (kind === 'pourFlow') {
    // 混凝土出料：黏稠的湿料从出料口落下的"哗哗"声。低频的流动声加上偶尔的颗粒感，首尾淡入淡出，可循环
    for (let i = 0; i < seconds * SR; i++) {
      const t = i / SR, env = Math.min(1, t / 0.12) * Math.min(1, (seconds - t) / 0.12);
      // 用低频正弦给噪声做幅度起伏，听起来像黏稠的液体一股一股地流
      const thick = 0.55 + 0.45 * Math.sin(2 * Math.PI * 3.1 * t) * Math.sin(2 * Math.PI * 1.7 * t + 1.2);
      push(track, i, (Math.sin(2 * Math.PI * 58 * t) * 0.22 + Math.sin(2 * Math.PI * 116 * t) * 0.08) * thick * env * 0.4, 0);
    }
    noise(track, { at: 0, dur: seconds, vol: 0.2, seed: 91, cutoff: 0.16 });
    for (let k = 0; k < 14; k++) noise(track, { at: 0.1 + k * 0.16, dur: 0.05, vol: 0.07, seed: 910 + k, cutoff: 0.4 });
  } else if (kind === 'pourOk') {
    // 一格浇到合格：两声上行的确认音（和"放稳"同一类，但更轻更快）
    tone(track, { at: 0, dur: 0.18, freq: midi(79), type: 'marimba', vol: 0.22 });
    tone(track, { at: 0.1, dur: 0.5, freq: midi(84), type: 'bell', vol: 0.16 });
  } else if (kind === 'pourOver') {
    // 溢出：一声下行的警示音加一记闷响
    noise(track, { at: 0, dur: 0.16, vol: 0.22, seed: 92, cutoff: 0.3 });
    tone(track, { at: 0, dur: 0.22, freq: 520, type: 'square', vol: 0.1 });
    tone(track, { at: 0.16, dur: 0.4, freq: 370, type: 'square', vol: 0.09 });
    tone(track, { at: 0.05, dur: 0.5, freq: 110, type: 'bass', vol: 0.22 });
  } else if (kind === 'pumpRun') {
    // 水泵运转：电机的嗡声 + 抽上来的水在管子里流动的声音，首尾淡入淡出，可循环
    for (let i = 0; i < seconds * SR; i++) {
      const t = i / SR, env = Math.min(1, t / 0.15) * Math.min(1, (seconds - t) / 0.15);
      const hum = Math.sin(2 * Math.PI * 104 * t) * 0.4 + Math.sin(2 * Math.PI * 208 * t) * 0.18 + Math.sin(2 * Math.PI * 416 * t) * 0.05;
      const surge = 0.75 + 0.25 * Math.sin(2 * Math.PI * 0.9 * t);
      push(track, i, hum * surge * env * 0.3, 0);
    }
    noise(track, { at: 0, dur: seconds, vol: 0.16, seed: 93, cutoff: 0.5 });
    noise(track, { at: 0, dur: seconds, vol: 0.06, seed: 94, cutoff: 0.04 });
  } else if (kind === 'pumpSafe') {
    // 一处积水降到安全线：一记水滴声 + 一声确认音
    noise(track, { at: 0, dur: 0.05, vol: 0.16, seed: 95, cutoff: 0.9 });
    tone(track, { at: 0.02, dur: 0.3, freq: midi(76), type: 'bell', vol: 0.14 });
    tone(track, { at: 0.14, dur: 0.6, freq: midi(83), type: 'bell', vol: 0.12 });
  }
  normalize(track, 0.75);
  return track;
}

function encode(track, kbps) {
  const to16 = (arr) => {
    const out = new Int16Array(arr.length);
    for (let i = 0; i < arr.length; i++) out[i] = Math.max(-1, Math.min(1, arr[i])) * 32767;
    return out;
  };
  const left = to16(track.l), right = track.stereo ? to16(track.r) : null;
  const encoder = new Mp3Encoder(track.stereo ? 2 : 1, SR, kbps);
  const chunks = [];
  for (let i = 0; i < left.length; i += 1152) {
    const l = left.subarray(i, i + 1152);
    const data = track.stereo ? encoder.encodeBuffer(l, right.subarray(i, i + 1152)) : encoder.encodeBuffer(l);
    if (data.length) chunks.push(Buffer.from(data));
  }
  const tail = encoder.flush();
  if (tail.length) chunks.push(Buffer.from(tail));
  return Buffer.concat(chunks);
}

const files = [];
// 这三个通知音已换成 Freesound 的 CC0 素材（见 07 第 7 节），脚本只登记、不再覆盖，
// 否则 `npm run audio` 会把下载的素材改回合成蜂鸣。删掉 assets/game/audio/ 里的同名文件才会重新生成。
const DOWNLOADED = new Set(['sfx_event.mp3', 'sfx_alarm.mp3', 'sfx_type.mp3']);
function emit(name, track, kbps) {
  files.push(name);
  if (DOWNLOADED.has(name) && existsSync(join(OUT, name))) {
    console.log(`${name.padEnd(24)} 保留已下载的 CC0 素材，未重新合成`);
    return;
  }
  const data = encode(track, kbps);
  writeFileSync(join(OUT, name), data);
  console.log(`${name.padEnd(24)} ${track.duration.toFixed(1)}s ${(data.length / 1024).toFixed(0)}KB`);
}

emit('bgm_title.mp3', music('title'), 128);
emit('bgm_build.mp3', music('build'), 128);
emit('bgm_tension.mp3', music('tension'), 128);
emit('song_ending.mp3', music('ending'), 128);
emit('amb_site_day.mp3', ambience('site'), 64);
emit('amb_excavator.mp3', ambience('excavator'), 64);
emit('amb_crane_beep.mp3', ambience('crane'), 64);
emit('amb_rain.mp3', ambience('rain'), 64);
emit('amb_wind.mp3', ambience('wind'), 64);
emit('amb_night_insects.mp3', ambience('insects'), 64);
emit('sfx_radio_click.mp3', sfx('click'), 64);
emit('sfx_radio_static.mp3', sfx('static'), 64);
emit('sfx_type.mp3', sfx('type'), 64);
emit('sfx_event.mp3', sfx('event'), 96);
emit('sfx_pkg_done.mp3', sfx('done'), 96);
emit('sfx_milestone.mp3', sfx('milestone'), 96);
emit('sfx_alarm.mp3', sfx('alarm'), 96);
// 网架吊装（T24）：吊起、放稳、碰撞、卷扬机运转。原创合成，登记在 07 第 7 节。
emit('sfx_truss_hoist.mp3', sfx('hoist'), 96);
emit('sfx_truss_place.mp3', sfx('place'), 96);
emit('sfx_truss_clang.mp3', sfx('clang'), 96);
emit('amb_truss_motor.mp3', sfx('motor'), 96);
// 混凝土浇筑和基坑抽水：出料声、浇够、溢出、水泵运转、到安全线。原创合成，登记在 07 第 7 节。
emit('amb_pour_flow.mp3', sfx('pourFlow'), 96);
emit('sfx_pour_ok.mp3', sfx('pourOk'), 96);
emit('sfx_pour_over.mp3', sfx('pourOver'), 96);
emit('amb_pump_run.mp3', sfx('pumpRun'), 96);
emit('sfx_pump_safe.mp3', sfx('pumpSafe'), 96);

const manifestPath = join(ROOT, 'assets/game/manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
manifest.audio = files;
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`已登记 ${files.length} 个音频到 manifest.json`);
