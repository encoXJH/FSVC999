// 斗杆末端的销轴为原点，+x 指向机身外侧，+z 沿销轴。反铲的斗齿朝机身。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HALF = 0.83;
const EAR = 0.41;
const PIN = { x: 0.51, y: 0.01 };
const BRACKET = 0.92;
const ROCKER = 0.83;
const LINK = 1.03;
const pitchFor = (open) => -0.46 + 1.64 * open;

function outer(s) {
  s.moveTo(-0.96, -1.06);
  s.lineTo(-0.03, -1.27);
  s.bezierCurveTo(0.54, -1.39, 0.88, -1.06, 0.79, -0.61);
  s.quadraticCurveTo(0.75, -0.37, 0.54, -0.21);
  s.lineTo(-0.16, -0.21);
}

function section(shape, z, depth, bevel = 0.012) {
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    curveSegments: 10,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelThickness: bevel,
    bevelSize: bevel,
  }).translate(0, 0, z);
}

function pin(x, y, z, r, w) {
  return new THREE.CylinderGeometry(r, r, w, 20)
    .rotateX(Math.PI / 2)
    .translate(x, y, z)
    .toNonIndexed();
}

function plate(x, y, z, w, h, d, angle = 0) {
  return new THREE.BoxGeometry(w, h, d).rotateZ(angle).translate(x, y, z).toNonIndexed();
}

function group(parent, parts, color, metalness = 0.21) {
  const mesh = new THREE.Mesh(
    mergeGeometries(parts),
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.56,
      metalness,
    }),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function tooth(z) {
  const g = new THREE.BoxGeometry(1, 1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const tip = p.getX(i) < 0;
    p.setXYZ(
      i,
      tip ? -1.37 : -0.82,
      (tip ? -0.96 : -1.06) + p.getY(i) * (tip ? 0.055 : 0.17),
      z + p.getZ(i) * (tip ? 0.125 : 0.22),
    );
  }
  g.computeVertexNormals();
  return g.toNonIndexed();
}

function makeLoad() {
  // 以斗口边缘为基准，土面中间隆起，四周收在侧板内。
  const g = new THREE.PlaneGeometry(1, 1, 14, 14);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5,
      v = p.getY(i) * 2;
    const rise = Math.sin(u * Math.PI) * (1 - v * v) * (0.34 + 0.04 * Math.sin(i * 13.73));
    p.setXYZ(i, -0.905 + u * 0.87 - rise * 0.39, -1.05 + u * 0.78 + rise, -v * (HALF - 0.065));
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({
      color: 0x96613c,
      flatShading: true,
      roughness: 1,
      side: THREE.DoubleSide,
    }),
  );
  m.receiveShadow = m.castShadow = true;
  m.visible = false;
  return m;
}

