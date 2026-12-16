import {coatSleeve} from '../coat-sleeve.js';
import {Group,Vector3,InstancedMesh,MeshStandardMaterial,CylinderGeometry,BoxGeometry,Object3D,Color} from 'three';
import {crewShapes} from '../crew-portrait.js';
import {crewMotion} from '../crew-motion.js';

const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};

// A single foreground actor. The camera crops just below the waist.
export function lastCall(core,gate){
  const actor=new Group(), shapes=crewShapes(actor,true);
  actor.position.set(gate.x-3,.08,gate.z+8);
  core.scene.add(actor);
  const source=core.scene.getObjectByName('site-hauler');
  const truck=new Group(),pivot=new Object3D();
  const studs=new InstancedMesh(new CylinderGeometry(.03,.03,.045,6),new MeshStandardMaterial({color:0x465260}),36);
  const cargo=new InstancedMesh(new BoxGeometry(),new MeshStandardMaterial({roughness:.79}),24);
  cargo.count=0;
  function pack(color,x,y,z,w,h,d){
    pivot.position.set(x,y,z);pivot.scale.set(w,h,d);pivot.updateMatrix();
    cargo.setMatrixAt(cargo.count,pivot.matrix);cargo.setColorAt(cargo.count++,new Color(color));
  }
  // Reuse the site's geometry without changing the simulation's vehicle pool.
  if(source){
    for(const m of source.children) if(m.visible)truck.add(m.clone(false));
    for(const x of [-2.67,-.56]){
      pack(0x34525c,x,2.36,0,1.92,1.72,2.1);
      pack(0x486870,x,3.24,0,1.97,.126,2.14);
      for(const s of [-1,1]){
        pack(0xcd8840,x+.61*s,3.31,0,.08,.025,2.18);
        for(const side of [-1,1])pack(0xcd8840,x+.61*s,2.42,side*1.09,.08,1.78,.028);
      }
    }
    pivot.scale.setScalar(1);
    studs.frustumCulled=false;
    truck.add(cargo,studs);
    truck.rotation.y=-Math.PI/2;
    core.scene.add(truck);
  }
  const shoulder=new Vector3(),grip=new Vector3(),elbow=new Vector3(),axis=new Vector3();
  const restoreFocus=core.focusShot?.(1.9);
  let previous=-1;
  const arms=[coatSleeve(actor,-1),coatSleeve(actor,1)];
  // Bounce from the pale paving, local to the actor so the campus stays backlit.
  for(const mesh of actor.children){
    mesh.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
        float wrap = 0.55 + 0.45 * max(0., dot(normal, normalize(vec3(-.52,.22,.82))));
        outgoingLight += diffuseColor.rgb * vec3(.41,.34,.29) * wrap;
        #include <opaque_fragment>
      `);
    };
    mesh.material.customProgramCacheKey=()=>'gate-bounce-v1';
  }
  const uniform=0x344961,skin=0xc99068;
  const part=(mesh,color,x,y,z,w,h,d,pitch=0)=>shapes.put(mesh,x,y,z,0,pitch,w,h,d,color);
  function draw(t,jaw,reduced){
    const shot=reduced?1:t<2.48 && source?0:t<5.14?1:2;
    const reverse=shot===2;
    truck.visible=shot===0;
    truck.position.set(gate.x+2,.06,gate.z+1+t*6.5);
    if(truck.visible){
      let index=0;
      pivot.rotation.x=Math.PI/2;
      for(const axle of [-3,-1.6,2.7])for(const side of [-1,1])for(let i=0;i<6;i++){
        const a=i*Math.PI/3-t*6.5/.55;
        pivot.position.set(axle+.205*Math.sin(a),.55+.205*Math.cos(a),side*1.375);
        pivot.updateMatrix();
        studs.setMatrixAt(index++,pivot.matrix);
      }
      studs.instanceMatrix.needsUpdate=true;
    }
    actor.visible=shot!==0;
    actor.rotation.y=reverse?Math.PI-.36:0;
    const release=reverse?1:ease((t-4.56)/.76);
    const lift=ease((t-5.3)/.52),down=ease((t-5.89)/1.03);
    const bob=.005*Math.sin(t*2);
    shapes.clear();
    shapes.put(shapes.jackets[1],0,bob,0,0,0,1,1,1);
    const pose=crewMotion(0,t,0,0);
    pose.call=jaw; pose.bare=reverse;
    pose.yaw=-.34+.14*Math.sin(t*1.4)+.8*release;
    pose.pitch=.15+.045*Math.sin(t*3)-.32*release;
    pose.gazeX=.002*pose.yaw;
    if(reverse){
      pose.pitch=.04-.19*down;pose.yaw=.23*down;
    }
    shapes.portrait(0,0,1.414+bob,0,0,pose);
    const ball=shapes.round;
    part(ball,uniform,0,1.37+bob,0,.31,.14,.25);
    part(shapes.vest,uniform,0,.77,0,.44,.36,.32);
    part(shapes.vest,0x283c49,.115,1.215+bob,.146,.102,.087,.022);
    part(shapes.vest,0xf0e4cb,.115,1.218+bob,.159,.089,.068,.01);
    part(shapes.vest,0x305979,.115,1.235+bob,.166,.083,.016,.006);
    for(const s of [-1,1]){
      part(shapes.limb,0x283c49,s*.106,.47,0,.202,.78,.238);
      if(reverse && s===1){
        // Lift by the rim, then lower the hard hat at arm's length.
        shoulder.set(.246,1.33+bob,0);
        grip.set(.142+.12*lift+.09*down,1.595+bob+.18*lift-.92*down,.046+.08*lift+.16*down);
        axis.subVectors(grip,shoulder);
        const half=axis.length()*.5;
        axis.normalize();
        elbow.set(.66,0,1);
        elbow.addScaledVector(axis,-axis.dot(elbow)).normalize()
          .multiplyScalar(Math.sqrt(Math.max(0,.31*.31-half*half)))
          .addScaledVector(axis,half).add(shoulder);
        arms[1](shoulder,elbow,grip);
        part(ball,skin,grip.x,grip.y,grip.z,.107,.105,.1);
        shapes.put(shapes.helmet,grip.x-.142,grip.y,grip.z-.046,0,-.72*down,1,1,1);
        continue;
      }
      const up=s<0?-.63+.45*release:-.04;
      const fore=s<0?-3.19+2.65*release:-.27;
      const y=1.33+bob,ey=y-.31*Math.cos(up),ez=-.31*Math.sin(up);
      const wy=ey-.31*Math.cos(fore),wz=ez-.31*Math.sin(fore);
      const x=s*.246,hx=x+(s<0?.066*(1-release):0);
      arms[s<0?0:1](shoulder.set(x,y,0),elbow.set(x,ey,ez),grip.set(hx,wy,wz));
      part(ball,skin,hx,wy,wz,.108,.13,.1);
      if(s<0){
        const radio=(color,x,y,z,w,h,d)=>part(shapes.vest,color,hx+x,wy+y,wz+z,w,h,d);
        radio(0x18232b,.035,.035,0,.082,.159,.064);
        part(ball,skin,hx-.006,wy+.034,wz+.024,.036,.065,.039,-.43);
        radio(0x202932,.009,.163,0,.012,.115,.014);
        radio(release>.3?0x273746:0x70f2b6,.034,.083,.033,.042,.014,.008);
        for(let i=0;i<4;i++){
          radio(0x40505a,.033,.067-i*.009,.032,.048,.004,.006);
          const curl=Math.abs(i-1)*.003;
          part(ball,skin,hx+.021-curl,wy+.022-i*.018,wz+.037,.085-curl*2,.023,.029);
          part(ball,0xc58b65,hx+.055-curl*2,wy+.022-i*.018,wz+.026,.023,.021,.038);
        }
      }
    }
    shapes.flush();
    const cam=core.camera;
    const x=actor.position.x,z=actor.position.z;
    const u=reduced?0:ease((t-2.48)/2.66);
    const aspect=Math.min(1,cam.aspect/1.45);
    if(shot===0){
      const drift=ease(t/2.48);
      cam.position.set(gate.x-2.5-drift,.95+.22*drift,gate.z+13);
      cam.lookAt(gate.x+2,1.45,gate.z+2+8*drift);
      cam.fov=54;
    }else if(reverse){
      const rise=ease((t-5.14)/3.46);
      cam.position.set(x-.47-.42*rise,1.59+.49*rise,z+1.66+.74*rise);
      cam.lookAt(x+.41*aspect,1.49+.45*rise,z-.28);
      cam.fov=39+6*rise;
    }else{
      cam.position.set(x+.8-.28*u,1.56+.048*u,z+1.64);
      cam.lookAt(x-.17*aspect,1.536,z+.04);
      cam.fov=reduced?37:28-1.5*u;
    }
    cam.fov=Math.min(85,cam.fov/Math.max(.45,aspect));
    restoreFocus?.set?.(shot===0?cam.position.distanceTo(truck.position):
      reverse?2+95*ease((t-6.2)/1.4):1.8);
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
    const env={day:666,siteDay:666,tod:7.35,cloud:.12,rain:0,wet:0,fog:.001,t};
    env._derived=core.applyEnvironment(env);
    if(!actor.userData.ready){
      core.rain.visible=false;
      core.updateScene(()=>666,t,{night:0,siteDay:666});
      actor.userData.ready=true;
    }
    core.renderFrame(env,{draw:true,usePostProcessing:true,updateShadow:previous!==shot || shot===0,
      story:1,bar:.083,fade:Math.max(0,1-t*3,(t-7.88)/.72),pano:0,endDim:0,flash:0});
    previous=shot;
  }
  let hidden=false;
  function hide(){
    if(hidden)return;
    hidden=true;actor.visible=truck.visible=false;restoreFocus?.();
  }
  return {draw,hide,dispose(){
    hide();
    truck.removeFromParent();
    for(const m of [studs,cargo]){m.dispose();m.geometry.dispose();m.material.dispose();}
    actor.removeFromParent();
    for(const m of actor.children){m.skeleton?.dispose();m.dispose?.();m.geometry.dispose();m.material.dispose();}
  }};
}
