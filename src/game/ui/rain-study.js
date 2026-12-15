import * as T from 'three';
import {kit} from '../machine-yard.js';

// A six-hour rehearsal on the actual excavation. The water depth is derived
// from the brief's 2,000 m² reference area. It does not mutate the sim.
export function rainStudy(pit) {
  const group = new T.Group();
  group.name='rain-study';
  pit.grp.add(group);
  const floor = new T.Mesh(new T.PlaneGeometry(pit.pw-.2,pit.pd-.2).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({color:0x407c91,roughness:.25,transparent:true,opacity:.65,depthWrite:false}));
  group.add(floor);
  const ripple = new T.InstancedMesh(new T.RingGeometry(.91,1,20).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0xbbecf2,transparent:true,opacity:.4,depthWrite:false}),112);
  ripple.frustumCulled=false;
  group.add(ripple);
  const pump = new T.Group(), rig=kit(pump);
  for(const sign of [-1,1]){
    rig.box(0x253a45,0,.13,sign*.55,1.62,.19,.16);
    rig.box(0xf8bc41,0,1.19,sign*.57,1.62,.085,.085);
    for(const x of [-.75,.75]) rig.box(0xf8bc41,x,.7,sign*.57,.085,1.1,.085);
  }
  rig.box(0xd87529,-.18,.62,0,1.02,.81,.92);
  rig.box(0x263f4a,-.18,.72,.464,.82,.53,.08);
  for(let i=-2;i<=2;i++)rig.box(0x869598,-.18+i*.15,.72,.53,.055,.46,.08);
  rig.round(0x33526a,.54,.58,0,.30,.30,.87);
  rig.round(0xfdcc61,.54,1.01,0,.34,.34,.11);
  rig.build();
  const pumps = new T.InstancedMesh(pump.children[0].geometry,pump.children[0].material,8);
  pumps.frustumCulled=false;
  const hoses = new T.InstancedMesh(new T.CylinderGeometry(.115,.115,1,10),new T.MeshStandardMaterial({color:0x263f46}),8);
  hoses.frustumCulled=false;
  const bends = new T.InstancedMesh(new T.TubeGeometry(new T.CatmullRomCurve3([
    new T.Vector3(0,0,0),new T.Vector3(0,.45,-.36),new T.Vector3(0,.48,-2.7),
    new T.Vector3(0,-.15,-3.35),new T.Vector3(0,-1.51,-3.66),new T.Vector3(0,-1.55,-5.3)
  ]),24,.115,8,false),hoses.material,8);
  bends.frustumCulled=false;
  group.add(pumps,hoses,bends);
  const m = new T.Matrix4();
  return (n,t)=>{
    group.visible = n > 0;
    if (!group.visible) return;
    const depth = pit.pitWalls.scale.y;
    const base = -depth + (pit.found.visible ? pit.found.scale.y+.12 : .03);
    const h = Math.max(0,100-30*n)*6/2000;
    floor.visible=ripple.visible=h>0;
    floor.position.y=base+h;
    ripple.position.y=base+h+.012;
    if(h>0){
      for(let i=0;i<ripple.count;i++){
        const r=.045+.36*((t*1.9+i*.618)%1);
        m.makeScale(r,1,r).setPosition((pit.pw-1)*.48*Math.sin(i*74.71),0,(pit.pd-1)*.48*Math.cos(i*28.7));
        ripple.setMatrixAt(i,m);
      }
      ripple.instanceMatrix.needsUpdate=true;
    }
    pumps.count=hoses.count=bends.count=n;
    const length=Math.max(.25,1.7-base-1);
    for(let i=0;i<n;i++){
      const x=(i-3.5)*Math.min(2.5,(pit.pw-3)/8), z=2-pit.pd/2;
      pumps.setMatrixAt(i,m.makeTranslation(x,base,z));
      bends.setMatrixAt(i,m.makeTranslation(x+.54,1.7,z));
      hoses.setMatrixAt(i,m.makeScale(1,length,1).setPosition(x+.54,base+1+length/2,z));
    }
    pumps.instanceMatrix.needsUpdate=bends.instanceMatrix.needsUpdate=hoses.instanceMatrix.needsUpdate=true;
  };
}
