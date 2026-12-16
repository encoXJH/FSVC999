import { crewMotion, walkingHeading } from './crew-motion.js';
import { createCrewRig } from './crew-rig.js';
import { Frustum, Sphere, Matrix4, BoxGeometry } from 'three';
import { stride } from './gait.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { crewShapes,uploadCrew } from './crew-portrait.js';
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
  const rig=createCrewRig(), frustum=new Frustum(), vp=new Matrix4(), bounds=new Sphere();
  const rounded=mesh.geometry, distant=new BoxGeometry();
  let detailed=false, distantPose=false;
  let close=false, sceneTime=0, carrying=false;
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
  function builder(cx,cy,cz,heading,t,role,near,seed,lead) {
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
    const motion=near || role===0 ? crewMotion(role,sceneTime,seed,t,lead) : null;
    if(near) rig.torso(role,t,bob);
    // Below ~10 pixels in height, preserve the gait and signalling silhouette
    // without submitting boot trim, radios or invisible hands.
    if(distantPose){
      piece(coat,0,1.156+bob,0,.49,.56,.33);
      piece(helmet,0,1.566+bob,.02,.29,.26,.31);
      for(const side of [-1,1]){
        const swing=signal?0:.32*side*Math.sin(t);
        const wave=role===0 && side===1?(motion.upper+motion.lower)*.5:role===1?-.68:-swing;
        piece(suit,side*.112,.46+bob*.5,.43*Math.sin(swing),.18,.9,.21,-swing);
        piece(suit,side*.263,1.34+bob-.28*Math.cos(wave),-.28*Math.sin(wave),.13,.58,.14,wave);
      }
      return;
    }
    const round=shapes.round, tube=shapes.limb;
    form(round,suit,0,1.319+bob,0,.53,.157,.24);
    if(!near) form(shapes.vest,coat,0,1.146+bob,0,.451,.497,.307);
    form(round,0x263747,0,.893+bob,0,.444,.225,.294);
    form(shapes.vest,0x243746,0,.878+bob,0,.458,.091,.323);
    piece(0xb6b4a7,0,.867+bob,.168,.079,.054,.018);
    if(near) {
      shapes.put(shapes.jackets[role===0?0:1],x,y+bob,z,yaw,0,1,1,1);
      shapes.portrait(role,x+sn*rig.head.z,y+rig.head.y,z+cs*rig.head.z,yaw,motion);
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
      let hip=signal ? .949+.002*side*Math.sin(sceneTime) : .906+bob;
      const leg=stride(t,side,hip,1,!signal);
      if(signal){
        leg.z=side*(role===0 ? .112:.066);
        const a=Math.atan2(-leg.z,hip-leg.ankle);
        const bend=Math.acos(Math.min(1,Math.hypot(hip-leg.ankle,leg.z)/.84));
        leg.thigh=a-bend; leg.shin=a+bend;
        leg.kneeZ=-.42*Math.sin(leg.thigh);
        leg.kneeY=hip-.42*Math.cos(leg.thigh);
      }
      const signaling=role===0 && side===1;
      const arm=carrying ? -.36+.025*Math.sin(t*2) : signaling ? motion.upper : role===1 ? -.38-(motion?.board??0) : leg.arm;
      const fore=carrying ? arm-1.22 : signaling ? motion.lower : arm-(role===1?1.13:.38);
      const joints=near?rig.solve(side,leg,hip,arm,fore):null;
      if(joints){
        hip=joints.hipY;
        leg.thigh=joints.thigh.rotation.x;
        leg.shin=leg.thigh+joints.knee.rotation.x;
        leg.kneeY=joints.patella.y;
        leg.kneeZ=joints.patella.z;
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
      const sy=joints?.shoulder.y??1.34+bob, sz=joints?.shoulder.z??0;
      const ey=joints?.bend.y??sy-.31*Math.cos(arm),ez=joints?.bend.z??-.31*Math.sin(arm);
      const handY=joints?.wrist.y??ey-.31*Math.cos(fore),handZ=joints?.wrist.z??ez-.31*Math.sin(fore);
      form(tube,suit,side*.247,(sy+ey)/2,(sz+ez)/2,.14,.33,.16,arm);
      form(tube,suit,side*.247,(ey+handY)/2,(ez+handZ)/2,.12,.32,.135,fore);
      const palm=signaling ? fore+motion.wrist : fore;
      if(carrying && side===1){
        // Both wrists support the crate; fasteners share its local motion.
        piece(0x445860,0,handY-.045,handZ,.425,.225,.283);
        piece(0x293a43,0,handY+.072,handZ,.441,.048,.299);
        if(near){
          for(const edge of [-1,1]){
            piece(0x9babb0,edge*.134,handY+.042,handZ+.148,.041,.074,.013);
            piece(0x202d31,edge*.214,handY,handZ,.022,.037,.129);
          }
          piece(0xdcb86a,0,handY-.057,handZ+.143,.136,.046,.011);
        }
      }
      if(role===1 && side===1){
        piece(0x364954,0,handY+.046,handZ,.46,.31,.04,-.5);
        if(near) piece(0x97c7d4,0,handY+.035,handZ-.022,.39,.252,.012,-.5);
      }
      form(round,0xd8b483,side*.247,handY,handZ,.098,.132,.108,palm);
      if(near){
        form(round,suit,side*.226,sy-.017,sz,.162,.163,.182);
        form(round,suit,side*.247,ey,ez,.123,.123,.136);
        for(let k=0;k<4;k++){
          const span=(k-1.5)*.023;
          const dy=signaling ? -.086 : -.064+.005*Math.abs(1.5-k);
          const dz=signaling ? 0 : span;
          form(round,0xcaa375,signaling ? .247+span : side*.239,handY+dy*Math.cos(palm)-dz*Math.sin(palm),
            handZ+dy*Math.sin(palm)+dz*Math.cos(palm),signaling ? .023 : .074,
            signaling ? .11-.016*Math.abs(k-1) : .07,signaling ? .04 : .028,palm);
        }
      }
      if(near){
        form(round,0xffe7ab,side*.247,sy-.118*Math.cos(arm),sz-.118*Math.sin(arm),.146,.042,.169,arm);
        form(round,0x263747,side*.247,ey-.226*Math.cos(fore),ez-.226*Math.sin(fore),.131,.065,.143,fore);
        form(round,0xd8b483,side*.205,handY-.026*Math.sin(palm),handZ+.026*Math.cos(palm),.042,.081,.053,palm);
      }
    }
  }
  return function update(buildings, machinery, camera, t) {
    let nearest=Infinity;
    sceneTime=t;
    count=people=0;
    shapes.clear();
    shadows.visible=mesh.visible=false;
    mesh.userData.front=null;
    if (!machinery || machinery.stopped || machinery.preparing) return nearest;
    if(camera?.isPerspectiveCamera){
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    detailed=false;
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
        bounds.center.set(center.x+s*lane,h+1,center.z+c*lane);
        bounds.radius=5.2;
        if(camera?.isPerspectiveCamera && !frustum.intersectsSphere(bounds)) continue;
        const range=camera?.position.distanceToSquared(bounds.center)??distanceSq;
        if(range>320*320) continue;
        nearest=Math.min(nearest,range);
        const near=range<55*55;
        distantPose=range>135*135;
        detailed ||= near;
        const walk=t*.46+b.seed*8;
        // 两端减速转身，回程按累计路程迈步。
        const turn=Math.cos(walk);
        const arc=Math.sin(walk);
        const travelled=2.3*(2*Math.floor((walk+Math.PI/2)/Math.PI)+1+(turn>=0?arc:-arc));
        const heading=walkingHeading(walk);
        const lead=.52*(walkingHeading(walk+.09)-heading);
        for (let j=0;j<3;j++){
          carrying=j===2 && !digging && b.seed%1<.58;
          const offset=j===0?-3.6:j===1?-1.8:1.8+Math.sin(walk)*2.3;
          const depth=lane+(j===1 ? .85 : 0);
          const facing=j===2?heading:j===0?2.35:-1.95;
          builder(center.x+c*offset+s*depth,h,center.z+c*depth-s*offset,
            rot+facing, j===2 ? travelled*Math.PI/.56 : t*2+j+b.seed*9,j,near,b.seed,j===2?lead:0);
        }
        break;
      }
    }
    shadows.visible=mesh.visible=count>0;
    shapes.flush();
    shadows.count=people;
    uploadCrew(shadows);
    mesh.geometry=detailed?rounded:distant;
    mesh.count=count;
    uploadCrew(mesh);
    return Math.sqrt(nearest);
  };
}
