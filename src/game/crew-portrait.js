import {vestGeometry} from './workwear.js';
import {BufferGeometry,Float32BufferAttribute,Color,InstancedMesh,MeshStandardMaterial,SphereGeometry,Object3D} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Horizontal sections [height, half width, half depth, forward offset].
function contour(rows,n=16) {
  const points=[], indices=[];
  rows.forEach(([y,w,d,z=0],i)=>{
    for(let j=0;j<n;j++){
      const a=j*2*Math.PI/n;
      points.push(w*Math.sin(a),y,z+d*Math.cos(a));
      if(!i)continue;
      const p=(i-1)*n+j,q=(i-1)*n+(j+1)%n;
      indices.push(p,q,p+n,q,q+n,p+n);
    }
  });
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(points,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function portrait(role,closing=false){
  const pieces=[],shell=[];
  const eyes=[],pupils=[],brows=[],mouth=[],lids=[];
  let layer=pieces;
  const skin=[0xd19a74,0xe1ac85,0xb77f5e][role], hat=closing?0xe9aa26:role?0xffb521:0xfff6df;
  const hair=role?0x34272a:0x4e4541;
  function add(g,color){
    if(role && layer!==pieces) return;
    g.deleteAttribute('uv');
    const rgb=[], c=new Color(color);
    for(let i=0;i<g.attributes.position.count;i++) rgb.push(c.r,c.g,c.b);
    g.setAttribute('color',new Float32BufferAttribute(rgb,3));
    layer.push(g);
  }
  function oval(color,x,y,z,w,h,d,tilt=0){
    add(new SphereGeometry(1,12,8).scale(w,h,d).rotateZ(tilt).translate(x,y,z),color);
  }
  // Tapered jaw, cheekbones and brow. Face looks along local +Z.
  add(contour([[1.395,.008,.01,.049],[1.407,.05,.057,.04],[1.438,.081,.088,.02],[1.49,.099,.111,.005],[1.534,.106,.115],[1.6,.103,.108],[1.665,.081,.09],[1.688,0,0]]),skin);
  oval(0xb57858,0,1.401,0,.071,.099,.072);
  oval(hair,0,1.556,-.062,.107,.114,.074);
  for(const s of [-1,1]){
    oval(skin,s*.105,1.496,-.008,.021,.036,.022);
    oval(hair,s*.094,1.555,.005,.014,.053,.048);
    layer=eyes;
    oval(0xffeedb,s*.042,1.524,.103,.023,.012,.007);
    oval(0x56362b,s*.042,1.534,.108,.021,.002,.003,-s*.036);
    layer=lids;
    oval(0x603e32,s*.042,1.524,.109,.021,.002,.003,s*.03);
    layer=pupils;
    oval(0x261d1b,s*.042,1.524,.109,.009,.011,.005);
    oval(0xfff7e1,s*.042-.003,1.528,.114,.003,.003,.002);
    layer=brows;
    oval(hair,s*.044,1.549,.104,.03,.005,.006,s*(role===0 ? .058:-.045));
    layer=pieces;
    if(!closing) oval(0x37404a,s*.098,1.469,.025,.005,.064,.009,s*.17);
  }
  oval(skin,0,1.508,.114,.012,.024,.013);
  oval(skin,0,1.492,.122,.015,.012,.013);
  for(const side of [-1,1]){
    oval(skin,side*.011,1.491,.117,.009,.007,.009);
    oval(0xb97856,side*.109,1.495,.003,.009,.022,.013);
  }
  for(const s of [-1,1]){
    oval(0x794336,s*.014,1.453,.109,.016,.003,.004,s*(role===1 ? .04:.18));
    oval(0x9c604a,s*.014,1.486,.121,.006,.003,.004);
  }
  layer=mouth;
  oval(0x4a2926,0,1.452,.111,.021,.008,.003);
  layer=pieces;
  if(role===0)oval(hair,0,1.466,.111,.037,.007,.006);
  if(closing && !role){
    // Exposed hairline and greying temples after the cut to the reverse angle.
    add(contour([[1.564,.104,.107,-.006],[1.582,.111,.118],[1.632,.105,.113],
      [1.668,.08,.09],[1.69,.038,.042],[1.694,0,0]],24),hair);
    for(const s of [-1,1]){
      oval(0x887566,s*.102,1.562,.008,.009,.033,.047);
      oval(0x806a58,s*.093,1.566,.035,.01,.032,.019);
      oval(0xb27a5b,s*.047,1.507,.105,.017,.0015,.002,s*.09);
      oval(0xa46b4c,s*.068,1.522,.086,.01,.0014,.003,s*.28);
      oval(0x634f40,s*.016,1.466,.115,.019,.006,.003,-s*.12);
    }
    layer=shell;
  }
  add(contour([[1.59,.126,.131],[1.615,.134,.144],[1.68,.124,.134],[1.724,.091,.108],[1.748,.044,.06],[1.751,0,0]],24),hat);
  oval(hat,0,1.595,.036,.152,.014,.198);
  oval(hat,0,1.69,0,.026,.071,.127);
  // 帽沿内衬、反光条与两侧的帽带随头部转动。
  for(const s of [-1,1]){
    if(!closing) oval(0x29373a,.111*s,1.527,.021,.006,.078,.009,-s*.13);
    oval(0xeee6b7,.113*s,1.645,.025,.012,.012,.065);
    oval(0x273239,.122*s,1.612,.013,.012,.012,.014);
  }
  oval(0x20434a,0,1.647,.14,.028,.027,.006);
  oval(0xeaf7dc,0,1.647,.146,.017,.004,.002);
  oval(0xeaf7dc,0,1.647,.146,.004,.017,.002);
  const merge=(parts,y)=>mergeGeometries(parts).translate(0,-y,0);
  const head=merge(pieces,1.414);
  return role ? {head} : {head,hat:shell.length?merge(shell,1.595):null,features:[merge(eyes,1.524),merge(pupils,1.524),
    merge(brows,1.549),merge(mouth,1.452),merge(lids,1.524)]};
}

// Upload only the active prefix, including after a suspended render.
export function uploadCrew(m){
  for(const buffer of [m.instanceMatrix,m.instanceColor]){
    if(!buffer || m.count===0) continue;
    buffer.clearUpdateRanges();
    buffer.addUpdateRange(0,m.count*buffer.itemSize);
    buffer.needsUpdate=true;
  }
}

export function crewShapes(root,closing=false){
  const part=new Object3D(), tint=new Color();
  function batch(geo,max,paint=false){
    const m=new InstancedMesh(geo,new MeshStandardMaterial({roughness:.81,vertexColors:paint}),max);
    m.frustumCulled=false;
    m.count=0;
    m.visible=false;
    m.receiveShadow=true;
    root.add(m);
    return m;
  }
  const portraits=[0,1,2].map(role=>portrait(role,closing));
  const heads=portraits.map(p=>batch(p.head,16,true));
  const jackets=[batch(vestGeometry(true),16,true),batch(vestGeometry(false),32,true)];
  const [eyes,pupils,brows,mouth,lids]=portraits[0].features.map(g=>batch(g,48,true));
  const helmet=closing?batch(portraits[0].hat,1,true):null;
  const face=new Object3D();
  function feature(batch,x,y,height){
    part.position.set(x,y,0);
    part.rotation.set(0,0,0);
    part.scale.set(1,height,1);
    part.updateMatrix();
    batch.setMatrixAt(batch.count++,part.matrix.premultiply(face.matrix));
  }
  const vest=batch(contour([[-.51,0,0],[-.5,.48,.47],[-.38,.49,.49],[-.19,.46,.45],[.14,.5,.52],[.34,.53,.46],[.44,.46,.38],[.5,.24,.31],[.51,0,0]]),48*3);
  const limb=batch(contour([[-.55,0,0],[-.49,.32,.32],[-.39,.41,.42],[-.25,.4,.39],[-.18,.45,.46],[.12,.49,.48],[.24,.47,.46],[.32,.51,.5],[.44,.46,.45],[.52,.29,.3],[.55,0,0]],12),48*8);
  const round=batch(new SphereGeometry(.5,12,8),48*36);
  const batches=[...heads,...jackets,eyes,pupils,brows,mouth,lids,vest,limb,round];
  if(helmet)batches.push(helmet);
  return {vest,limb,round,heads,jackets,helmet,
    portrait(role,x,y,z,yaw,motion){
      face.position.set(x,y,z);
      face.rotation.set(motion.pitch,yaw+motion.yaw,0,'YXZ');
      face.updateMatrix();
      const head=heads[role];
      head.setMatrixAt(head.count++,face.matrix);
      if(helmet && !motion.bare) feature(helmet,0,.181,1);
      if(motion.blink<=.12) feature(lids,0,.11,1);
      else {
        feature(eyes,0,.11,motion.blink);
        feature(pupils,motion.gazeX,.11+motion.gazeY,motion.blink);
      }
      feature(brows,0,.135+motion.brow,1);
      if(motion.call>.01) feature(mouth,0,.038-.004*motion.call,motion.call);
    },
    clear(){for(const m of batches){m.count=0;m.visible=false;}},
    put(m,x,y,z,yaw,pitch,w,h,d,color){
      part.position.set(x,y,z);
      part.rotation.set(pitch,yaw,0,'YXZ');
      part.scale.set(w,h,d);
      part.updateMatrix();
      m.setMatrixAt(m.count,part.matrix);
      if(color!==undefined)m.setColorAt(m.count,tint.setHex(color));
      m.count++;
    },
    flush(){for(const m of batches) if(m.count){
      m.visible=true;
      uploadCrew(m);
    }}
  };
}
