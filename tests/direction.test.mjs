import test from 'node:test';
import assert from 'node:assert/strict';
import { Group,PerspectiveCamera,Vector3 } from 'three';
import { createCrewRig } from '../src/game/crew-rig.js';
import { stride } from '../src/game/gait.js';
import { storyCamera } from '../src/game/story-camera.js';
import { fieldCrew } from '../src/game/field-crew.js';

test('工人每一步双脚落点符合步态解，肘腕骨长不变',()=>{
  const rig=createCrewRig();
  for(let i=0;i<100;i++){
    const phase=i*.11;
    rig.torso(2,phase,.01);
    for(const side of [-1,1]){
      const leg=stride(phase,side,.916);
      const joint=rig.solve(side,leg,.916,leg.arm,leg.arm-.38);
      const foot=new Vector3().setFromMatrixPosition(joint.ankle.matrixWorld);
      assert.ok(Math.abs(foot.y-leg.ankle)<1e-6 && Math.abs(foot.z-leg.z)<1e-6);
      assert.ok(Math.abs(joint.wrist.distanceTo(joint.bend)-.31)<1e-6);
    }
  }
});

test('八个剧情镜头均能中途退出并恢复位置、焦距和控制权',()=>{
  const cam=new PerspectiveCamera(49,1.8,1,9000);
  const controls={target:new Vector3(0,5,0),enabled:true};
  cam.position.set(44,50,74);cam.lookAt(controls.target);
  const start=cam.clone(),target=controls.target.clone();
  const story=storyCamera(cam,controls);
  for(const id of ['E01','E02','E03','E19','E20','E21','E22','E26']){
    for(const time of [.33,1.9,6]){
      assert.ok(story.begin(id,new Vector3(10,12,-5)));
      story.update(time);
      assert.ok(!controls.enabled && cam.position.distanceTo(start.position)>1);
      story.stop();
      assert.ok(cam.position.equals(start.position)&&cam.quaternion.equals(start.quaternion));
      assert.ok(controls.target.equals(target)&&controls.enabled&&cam.fov===start.fov);
    }
  }
});

test('镜头外不上传工人批次，转身后恢复，远景只画简模',()=>{
  const root=new Group(),draw=fieldCrew(root);
  const camera=new PerspectiveCamera(50,1.5,1,9000);
  const grp=new Group();
  const buildings=[{id:'a',seed:1,_parts:[{grp,part:{w:24,d:18},slabs:[{visible:true,position:new Vector3()}],net:{visible:true}}]}];
  const work={welding:()=>true,digging:()=>false};
  camera.position.z=30;
  camera.lookAt(0,0,50);
  draw(buildings,work,camera,1);
  assert.equal(root.children[0].visible,false);
  camera.lookAt(0,0,0);
  draw(buildings,work,camera,2);
  const m=root.children[0];
  assert.ok(m.visible);
  assert.equal(m.instanceMatrix.updateRanges[0].count,m.count*16);
  camera.position.z=195;
  draw(buildings,work,camera,3);
  assert.equal(m.count,18);
});
