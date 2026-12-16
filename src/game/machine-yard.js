// 两个独立操作现场的近景物件。静态几何按材质合并，局部明暗不依赖全校阴影贴图的精度。
import { EXC_DUMP_REACH } from './data/config.js';
import { pileHeight } from './excavator-soil.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let shade;
export function contact(root, x, y, z, w, d, opacity = 0.56) {
  if (!shade) {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d'),
      v = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    v.addColorStop(0, '#000');
    v.addColorStop(0.5, '#000b');
    v.addColorStop(1, '#0000');
    g.fillStyle = v;
    g.fillRect(0, 0, 96, 96);
    shade = new T.CanvasTexture(c);
  }
  const m = new T.Mesh(
    new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: shade, color: 0x171011, transparent: true, depthWrite: false, opacity }),
  );
  m.position.set(x, y, z);
  root.add(m);
  return m;
}
export function kit(parent) {
  const bins = new Map();
  function add(color, g) {
    if (!bins.has(color)) bins.set(color, []);
    bins.get(color).push(g);
  }
  return {
    box(color, x, y, z, w, h, d, ry = 0, rz = 0) {
      add(color, new T.BoxGeometry(w, h, d).rotateZ(rz).rotateY(ry).translate(x, y, z));
    },
    round(color, x, y, z, top, bottom, len, rx = 0) {
      add(color, new T.CylinderGeometry(top, bottom, len, 16).rotateX(rx).translate(x, y, z));
    },
    build() {
      // All pieces share a finish. Bake the paint into vertices so details
      // (lights, rails, wheel nuts) don't add a draw call for every colour.
      const pieces = [];
      for (const [color, parts] of bins) {
        const tint = new T.Color(color);
        for (const g of parts) {
          const rgb = new Float32Array(g.attributes.position.count*3);
          for (let i=0;i<rgb.length;i+=3) tint.toArray(rgb,i);
          g.setAttribute('color',new T.BufferAttribute(rgb,3));
          pieces.push(g);
        }
      }
      if (pieces.length) {
        const m = new T.Mesh(mergeGeometries(pieces),new T.MeshStandardMaterial({vertexColors:true,roughness:.76}));
        m.receiveShadow = true;
        m.castShadow = true;
        parent.add(m);
      }
      bins.clear();
    },
  };
}

