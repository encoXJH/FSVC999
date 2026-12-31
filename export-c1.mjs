import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const {BUILDINGS,DIORAMA,SITE,ux,uz}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/layout.js','utf8').replace('../campus-building-names.json',new URL('./campus-building-names.json',import.meta.url).href)).toString('base64'));
import fs from 'node:fs';
const src=fs.readFileSync('src/construction.js','utf8');
const make=new Function('THREE','mergeGeometries','clipMat',src.slice(src.indexOf('function buildNewCanteen'),src.indexOf('function buildPart('))+';return buildNewCanteen')(THREE,mergeGeometries,p=>new THREE.MeshStandardMaterial(p));
const b=BUILDINGS.find(x=>x.id==='new_canteen'),p=b.parts[0],hall=make(b,p,{});
const shape=new THREE.Shape(SITE.diningPlaza.poly.map(([x,y])=>new THREE.Vector2(ux(x)-p.cx,p.cz-uz(y))));
const paving=new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI/2).translate(0,.075,0),new THREE.MeshStandardMaterial({color:0xbeb6aa}));
hall.add(paving);
let file=fs.readFileSync('FSVC-Campus.glb'),size=file.readUInt32LE(12),d=JSON.parse(file.subarray(20,20+size)),bin=file.subarray(28+size);
const chunks=[bin];let off=bin.length;
function acc(a,k){
 const ar=new Float32Array(a),ix=d.bufferViews.push({buffer:0,byteOffset:off,byteLength:ar.byteLength,target:34962})-1;
 chunks.push(Buffer.from(ar.buffer));off+=ar.byteLength;
 const ac={bufferView:ix,componentType:5126,count:ar.length/3,type:'VEC3'};
 if(k==='POSITION'){
 const box=new THREE.Box3().setFromArray(ar);ac.min=box.min.toArray();ac.max=box.max.toArray();
 }
 return d.accessors.push(ac)-1;
}
const primitives=[];
for(const obj of hall.children){
 const geo=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry;
 geo.translate(p.cx-DIORAMA.x,17,p.cz-DIORAMA.z).scale(1/DIORAMA.size,1/DIORAMA.size,1/DIORAMA.size);
 const groups=Array.isArray(obj.material)?geo.groups:[{start:0,count:geo.attributes.position.count}];
 for(const g of groups){
 const mat=Array.isArray(obj.material)?obj.material[g.materialIndex]:obj.material;
 const material=d.materials.push({pbrMetallicRoughness:{baseColorFactor:[...mat.color.toArray(),1],metallicFactor:0,roughnessFactor:mat.roughness},doubleSided:true})-1;
 const attr=k=>geo.attributes[k].array.subarray(g.start*3,(g.start+g.count)*3);
 primitives.push({mode:4,material,attributes:{POSITION:acc(attr('position'),'POSITION'),NORMAL:acc(attr('normal'),'NORMAL')}});
 }
}
let mesh=d.meshes.push({primitives,name:'C-1 New Canteen'})-1;
const id=d.nodes.push({mesh,name:'15 新食堂 C-1'})-1;
d.nodes[d.scenes[0].nodes[0]].children.push(id);
d.buffers[0].byteLength=off;
const j=Buffer.from(JSON.stringify(d));const padded=Buffer.alloc(Math.ceil(j.length/4)*4,32);j.copy(padded);
const header=Buffer.alloc(20);file.copy(header,0,0,20);header.writeUInt32LE(28+padded.length+off,8);header.writeUInt32LE(padded.length,12);
const h=Buffer.alloc(8);h.writeUInt32LE(off,0);h.write('BIN',4);
fs.writeFileSync('FSVC-Campus-C1.glb',Buffer.concat([header,padded,h,...chunks]));
console.log(primitives.length,d.nodes.length,b.height);

