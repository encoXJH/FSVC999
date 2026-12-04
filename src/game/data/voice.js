// 参考音频 assets 外提供的《男主音频.mp3》实测特征（Web Audio 自相关 + 倍频修正）：
// 时长 82.55s，基频中位数 142.4Hz（P10 93.4 / P90 242.4），停顿占比 0.49，发声段 1.6 段/秒。
// 结论：偏低、偏慢、停顿多的叙述型男声。浏览器不能克隆声纹，只能用系统嗓音逼近音高与节奏。
export const REFERENCE_VOICE = Object.freeze({
  f0Median: 142.4, f0P10: 93.4, f0P90: 242.4,
  pauseRatio: 0.49, segmentsPerSec: 1.6, durationSec: 82.55,
});

// rate/pitch 为 SpeechSynthesisUtterance 参数；男性角色以参考男声为基准降调减速。
const PROFILES = Object.freeze({
  li:    { rate: 0.82, pitch: 0.72, gender: 'male' },   // 李工：沉稳、慢
  chen:  { rate: 0.90, pitch: 0.78, gender: 'male' },   // 老陈：稍亮、稍快
  // 阿芳：唯一女性角色。系统女声本身基频就高，再往上顶会变尖细的 AI 味；
  // 略放慢一点更像 41 岁的食堂大姐。
  fang:  { rate: 0.92, pitch: 1.00, gender: 'female' },
  huang: { rate: 0.76, pitch: 0.62, gender: 'male' },   // 黄师傅：最低最缓
  zhou:  { rate: 0.92, pitch: 0.86, gender: 'male' },   // 小周：年轻、急促一点
  qian:  { rate: 0.98, pitch: 0.91, gender: 'male' },
  zheng: { rate: 0.84, pitch: 0.74, gender: 'male' },   // 郑处长：克制、压得住
});

const MALE_NAMES = ['kangkang', 'yunxi', 'yunyang', 'yunjian', 'yunfeng', 'yunze', 'kang'];
const FEMALE_NAMES = ['huihui', 'yaoyao', 'xiaoxiao', 'xiaoyi', 'tingting', 'xiaomei', 'meijia'];

export function speechProfile(speaker) {
  return PROFILES[speaker] || null;
}

export function pickVoice(voices, speaker) {
  const profile = speechProfile(speaker);
  if (!profile || !Array.isArray(voices) || voices.length === 0) return null;
  const zh = voices.filter((v) => String(v.lang || '').toLowerCase().startsWith('zh'));
  const pool = zh.length ? zh : voices;
  const preferred = profile.gender === 'female' ? FEMALE_NAMES : MALE_NAMES;
  for (const name of preferred) {
    const hit = pool.find((v) => String(v.name).toLowerCase().includes(name));
    if (hit) return hit;
  }
  return pool[0];
}
