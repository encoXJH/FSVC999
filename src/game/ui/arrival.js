import {lastCall} from './last-call.js';
import { stride } from '../gait.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SphereGeometry, CircleGeometry, MeshBasicMaterial, InstancedMesh, MeshStandardMaterial, Object3D, Color } from 'three';
import { SITE, ux, uz } from '../../layout.js';

export const gate = { x: ux(SITE.schoolGate.x), z: uz(SITE.schoolGate.y) };

// Shared batches for clothes, rounded parts and shadows. Each pair walks together through the open centre.
export function createArrival(scene) {
  const mesh = new InstancedMesh(new RoundedBoxGeometry(1,1,1,1,.17), new MeshStandardMaterial({roughness: .84}), 24 * 36);
  mesh.position.set(gate.x, .08, gate.z);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.visible = false;
  const shade = new InstancedMesh(new CircleGeometry(1, 16),
    new MeshBasicMaterial({color:0x18222a, transparent:true, opacity:.31, depthWrite:false}),24);
  shade.position.copy(mesh.position);
  shade.frustumCulled = false;
  shade.visible = false;
  const soft=new InstancedMesh(new SphereGeometry(.5,12,9),mesh.material,24*28);
  soft.position.copy(mesh.position);
  soft.frustumCulled=false;
  soft.castShadow=true;
  soft.visible=false;
  scene.add(mesh, shade,soft);
  const part = new Object3D(), tint = new Color();
  const bags = [0x994634,0x276580,0xc99340,0x315249,0x594461];
  const shirts = [0xfff5de,0xc6e2ed,0xeeeade,0x6b98ba];
  let x, z, scale;
  function oval(...args){place(soft,...args);}
  function box(...args){place(mesh,...args);}
  function place(target,dx, y, dz, w, h, d, color, angle = 0) {
    part.position.set(x + dx*scale, y*scale, z + dz*scale);
    part.rotation.x = angle;
    part.scale.set(w*scale,h*scale,d*scale);
    part.updateMatrix();
    target.setMatrixAt(target.count,part.matrix);
    target.setColorAt(target.count++,tint.setHex(color));
  }
  const draw = (visible, t) => {
    soft.visible = shade.visible = mesh.visible = visible;
    if (!visible) return;
    soft.count=mesh.count=0;
    for (let i=0; i<24; i++) {
      const pair = i >> 1, lane = pair % 4;
      scale = .94 + (i*7 % 11)*.012;
      const speed=1.21+lane*.045+.09*Math.sin(pair*2.4);
      const phase=t*speed*Math.PI/(.56*scale)+i*2.17;
      const bob = .032 * Math.abs(Math.sin(phase));
      x = -10 + lane * 5.6 + (i % 2) * 1.05 + Math.sin(pair * 1.5) * .85 + .15*Math.sin(t*.63+pair);
      z = -4 + Math.floor(pair/4)*5.3 + (lane*3 % 5) + (i%2)*.42 + .72*Math.cos(pair*1.7) - t*speed;
      part.rotation.x = -Math.PI / 2;
      part.position.set(x-.08, .01, z+.06);
      part.scale.set(.36*scale,.52*scale,1);
      part.updateMatrix();
      shade.setMatrixAt(i,part.matrix);
      const shirt = shirts[i%4], bag = bags[i%5], hair = i%3 ? 0x25232b : 0x473327;
      const skin=[0xc98e67,0xe0aa83,0xd09b79,0xe7b791][(i*7)%4];
      const sleeve=i%4===0?0x415677:shirt;
      box(0,1.082+bob,0,.41,.56,.249,shirt);
      oval(0,.855+bob,0,.431,.171,.276,shirt);
      oval(0,1.326+bob,0,.506,.175,.272,sleeve);
      oval(0,1.412+bob,0,.156,.179,.15,skin);
      box(0,1.32+bob,.144,.17,.065,.059,bag);
      box(0,1.195+bob,.278,.31,.02,.023,0x28343f);
      box(.115,1.165+bob,.3,.018,.063,.019,0xc0c8bf);
      oval(0,1.542+bob,0,.229,.288,.235,skin);
      oval(0,1.616+bob,.021,.259,.229,.27,hair);
      oval(0,1.54+bob,.079,.245,.21,.157,hair);
      if(i%4===0){
        oval(0,1.518+bob,.17,.091,.083,.089,bag);
        oval(.027*Math.sin(phase),1.392+bob,.217,.111,.274,.106,hair,-.25+.16*Math.sin(phase));
      } else if(i%4===1) {
        oval(0,1.477+bob,.092,.273,.258,.174,hair);
      } else if(i%4===2) {
        oval(.064,1.655+bob,-.03,.162,.139,.22,hair);
      }
      box(0,1.058+bob,.19,.36,.416,.17,bag);
      oval(0,1.234+bob,.19,.36,.192,.173,bag);
      box(0,.98+bob,.29,.29,.15,.06,bag);
      box(0,1.12+bob,.28,.13,.034,.015,0xf3e5c5);
      for (const side of [-1,1]) {
        const hip=.905+bob;
        const leg=stride(phase,side,hip,-1);
        const a = -leg.arm;
        box(.11*side,(hip+leg.kneeY)/2,leg.kneeZ/2,.18,.455,.205,0x26374b,leg.thigh);
        box(.11*side,(leg.kneeY+leg.ankle)/2,(leg.kneeZ+leg.z)/2,.155,.445,.18,0x26374b,leg.shin);
        oval(.11*side,leg.ankle-.032,leg.z-.055,.185,.141,.326,0xf0e8d6);
        box(.11*side,leg.ankle-.025,leg.z+.074,.121,.047,.029,bag);
        box(.153*side,1.29+bob,0,.058,.231,.303,bag);
        oval(.115*side,1.535+bob,.002,.035,.061,.054,skin);
        box(.11*side,leg.ankle-.095,leg.z-.055,.194,.038,.316,0x344450);
        const elbowY=1.318+bob-.31*Math.cos(a), elbowZ=.31*Math.sin(a);
        const bend=a-.23;
        oval(.222*side,1.308+bob,0,.157,.168,.195,sleeve);
        box(.237*side,(1.318+bob+elbowY)/2,elbowZ/2,.127,.324,.157,sleeve,-a);
        oval(.237*side,elbowY-.132*Math.cos(bend),elbowZ+.132*Math.sin(bend),.112,.341,.126,skin,-bend);
        oval(.237*side,elbowY-.302*Math.cos(bend),elbowZ+.302*Math.sin(bend),.096,.153,.116,skin,-bend);
      }
    }
    shade.instanceMatrix.needsUpdate = true;
    soft.instanceMatrix.needsUpdate=soft.instanceColor.needsUpdate=true;
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  };
  draw.dispose=()=>{
    scene.remove(mesh,shade,soft);
    for(const m of [mesh,shade,soft]){ m.geometry.dispose(); m.dispose(); }
    mesh.material.dispose();
    shade.material.dispose();
  };
  return draw;
}

