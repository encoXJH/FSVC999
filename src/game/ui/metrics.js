// src/game/ui/metrics.js — 现场调度
import { DISPATCH_TEXT as TEXT } from '../data/text.js';
import { concreteStatus } from '../concrete.js';
import { outlook } from '../ai/outlook.js';
import { directWork } from '../dispatch.js';
import { PACKAGES } from '../data/packages.js';
import { TRADES } from '../data/trades.js';
import { POLICIES } from '../data/policies.js';

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function card(panel, title, legend, className) {
  const section = node('section', 'dispatch-card');
  const body = node('div', className);
  section.append(node('h3', 'dispatch-section-title', title), body);
  if (legend) section.appendChild(node('p', 'dispatch-legend', legend));
  panel.appendChild(section);
  return body;
}

function buildHelp() {
  const help = node('details', 'dispatch-help');
  const content = node('div', 'dispatch-help-content');
  content.append(
    node('h3', '', TEXT.resources), node('p', '', TEXT.resourceHelp), node('p', '', TEXT.allocationHelp),
  );
  const plan = node('ol', 'dispatch-plan');
  for (const step of TEXT.planSteps) plan.appendChild(node('li', '', step));
  content.append(node('h3', '', TEXT.planTitle), plan, node('h3', '', TEXT.policies), node('p', '', TEXT.policyHelp));
  const list = node('dl');
  for (const [id, def] of Object.entries(POLICIES)) {
    list.append(node('dt', '', def.name), node('dd', '', TEXT.policyNotes[id]));
  }
  content.appendChild(list);
  help.append(node('summary', '', TEXT.help), content);
  return help;
}

function stepperButton(text, label, onClick) {
  const button = node('button', '', text);
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', onClick);
  return button;
}

function createResource(body, id, def, onClick) {
  const row = node('div', 'crew-row');
  row.dataset.dispatchTarget = id;
  row.tabIndex = -1;
  const stepper = node('div', 'dispatch-stepper');
  const stationed = node('span', 'n');
  stationed.title = TEXT.stationed.replace('{name}', def.name);
  const minus = stepperButton('−', id === 'crane' ? TEXT.returnCrane : TEXT.less.replace('{name}', def.name), () => onClick(-1));
  const plus = stepperButton('＋', id === 'crane' ? TEXT.rentCrane : TEXT.more.replace('{name}', def.name), () => onClick(1));
  plus.className = 'dispatch-add';
  const unit = id === 'crane' ? '台' : '队';
  plus.title = `增加 1 ${unit} · 进场费 ${def.hireCost} 万 · ${def.arriveDays} 天后到场 · 基准日费 ${def.dailyCost} 万`;
  minus.title = `减少 1 ${unit} · 退场费 ${def.dismissCost} 万 · 每天少支出约 ${def.dailyCost} 万`;
  stepper.append(minus, stationed, plus);
  const pending = node('span', 'dispatch-incoming');
  pending.hidden = true;
  row.append(node('span', 'label', def.name), stepper, pending);
  body.appendChild(row);
  return { row, stationed, pending, minus, plus };
}

function createPolicy(body, id, def, onChange) {
  const row = node('label', 'policy-row');
  row.dataset.dispatchTarget = id;
  const select = node('select');
  select.title = TEXT.policyNotes[id];
  for (const opt of Object.values(def.options)) {
    const option = node('option', '', opt.name);
    option.value = opt.value;
    select.appendChild(option);
  }
  select.addEventListener('change', () => onChange(select.value));
  row.append(node('span', 'label', def.name), select);
  body.appendChild(row);
  return { row, select };
}

