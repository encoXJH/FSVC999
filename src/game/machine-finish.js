import { CanvasTexture, RepeatWrapping, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// RoundedBoxGeometry is non-indexed. Merge the complete housing in one draw.
export function castHousing(parts,material) {
  const shapes=parts.map(([w,h,d,x,y,z,r])=>new RoundedBoxGeometry(w,h,d,2,r).translate(x,y,z));
  const mesh=new Mesh(mergeGeometries(shapes,false),material);
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

// Cool sky along the top of each pane, dark dashboard reflection below.
export function glazing(panes) {
  const sky=new Color(0x82bdcf), sill=new Color(0x102730);
  for(const g of panes){
    g.computeBoundingBox();
    const {min,max}=g.boundingBox, pos=g.attributes.position, rgb=[];
    for(let i=0;i<pos.count;i++){
      const h=(pos.getY(i)-min.y)/(max.y-min.y);
      const tint=sill.clone().lerp(sky,h*.82);
      rgb.push(tint.r,tint.g,tint.b);
    }
    g.setAttribute('color',new Float32BufferAttribute(rgb,3));
  }
  const glass=new MeshStandardMaterial({vertexColors:true,metalness:.2,roughness:.19,emissive:0x071519});
  glass.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eyeRay=normalize(vViewPosition);
      vec3 skyRay=inverseTransformDirection(reflect(-eyeRay,normal),viewMatrix);
      float rim=pow(1.0-clamp(dot(normal,eyeRay),0.,1.),3.);
      float horizon=smoothstep(-.07,.12,skyRay.y);
      outgoingLight=mix(outgoingLight,vec3(.38,.62,.75),(.12+.55*rim)*horizon);
      outgoingLight+=vec3(.086,.104,.123)*smoothstep(.9,1.,cos(13.*skyRay.y+skyRay.x*2.))*horizon;
      #include <opaque_fragment>`);
  };
  return new Mesh(mergeGeometries(panes,false),glass);
}

let surface;
export function enamel(color,roughness=.46,metalness=.29){
  if(!surface){
    // One deterministic tile for paint, fine scuffs and roughness. UVs move with the part.
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    const g=canvas.getContext('2d');
    let seed=14739;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    g.fillStyle='#f6f6f6';g.fillRect(0,0,512,512);
    for(let i=0;i<220;i++){
      const x=random()*512,y=random()*512,r=random()*46+2;
      const stain=g.createRadialGradient(x,y,0,x,y,r);
      stain.addColorStop(0,'rgba(62,48,27,.062)');stain.addColorStop(1,'rgba(62,48,27,0)');
      g.fillStyle=stain;g.fillRect(x-r,y-r,2*r,2*r);
    }
    for(let i=0;i<5100;i++){
      const x=random()*512,y=random()*512;
      const edge=Math.min(x,y,512-x,512-y);
      g.fillStyle=edge<8?'rgba(47,48,44,.55)':'rgba(63,46,28,.2)';
      g.fillRect(x,y,i%14===0?random()*10:1,random()*2);
    }
    surface=new CanvasTexture(canvas);
    surface.wrapS=surface.wrapT=RepeatWrapping;
    surface.anisotropy=4;
  }
  return new MeshStandardMaterial({color,map:surface,roughnessMap:surface,bumpMap:surface,bumpScale:.003,roughness,metalness});
}