// 开工与开学共用校门轴线。镜头在切换时静止，之后跟随第一排学生。
export function schoolReel(core,audio,day,layer,reduced) {
  const students=createArrival(core.scene);
  const eyebrow=layer.querySelector('div'), title=layer.querySelector('strong');
  let last=-1, shadow=-1;
  function draw(t) {
    const stage=t<2.5?0:t<6?1:2;
    const open=stage>0;
    if(stage!==last){
      eyebrow.textContent=['第 1 天　 /　开工','第 '+day+' 天交付　 /　新学期','福州软件职业技术学院'][stage];
      title.textContent=['那天，这里还没有门。','今天，他们从这里走进来。','你用了 '+day+' 天，建成了他们青春开始的地方。'][stage];
      if(open && last<1) audio.schoolBell();
      if(!reduced) title.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:650});
      last=stage;
      shadow=-1;
    }
    const elapsed=Math.max(0,t-2.5);
    const u=reduced?0:Math.min(1,elapsed/7.5);
    const move=u*u*(3-2*u);
    const lift=move*move;
    students(open,reduced?3:elapsed);
    const cam=core.camera;
    cam.up.set(0,1,0);
    cam.position.set(gate.x-5+move*3,1.64+lift*16,gate.z+16-move*4+lift*9);
    cam.lookAt(gate.x-3+move*3,2.2+lift*6,gate.z-7-lift*38);
    cam.fov=innerWidth<700?62:48;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    core.rain.visible=false;
    const site=open?666:0;
    const env={day:site,siteDay:site,tod:open?8.4:7.2,cloud:open ? .16 : .6,rain:0,wet:0,fog:.0006,t};
    env._derived=core.applyEnvironment(env);
    core.updateScene(b=>open?666:b.sched.ex0-1,t,{night:env._derived.night,siteDay:site});
    const updateShadow=shadow<0 || (open && !reduced && t-shadow>.24);
    if(updateShadow) shadow=t;
    const fade=reduced?0:Math.max(0,1-t*2,1-Math.abs(t-2.5)*3,(t-9.5)*2);
    core.renderFrame(env,{usePostProcessing:true,updateShadow,draw:true,story:1,bar:.083,fade,pano:0,endDim:0,flash:0});
  }
  return {draw,dispose:students.dispose,stop(){students(false,0);last=shadow=-1;}};
}

