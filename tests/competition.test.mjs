import { DEMO_CHAPTERS } from '../src/game/data/text.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { radio } from '../src/game/ai/radio.js';
import { createState } from '../src/game/state.js';
import { deserializeState, serializeState } from '../src/game/save.js';
import { createBrief } from '../src/game/brief.js';
import { createEchoTrialState } from '../src/game/echo-trial.js';
import { taskFor } from '../src/game/term-tasks.js';
import { applyTask } from '../src/game/events.js';
import { judgeScore, judgeNotes } from '../src/game/judge-chapter.js';
import { PACKAGES } from '../src/game/data/packages.js';

for (const phrase of [
  '先别招两个土方队',
  '现在需要招两个土方队吗？',
  '招两个土方队要多少钱？',
  '先不要租塔吊',
  '今晚要不要加班',
  '不要买混凝土',
  '别订一批混凝土',
  '台风到底来不来？',
  '李工，混凝土还剩多少？',
  '招两个土方队，算了',
  '不招结构队',
  '不要发工资',
]) {
  test('不变更调度 · ' + phrase, async () => {
    const s = createState();
    const before = serializeState(s);
    const result = await radio(s, phrase);
    assert.equal(serializeState(s), before);
    if (phrase.includes('多少钱')) assert.match(result.text, /20 万元.*4.8 万元/);
  });
}
test('明确指令与否定分句同时出现', async () => {
  const s = createState();
  await radio(s, '先招两个土方队，塔吊先别租');
  assert.equal(s.crews.earth.incoming[0].n, 2);
  assert.equal(s.cranes.incoming.length, 0);
  await radio(s, '结构队加到八个，租四台塔吊');
  assert.equal(s.crews.structure.incoming[0].n, 8);
  assert.equal(s.cranes.incoming[0].n, 4);
  await radio(s, '今晚加班');
  assert.equal(s.policies.shift, 'overtime');
  await radio(s, '我不想加班');
  assert.equal(s.policies.shift, 'normal');
});
test('九个章节存档与选择菜单匹配且可读取', () => {
  const files = readdirSync('assets/game/demo-saves').filter((f) => f.endsWith('.json'));
  assert.deepEqual(files.sort(), DEMO_CHAPTERS.map(({ id }) => id + '.json').sort());
  assert.equal(files.length, 9);
  for (const f of files) assert.ok(deserializeState(readFileSync('assets/game/demo-saves/' + f, 'utf8')).day);
});
test('惊蛰巡查单不接受漏项，标对后记录实际地点', () => {
  const s = createEchoTrialState(),
    id = s.events.active;
  assert.equal(applyTask(s, id, {}).ok, false);
  const r = applyTask(s, id, taskFor('jingzhe').solution);
  assert.equal(r.quiz.correct, true);
  assert.match(s.termTasks.jingzhe.label, /警戒区/);
  assert.doesNotMatch(s.termTasks.jingzhe.label, /接线|漏电保护器/);
});
test('空转无分，场平有分，节气影响星级', () => {
  const s = createState();
  assert.equal(judgeScore(s).total, 0);
  s.packages.P01.doneDay = 30;
  assert.ok(judgeScore(s).total > 0);
  for (const [id, pkg] of Object.entries(s.packages)) {
    const def = PACKAGES[id];
    if (!def.phases.includes('FD')) continue;
    pkg.phaseIdx = def.phases.indexOf('FD');
    pkg.prog = 0.32 * def.wu.FD;
  }
  const bad = judgeScore(s);
  assert.equal(bad.stars, 2);
  assert.doesNotMatch(judgeNotes(bad).work, /过半/);
  s.terms = { correct: 6 };
  const good = judgeScore(s);
  assert.equal(good.stars, 3);
  assert.equal(good.total - bad.total, 200);
});
for (const [crew, pumps, storm, leave] of [
  [4, 4, 'A', 'A'],
  [4, 7, 'B', 'B'],
  [2, 1, 'C', 'C'],
]) {
  test('试玩至验收 · ' + [crew, pumps, storm, leave].join('/'), () => {
    const game = createBrief();
    const sequence = [];
    for (let i = 0; i < 1210 && game.stop !== 'finish'; i++) {
      if (game.stop) {
        sequence.push(game.stop);
        if (game.stop === 'storm') game.resume();
        else assert.ok(game.choose({ start: crew, J_mangzhong: pumps, E04: storm, E16: leave }[game.stop]));
      }
      game.advance();
    }
    assert.deepEqual(sequence, ['start', 'J_mangzhong', 'E04', 'storm', 'E16']);
    assert.equal(game.history.storm.loss === 0, storm === 'A');
    assert.equal(game.history.J_mangzhong.correct, pumps === 4);
    assert.equal(game.state.milestones.M4.done, true);
    assert.equal(Object.values(game.state.packages).filter((p) => p.doneDay).length, 16);
    assert.equal(game.history.E16.key, leave);
    assert.match(game.history.letter.text, leave === 'C' ? /外省/ : /软件技术/);
  });
}

