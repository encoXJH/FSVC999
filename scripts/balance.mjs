// 四种策略各跑 100 个种子，输出 03-DATA §14 的平衡验收报告
import { runBot } from '../tests/helpers/bot.mjs';
import { BALANCE_GOALS } from '../src/game/data/config.js';

const STRATEGIES = ['balanced', 'rush', 'cautious', 'random'];
const SEEDS = 100;
const MAX_DAYS = 1199;

function percentile(sorted, p) {
  const pos = (sorted.length - 1) * p;
  const low = Math.floor(pos);
  const high = Math.ceil(pos);
  return sorted[low] + (sorted[high] - sorted[low]) * (pos - low);
}

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    mean: values.reduce((sum, n) => sum + n, 0) / values.length,
    p10: percentile(sorted, 0.1),
    p90: percentile(sorted, 0.9),
  };
}

function mark(ok) {
  return ok ? '✓' : '✗';
}

function inRange(n, range) {
  return n >= range[0] && n <= range[1];
}

function printMetricTable(reports) {
  console.log('\n| 策略 | 指标 | 均值 | P10 | P90 | 目标 | 达标 |');
  console.log('|---|---|---:|---:|---:|---|:---:|');
  for (const report of reports) {
    const { strategy, metrics, checks } = report;
    const rows = [
      ['竣工日', metrics.finish, 1, goalText(strategy, 'finish'), checks.finish],
      ['利润率', metrics.profit, 1, goalText(strategy, 'profit'), checks.profit, true],
      ['资金最低值', metrics.minCash, 0, strategy === 'balanced' ? '> -5,000' : '—', checks.minCash],
      ['评分', metrics.score, 1, strategy === 'balanced' ? '700–850' : '—', checks.score],
      ['事故次数', metrics.accidents, 1, strategy === 'rush' ? '均值 ≥ 2' : '—', checks.accidents],
    ];
    for (const [name, value, digits, goal, check, percent] of rows) {
      const fmt = (n) => percent ? `${(n * 100).toFixed(digits)}%` : n.toFixed(digits);
      console.log(`| ${strategy} | ${name} | ${fmt(value.mean)} | ${fmt(value.p10)} | ${fmt(value.p90)} | ${goal} | ${check === null ? '—' : mark(check)} |`);
    }
  }
}

function goalText(strategy, metric) {
  const goal = BALANCE_GOALS[strategy][metric];
  if (!goal) return '—';
  if (metric === 'profit') return `${(goal[0] * 100).toFixed(0)}%–${(goal[1] * 100).toFixed(0)}%`;
  return `${goal[0]}–${goal[1]}`;
}

function evaluate(strategy, metrics, completionRate, failureRate) {
  const goal = BALANCE_GOALS[strategy];
  const checks = { finish: null, profit: null, minCash: null, score: null, accidents: null, completion: null, failure: null };
  if (goal.finish) checks.finish = inRange(metrics.finish.mean, goal.finish);
  if (goal.profit) checks.profit = inRange(metrics.profit.mean, goal.profit);
  if (strategy === 'balanced') {
    checks.minCash = metrics.minCash.mean > goal.minCash;
    checks.score = inRange(metrics.score.mean, goal.score);
  }
  if (strategy === 'rush') checks.accidents = metrics.accidents.mean >= goal.avgAccidents;
  if (strategy === 'random') {
    // 乱选不该通关：竣工率要低于上限，失败率要高于下限（目标见 03-DATA §14）
    checks.completion = completionRate <= goal.maxFinishRate;
    checks.failure = failureRate >= goal.minFailRate;
  }
  return checks;
}

function printDetails(report) {
  const endings = Object.entries(report.endings)
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => `${id} ${(count / SEEDS * 100).toFixed(0)}%`)
    .join('，');
  console.log(`\n${report.strategy}：竣工 ${report.completed}/${SEEDS}（${(report.completionRate * 100).toFixed(0)}%）${report.checks.completion === null ? '' : ` ${mark(report.checks.completion)}`}；失败 ${report.failures}/${SEEDS}；结局：${endings || '无'}`);
}

const reports = [];
for (const strategy of STRATEGIES) {
  const results = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const result = runBot(strategy, seed, MAX_DAYS);
    for (const key of ['profit', 'minCash', 'score', 'totalAccidents']) {
      if (!Number.isFinite(result[key])) throw new Error(`${strategy} seed=${seed} 的 ${key} 不是有限数`);
    }
    results.push(result);
  }
  const completed = results.filter((r) => r.completed).length;
  const metrics = {
    // 未竣工按硬上限后的第 1200 天计入分布，避免只统计成功样本造成偏差。
    finish: stats(results.map((r) => r.finishDay ?? MAX_DAYS + 1)),
    profit: stats(results.map((r) => r.profit)),
    minCash: stats(results.map((r) => r.minCash)),
    score: stats(results.map((r) => r.score)),
    accidents: stats(results.map((r) => r.totalAccidents)),
  };
  const endings = {};
  for (const result of results) endings[result.ending] = (endings[result.ending] || 0) + 1;
  const completionRate = completed / SEEDS;
  reports.push({
    strategy,
    metrics,
    checks: evaluate(strategy, metrics, completionRate, results.filter((r) => r.phase === 'failed').length / SEEDS),
    completed,
    completionRate,
    failures: results.filter((r) => r.phase === 'failed').length,
    endings,
  });
}

console.log(`《999天》平衡报告：每种策略 ${SEEDS} 个种子（1–${SEEDS}），硬上限 ${MAX_DAYS} 天`);
console.log('未竣工样本的竣工日按 1200 天统计；利润率为（累计收款－累计支出）/合同额。');
printMetricTable(reports);
for (const report of reports) printDetails(report);

const allChecks = reports.flatMap((report) => Object.entries(report.checks)
  .filter(([, value]) => value !== null)
  .map(([key, value]) => ({ strategy: report.strategy, key, value })));
const failedChecks = allChecks.filter((check) => !check.value);
console.log(`\n目标汇总：${allChecks.length - failedChecks.length}/${allChecks.length} 项达标 ${failedChecks.length === 0 ? '✓' : '✗'}`);
if (failedChecks.length) {
  console.log(`未达标：${failedChecks.map((c) => `${c.strategy}.${c.key}`).join('，')}`);
}
