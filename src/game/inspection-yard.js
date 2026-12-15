import * as T from 'three';
import {kit,contact} from './machine-yard.js';
import {soilTexture,concreteTexture} from '../textures.js';

export function inspectionYard(root){
  const {box:b,round:r,build}=kit(root);
  const steel=0x293c47, yellow=0xffb82e, silver=0xb8c6c6, blue=0x287b96;
  const deck=(map,w,d,y,n,color)=>{
    const texture=map.clone();
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.repeat.set(n,n*d/w);
    texture.needsUpdate=true;
    const m=new T.Mesh(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:texture,color}));
    m.position.y=y;m.receiveShadow=true;root.add(m);
  };
  deck(soilTexture(),58,56,-.146,13,0xd7c2ac);
  deck(concreteTexture(),9.6,5.6,.346,3,0xb8bcb9);
  contact(root,0,-.115,0,16,10,.88);
  contact(root,0,.36,.1,6,3.7,.94);
  contact(root,3.12,.36,.55,3.9,3,.95);
  const trees=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({flatShading:true}),44);
  const tree=new T.Object3D();
  let count=0;
  for(let x=-22;x<=22;x+=2.2){
    b(0x476273,x,1.18,-8,2.2,2.65,.15);
    for(let i=0;i<9;i++)b(0x3e5666,x-.99+i*.24,1.18,-7.91,.04,2.62,.05);
    b(silver,x-1.08,1.22,-7.88,.09,2.75,.13);
    b(yellow,x,.19,-7.87,2.2,.09,.06);
    b(silver,x,2.53,-8,2.21,.08,.23);
    const h=4+1.1*Math.cos(x*2.8);
    r(0x594833,x,h/2,-10,.16,.24,h);
    for(let j=0;j<2;j++){
      trees.setColorAt(count,new T.Color(j?0x446351:0x607951));
      tree.position.set(x+j,h+j*.9,-10-j);tree.scale.set(2,2.25,1.8);tree.rotation.y=x;tree.updateMatrix();trees.setMatrixAt(count++,tree.matrix);
    }
  }
  trees.count=count;root.add(trees);
  for(const side of [-1,1]){
    b(yellow,4.54*side,.36,0,.09,.02,5.03);
    for(let i=0;i<17;i++)b(0x856a50,side*5.65,-.136,i*.45-3,.65,.01,.085,.05);
    for(const z of [-3,2.9]){
      const x=side*5.03;
      b(steel,x,-.09,z,.55,.09,.55);
      r(0xe15c29,x,.24,z,.055,.225,.62);
      r(0xfff2da,x,.30,z,.102,.15,.14);
      contact(root,x,-.12,z,1.3,1.3);
    }
  }
  for(let i=0;i<8;i++){
    b(0x526575,-5,.01+i*.17,-5,5,.15,.94);
    b(silver,-5,.07+i*.17,-4.51,5,.035,.03);
  }
  for(const x of [-6,-4])b(0xc8a173,x,.64,-4.46,.11,1.45,.065);
  // Isolated base, hinged door, recessed meter and weather hood.
  for(const x of [-1.07,1.07]){
    b(steel,x,.42,0,.66,.14,.88);
    for(const s of [-1,1])r(silver,x+s*.24,.52,.32,.048,.048,.07);
  }
  b(steel,0,2.16,.816,2.39,2.35,.05);
  for(const y of [1.3,2.26,3.02])r(silver,-1.14,y,.94,.057,.057,.22);
  for(let i=0;i<5;i++)b(steel,-.36,1.29+i*.076,.934,1.04,.033,.04);
  for(let i=0;i<15;i++)b(0x58747a,-1.44+i*.205,3.778,0,.065,.09,2.19);
  b(silver,0,3.64,1.19,3.32,.14,.09);
  for(const x of [-.65,-.48,-.31,-.14,.03])b(silver,x,2.5,1.014,.08,.04,.025);
  const c=document.createElement('canvas');c.width=512;c.height=196;
  const g=c.getContext('2d');g.fillStyle='#f6be4b';g.fillRect(0,0,512,196);
  g.fillStyle='#172733';g.beginPath();g.moveTo(88,21);g.lineTo(16,163);g.lineTo(160,163);g.fill();
  g.fillStyle='#ffcf51';g.font='bold 92px Arial';g.fillText('!',73,148);
  g.fillStyle='#122431';g.font='bold 56px Microsoft YaHei';g.fillText('临时配电箱',180,86);
  g.font='bold 42px Arial';g.fillText('FSVC   /   01',184,151);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(1.3,.5),new T.MeshBasicMaterial({map:tex,toneMapped:false}));
  sign.position.set(-.28,2.02,.94);root.add(sign);
  // Open barrier, with a visible break at the left inspection point.
  for(const x of [-4.2,-2.42,1.64]){
    b(steel,x,.43,1.98,.52,.16,.52);
    r(steel,x,.96,1.98,.076,.076,1.19);
    r(yellow,x,1.47,1.98,.095,.095,.19);
    contact(root,x,.365,1.98,1.05,.9);
  }
  for(let i=0;i<16;i++)b(i%2?steel:yellow,-2.3+i*.254,1.18,1.98,.26,.15,.08);
  for(let i=0;i<5;i++)b(i%2?steel:yellow,-4.12+i*.125,1.18-i*.13,1.98,.19,.14,.08,0,-.81);
  // Motor housing, cooling ribs, mounting frame and fan grille.
  b(steel,3.12,.51,.53,1.85,.25,1.96);
  r(blue,3.12,1.17,.52,.61,.61,1.5,Math.PI/2);
  for(let i=0;i<9;i++)r(0x4b96aa,3.12,1.17,-.08+i*.145,.655,.655,.058,Math.PI/2);
  r(steel,3.12,1.17,1.31,.59,.59,.13,Math.PI/2);
  for(let i=-4;i<=4;i++)b(silver,3.12,1.17+i*.113,1.387,2*Math.sqrt(.28-(i*.113)**2),.036,.031);
  r(blue,3.12,1.17,1.42,.17,.17,.07,Math.PI/2);
  b(blue,3.12,1.86,.4,.72,.29,.72);
  b(steel,3.12,2.02,.4,.78,.07,.78);
  build();
}
