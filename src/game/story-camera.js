import { Vector3 } from 'three';
import { SITE, ux, uz } from '../layout.js';

// Azimuth, metres back, height above the subject, final arc, lens.
const shots = {
  E01: [ .52, 410,185,-.16,51],
  E02: [-.42, 235,170, .23,48],
  E03: [ .42,  11,  6,-.34,43],
  E05: [1.46,3.25,.49,.21,43],
  E08: [1.66,3.85,.62,-.17,44],
  E19: [-.42,  78, 47, .19,39],
  E20: [ .63, 135, 62,-.30,42],
  E21: [-.38, 175,120, .18,48],
  E22: [ .18,  65, 15,-.13,43],
  E26: [-.55, 290,158, .27,46]
};
const ease=t=>t*t*(3-2*t);

export function storyCamera(camera,controls) {
  let current;
  function stop(){
    if(!current) return;
    const {saved,button}=current;
    current=null;
    button?.remove();
    camera.position.copy(saved.position);
    controls.target.copy(saved.target);
    camera.quaternion.copy(saved.rotation);
    camera.fov=saved.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    controls.enabled=saved.enabled;
  }
  function begin(id,focus,mask){
    if(!Object.hasOwn(shots,id)||!focus) return false;
    stop();
    const saved={position:camera.position.clone(),target:controls.target.clone(),
      rotation:camera.quaternion.clone(),fov:camera.fov,enabled:controls.enabled};
    const center=focus.clone();
    if(id==='E21') center.set(ux(1120),1.5,uz(540));
    if(id==='E22') center.set(ux(SITE.schoolGate.x),5,uz(SITE.schoolGate.y));
    if(id==='E01'||id==='E26') center.set(0,id==='E01'?0:10,45);
    let button;
    if(mask){
      button=document.createElement('button');
      button.type='button';
      button.className='story-return';
      button.textContent='返回原视角';
      button.onclick=stop;
      mask.appendChild(button);
    }
    controls.enabled=false;
    current={id,saved,center,button,t:0,eye:new Vector3(),aim:new Vector3()};
    return true;
  }
  function update(dt){
    if(!current) return false;
    const s=current;
    s.t+=dt;
    const [a,r,h,arc,fov]=shots[s.id];
    // Cut inside the shelter instead of flying the camera through its roof.
    const camp=s.id==='E05'||s.id==='E08';
    const enter=camp?1:ease(Math.min(1,s.t/1.42));
    const drift=ease(Math.max(0,Math.min(1,(s.t-1.42)/4.6)));
    const angle=a+arc*drift;
    const topping=s.id==='E20',yard=s.id==='E21';
    const radius=r*(1-(yard?.26:.12)*drift);
    const sin=Math.sin(angle),cos=Math.cos(angle);
    // Crest the roofline at topping-out. Descend from the track perimeter for clearance.
    const height=topping?10+47*drift:yard?136-73*drift:h*(1-.09*drift);
    s.eye.set(radius*sin,height,radius*cos).add(s.center);
    // Leave the left side clear for the decision card.
    const shift=radius*Math.min(.29,.16*camera.aspect);
    s.aim.set(-cos*shift,topping?-7*(1-drift):0,sin*shift).add(s.center);
    camera.position.lerpVectors(s.saved.position,s.eye,enter);
    camera.position.y+=Math.sin(Math.PI*enter)*Math.min(95,s.eye.distanceTo(s.saved.position)*.33);
    controls.target.lerpVectors(s.saved.target,s.aim,enter);
    camera.lookAt(controls.target);
    camera.fov=s.saved.fov+(fov-s.saved.fov)*enter+(topping?4*drift:0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return true;
  }
  return {begin,update,stop,get id(){return current?.id;}};
}