import { forecastStorm, briefOutcome } from '../src/game/brief.js';

test('李工同场推演独立抽样，可重复且不改变正式时间线', () => {
  const g = createBrief();
  for (const choice of [4, 4]) {
    assert.ok(g.choose(choice));
    while (!g.stop) g.advance();
  }
  const before = structuredClone(g.state);
  const plans = forecastStorm(g.state);
  assert.deepEqual(plans, forecastStorm(g.state));
  assert.deepEqual(g.state, before);
  assert.equal(g.stop, 'E04');
  const find = key => plans.find(p => p.key === key);
  assert.equal(find('A').cost, 120);
  assert.equal(find('A').average, 0);
  assert.equal(find('B').cost, 40);
  assert.ok(find('C').average > find('B').average);
  assert.ok(find('C').injuries > 0 && find('C').injuries < find('C').samples);
  g.choose('C');
  while (!g.stop) g.advance();
  assert.equal(g.history.storm.loss, 501);
});

test('短章优先反映安全与交付，不能用提前竣工掩盖重伤或透支', () => {
  const s = createState();
  for (const m of [s.milestones.M3,s.milestones.M4]) Object.assign(m,{done:true,onTime:true});
  const review = () => briefOutcome(s, {E16:{key:'A'}});
  assert.equal(review().kind,'care');
  s.cash = -120;
  assert.equal(review().kind,'deficit');
  s.milestones.M3.onTime = false;
  assert.equal(review().kind,'late');
  assert.equal(review().opening,false);
  s.milestones.M3.onTime = true;
  s.accidents.severe++;
  assert.equal(review().kind,'safety');
  assert.equal(review().opening,false);
});

import { advisor } from '../src/game/ai/advisor.js';
test('李工优先安排未交付宿舍，保留手动暂停和已优先的工地', async () => {
  const s = createState();
  s.day = 810;
  s.packages.P06.priority = 'paused';
  s.packages.P09.priority = 'high';
  const result = await advisor(s);
  const priority = result.suggestions.find(item => item.actions[0]?.op === 'set_priority');
  assert.deepEqual(priority.actions.map(a=>a.pkg),['P07','P14']);
});

import { firstScoop, advanceScoop } from '../src/game/first-scoop.js';
import { fieldCrew } from '../src/game/field-crew.js';
import { Group, Vector3 } from 'three';

test('第一铲土在不同帧率都收斗、抬臂、对准并成功装一斗', () => {
  for (const dt of [1/120,1/60,1/24,.15]){
    const run = firstScoop();
    const initial = structuredClone(run);
    advanceScoop(run,0);
    assert.deepEqual(run,initial);
    for(let t=0;t<12 && run.stage<3;t+=dt) advanceScoop(run,dt);
    assert.equal(run.stage,3);
    assert.equal(run.session.spilled,0);
    assert.ok(run.session.truck>0 && run.session.truck<.5);
    assert.equal(run.session.trucks,0);
  }
});

test('施工人员只在已浇楼板工作，停工与远景隐藏', () => {
  const scene=new Group(), draw=fieldCrew(scene), camera={position:new Vector3()};
  const slab={visible:false,position:new Vector3(0,5,0)};
  const buildings=[{id:'sample',seed:.3,_parts:[{grp:new Group(),part:{w:18,d:13},net:{visible:true},slabs:[slab]}]}];
  const work={welding:()=>true,digging:()=>false};
  const crew=scene.children[0];
  draw(buildings,work,camera,1);
  assert.equal(crew.visible,false);
  slab.visible=true;
  draw(buildings,work,camera,2);
  assert.equal(crew.visible,true);
  assert.ok(crew.count>0);
  draw(buildings,{...work,stopped:true},camera,3);
  assert.equal(crew.visible,false);
  camera.position.x=500;
  draw(buildings,work,camera,4);
  assert.equal(crew.visible,false);
});