export function createMetricsPanel(root, state, onCrew, onPolicy, pauseForPlan, endDay = Infinity, onReassign) {
  const panel = node('aside');
  panel.id = 'hud-right';
  panel.setAttribute('aria-labelledby', 'dispatch-title');
  const title = node('h2', '', TEXT.title);
  title.id = 'dispatch-title';
  const header = node('header', 'dispatch-header');
  header.append(title, buildHelp());
  panel.appendChild(header);
  root.appendChild(panel);
  const preview = node('button','outlook-open','李工  /  未来 14 天推演　↗');
  const arrange = node('button','outlook-open','重排预览');
  const actions = node('div','dispatch-actions');
  actions.append(preview,arrange);
  panel.append(actions);
  arrange.onclick = () => {
    const draft = structuredClone(state);
    directWork(draft);
    const describe = pkg => Object.entries(TRADES).map(([id,def]) => {
      const n = id === 'crane' ? pkg.craneLock : pkg.locks[id];
      return n ? def.name + ' ×' + n : '';
    }).filter(Boolean).join(' · ') || '自由调配';
    const dialog = node('dialog','outlook');
    dialog.setAttribute('aria-label','重排预览');
    const cancel = node('button','outlook-close','返回现场');
    cancel.onclick = () => dialog.close();
    dialog.append(cancel,node('small','','第 '+state.day+' 天　 /　单次调度'),node('h2','','按工程优先级重排'),
      node('p','outlook-tip','同等优先级先做接近完工的工序。确认后替换下列指派，不增派人手，不改变托管设置。'));
    let changes = 0;
    for (const [id,pkg] of Object.entries(draft.packages)) {
      const before = describe(state.packages[id]), after = describe(pkg);
      if (before === after) continue;
      changes++;
      const row = node('div','dispatch-change');
      row.append(node('strong','',PACKAGES[id].name),node('small','',before+' → '+after));
      dialog.append(row);
    }
    if (changes) {
      const apply = node('button','','确认调整 '+changes+' 项');
      apply.onclick = () => { directWork(state); onReassign?.(); dialog.close(); };
      dialog.append(apply);
    } else dialog.append(node('p','','当前没有需要调整的指派。'));
    const resume = pauseForPlan();
    dialog.onkeydown = e => e.stopPropagation();
    dialog.onclose = () => { dialog.remove(); resume(); };
    document.body.append(dialog);
    dialog.showModal();
  };
  preview.onclick=()=>{
    const resume=pauseForPlan();
    const dialog=node('dialog','outlook');
    dialog.setAttribute('aria-label','李工调度推演');
    const close=node('button','outlook-close','返回现场');
    close.onclick=()=>dialog.close();
    dialog.append(close,node('small','','李工　 /　离线推演　 ·　第 '+state.day+' 天'),node('h2','','下一支队伍派给谁？'));
    document.body.append(dialog);
    dialog.addEventListener('keydown',e=>e.stopPropagation());
    dialog.onclose=()=>{dialog.remove();resume();};
    dialog.showModal();
    try {
      const {rows,best}=outlook(state,endDay-state.day);
      const balances=rows.flatMap(r=>r.history.map(p=>p.cash));
      const min=Math.min(...balances), span=Math.max(1,Math.max(...balances)-min);
      const ticks=Math.max(1,...rows.map(r=>r.history.length-1));
      const base=rows[0];
      const advice=best ? best.name+'，预计比现状多完成 '+(best.progress-base.progress).toFixed(2)+' 个百分点，期间最低现金 '+best.low+' 万。'
        : base.low<0?'现金可能不足。先检查支出，再决定是否增派。':'可行方案中，暂未找到能在现金非负时加快进度的增派方案。';
      dialog.append(node('p','outlook-tip',advice));
      dialog.append(node('small','plot-label','每日现金走势（万元） · 各方案同一刻度 · 左为执行后，右为推演末日'));
      for(const r of rows){
        const line=node('div','outlook-row'+(r===best?' suggested':''));
        const title=node('strong','',r.name);
        title.append(node('small','',r.failed?'项目中止':r.days+' 天 · 期末进度 '+r.progress.toFixed(2)+'%'));
        const balance=node('span','',r.cash.toLocaleString()+' 万');
        balance.append(node('small',r.low<0?'red':'','最低 '+r.low.toLocaleString()+' 万'));
        const chart=document.createElementNS('http://www.w3.org/2000/svg','svg');
        chart.setAttribute('viewBox','0 0 120 42');
        chart.setAttribute('role','img');
        chart.setAttribute('aria-label',r.name+'逐日现金（万元）'+r.history.map(p=>p.cash).join('、'));
        const path=document.createElementNS(chart.namespaceURI,'polyline');
        path.setAttribute('points',r.history.map((p,i)=>(2+i*116/ticks)+','+(39-(p.cash-min)*36/span)).join(' '));
        chart.append(path);
        chart.classList.toggle('risk',r.low<0);
        if(r.action && r.days===base.days && !r.failed){
          const delta=r.progress-base.progress;
          title.append(node('small','', '较现状 '+(delta>0?'+':'')+delta.toFixed(2)+' 个百分点'));
        }
        line.append(title,chart,balance);
        if(r.action){
          const choose=node('button','',r===best?'采纳建议':'执行增派');
          choose.onclick=()=>{
            if(dialog.open){onCrew(r.action.trade,1);dialog.close();}
          };
          line.append(choose);
        }else line.append(node('small','','对照组'));
        dialog.append(line);
      }
      dialog.append(node('small','','现金为期末余额。按本局天气与托管设置逐日试算，遇事用推荐项或首个可选项。结果供参考，点击只执行本次增派。'));
    } catch(e) {dialog.append(node('p','','本次推演未完成，现场未改动。'));console.error(e);}
  };

  const indicators = card(panel, TEXT.indicators, '', 'dispatch-indicators');
  const metrics = Object.entries(TEXT.metricLabels).map(([id, label]) => {
    const item = node('div', 'dispatch-meter');
    const value = node('span', 'value');
    const bar = node('meter');
    bar.min = 0;
    bar.max = 100;
    bar.setAttribute('aria-label', label);
    item.append(node('span', 'label', label), value, bar);
    indicators.appendChild(item);
    return { id, value, bar, last: null, flash: null };
  });

  const crewBody = card(panel, TEXT.resources, TEXT.resourceLegend, 'dispatch-resources');
  const policyBody = card(panel, TEXT.policies, TEXT.policyLegend, 'dispatch-policies');
  const policiesCard=policyBody.parentElement;
  const disclosure=node('details','policy-fold');
  const summary=node('summary','',TEXT.policies);
  policiesCard.firstElementChild.replaceWith(disclosure);
  disclosure.append(summary,policyBody,policiesCard.querySelector('.dispatch-legend'));
  const crews = new Map(Object.entries(TRADES).map(([id, def]) => [id, createResource(crewBody, id, def, (delta) => {
    onCrew(id, delta);
    update();
  })]));
  const budget = node('div', 'dispatch-budget');
  budget.title = '在场队伍与塔吊的标准日费合计，不含政策调整、春节折扣或进退场费用';
  const line=node('span','daily-cost');
  const ledger=node('div','cost-breakdown');
  const bands=new Map();
  for(const id of crews.keys()){
    const band=node('span','cost-share');
    bands.set(id,band);
    ledger.append(band);
  }
  budget.append(line,ledger);
  crewBody.after(budget);
  const supply = node('div', 'dispatch-supply');
  const quantities = node('span');
  supply.append(node('span', '', TEXT.concreteAuto), quantities);
  crewBody.parentElement.appendChild(supply);
  const policies = new Map(Object.entries(POLICIES).map(([id, def]) => [id, createPolicy(policyBody, id, def, (value) => {
    onPolicy(id, value);
    update();
  })]));

  function update() {
    const horizon=Math.max(0,Math.min(14,endDay-state.day));
    const caption='李工  /  未来 '+horizon+' 天推演　↗';
    if(preview.textContent!==caption) preview.textContent=caption;
    preview.disabled=!horizon;
    const { stock, inTransit } = concreteStatus(state);
    const summary = TEXT.concreteStock.replace('{n}', Math.ceil(stock))
      + (inTransit ? ' · ' + TEXT.concreteTransit.replace('{n}', inTransit) : '');
    if (quantities.textContent !== summary) quantities.textContent = summary;
    for (const metric of metrics) {
      const score = Math.round(state.metrics[metric.id]);
      if (score === metric.last) continue;
      metric.value.textContent = score;
      metric.bar.value = score;
      if (metric.last !== null && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        metric.flash?.cancel();
        const flashColor = score > metric.last ? 'var(--dispatch-up)' : 'var(--dispatch-down)';
        metric.flash = metric.value.animate([{ color: flashColor }, { color: 'var(--gold)' }], { duration: 450 });
      }
      metric.last = score;
    }
    let daily = 0, expected = 0;
    for (const [id, { stationed, pending, minus, plus }] of crews) {
      const { n, incoming } = id === 'crane' ? state.cranes : state.crews[id];
      let count = 0;
      let firstDay = Infinity;
      for (const batch of incoming) {
        count += batch.n;
        firstDay = Math.min(firstDay, batch.arrive);
      }
      daily += n * TRADES[id].dailyCost;
      expected += count * TRADES[id].dailyCost;
      const wait = count ? TEXT.incoming.replace('{n}', count).replace('{day}', firstDay) : '';
      if (stationed.textContent !== String(n)) stationed.textContent = n;
      if (pending.textContent !== wait) pending.textContent = wait;
      if (pending.hidden !== !count) pending.hidden = !count;
      if (minus.disabled !== (n === 0)) minus.disabled = n === 0;
      const full = n + count >= TRADES[id].max;
      if (plus.disabled !== full) plus.disabled = full;
    }
    const forecast = `基准日费 ${daily.toFixed(1)} 万` + (expected ? ` · 到齐 ${(daily + expected).toFixed(1)} 万` : '');
    if (line.textContent !== forecast) line.textContent = forecast;
    for(const [id,band] of bands){
      const resource=id==='crane'?state.cranes:state.crews[id];
      const cost=resource.n*TRADES[id].dailyCost;
      const share=daily?100*cost/daily:0;
      const width=share.toFixed(3)+'%';
      if(band.style.getPropertyValue('--share')!==width)band.style.setProperty('--share',width);
      const hint=TRADES[id].name+' · 每天 '+cost.toFixed(1)+' 万';
      if(band.title!==hint)band.title=hint;
    }
    for (const [id, { select }] of policies) {
      if (select.value !== state.policies[id]) select.value = state.policies[id];
    }
  }

  update();
  let guidedTrade = null;
  return {
    update,
    setGuide(trade) {
      if (trade === guidedTrade) return;
      crews.get(guidedTrade)?.row.classList.remove('dispatch-guided');
      crews.get(trade)?.row.classList.add('dispatch-guided');
      guidedTrade = trade;
    },
    target(id) {
      if(policies.has(id)) disclosure.open=true;
      const group = crews.get(id) || policies.get(id);
      return group && { row: group.row, focus: group.select || group.row, add: group.plus };
    },
  };
}