export async function playSchoolReel(core,audio,day,rate=1, memory=null, replay=false) {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const actor=lastCall(core,gate);
  const layer=document.createElement('section');
  layer.className='arrival-title delivery-reel';
  layer.innerHTML='<div></div><strong></strong><button>翻开竣工回顾 →</button>';
  document.body.append(layer);
  if(replay) layer.querySelector('button').textContent='返回结算';
  const reel=schoolReel(core,audio,day,layer,reduced);
  layer.dataset.shot='silence';
  let channel=null;
  try {
    actor.draw(0,0,reduced);
    if(rate===1) channel=await audio.handover?.();
  } catch(error) {
    actor.dispose();reel.dispose();layer.remove();throw error;
  }
  return new Promise((resolve,reject)=>{
    let last=performance.now(),time=0,id,beat=-1;
    const title=layer.querySelector('strong');
    const line=layer.querySelector('div');
    function finish(error){
      cancelAnimationFrame(id);
      channel?.dispose(); actor.dispose();
      memory?.view.setVisible(false);
      reel.stop();
      reel.dispose();
      layer.remove();
      if(error) reject(error); else resolve();
    }
    layer.querySelector('button').onclick=()=>finish();
    function frame(now){
      if(!document.hidden){
        const elapsed=channel?.elapsed?.();
        // Follow the actual radio clock through dropped frames and background tabs.
        if(time<5.6 && elapsed!=null) time=Math.max(time,Math.min(5.6,elapsed));
        else time+=Math.min(.15,(now-last)/1000)*rate;
      }
      last=now;
      if(document.hidden){id=requestAnimationFrame(frame);return;}
      const cut=8.6+(memory?3.8:0);
      if(time>=cut+10) return finish();
      try {
        if(time<8.6){
          actor.draw(time,channel?.jaw()||0,reduced);
          const next=time<2.65?0:time<4.8?1:2;
          if(next===beat) return void (id=requestAnimationFrame(frame));
          beat=next;
          layer.dataset.shot=beat===2?'silence':'radio';
          layer.style.background='';
          line.textContent=beat===2?'':'工地频道　 /　交付日';
          title.textContent=['经理，最后一车设备拉走了。','工地频道，通话结束。',''][beat];
          if(!channel && beat!==1) audio.play(beat===0?'sfx_radio_static.mp3':'sfx_radio_click.mp3','sfx',.44);
        } else if(time<cut){
          actor.hide();
          const u=(time-8.6)/3.8;
          const start=beat!==3;
          if(start){
            beat=3; layer.dataset.shot='well';
            layer.style.background='';
            line.textContent='交付日　 /　黄师傅的井';
            title.textContent={protected:'那口井，还在老地方。',moved:'井栏搬到了河边。',buried:'那年填井的地方，长出了草。'}[memory.well];
            memory.view.setVisible(true);
            core.rain.visible=false;
            core.updateScene(()=>666,0,{night:0,siteDay:666});
          }
          const pt=memory.view.landmark(), cam=core.camera;
          const drift=matchMedia('(prefers-reduced-motion: reduce)').matches?0:u;
          cam.fov=48;
          cam.position.set(pt.x+4-drift*2,5.4-drift,pt.z+10);
          cam.lookAt(pt.x,1,pt.z);
          cam.updateProjectionMatrix();cam.updateMatrixWorld();
          const env={day:666,siteDay:666,tod:8.4,cloud:.18,rain:0,wet:0,fog:.0006,t:time};
          env._derived=core.applyEnvironment(env);
          core.renderFrame(env,{usePostProcessing:true,draw:true,updateShadow:start,story:1,bar:.083,
            fade:Math.max(0,1-7*u,7*u-6),pano:0,endDim:0,flash:0});
        } else {
          if(beat!==4){
            actor.hide();
            beat=4; layer.dataset.shot='gate';
            memory?.view.setVisible(false);
            layer.style.background='';
          }
          reel.draw(time-cut);
        }
      } catch(error){finish(error);return;}
      id=requestAnimationFrame(frame);
    }
    id=requestAnimationFrame(frame);
  });
}