export function addYard(root, crane) {
  const o = new T.Group();
  root.add(o);
  if (!crane) o.rotation.y = Math.PI / 2;
  o.position.set(crane ? 14 : 0, crane ? 0.25 : 0.06, crane ? 4 : 0);
  const { box, round, build } = kit(o);
  const red = 0xe15f35,
    white = 0xf2eee1,
    dark = 0x384955,
    sand = 0xe3b551,
    blue = 0x466879;
  const n = crane ? 25 : 16;
  // 用远处的树列接住作业区边缘。
  const canopy = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ flatShading: true, roughness: 1 }),
    65,
  );
  const temp = new T.Object3D();
  for (let i = 0; i < 65; i++) {
    const x = (i - 32) * (crane ? 2.8 : 1.8) + 0.55 * Math.sin(i * 13),
      z = -n - 10 - 5 * Math.sin(i * 32);
    const h = (crane ? 10 : 5) + 1.8 * Math.sin(i * 13);
    temp.position.set(x, h * 0.86, z);
    temp.scale.set((crane ? 3.9 : 2.7) + 0.7 * Math.cos(i * 35), h * 0.57, 3.5);
    temp.rotation.y = i;
    temp.updateMatrix();
    canopy.setMatrixAt(i, temp.matrix);
    canopy.setColorAt(i, new T.Color([0x546951, 0x788549, 0x476457, 0x6a7955][i % 4]));
    box(0x594535, x, h * 0.3, z, 0.42, h * 0.6, 0.45);
  }
  o.add(canopy);
  const ridge = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshStandardMaterial({ roughness: 1, flatShading: true }),
    17,
  );
  for (let i = 0; i < 17; i++) {
    const h = (crane ? 15 : 7) + 3 * Math.sin(i * 14.2);
    temp.position.set((i - 8) * 14, -2, -n - 34 + Math.cos(i * 5) * 7);
    temp.scale.set(19, h, 17);
    temp.rotation.y = i;
    temp.updateMatrix();
    ridge.setMatrixAt(i, temp.matrix);
    ridge.setColorAt(i, new T.Color([0x66775d, 0x818661, 0x718572][i % 3]));
  }
  o.add(ridge);
  // 立柱、彩钢板、反光条和定距路锥
  for (let i = -n * 2; i <= n * 2; i += 4) {
    box(blue, i, 1.45, -n, 4, 2.9, 0.16);
    box(white, i, 2.88, -n, 4, 0.15, 0.22);
    box(white, i + 2, 1.45, -n + 0.14, 0.15, 3, 0.22);
    box(sand, i, 0.38, -n + 0.1, 4, 0.19, 0.07);
  }
  for (const side of [-1, 1]) {
    const x = side * (crane ? 19 : 15.65);
    for (let i = 0; i < 6; i++) {
      const z = i * (crane ? 5 : 3.5) - (crane ? 12 : 8);
      box(dark, x, 0.06, z, 0.7, 0.12, 0.7);
      round(red, x, 0.51, z, 0.07, 0.29, 0.88);
      round(white, x, 0.61, z, 0.14, 0.19, 0.2);
    }
    for (let i = 0; i < 5; i++) {
      const z = crane ? 16 : 9.4;
      const cx = side * ((crane ? 13 : 9) + i * 1.55);
      box(i % 2 ? white : red, cx, 0.44, z, 1.5, 0.85, 0.48);
      box(dark, cx, 0.12, z, 1.55, 0.23, 0.78);
    }
  }
  // 紧靠围挡的物资箱与钢管架
  for (const [x, z, color] of [
    [-11, -n + 3, blue],
    [-3, -n + 4, 0x9a4934],
    [12, -n + 2, blue],
  ]) {
    box(color, x, 1.33, z, 7.2, 2.6, 2.85);
    box(white, x, 2.69, z, 7.4, 0.13, 2.98);
    for (let i = -3.4; i <= 3.4; i += 0.34) box(color, x + i, 1.36, z + 1.47, 0.12, 2.47, 0.14);
    for (const s of [-1, 1]) box(dark, x + 3.61 * s, 1.34, z, 0.12, 2.62, 2.92);
    contact(o, x, 0.04, z, 12, 6);
  }
  for (const x of [-10, 7]) {
    const z = -n + 8;
    for (let i = -1; i <= 1; i++) box(0x7a5735, x + i * 2, 0.17, z, 0.4, 0.32, 2.8);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 5 - i; j++) {
        const cy = 0.58 + i * 0.47,
          cz = z + (j - 2 + i * 0.5) * 0.55;
        box(dark, x, cy, cz, 5.8, 0.4, 0.4);
        box(0x71818b, x, cy + 0.21, cz, 5.9, 0.09, 0.47);
      }
    contact(o, x, 0.03, z, 9, 5);
  }
  if (crane) {
    for (const x of [-6.7, 13.5]) for (let i = 0; i < 7; i++) box(sand, x, 0.032, i * 2 + 1, 0.16, 0.035, 1.28);
    for (let i = -2; i <= 2; i++) box(white, 4 + i * 3, 0.032, 13, 1.4, 0.035, 0.18);
    contact(o, 8, 0.035, -4, 30, 20, 0.8);
    contact(o, -14, 0.03, -4, 12, 12);
  } else {
    for (const side of [-1, 1])
      for (let i = 0; i < 72; i++) {
        const x = side * 1.3,
          z = 2 + i * 0.29;
        box(0x805b3f, x, 0.014, z, 0.81, 0.014, 0.08);
      }
    for (const z of [-1.16, 1.16])
      for (let i = 0; i < 52; i++) box(0x805b3f, 5 + i * 0.33, 0.014, z, 0.47, 0.012, 0.12, 0.14);
    contact(o, 0, 0.04, 0, 7, 10, 0.85);

  }
  build();
}

