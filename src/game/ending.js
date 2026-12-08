// 结局、后记、离线纪念册和片尾文本装配（纯逻辑，不接触 DOM）
import { ENDINGS, WEAKEST_PHRASES, EPILOGUES, CREDITS, CHRONICLE } from './data/endings.js';
import { computeScore, grade, ending, achievements } from './scoring.js';
import { dateOf } from './state.js';
import { evalCond } from './cond.js';
import { DEADLINE, FAIL_MAJOR } from './data/config.js';
import { debtOutcome, capGrade } from './finance.js';
import { termSummary, termBadges } from './term-cards.js';
import { RESULT_TEXT } from './data/project-results.js';
import { TRAIL_SCENE_TEXT } from './data/trail-scene.js';
import { termChronicleFacts } from './term-consequences.js';

const DIMENSION_MAX = Object.freeze({ duration: 300, quality: 250, safety: 200, cost: 150, heart: 100 });
const NPC_IDS = ['li', 'chen', 'fang', 'huang', 'zhou', 'zheng'];

function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? `{${key}}`);
}

function topFacts(state, n = 3) {
  return [...state.facts]
    .sort((a, b) => (b.w ?? b.weight ?? 0) - (a.w ?? a.weight ?? 0) || a.day - b.day)
    .slice(0, n)
    .map((f) => `第${f.day}天，${String(f.text).replace(/[。；]+$/, '')}`);
}

function weakest(score) {
  const key = Object.keys(DIMENSION_MAX).sort((a, b) => score[a] / DIMENSION_MAX[a] - score[b] / DIMENSION_MAX[b])[0];
  return WEAKEST_PHRASES[key];
}

function endingText(state, result, facts, score) {
  const n = state.milestones.M4.day || state.day;
  if (result.id === 'fail') {
    const cause = ENDINGS.fail.causes[result.cause] || ENDINGS.fail.causes.overday;
    return `${fill(cause, { day: state.day, n: FAIL_MAJOR })}\n${ENDINGS.fail.tail}`;
  }
  const key = result.id === 'B' ? `B_${result.variant}` : result.id === 'C' ? `C_${result.variant}` : result.id;
  const def = ENDINGS[key];
  let template = def.text;
  if (key === 'A' && n === DEADLINE) {
    template = template.replace('{date}，竣工验收通过。比合同约定早了 {early} 天。', `{date}，竣工验收通过。${def.variantN999}。`);
  }
  // 竣工结算后的欠债：欠得多时结局本身就是"负债经营"（正文里写明金额和还清时间）；
  // 欠得少时结局不变，在原正文后面接一段"账上还欠着多少、要还多久"。
  const debt = debtOutcome(state.cash);
  const debtValues = { debt: debt.debt.toLocaleString('en-US'), months: debt.months };
  if (key === 'B_debt') template = fill(template, debtValues);
  else if (debt.level === 'debt') template += `\n${fill(ENDINGS.debtNote, debtValues)}`;
  return fill(template, {
    N: n,
    date: dateOf(n),
    fact1: facts[0] || `第${n}天，校园竣工验收`,
    fact2: facts[1] || `第${n}天，最后一车渣土拉走`,
    early: Math.max(0, DEADLINE - n),
    late: Math.max(0, n - DEADLINE),
    weakest: weakest(score),
    accDay: result.accDay,
  });
}

function selectEpilogues(state) {
  const result = [];
  for (const npc of NPC_IDS) {
    const variants = EPILOGUES[npc];
    if (npc === 'huang') {
      const selected = variants.filter((v) => v.tag && evalCond(state, v.if));
      if (selected.length) result.push(...selected.map((v) => ({ npc, text: v.text })));
      else {
        const fallback = variants.find((v) => evalCond(state, v.if));
        if (fallback) result.push({ npc, text: fallback.text });
      }
    } else {
      const selected = variants.find((v) => evalCond(state, v.if));
      if (selected) result.push({ npc, text: selected.text });
    }
  }
  return result;
}

function typhoonX2(state) {
  return state.flags.typhoon1 === 'full' && state.flags.typhoon2 === 'full' && state.stats.typhoonDamage === 0;
}

function zeroAccident(state) {
  return state.accidents.light + state.accidents.severe + state.accidents.major === 0;
}

function chronicleTitle(state, result) {
  if (result.id === 'fail') return CHRONICLE.titles.fail;
  if (result.id === 'C') return CHRONICLE.titles.C;
  if (typhoonX2(state)) return CHRONICLE.titles.typhoon;
  if (zeroAccident(state)) return CHRONICLE.titles.zero;
  if (state.flags.xiaoyu_enrolled) return CHRONICLE.titles.xiaoyu;
  if (state.flags.well === 'protected') return CHRONICLE.titles.well;
  if (state.flags.apprentice) return CHRONICLE.titles.apprentice;
  return CHRONICLE.titles.general;
}

