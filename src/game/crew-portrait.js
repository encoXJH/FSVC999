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

function portrait(role,eyesOnly=false){
  const pieces=[];
  let eye=false;
  const skin=[0xd19a74,0xe1ac85,0xb77f5e][role], hat=role?0xffb521:0xfff6df;
  const hair=role?0x34272a:0x4e4541;
  function add(g,color){
    if(eyesOnly!==eye) return;
    g.deleteAttribute('uv');
    const rgb=[], c=new Color(color);
    for(let i=0;i<g.attributes.position.count;i++) rgb.push(c.r,c.g,c.b);
    g.setAttribute('color',new Float32BufferAttribute(rgb,3));
    pieces.push(g);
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
    eye=true;
    oval(0xffeedb,s*.042,1.524,.103,.023,.012,.007);
    oval(0x261d1b,s*.04,1.524,.109,.009,.011,.005);
    oval(0xfff7e1,s*.04-.003,1.528,.114,.003,.003,.002);
    eye=false;
    oval(hair,s*.044,1.549,.104,.03,.005,.006,s*(role===0 ? .058:-.045));
    oval(0x37404a,s*.098,1.469,.025,.005,.064,.009,s*.17);
  }
  oval(skin,0,1.503,.114,.014,.026,.015);
  for(const s of [-1,1]){
    oval(0x794336,s*.014,1.453,.109,.016,.003,.004,s*(role===1 ? .04:.18));
    oval(0x9c604a,s*.014,1.486,.121,.006,.003,.004);
  }
  if(role===0)oval(hair,0,1.466,.111,.037,.007,.006);
  add(contour([[1.59,.126,.131],[1.615,.134,.144],[1.68,.124,.134],[1.724,.091,.108],[1.748,.044,.06],[1.751,0,0]],24),hat);
  oval(hat,0,1.595,.036,.152,.014,.198);
  oval(hat,0,1.69,0,.026,.071,.127);
  oval(0x20434a,0,1.647,.14,.028,.027,.006);
  oval(0xeaf7dc,0,1.647,.146,.017,.004,.002);
  oval(0xeaf7dc,0,1.647,.146,.004,.017,.002);
  return mergeGeometries(pieces).translate(0,eyesOnly?-1.524:-1.414,0);
}

export function crewShapes(root){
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
  const heads=[0,1,2].map(i=>batch(portrait(i),16,true));
  const jackets=[batch(vestGeometry(true),16,true),batch(vestGeometry(false),32,true)];
  const eyes=batch(portrait(0,true),48,true);
  const vest=batch(contour([[-.51,0,0],[-.5,.48,.47],[-.38,.49,.49],[-.19,.46,.45],[.14,.5,.52],[.34,.53,.46],[.44,.46,.38],[.5,.24,.31],[.51,0,0]]),48*3);
  const limb=batch(contour([[-.55,0,0],[-.49,.32,.32],[-.39,.41,.42],[-.25,.4,.39],[-.18,.45,.46],[.12,.49,.48],[.24,.47,.46],[.32,.51,.5],[.44,.46,.45],[.52,.29,.3],[.55,0,0]],12),48*8);
  const round=batch(new SphereGeometry(.5,12,8),48*36);
  const batches=[...heads,...jackets,eyes,vest,limb,round];
  return {vest,limb,round,heads,eyes,jackets,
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
      m.instanceMatrix.needsUpdate=true;
      if(m.instanceColor)m.instanceColor.needsUpdate=true;
    }}
  };
}