// 带起伏的分层土堆，近挖机一侧按取土次数逐渐削低。
export function earthPile(material) {
  const geometry = new T.PlaneGeometry(9.6, 9.6, 48, 48).rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, pileHeight(pos.getX(i), pos.getZ(i), 1));
  }
  geometry.computeVertexNormals();
  const heap = new T.Mesh(geometry, material);
  heap.receiveShadow = true;
  return heap;
}

export function soilBurst(root) {
  const count = 42,
    chunks = new T.InstancedMesh(
      new T.IcosahedronGeometry(1, 0),
      new T.MeshStandardMaterial({ roughness: 1, flatShading: true }),
      count,
    );
  const model = new T.Object3D();
  for (let i = 0; i < count; i++)
    chunks.setColorAt(i, new T.Color([0x684329, 0x95623e, 0xb98154, 0x73482e][i % 4]));
  chunks.frustumCulled = false;
  chunks.visible = false;
  root.add(chunks);
  const alpha=new Uint8Array(32*32*4);
  for(let i=0;i<1024;i++){
    const r=Math.hypot(i%32-15.5,(i>>5)-15.5)/16;
    alpha.set([255,255,255,255*Math.max(0,1-r*r)**3],i*4);
  }
  const mist=new T.DataTexture(alpha,32,32);
  mist.magFilter=T.LinearFilter;
  mist.needsUpdate=true;
  const dustMaterial=new T.SpriteMaterial({map:mist,color:0xc9a477,transparent:true,depthWrite:false});
  const dust=new T.Group();
  for(let i=0;i<6;i++) dust.add(new T.Sprite(dustMaterial));
  dust.visible=false;
  root.add(dust);
  let burst = null;
  return (session, p, events, dt, wet=0) => {
    if (!dt) {
      if (!session.elapsed) {
        dust.visible=false;
        burst = null;
        chunks.visible = false;
      }
      return;
    }
    if (events.dug || events.dumped || events.spilled) {
      burst = { p, wet, age: 0, dig: events.dug, truck: events.dumped };
    }
    if (!burst) return;
    burst.age += dt;
    let visible = 0;
    const a = burst.p;
    const age=burst.age-(burst.dig?0:.31);
    dust.visible=burst.wet<.5 && age>0 && age<.98;
    if(dust.visible){
      dustMaterial.opacity=.27*Math.sin(age*Math.PI)*(1-2*burst.wet);
      dust.children.forEach((sprite,i)=>{
        const r=.36+.65*age;
        sprite.position.set((burst.truck?0:a.x)+r*Math.sin(2.4*i)+age*.55,
          (burst.truck?2.25:Math.min(a.y,1.4))+.24+age*(.48+.12*i),
          (burst.truck?-EXC_DUMP_REACH:a.z)+r*Math.cos(2.4*i));
        sprite.scale.setScalar(.86+age*1.65);
      });
    }
    for (let i = 0; i < count; i++) {
      const t = burst.age - (i % 9) * 0.023;
      const u = i * 2.4,
        v = 0.6 + Math.sin(i * 34) * 0.34;
      const y = a.y + (burst.dig ? 2.1 * t - 6 * t * t : -7 * t * t);
      if (t < 0 || y < (burst.truck ? 1.85 : 0.12)) continue;
      const f = burst.truck ? Math.min(1, t * 1.75) : 0;
      model.position.set(
        a.x * (1 - f) + Math.cos(u) * v * (0.6 + t),
        y,
        a.z * (1 - f) - f * EXC_DUMP_REACH + Math.sin(u) * v * (0.75 + t),
      );
      model.rotation.set(i + t * 6, u, t * 7);
      model.scale.setScalar(0.1 + v * 0.16);
      model.updateMatrix();
      chunks.setMatrixAt(visible++, model.matrix);
    }
    chunks.visible = visible > 0;
    chunks.count = visible;
    chunks.instanceMatrix.needsUpdate = true;
    if (burst.age > 1.3) burst = null;
  };
}
