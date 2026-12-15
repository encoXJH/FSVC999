import { stride } from './gait.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { crewShapes } from './crew-portrait.js';
import { DataTexture, LinearFilter, CircleGeometry, MeshBasicMaterial, Color, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';

// Draw only staffed work fronts. Floor positions are taken from the visible
// slab meshes so nobody stands on a floor which hasn't been poured yet.
export function fieldCrew(root) {
  const mesh = new InstancedMesh(new RoundedBoxGeometry(1,1,1,1,.18),new MeshStandardMaterial({roughness:.82}),48*48);
  mesh.name = 'field-crew';
  mesh.frustumCulled = false;
  mesh.visible = false;
  const pixels=new Uint8Array(32*32*4);
  for(let i=0;i<1024;i++){
    const r=Math.hypot(i%32-15.5,Math.floor(i/32)-15.5)/16;
    pixels.set([255,255,255,255*Math.max(0,1-r*r)**2],4*i);
  }
  const shade=new DataTexture(pixels,32,32);
  shade.magFilter=LinearFilter;
  shade.needsUpdate=true;
  const shadows = new InstancedMesh(new CircleGeometry(1,12),new MeshBasicMaterial({
    map:shade,color:0x17232b,transparent:true,opacity:.64,depthWrite:false
  }),48);
  shadows.frustumCulled=false;
  shadows.visible=false;
  root.add(mesh,shadows);
  const shapes=crewShapes(root);
  let close=false, sceneTime=0;
  function form(m,color,dx,dy,dz,w,h,d,pitch=0) {
    if(!close) return piece(color,dx,dy,dz,w,h,d,pitch);
    shapes.put(m,x+dx*cs+dz*sn,y+dy,z+dz*cs-dx*sn,yaw,pitch,w,h,d,color);
  }
  const part = new Object3D(), tint = new Color();
  let count, people, x, y, z, yaw, cs, sn;
  function piece(color, dx,dy,dz,w,h,d,pitch=0) {
    part.position.set(x+dx*cs+dz*sn,y+dy,z+dz*cs-dx*sn);
    part.rotation.set(pitch,yaw,0,'YXZ');
    part.scale.set(w,h,d);
    part.updateMatrix();
    mesh.setMatrixAt(count,part.matrix);
    mesh.setColorAt(count++,tint.setHex(color));
  }
  function builder(cx,cy,cz,heading,t,role,near) {
    if (people>=48) return;
    const signal = role!==2;
    part.rotation.set(-Math.PI/2,0,0);
    part.position.set(cx,cy+.014,cz);
    part.scale.set(.52,.39,1);
    part.updateMatrix();
    shadows.setMatrixAt(people++,part.matrix);
    x=cx; y=cy; z=cz; yaw=heading; cs=Math.cos(yaw); sn=Math.sin(yaw);
    const coat = role===0 ? 0xe4c939 : 0xf37223, suit=0x375570;
    const helmet=role===0?0xfff4d9:0xffbf18;
    close=near;
    const bob=signal ? .006*Math.sin(t*1.15):.028*Math.abs(Math.sin(t));
    const round=shapes.round, tube=shapes.limb;
    form(round,suit,0,1.319+bob,0,.53,.157,.24);
    if(!near) form(shapes.vest,coat,0,1.146+bob,0,.451,.497,.307);
    form(round,0x263747,0,.893+bob,0,.444,.225,.294);
    form(shapes.vest,0x243746,0,.878+bob,0,.458,.091,.323);
    piece(0xb6b4a7,0,.867+bob,.168,.079,.054,.018);
    if(role===1) {
      piece(0x364954,0,1.02,.43,.46,.31,.04,-.5);
      if(near) piece(0x97c7d4,0,1.035,.407,.39,.252,.012,-.5);
    }
    if(near) {
      shapes.put(shapes.jackets[role===0?0:1],x,y+bob,z,yaw,0,1,1,1);
      const time=sceneTime+people*1.83;
      const check=role===1 ? .5+.5*Math.sin(time*1.53) : 0;
      const pitch=role===1 ? .09+.48*check : role===0 ? -.11+.084*Math.cos(time*1.4) : .02;
      const glance=yaw+.21*Math.sin(.81*time)*(1-check);
      const blink=Math.min(1,.075+Math.abs((time%3.87)-1.65)*13);
      const pivot=y+1.414+bob;
      shapes.put(shapes.heads[role],x,pivot,z,glance,pitch,1,1,1);
      const shift=.11*Math.sin(pitch);
      shapes.put(shapes.eyes,x+shift*Math.sin(glance),pivot+.11*Math.cos(pitch),z+shift*Math.cos(glance),glance,pitch,1,blink,1);
      form(round,0x243544,0,1.384+bob,0,.269,.118,.232);
      piece(0x253742,-.18,.83+bob,-.08,.16,.18,.22);
      piece(0x263742,.151,1.236+bob,.128,.082,.128,.045);
      piece(0x343c45,.17,1.35+bob,.131,.012,.103,.014);
      piece(0xffc853,.15,1.265+bob,.154,.058,.018,.01);

      piece(0xe9e5cd,-.128,1.205+bob,.154,.098,.068,.016);
      piece(0x355972,-.128,1.225+bob,.166,.082,.012,.008);
    } else {
      piece(0xc78a66,0,1.508+bob,0,.215,.258,.221);
      piece(helmet,0,1.663+bob,0,.282,.149,.291);
      piece(helmet,0,1.606+bob,.04,.32,.04,.382);
    }
    if(!near) form(shapes.vest,0xe0e6cc,0,1.027+bob,0,.471,.052,.327);
    for(const side of [-1,1]){
      if(!near) piece(0xe4e7ce,.112*side,1.212+bob,0,.043,.323,.281);
      const hip=signal ? .949+.002*side*Math.sin(sceneTime) : .906+bob;
      const leg=stride(t,side,hip,1,!signal);
      if(signal){
        leg.z=side*(role===0 ? .112:.066);
        const a=Math.atan2(-leg.z,hip-leg.ankle);
        const bend=Math.acos(Math.min(1,Math.hypot(hip-leg.ankle,leg.z)/.84));
        leg.thigh=a-bend; leg.shin=a+bend;
        leg.kneeZ=-.42*Math.sin(leg.thigh);
        leg.kneeY=hip-.42*Math.cos(leg.thigh);
      }
      form(tube,suit,side*.106,(hip+leg.kneeY)/2,leg.kneeZ/2,.185,.45,.21,leg.thigh);
      form(tube,suit,side*.106,(leg.kneeY+leg.ankle)/2,(leg.kneeZ+leg.z)/2,.15,.43,.17,leg.shin);
      form(round,0x382f29,side*.106,leg.ankle-.02,.054+leg.z,.178,.131,.315);
      if(near) {
        form(round,0x473b30,side*.106,leg.ankle+.029,leg.z,.169,.169,.201);
        for(let i=0;i<3;i++)piece(0x1b2129,side*.106,leg.ankle+.005+i*.019,leg.z+.112-i*.009,.095,.009,.02);
      }
      piece(0x20232a,side*.106,.024+leg.ankle-.115,.044+leg.z,.164,.045,.284);
      if(near) {
        form(round,0xe8eccb,side*.106,.35*leg.kneeY+.65*leg.ankle,.35*leg.kneeZ+.65*leg.z,.158,.054,.18,leg.shin);

      }
      const arm=role===0 && side===1 ? -1.84+.37*Math.sin(t*.97)
        : role===1 ? -.38 : leg.arm;
      const fore=arm-(role===1?1.13:role===0&&side===1 ? .92+.21*Math.cos(t):.38);
      const ey=1.34+bob-.31*Math.cos(arm),ez=-.31*Math.sin(arm);
      form(tube,suit,side*.247,(1.34+bob+ey)/2,ez/2,.14,.33,.16,arm);
      form(tube,suit,side*.247,ey-.14*Math.cos(fore),ez-.14*Math.sin(fore),.12,.31,.135,fore);
      const handY=ey-.31*Math.cos(fore),handZ=ez-.31*Math.sin(fore);
      const signaling=role===0 && side===1;
      form(round,0xd8b483,side*.247,handY,handZ,.098,.132,.108,fore);
      if(near){
        form(round,suit,side*.226,1.323+bob,0,.162,.163,.182);
        form(round,suit,side*.247,ey,ez,.123,.123,.136);
        for(let k=0;k<4;k++){
          const span=(k-1.5)*.023;
          const dy=signaling ? -.086 : -.064+.005*Math.abs(1.5-k);
          const dz=signaling ? 0 : span;
          form(round,0xcaa375,signaling ? .247+span : side*.239,handY+dy*Math.cos(fore)-dz*Math.sin(fore),
            handZ+dy*Math.sin(fore)+dz*Math.cos(fore),signaling ? .023 : .074,
            signaling ? .11-.016*Math.abs(k-1) : .07,signaling ? .04 : .028,fore);
        }
      }
      if(near){
        form(round,0xffe7ab,side*.247,1.34+bob-.118*Math.cos(arm),-.118*Math.sin(arm),.146,.042,.169,arm);
        form(round,0x263747,side*.247,ey-.226*Math.cos(fore),ez-.226*Math.sin(fore),.131,.065,.143,fore);
        form(round,0xd8b483,side*.205,handY+.01,handZ+.026,.042,.081,.053,fore);
      }
    }
  }
  return function update(buildings, machinery, camera, t) {
    sceneTime=t;
    count=people=0;
    shapes.clear();
    shadows.visible=mesh.visible=false;
    mesh.userData.front=null;
    if (!machinery || machinery.stopped || machinery.preparing) return;
    for(const b of buildings) {
      if (b.link || ['gym','ship','stand','gate'].includes(b.style)) continue;
      const digging=machinery.digging(b.id);
      if (!digging && !machinery.welding(b.id)) continue;
      for(const p of b._parts) {
        if(people>=48) break;
        if(!p.grp.visible || p.part.w<12 || p.part.d<9) continue;
        const center=p.grp.position;
        const distanceSq=camera?.position.distanceToSquared(center) ?? 0;
        const slab=p.slabs.findLast(s=>s.visible);
        if (digging ? !p.exc.visible : !slab || !p.net.visible) continue;
        const rot=p.grp.rotation.y, c=Math.cos(rot), s=Math.sin(rot);
        const lane=digging?p.pd*.5+1.2:p.part.d*.5-2.6;
        const h=digging ? .05 : slab.position.y+.175;
        if (!digging && !mesh.userData.front && p.part.d>14 && p.part.w>20) {
          mesh.userData.front={grp:p.grp,height:h,lane};
        }
        if(distanceSq>320*320) continue;
        const walk=t*.46+b.seed*8;
        // 两端减速转身，回程按累计路程迈步。
        const turn=Math.cos(walk);
        const arc=Math.sin(walk);
        const travelled=2.3*(2*Math.floor((walk+Math.PI/2)/Math.PI)+1+(turn>=0?arc:-arc));
        for (let j=0;j<3;j++){
          const offset=j===0?-3.6:j===1?-1.8:1.8+Math.sin(walk)*2.3;
          const depth=lane+(j===1 ? .85 : 0);
          const facing=j===2?Math.max(-1,Math.min(1,turn*5))*Math.PI/2:j===0?2.35:-1.95;
          builder(center.x+c*offset+s*depth,h,center.z+c*depth-s*offset,
            rot+facing, j===2 ? travelled*Math.PI/.56 : t*2+j+b.seed*9,j,distanceSq<90*90);
        }
        break;
      }
    }
    shadows.visible=mesh.visible=count>0;
    shapes.flush();
    shadows.count=people;
    if(people)shadows.instanceMatrix.needsUpdate=true;
    mesh.count=count;
    if(count)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
  };
}