import {outlook} from '../src/game/ai/outlook.js';
import {stride} from '../src/game/gait.js';

test('李工推演各分支独立，不改变本局进度、命令、事件或随机数',()=>{
  const state=createState(20230301);
  const snapshot=structuredClone(state);
  const plan=outlook(state);
  assert.deepEqual(plan,outlook(state));
  assert.deepEqual(snapshot,state);
  assert.equal(plan.rows.length,5);
  assert.equal(plan.best.action.trade,'earth');
  assert.ok(plan.rows.every(row=>row.days===14 && row.low<=row.cash));
  state.cash=-10000;
  assert.equal(outlook(state).best,null);
});

test('人物行走双腿长度保持不变，支撑脚贴地',()=>{
  for(const direction of [-1,1]) for(let i=0;i<120;i++){
    const phase=i*Math.PI/60;
    const legs=[-1,1].map(side=>stride(phase,side,.905+.032*Math.abs(Math.sin(phase)),direction));
    assert.equal(Math.min(...legs.map(l=>l.ankle)),.115);
    for(const l of legs)assert.ok(Math.abs(Math.hypot(l.kneeY-l.ankle,l.kneeZ-l.z)-.42)<.0001);
  }
});

import {idleNotices,idleStillCurrent} from '../src/game/dispatch-reminders.js';
import {execute as issue} from '../src/game/commands.js';
test('退租后失效的塔吊提醒不能继续播报或执行',()=>{
  const s=createState();
  s.cranes.n=4;
  let notice;
  for(let day=1;day<=3;day++){
    s.day=day;
    notice=idleNotices(s).find(n=>n.trade==='crane');
  }
  assert.ok(notice && idleStillCurrent(s,notice));
  assert.ok(issue(s,{op:'return_crane',n:1}).ok);
  assert.equal(idleStillCurrent(s,notice),false);
  assert.ok(issue(s,{op:'return_crane',n:3}).ok);
  assert.equal(s.cranes.n,0);
  assert.equal(idleStillCurrent(s,notice),false);
  assert.equal(idleNotices(s).some(n=>n.trade==='crane'),false);
});

test('推演曲线按日记录，挑战最后三天不越过比赛截止日',()=>{
  const s=createState(20230301);
  s.day=207;
  for(const r of outlook(s,3).rows){
    assert.deepEqual(r.history.map(p=>p.day),[207,208,209,210]);
    assert.equal(r.history.at(-1).cash,r.cash);
    assert.ok(r.history.every(p=>p.cash>=r.low));
  }
  assert.equal(s.day,207);
});

test('近景多人同时工作时实例容量充足，撤场不残留人影',()=>{
  const scene=new Group(), draw=fieldCrew(scene);
  const work={welding:()=>true,digging:()=>false};
  const fronts=Array.from({length:20},(_,id)=>({id,seed:id/20,_parts:[{grp:new Group(),part:{w:20,d:15},net:{visible:true},slabs:[{visible:true,position:new Vector3(0,3,0)}]}]}));
  draw(fronts,work,{position:new Vector3()},1);
  const [crew,shadows]=scene.children;
  assert.equal(shadows.count,48);
  assert.ok(crew.count<=crew.instanceMatrix.count);
  assert.ok(crew.instanceMatrix.array.every(Number.isFinite));
  for(const part of scene.children){
    assert.ok(part.count<=part.instanceMatrix.count);
    assert.ok(part.instanceMatrix.array.every(Number.isFinite));
  }
  assert.ok(scene.children.slice(2).some(m=>m.visible));
  draw(fronts,work,{position:new Vector3(160,0,0)},1.5);
  assert.ok(crew.visible);
  assert.ok(scene.children.slice(2).every(m=>!m.visible));
  draw(fronts,work,{position:new Vector3()},1.8);
  draw(fronts,{...work,stopped:true},null,2);
  assert.ok(scene.children.every(m=>!m.visible));
});

import {createArrival} from '../src/game/ui/arrival.js';

test('开学镜头中学生在行走周期内不超出实例容量，退出时整组隐藏',()=>{
  const root=new Group();
  const update=createArrival(root);
  for(const t of [0,.25,2.4,5.1,7.5]){
    update(true,t);
    for(const part of root.children){
      assert.ok(part.visible && part.count>0 && part.count<=part.instanceMatrix.count);
      assert.ok(part.instanceMatrix.array.every(Number.isFinite));
    }
  }
  update(false,0);
  assert.ok(root.children.every(part=>!part.visible));
});