export function createBucket() {
  const bucket = new THREE.Group();
  bucket.name = 'excavator-bucket';
  const wall = new THREE.Shape();
  outer(wall);
  wall.lineTo(-0.13, -0.32);
  wall.lineTo(0.49, -0.32);
  wall.quadraticCurveTo(0.64, -0.45, 0.68, -0.63);
  wall.bezierCurveTo(0.75, -1.01, 0.46, -1.25, -0.01, -1.16);
  wall.lineTo(-0.94, -0.96);
  wall.closePath();

  const cheek = new THREE.Shape();
  outer(cheek);
  cheek.quadraticCurveTo(-0.5, -0.73, -0.96, -1.06);
  cheek.closePath();
  const ear = new THREE.Shape();
  ear.moveTo(-0.16, -0.235);
  ear.lineTo(-0.16, 0);
  ear.absarc(0, 0, 0.16, Math.PI, Math.PI / 2, true);
  ear.lineTo(PIN.x, PIN.y + 0.15);
  ear.absarc(PIN.x, PIN.y, 0.15, Math.PI / 2, -0.45, true);
  ear.lineTo(0.54, -0.235);
  ear.closePath();

  const sides = [],
    mounts = [],
    edge = [],
    caps = [];
  for (const sign of [-1, 1]) {
    sides.push(section(cheek, sign * HALF - 0.05, 0.1));
    mounts.push(section(ear, sign * EAR - 0.05, 0.1));
    edge.push(plate(-0.59, -0.81, sign * (HALF + 0.07), 0.84, 0.095, 0.055, 0.77));
    for (const t of [-0.25, 0.25]) {
      mounts.push(
        pin(-0.59 + t * Math.cos(0.77), -0.81 + t * Math.sin(0.77), sign * (HALF + 0.103), 0.029, 0.024),
      );
    }
    for (const pt of [{ x: 0, y: 0 }, PIN]) {
      mounts.push(pin(pt.x, pt.y, sign * (EAR + 0.05), 0.13, 0.065));
      caps.push(pin(pt.x, pt.y, sign * (EAR + 0.099), 0.078, 0.05));
    }
  }
  group(
    bucket,
    [section(wall, -HALF + 0.035, 2 * HALF - 0.07), plate(-0.92, -1.018, 0, 0.25, 0.14, 1.82, -0.2)],
    0x414e59,
  );
  group(bucket, sides, 0x52606b);
  group(bucket, mounts, 0x394752);
  group(bucket, [pin(0, 0, 0, 0.112, 1), pin(PIN.x, PIN.y, 0, 0.095, 1)], 0x465059);
  group(bucket, caps, 0xc3cbd0, 0.36);
  for (let i = -2; i <= 2; i++) edge.push(tooth(i * 0.355));
  group(bucket, edge, 0xa1acaf, 0.35);
  const load = makeLoad();
  bucket.add(load);

  // 只改变绕横向销轴的角度，斗壳本身不做拉伸。
  const rocker = new THREE.Group(),
    link = new THREE.Group();
  for (const [part, length, z, color] of [
    [rocker, ROCKER, 0.415, 0xe9a329],
    [link, LINK, 0.288, 0x657583],
  ]) {
    const bars = [];
    for (const sign of [-1, 1]) {
      bars.push(
        plate(length / 2, 0, z * sign, length, 0.18, 0.1),
        pin(0, 0, z * sign, 0.144, 0.13),
        pin(length, 0, z * sign, 0.144, 0.13),
      );
    }
    group(part, bars, color);
  }
  group(rocker, [pin(0, 0, 0, 0.085, 1.02), pin(ROCKER, 0, 0, 0.085, 1.02)], 0xb6c2c4);
  return { bucket, load, rocker, link };
}

// 在斗杆局部坐标内用两圆交点解连杆，中间的共用销轴也是活塞杆末端。
export function bucketPose(stickAngle, open) {
  const pitch = pitchFor(open);
  const rotation = pitch - stickAngle;
  const bx = PIN.x * Math.cos(rotation) - PIN.y * Math.sin(rotation);
  const by = PIN.x * Math.sin(rotation) + PIN.y * Math.cos(rotation);
  const dx = bx + BRACKET;
  const distance = Math.hypot(dx, by);
  const along = (ROCKER * ROCKER - LINK * LINK + distance * distance) / (2 * distance);
  const normal = Math.sqrt(Math.max(0, ROCKER * ROCKER - along * along));
  const x = -BRACKET + (dx * along - by * normal) / distance;
  const y = (by * along + dx * normal) / distance;
  return {
    rotation,
    baseX: -BRACKET,
    x,
    y,
    bx,
    by,
    rockerAngle: Math.atan2(y, x + BRACKET),
    linkAngle: Math.atan2(by - y, bx - x),
  };
}

// 保持斗底或最前端斗齿在标称斗高以上。抬臂后允许斗齿自然向下伸出。
export function bucketPinHeight(height, open) {
  const pitch = pitchFor(open);
  const toothDepth = 1.37 * Math.sin(pitch) + 0.99 * Math.cos(pitch);
  return Math.max(height + 1.47, toothDepth + 0.09);
}
// 从切削刃中心抛出土块，随后即使上车回转，空中的土也保持脱离时的坐标。
export function bucketLip(position, angle, open) {
  const a = pitchFor(open);
  const reach = position.reach - 0.92 * Math.cos(a) + 1.018 * Math.sin(a);
  const y = bucketPinHeight(position.y, open) - 0.92 * Math.sin(a) - 1.018 * Math.cos(a);
  return { x: reach * Math.cos(angle), y, z: reach * Math.sin(angle) };
}