function farewell(npc, state) {
  const aff = state.npcs[npc].aff;
  const tone = aff >= 60 ? 'close' : aff <= -30 ? 'cold' : 'normal';
  const lines = CHRONICLE.farewells[npc];
  if (npc === 'chen' && tone === 'close' && state.flags.xiaoyu_enrolled) return lines.xiaoyu;
  if (npc === 'huang' && tone === 'cold' && state.flags.well === 'buried') return lines.buried;
  if (npc === 'zhou' && tone === 'close' && zeroAccident(state)) return lines.zero;
  return lines[tone];
}

function buildChronicle(state, result, facts) {
  const n = state.milestones.M4.day || state.day;
  const calm = zeroAccident(state) || typhoonX2(state);
  const weatherLine = typhoonX2(state)
    ? CHRONICLE.weatherTyphoon
    : fill(CHRONICLE.weatherRain, { rainDays: state.stats.rainDays });
  const preface = fill(CHRONICLE.preface, {
    N: n,
    fact1: facts[0] || `第${n}天，校园竣工验收`,
    fact2: facts[1] || '每一天，都有人按时上工',
    fact3: facts[2] || '每一层楼，都有人的手艺',
  });
  const poem = calm
    ? fill(CHRONICLE.poemCalm, { toppingDay: state.milestones.M2.day || n, weatherLine })
    : CHRONICLE.poemDefault;
  const farewells = {};
  for (const npc of NPC_IDS) farewells[npc] = farewell(npc, state);
  return { title: chronicleTitle(state, result), preface, poem, farewells, template: true };
}

function buildCredits(state, result, epilogues, production) {
  const n = state.milestones.M4.day || state.day;
  const typhoons = Number(state.stats.typhoons ?? [state.flags.typhoon1, state.flags.typhoon2].filter(Boolean).length);
  const stats = fill(result.id === 'fail' ? CREDITS.statsFail : CREDITS.stats, {
    N: n,
    wuDone: Math.round(state.stats.wuDone),
    rainDays: state.stats.rainDays,
    typhoons,
    nightDays: state.stats.nightDays,
    crewPeak: state.stats.crewPeak,
    cranePeak: state.stats.cranePeak,
  });
  const tools = fill(CREDITS.tools, {
  });
  const later = `—— 后来 ——\n${epilogues.map((e) => e.text).join('\n\n')}`;
  return [
    '《999天：一座校园的诞生》', stats, later,
    fill(CREDITS.team, { player: state.playerName }), CREDITS.roster,
    CREDITS.declaration, CREDITS.production, tools, CREDITS.final,
  ].join('\n\n');
}

function projectMoments(state, terms) {
  const highlights = terms.length ? [terms.at(-1)] : [];
  const trail = state.trail?.scene?.completeDay;
  const storm = state.stats.typhoonReports?.typhoon1;
  if (trail && state.facts.some((fact) => fact.day === trail && fact.text === TRAIL_SCENE_TEXT.fact)) {
    highlights.push({ day: trail, text: TRAIL_SCENE_TEXT.fact });
  } else if (Number.isFinite(storm?.day) && Number.isFinite(storm?.loss) && storm.loss >= 0) {
    highlights.push({ day: storm.day, text: fill(RESULT_TEXT.storm, { loss: storm.loss }) });
  }
  if (!highlights.length) {
    const candidates = state.facts.filter((fact) => Number.isFinite(fact.day) && typeof fact.text === 'string');
    highlights.push(...candidates.sort((a, b) => (b.w ?? b.weight ?? 0) - (a.w ?? a.weight ?? 0) || a.day - b.day).slice(0, 2));
  }
  return highlights.sort((a, b) => a.day - b.day).map(({ day, text }) => /^第\s*\d+\s*天/u.test(text)
    ? text : fill(RESULT_TEXT.datedFact, { day, text }));
}

export function buildEnding(state, { stones = [], production = {} } = {}) {
  const result = ending(state);
  const score = computeScore(state);
  const facts = topFacts(state);
  const key = result.id === 'B' ? `B_${result.variant}` : result.id === 'C' ? `C_${result.variant}` : result.id;
  const epilogues = selectEpilogues(state);
  const termFacts = termChronicleFacts(state);
  return {
    result,
    days: state.milestones.M4.day || state.day,
    score,
    // 评级：欠债太多时最多到 B（结局是"负债经营"，评级不能还是 A 或 S）
    grade: capGrade(grade(score.total), state.cash),
    title: ENDINGS[key].title,
    text: endingText(state, result, facts, score),
    epilogues,
    chronicle: buildChronicle(state, result, state.trail?.scene?.completeDay
      ? [...facts.filter((fact) => !fact.includes(TRAIL_SCENE_TEXT.fact)).slice(0, 2), `第${state.trail.scene.completeDay}天，${TRAIL_SCENE_TEXT.fact}`]
      : facts),
    termFacts,
    projectMoments: projectMoments(state, termFacts),
    credits: buildCredits(state, result, epilogues, production),
    achievements: achievements(state, { stones }),
    terms: { ...termSummary(state), badges: termBadges(state) },
    // 竣工结算后的欠债（评分页显示"待还债务"用）；竣工失败时不算
    debt: result.id === 'fail' ? { level: 'none', debt: 0, months: 0, gradeCapped: false } : debtOutcome(state.cash),
  };
}
