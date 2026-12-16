import {CanvasTexture,SRGBColorSpace,PlaneGeometry,Mesh,CylinderGeometry,Group,InstancedMesh,BoxGeometry,MeshStandardMaterial,MeshBasicMaterial,Object3D,Color} from 'three';
import {crewShapes,uploadCrew} from './crew-portrait.js';
import {crewMotion} from './crew-motion.js';

// The table stands in the four-metre aisle, clear of the container doors.
export function campLife(root,units,x,z){
  const yard=new Group(),prop=new Object3D(),color=new Color();
  yard.position.set(x,0,z);
  yard.name='camp-table';
  root.add(yard);
  const cube=new BoxGeometry();
  const mugs=new InstancedMesh(new CylinderGeometry(.048,.043,.115,16),new MeshStandardMaterial({roughness:.36}),2);
  mugs.frustumCulled=false;
  yard.add(mugs);
  const lamps=new InstancedMesh(cube,new MeshBasicMaterial({color:0xffcd80}),units.length*4);
  lamps.frustumCulled=false;
  lamps.visible=false;
  root.add(lamps);
  const items=new InstancedMesh(cube,new MeshStandardMaterial({roughness:.82}),48);
  items.count=0;
  items.frustumCulled=false;
  items.castShadow=items.receiveShadow=true;
  yard.add(items);
  function block(tint,x,y,z,w,h,d){
    prop.position.set(x,y,z);
    prop.scale.set(w,h,d);prop.updateMatrix();
    items.setMatrixAt(items.count,prop.matrix);
    items.setColorAt(items.count++,color.setHex(tint));
  }
  const navy=0x314652;
  block(0x92603d,0,.75,0,1.7,.075,.75);
  for(const s of [-1,1]){
    block(0xad7b52,0,.418,s*.695,1.64,.065,.34);
    for(const e of [-1,1]){
      block(navy,s*.7,.36,e*.31,.05,.72,.05);
      block(navy,s*.7,.21,e*.695,.06,.42,.06);
      block(navy,s*1.12,1.14,e*1.03,.045,2.28,.045);
    }
  }
  block(0x245463,0,2.28,0,2.52,.085,2.34);
  block(0xe5b961,0,2.226,1.16,2.52,.043,.045);
  block(0xeee2c5,0,.793,0,.73,.009,.505);
  for(let i=0;i<5;i++){
    block(0x597786,-.135+i*.068,.8,-.064,.005,.003,.187);
    block(0x597786,-.22,.8,-.093+i*.039,.044,.003,.005);
  }
  block(0xa34228,.267,.807,.018,.012,.012,.194);
  for(const s of [-1,1]){
    block(0x597786,s*.188,.799,0,.014,.003,.34);
    block(0x597786,0,.799,s*.16,.38,.003,.014);
    block(navy,s*.7,.29,0,.044,.044,1.38);
  }
  const red=new Group();
  yard.add(red);
  function couplets(){
    for(const side of [-1,1]){
      const canvas=document.createElement('canvas');
      canvas.width=96;canvas.height=640;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#ae291c';ctx.fillRect(0,0,96,640);
      ctx.fillStyle=ctx.strokeStyle='#ffda83';ctx.strokeRect(5,6,86,628);
      ctx.font='bold 72px serif';ctx.textAlign='center';
      [...(side===1?'平安辞旧岁':'如意迎新春')].forEach((ch,i)=>ctx.fillText(ch,48,103+120*i));
      const map=new CanvasTexture(canvas);map.colorSpace=SRGBColorSpace;
      const paper=new Mesh(new PlaneGeometry(.154,1.12),new MeshBasicMaterial({map}));
      paper.position.set(1.151,1.38,side*1.02);paper.rotation.y=Math.PI/2;
      red.add(paper);
    }
  }
  let crew,lit=-1;
  return (count,t,env)=>{
    const active=count>0 && root.visible;
    const night=active && env.night>.18;
    lamps.visible=night;
    if(night && lit!==count){
      lit=count;lamps.count=0;
      for(let i=0;i<count;i++){
        if(i%5===2)continue;
        for(const side of [-1,1])for(const pane of [163.5,194.5]){
          prop.position.set(side*(pane/256-.5)*6,.109,side*1.508);
          prop.scale.set(.612,.81,.015);prop.updateMatrix();
          lamps.setMatrixAt(lamps.count++,prop.matrix.premultiply(units[i].m));
        }
      }
      uploadCrew(lamps);
    }
    mugs.visible=false;
    yard.visible=active && count>=units.length && !!env.camera &&
      env.camera.position.distanceToSquared(yard.position)<130**2;
    if(!yard.visible)return;
    red.visible=!!env.holiday;
    if(red.visible && !red.children.length)couplets();
    crew?.clear();
    const m=env.machinery;
    if(!m || m.stopped || m.preparing || m.staffed===false ||
       env.camera.position.distanceToSquared(yard.position)>(env.low?26:58)**2)return;
    crew??=crewShapes(yard);
    mugs.visible=true;
    for(const side of [-1,1]){
      const role=side<0?0:1;
      const yaw=side<0?0:Math.PI;
      const at=side*.695;
      const gesture=Math.max(0,Math.sin(t*1.18+role*Math.PI))**2;
      const pose=crewMotion(role,t,.32,0);
      const sip=Math.max(0,Math.min(1,(Math.sin(t*.67+role*Math.PI)-.56)*3));
      const drink=sip*sip*(3-2*sip);
      pose.pitch=(.48-.43*gesture)*(1-drink)-.09*drink;
      pose.yaw=.12*Math.sin(t*1.4);
      pose.call=(1-drink)*gesture*.65*Math.abs(Math.sin(t*9));
      crew.portrait(role,0,1.035,at-side*.056,yaw,pose);
      crew.put(crew.jackets[role],0,-.38,at,yaw,0,1,1,1);
      const part=(shape,c,x,y,z,w,h,d,pitch=0)=>crew.put(shape,x,y,at-side*z,yaw,pitch,w,h,d,c);
      const cupY=.872+.203*drink,cupZ=.408-.232*drink;
      prop.position.set(side*(.255-.2*drink),cupY,at-side*cupZ);
      prop.scale.setScalar(1);prop.rotation.x=-side*drink*.62;prop.updateMatrix();
      mugs.setMatrixAt(role,prop.matrix);mugs.setColorAt(role,color.setHex(role?0xf0dcb7:0x5d978f));
      prop.rotation.x=0;
      part(crew.round,navy,0,.52,0,.43,.21,.346);
      for(const arm of [-1,1]){
        const k=arm*.109;
        part(crew.limb,navy,k,.54,.189,.171,.435,.184,-1.53);
        part(crew.limb,navy,k,.325,.399,.15,.448,.164);
        part(crew.round,0x3c3432,k,.1,.43,.17,.176,.29);
        const holds=arm===side, sx=arm*.219;
        const wx=holds?side*(.314-.2*drink):sx;
        const wy=holds?cupY:.836+gesture*.108;
        const wz=holds?cupZ:.458-.078*gesture;
        const dy=wy-.965, reach=Math.hypot(dy,wz);
        const bend=Math.sqrt(Math.max(0,.275**2-reach**2*.25))/reach;
        const ey=.965+dy*.5-wz*bend,ez=wz*.5+dy*bend;
        const ex=sx+arm*.058;
        function sleeve(x1,y1,z1,x2,y2,z2,width){
          const dx=x2-x1,dy=y2-y1,dz=-side*(z2-z1),len=Math.hypot(dx,dy,dz);
          crew.put(crew.limb,(x1+x2)/2,(y1+y2)/2,at-side*(z1+z2)/2,
            Math.atan2(dx,dz),Math.acos(dy/len),width,len+.024,width*1.1,navy);
        }
        sleeve(sx,.965,0,ex,ey,ez,.141);
        sleeve(ex,ey,ez,wx,wy,wz,.119);
        part(crew.round,navy,ex,ey,ez,.118,.12,.13);
        part(crew.round,0xc98962,wx,wy,wz,.091,.082,.108);
        part(crew.round,0xc98962,wx-.034*arm,wy+.028,wz-.018,.04,.042,.072);
      }
    }
    uploadCrew(mugs);crew.flush();
  };
}
