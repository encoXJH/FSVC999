import {campLife} from './game/camp-life.js';
import {roadEffects} from './game/road-effects.js';
import { fieldCrew } from './game/field-crew.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDINGS, SITE, ux, uz } from './layout.js';
import { facadeTextures, roofTexture, skeletonTexture, netTexture, latticeTexture, bannerTexture, acTexture, shipTextures, concreteTexture, soilTexture, pitWallTexture, rebarGridTexture, rebarTexture, plywoodTexture, hoardingTexture, containerTexture, corrugatedTexture, rand, canvas, tex } from './textures.js';

const ss = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lin = (x, a, b) => clamp01((x - a) / (b - a));

// Material whose fragments are clipped to a world-space Y range (min,max)
function clipMat(params, clip, extra = {}) {
  const m = new THREE.MeshStandardMaterial(params);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uClip = clip;
    if (extra.night) sh.uniforms.uNight = extra.night;
    if (extra.lit) sh.uniforms.uLit = extra.lit;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp; uniform vec2 uClip; ${extra.night ? 'uniform float uNight;' : ''} ${extra.lit ? 'uniform float uLit;' : ''}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(vWp.y<uClip.x||vWp.y>uClip.y) discard;');
    if(extra.facade){
      sh.uniforms.uFacadeSky=extra.facade.skyHorizon;
      sh.uniforms.uRainFilm=extra.facade.wet;
      // Only the blue-grey panes in the atlas take a view-dependent sky reflection.
      // Keep opaque mortar and stone matte, including in the construction reveal.
      sh.fragmentShader='uniform vec3 uFacadeSky; uniform float uRainFilm;\n'+sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float pane=smoothstep(.017,.091,diffuseColor.b-diffuseColor.r)
                    *(1.-smoothstep(.58,.88,diffuseColor.r));
          float splash=(1.-smoothstep(.1,2.8,vWp.y))*uRainFilm;
          diffuseColor.rgb*=1.-splash*.19*(1.-pane);
          roughnessFactor=mix(.87-.21*uRainFilm,.21-.06*uRainFilm,pane);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 eye=normalize(cameraPosition-vWp);
          vec3 n=normalize(cross(dFdx(vWp),dFdy(vWp)));
          float fresnel=pow(1.-clamp(abs(dot(n,eye)),0.,1.),3.);
          vec3 reflected=reflect(-eye,n);
          float horizon=smoothstep(-.15,.32,reflected.y);
          totalEmissiveRadiance+=pane*(.12+.41*fresnel)*(1.-uNight)*
            mix(vec3(.044,.071,.065),uFacadeSky,horizon);`);
    }
    if (extra.night) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\ntotalEmissiveRadiance*=uNight*${extra.lit ? 'uLit' : '1.'}*0.85;`);
  };
  m.customProgramCacheKey = () => (extra.facade ? 'facade' : 'clip') + (extra.night ? 'n' : '') + (extra.lit ? 'l' : '');
  return m;
}

// Box with facade-mapped sides (u in metres / uLen) and a roof cap. Groups: 0 sides, 1 top, 2 bottom
function facadeBox(w, d, h, uLen) {
  const pos = [], uv = [], nor = [], idx = [];
  const groups = [];
  const quad = (a, b, c, dd, n, uvs) => {
    const o = pos.length / 3;
    pos.push(...a, ...b, ...c, ...dd); nor.push(...n, ...n, ...n, ...n); uv.push(...uvs);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const x = w / 2, z = d / 2;
  let s0 = idx.length;
  quad([-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z], [0, 0, 1], [0, 0, w / uLen, 0, w / uLen, 1, 0, 1]);
  quad([x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z], [0, 0, -1], [0, 0, w / uLen, 0, w / uLen, 1, 0, 1]);
  quad([x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z], [1, 0, 0], [0, 0, d / uLen, 0, d / uLen, 1, 0, 1]);
  quad([-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z], [-1, 0, 0], [0, 0, d / uLen, 0, d / uLen, 1, 0, 1]);
  groups.push([s0, idx.length - s0, 0]); s0 = idx.length;
  quad([-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z], [0, 1, 0], [0, 0, w / 20, 0, w / 20, d / 20, 0, d / 20]);
  groups.push([s0, idx.length - s0, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  for (const [s, c, m] of groups) g.addGroup(s, c, m);
  return g;
}

const HIDDEN = new THREE.MeshBasicMaterial({ visible: false });
const BAY = { dormC: 14, podium: 22, castle: 30, gate: 30, atrium: 26, dorm: 15, arcade: 26, modern: 30, colorful: 28, gym: 34, stand: 20, ship: 20 };

const shared = {};
function sharedMats() {
  if (shared.ok) return shared;
  shared.ok = true;
  const conc = concreteTexture(), soil = soilTexture();
  shared.concrete = new THREE.MeshStandardMaterial({ map: conc, bumpMap: conc, bumpScale:.018, roughness: 0.94 });
  shared.dirt = new THREE.MeshStandardMaterial({ map: soil, bumpMap: soil, bumpScale:.045, roughness: 1 });
  shared.dirtDark = new THREE.MeshStandardMaterial({ map: soil, color: 0xb8a48c, roughness: 1 });
  // 坑内几乎全天在坑壁的阴影里，只有环境光；给一点自发光把坑底从"近乎全黑"拉回能看清土色
  shared.pitWall = new THREE.MeshStandardMaterial({ map: pitWallTexture(), emissiveMap: pitWallTexture(), emissive: 0xffffff, emissiveIntensity: 0.2, side: THREE.BackSide, roughness: 1 });
  shared.pitFloor = new THREE.MeshStandardMaterial({ map: soil, color: 0xd2bfa8, emissiveMap: soil, emissive: 0xffffff, emissiveIntensity: 0.22, side: THREE.BackSide, roughness: 1 });
  shared.mound = new THREE.MeshStandardMaterial({ map: soil, vertexColors: true, roughness: 1 });
  shared.rebarMat = new THREE.MeshStandardMaterial({ map: rebarGridTexture(), transparent: true, roughness: 0.7, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  shared.yellow = new THREE.MeshStandardMaterial({ color: 0xf0b323, roughness: 0.55, metalness: 0.15 });
  shared.dark = new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.7 });
  // 场景没有环境贴图，金属度高的玻璃只会发黑；用偏蓝的浅色加一点高光来表现反光
  shared.glass = new THREE.MeshStandardMaterial({ color: 0x5f86a8, roughness: 0.18, metalness: 0.25 });
  shared.white = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 });
  shared.blue = new THREE.MeshStandardMaterial({ color: 0x2c63b8, roughness: 0.6 });
  shared.red = new THREE.MeshStandardMaterial({ color: 0xc8352b, roughness: 0.6 });
  shared.rebar = new THREE.MeshStandardMaterial({ map: rebarTexture(), roughness: 0.6, metalness: 0.4 });
  shared.plywood = new THREE.MeshStandardMaterial({ map: plywoodTexture(), roughness: 0.9 });
  shared.paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 });
  shared.lamp = new THREE.MeshBasicMaterial({ color: 0xfff1cf, toneMapped: false });
  const lat = latticeTexture();
  shared.mast = new THREE.MeshStandardMaterial({ map: lat, alphaTest: 0.5, side: THREE.DoubleSide, color: 0xffffff, roughness: 0.6 });
  return shared;
}

// ---- small geometry helpers: parts are merged per material so a machine is a handful of draw calls
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m4.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one));
  return g;
}
function cyl(r, len, x, y, z, axis = 'y', seg = 10) {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  g.applyMatrix4(_m4.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0)), _one));
  return g;
}
function merged(parts, mat, shadow = true) {
  const m = new THREE.Mesh(mergeGeometries(parts, false), mat);
  m.castShadow = shadow; m.receiveShadow = shadow;
  return m;
}
// box whose UVs are in metres / tile, so shared tiling textures keep a constant texel density
function tileBox(w, h, d, tile = 12) {
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    if (ny > 0.5) uv.setXY(i, pos.getX(i) / tile, pos.getZ(i) / tile);
    else if (nx > 0.5) uv.setXY(i, pos.getZ(i) / tile, pos.getY(i) / tile);
    else uv.setXY(i, pos.getX(i) / tile, pos.getY(i) / tile);
  }
  return g;
}
function tilePlane(w, d, tile = 2) {
  const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile);
  return g;
}
// pit shell: four walls in one mesh (tiled every 14 m horizontally, the full depth once vertically) plus a floor.
// 侧壁和坑底分成两个网格而不是一个带 6 个材质组的盒子：材质组会把一次绘制拆成五次。
function pitGeometry(pw, pd) {
  const g = new THREE.BoxGeometry(pw, 1, pd);
  g.translate(0, -0.5, 0);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    if (ny > 0.5) uv.setXY(i, pos.getX(i) / 10, pos.getZ(i) / 10);
    else uv.setXY(i, (nx > 0.5 ? pos.getZ(i) : pos.getX(i)) / 14, pos.getY(i) + 1);
  }
  // keep the four side faces as one group and the floor (-y) as another; the top face is dropped
  const idx = g.index.array, wall = [], floor = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], ny = nor.getY(a);
    if (ny > 0.5) continue;
    (ny < -0.5 ? floor : wall).push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) out.setAttribute(name, g.attributes[name]);
  out.setIndex([...wall, ...floor]);
  out.addGroup(0, wall.length, 0);
  out.addGroup(wall.length, floor.length, 1);
  return out;
}
// crown beam around the pit mouth
function pitRimGeometry(pw, pd) {
  const t = 1.2, h = 0.45;
  return mergeGeometries([
    box(pw + 2 * t, h, t, 0, h / 2, pd / 2 + t / 2), box(pw + 2 * t, h, t, 0, h / 2, -pd / 2 - t / 2),
    box(t, h, pd, pw / 2 + t / 2, h / 2, 0), box(t, h, pd, -pw / 2 - t / 2, h / 2, 0),
  ], false);
}
// yellow edge-protection rails on the crown beam
function pitRailGeometry(pw, pd) {
  const parts = [], x = pw / 2 + 0.6, z = pd / 2 + 0.6, r = 0.13;
  for (const y of [0.75, 1.3]) {
    parts.push(box(2 * x, r, r, 0, y, z), box(2 * x, r, r, 0, y, -z), box(r, r, 2 * z, x, y, 0), box(r, r, 2 * z, -x, y, 0));
  }
  const nx = Math.max(2, Math.round((2 * x) / 6)), nz = Math.max(2, Math.round((2 * z) / 6));
  for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) parts.push(box(0.14, 1.0, 0.14, -x + (i * 2 * x) / nx, 0.95, s * z));
  for (let i = 1; i < nz; i++) for (const s of [-1, 1]) parts.push(box(0.14, 1.0, 0.14, s * x, 0.95, -z + (i * 2 * z) / nz));
  return mergeGeometries(parts, false);
}
// spoil heap: one tall heap and four lower ones, lumpy, lighter on top and darker at the foot
function moundGeometry() {
  if (shared.moundGeo) return shared.moundGeo;
  const hash = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
  const heap = (r, h, ox, oz, seed) => {
    const g = new THREE.ConeGeometry(r, h, 18, 6).toNonIndexed();
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), t = (y + h / 2) / h;
      const k = 1 + (hash(x * 3.1 + seed, y * 5.7, z * 4.3) - 0.5) * 0.34, flare = 1 + 0.3 * (1 - t) * (1 - t);
      pos.setXYZ(i, x * k * flare + ox, (y + h / 2) * (0.84 + 0.3 * hash(x * 2.3, seed, z * 2.9)), z * k * flare + oz);
    }
    for (let i = 0; i < pos.count; i += 3) {
      const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const v = (0.8 + 0.22 * Math.min(1, y)) * (0.94 + 0.12 * hash(pos.getX(i) * 9.1, y * 7.3, pos.getZ(i) * 5.7));
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = v * 1.04; col[(i + k) * 3 + 1] = v; col[(i + k) * 3 + 2] = v * 0.94; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  };
  shared.moundGeo = mergeGeometries([heap(0.78, 1, 0, 0, 1.7), heap(0.5, 0.62, 0.72, 0.18, 5.1), heap(0.46, 0.52, -0.58, 0.52, 9.3),
    heap(0.42, 0.46, -0.3, -0.74, 13.9), heap(0.36, 0.36, 0.5, -0.6, 21.4)], false);
  return shared.moundGeo;
}

// ---------------------------------------------------------------- tower crane
function makeCrane(height) {
  const S = sharedMats();
  const g = new THREE.Group();
  g.add(merged([box(5.4, 0.9, 5.4, 0, 0.45, 0)], S.concrete));                       // 基础承台
  const mastGeo = new THREE.BoxGeometry(2, 1, 2); mastGeo.translate(0, 0.5, 0);
  const mast = new THREE.Mesh(mastGeo, S.mast.clone());
  mast.material.map = S.mast.map.clone(); mast.material.map.repeat.set(1, height / 2); mast.material.map.needsUpdate = true;
  mast.scale.y = height; mast.castShadow = true;
  g.add(mast);
  const head = new THREE.Group(); head.position.y = height; g.add(head);
  const jibL = 50, cjL = 15;
  head.add(merged([box(3.4, 0.6, 3.4, 0, 0.3, 0), box(cjL, 1.0, 1.4, -cjL / 2, 2.6, 0), box(1.2, 7.4, 1.2, 0, 6.4, 0, 0, Math.PI / 4, 0)], S.yellow));   // 回转平台、平衡臂、塔帽
  head.add(merged([box(2.3, 2.3, 2.1, 2.0, 1.75, 1.45)], S.white));                   // 司机室
  head.add(merged([box(2.34, 1.15, 2.14, 2.0, 2.05, 1.45)], S.glass, false));
  head.add(merged([box(1.1, 1.5, 2.0, -cjL + 0.8, 1.5, 0), box(1.1, 1.5, 2.0, -cjL + 2.1, 1.5, 0), box(1.1, 1.5, 2.0, -cjL + 3.4, 1.5, 0)], S.concrete));   // 配重块
  const jibGeo = new THREE.BoxGeometry(jibL, 1.6, 1.6); jibGeo.translate(jibL / 2, 0, 0);
  const jibMat = S.mast.clone(); jibMat.map = S.mast.map.clone(); jibMat.map.repeat.set(jibL / 1.6, 1); jibMat.map.needsUpdate = true;
  const jib = new THREE.Mesh(jibGeo, jibMat); jib.position.y = 2.6; jib.castShadow = true; head.add(jib);
  // 拉杆：前拉杆到臂架前部，后拉杆到平衡臂端
  const rod = (ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, g = new THREE.CylinderGeometry(0.07, 0.07, Math.hypot(dx, dy), 5);
    g.applyMatrix4(_m4.makeRotationZ(Math.atan2(-dx, dy)));
    g.translate((ax + bx) / 2, (ay + by) / 2, 0);
    return g;
  };
  head.add(merged([rod(0, 10, jibL * 0.62, 3.4), rod(0, 10, -cjL * 0.82, 3.1)], S.dark, false));
  const trolley = new THREE.Group(); trolley.position.set(30, 2, 0); head.add(trolley);
  trolley.add(merged([box(1.6, 0.5, 1.8, 0, -0.3, 0)], S.dark, false));               // 小车
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 4), S.dark); cable.position.y = -0.5; trolley.add(cable);
  const load = new THREE.Group(); trolley.add(load);
  load.add(merged([box(0.7, 0.9, 0.5, 0, 0.5, 0)], S.yellow, false));                   // 吊钩滑轮组
  load.add(merged([box(5.4, 0.5, 1.3, 0, -0.2, 0)], S.rebar));                          // 吊着的钢筋束
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), S.lamp); lamp.position.set(0, 0, 0); head.add(lamp);
  const lamp2 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false }));
  lamp2.position.set(jibL, 3.4, 0); head.add(lamp2);
  g.userData = { mast, head, trolley, cable, load, lamps: [lamp, lamp2], height, jibL };
  return g;
}

// ---------------------------------------------------------------- excavator
// 整机按"行走机构 / 上车 / 动臂 / 斗杆 / 铲斗"五段建，每段按材质合并成一个网格：
// 颜色写进顶点色，所以一台机器只有 6 个 draw call，却能有履带板、链轮、油缸、斗齿这些细节。
// 深色件不用纯黑：场景只有半球环境光，背光面会压成一片死黑，看不出履带板和斗齿的层次
const PAINT = { yellow: 0xf0b323, dark: 0x6a6f76, black: 0x4a4d52, steel: 0xb4b9bf, white: 0xe9e9e6, orange: 0xff8a1e, lamp: 0xfff4d6, belt: 0x5a5d62 };
const _col = new THREE.Color();
function tint(geo, hex) {
  _col.set(hex);
  const n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = _col.r; a[i * 3 + 1] = _col.g; a[i * 3 + 2] = _col.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
// tapered box between two points of the XY plane: wa/wb in-plane thickness at a/b, da/db z width
function beamGeo(ax, ay, bx, by, wa, da, wb = wa, db = da, z = 0) {
  const len = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, bx - ax);
  const g = new THREE.BoxGeometry(1, len, 1); g.translate(0, len / 2, 0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const top = pos.getY(i) > len / 2;
    pos.setXYZ(i, pos.getX(i) * (top ? wb : wa), pos.getY(i), pos.getZ(i) * (top ? db : da));
  }
  g.applyMatrix4(_m4.compose(_v.set(ax, ay, z), _q.setFromEuler(_e.set(0, 0, ang - Math.PI / 2)), _one));
  g.computeVertexNormals();
  return g;
}
// hydraulic cylinder between two points: dark barrel, bright rod
function hyd(ax, ay, bx, by, r, z) {
  const mx = ax + (bx - ax) * 0.62, my = ay + (by - ay) * 0.62;
  return [tint(beamGeo(ax, ay, mx, my, r * 2, r * 2, r * 2, r * 2, z), PAINT.dark), tint(beamGeo(mx, my, bx, by, r * 1.1, r * 1.1, r * 1.1, r * 1.1, z), PAINT.steel)];
}
function excavatorGeos() {
  if (shared.excGeo) return shared.excGeo;
  const P = PAINT, t = tint;
  // 行走机构：两条履带（上下链轨、链轨板、驱动轮/引导轮）、履带架、回转支承
  const under = [t(box(2.5, 0.5, 1.9, 0, 0.72, 0), P.dark), t(cyl(0.98, 0.26, 0, 1.03, 0, 'y', 20), P.dark)];
  for (const sz of [-1.25, 1.25]) {
    under.push(t(box(3.3, 0.1, 0.7, 0, 0.9, sz), P.belt), t(box(3.3, 0.1, 0.7, 0, 0.06, sz), P.belt), t(box(3.3, 0.42, 0.46, 0, 0.48, sz * 0.8), P.dark));
    for (const ex of [-1.65, 1.65]) {
      under.push(t(cyl(0.45, 0.7, ex, 0.475, sz, 'z', 14), P.belt), t(cyl(0.22, 0.78, ex, 0.475, sz, 'z', 10), P.steel), t(cyl(0.09, 0.84, ex, 0.475, sz, 'z', 8), P.black));
      for (let k = -2; k <= 2; k++) {
        const a = (k / 2) * 1.1 + (ex > 0 ? 0 : Math.PI);
        under.push(t(box(0.2, 0.06, 0.74, ex + Math.cos(a) * 0.47, 0.475 + Math.sin(a) * 0.47, sz, 0, 0, a + Math.PI / 2), P.black));
      }
    }
    for (let i = 0; i < 12; i++) under.push(t(box(0.2, 0.06, 0.74, -1.54 + i * 0.28, 0.97, sz), P.black), t(box(0.2, 0.06, 0.74, -1.54 + i * 0.28, 0.02, sz), P.black));
    under.push(t(box(1.3, 0.1, 0.16, 0, 0.72, sz + Math.sign(sz) * 0.4), P.dark));
  }
  // 上车：平台、发动机罩、散热格栅、配重、油箱、驾驶室
  const upper = [
    t(box(4.6, 0.3, 3.0, -0.4, 0.15, 0), P.yellow), t(box(2.2, 1.35, 2.9, -1.5, 0.98, 0), P.yellow), t(box(1.8, 0.16, 2.5, -1.5, 1.73, 0), P.yellow), t(box(0.9, 0.06, 1.3, -1.5, 1.84, 0.5), P.dark),
    t(box(0.08, 0.9, 1.7, -2.62, 1.0, 0.3), P.black), t(box(1.0, 1.3, 2.2, -3.05, 0.95, 0), P.dark),
    t(box(1.3, 1.0, 1.05, 0.2, 0.8, -0.98), P.yellow), t(box(0.8, 0.1, 0.8, 0.2, 1.35, -0.98), P.dark),
    t(box(0.9, 1.0, 0.12, 1.5, 0.65, -0.13), P.dark), t(box(0.9, 1.0, 0.12, 1.5, 0.65, -0.97), P.dark),
    t(box(1.7, 0.95, 1.3, 0.5, 0.78, 0.85), P.white), t(box(1.8, 0.12, 1.42, 0.5, 2.46, 0.85), P.white), t(box(1.0, 0.06, 0.9, 0.5, 2.55, 0.85), P.dark),
    t(cyl(0.09, 0.18, -0.15, 2.6, 1.3, 'y', 10), P.orange), t(box(0.12, 0.14, 0.22, 1.38, 2.36, 0.4), P.lamp), t(box(0.12, 0.14, 0.22, 1.38, 2.36, 1.3), P.lamp),
    t(box(0.5, 0.07, 0.3, 0.9, 0.32, 1.62), P.dark), t(box(0.5, 0.07, 0.3, 0.9, 0.02, 1.62), P.dark),
    t(cyl(0.035, 1.3, 1.2, 0.95, 1.56, 'y', 6), P.steel), t(cyl(0.035, 1.3, 0.2, 0.95, 1.56, 'y', 6), P.steel), t(box(1.05, 0.06, 0.06, 0.7, 1.6, 1.56), P.steel),
    t(box(0.05, 0.28, 0.16, 1.5, 2.0, 1.55), P.black), t(cyl(0.025, 0.5, 1.42, 2.05, 1.5, 'x', 6), P.steel), t(box(0.06, 0.3, 0.08, 0.5, 1.05, 1.52), P.black),
    t(cyl(0.09, 0.95, -1.95, 2.25, -0.95, 'y', 10), P.black), t(cyl(0.14, 0.08, -1.95, 2.75, -0.95, 'y', 10), P.black),
  ];
  for (const [x, z] of [[-0.3, 0.25], [1.3, 0.25], [-0.3, 1.45], [1.3, 1.45]]) upper.push(t(box(0.1, 1.2, 0.1, x, 1.82, z), P.dark));
  for (const z of [-1.1, -0.6, 1.1]) upper.push(t(box(1.2, 0.05, 0.12, -1.5, 1.84, z), P.black));
  for (const s of [-1, 1]) upper.push(t(box(1.0, 1.3, 0.75, -2.9, 0.95, s * 1.28, 0, s * 0.6, 0), P.dark));
  // 动臂：两段折臂、销轴、两根动臂油缸、斗杆油缸、软管、臂灯
  const boom = [
    t(beamGeo(0, 0, 2.3, 2.0, 0.55, 0.6, 0.78, 0.6), P.yellow), t(beamGeo(2.3, 2.0, 4.6, 3.0, 0.78, 0.6, 0.46, 0.5), P.yellow), t(cyl(0.4, 0.62, 2.3, 2.0, 0, 'z', 12), P.yellow),
    t(cyl(0.3, 0.7, 0, 0, 0, 'z', 14), P.dark), t(cyl(0.26, 0.66, 4.6, 3.0, 0, 'z', 12), P.dark),
    ...hyd(0.45, -0.3, 1.75, 1.25, 0.13, 0.45), ...hyd(0.45, -0.3, 1.75, 1.25, 0.13, -0.45), ...hyd(2.2, 2.5, 4.6, 3.45, 0.13, 0),
    t(beamGeo(0.5, 0.7, 2.2, 2.35, 0.07, 0.07, 0.07, 0.07, 0.2), P.black), t(beamGeo(0.5, 0.7, 2.2, 2.35, 0.07, 0.07, 0.07, 0.07, -0.2), P.black),
    t(box(0.2, 0.16, 0.16, 2.5, 1.5, 0.36), P.lamp),
  ];
  // 斗杆：上端耳板接斗杆油缸，下端接铲斗，背面是铲斗油缸
  const stick = [
    t(beamGeo(0, 0.5, 0, -3.0, 0.62, 0.5, 0.36, 0.42), P.yellow), t(cyl(0.24, 0.6, 0, 0, 0, 'z', 12), P.dark), t(cyl(0.2, 0.52, 0, -3.0, 0, 'z', 12), P.dark),
    ...hyd(0.5, 0.3, 0.42, -2.25, 0.12, 0),
  ];
  // 铲斗：弧形斗壁、两侧板、刃板、斗齿、连杆
  const prof = [[0, 0], [0.42, -0.75], [0.12, -1.22], [-0.82, -1.02], [-0.5, -0.05]];
  const shell = (i) => t(beamGeo(prof[i][0], prof[i][1], prof[i + 1][0], prof[i + 1][1], 0.07, 1.1, 0.07, 1.1), P.dark);
  const side = (z) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(prof.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.06, bevelEnabled: false }); g.translate(0, 0, z); return t(g, P.dark); };
  const bucket = [shell(0), shell(1), shell(2), t(beamGeo(0, 0, -0.5, -0.05, 0.1, 1.1), P.dark), side(0.5), side(-0.56), t(beamGeo(-0.72, -1.05, -0.94, -1.0, 0.1, 1.16), P.steel),
    t(box(0.5, 0.34, 0.07, -0.02, 0.05, 0.36), P.dark), t(box(0.5, 0.34, 0.07, -0.02, 0.05, -0.36), P.dark), t(box(0.3, 0.3, 0.07, -0.5, 0.0, 0.36), P.dark), t(box(0.3, 0.3, 0.07, -0.5, 0.0, -0.36), P.dark),
    t(beamGeo(-0.5, 0.0, 0.1, 0.62, 0.09, 0.06, 0.09, 0.06, 0.36), P.steel), t(beamGeo(-0.5, 0.0, 0.1, 0.62, 0.09, 0.06, 0.09, 0.06, -0.36), P.steel)];
  for (let k = -2; k <= 2; k++) bucket.push(t(beamGeo(-0.9, -1.0, -1.24, -0.93, 0.13, 0.15, 0.04, 0.1, k * 0.23), P.steel));
  const flat = (parts) => mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)), false);
  // 远景用的简化整机（坐标相对上车回转中心）：全场有六十多台挖掘机同时在基坑里，远看只是一个小黄点，
  // 细节版放在远处是白费三角形和绘制调用
  const far = [
    t(box(4.6, 0.95, 3.2, 0, -0.67, 0), P.dark), t(box(4.5, 1.5, 2.9, -0.9, 0.8, 0), P.yellow), t(box(1.6, 1.9, 1.25, 0.7, 1.45, 0.85), P.white),
    t(beamGeo(1.5, 1.0, 6.1, 4.0, 0.7, 0.6, 0.5, 0.5, -0.55), P.yellow), t(beamGeo(6.1, 4.0, 7.15, 0.85, 0.5, 0.45, 0.36, 0.4, -0.55), P.yellow),
    t(box(1.2, 0.95, 1.1, 7.15, 0.35, -0.55), P.dark),
  ];
  shared.excGeo = { under: flat(under), upper: flat(upper), boom: flat(boom), stick: flat(stick), bucket: flat(bucket), far: flat(far), glass: box(1.62, 1.18, 1.22, 0.5, 1.84, 0.85) };
  return shared.excGeo;
}
// 镜头到挖掘机小于这个距离（米）才用细节版。游戏默认机位离最近的基坑约 390m，总览时全部用简化版；
// 玩家推近镜头或镜头对准某个工区（半径 150–260m）时，范围内的挖掘机换成细节版。
const EXC_NEAR = 300;
function makeExcavator() {
  const S = sharedMats();
  const G = excavatorGeos();
  const g = new THREE.Group();
  const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = mat !== S.glass; return m; };
  const under = mesh(G.under, S.paint); g.add(under);
  const body = new THREE.Group(); body.position.y = 1.15; g.add(body);
  const near = new THREE.Group(); body.add(near);
  near.add(mesh(G.upper, S.paint), mesh(G.glass, S.glass));
  const arm = new THREE.Group(); arm.position.set(1.5, 1.0, -0.55); near.add(arm);
  arm.add(mesh(G.boom, S.paint));
  const stick = new THREE.Group(); stick.position.set(4.6, 3.0, 0); stick.rotation.z = -0.35; arm.add(stick);
  stick.add(mesh(G.stick, S.paint));
  const bucket = new THREE.Group(); bucket.position.set(0, -3.0, 0); stick.add(bucket);
  bucket.add(mesh(G.bucket, S.paint));
  // 简化版跟着上车转，机身和斗杆的大致姿态一致
  const far = mesh(G.far, S.paint); far.visible = false; body.add(far);
  g.scale.setScalar(1.1);
  g.userData = { body, arm, stick, bucket, under, near, far, isNear: true, wp: new THREE.Vector3() };
  return g;
}
// 按镜头距离切换细节：只改可见性。游戏里阴影是缓存的，所以切换后要告诉调用方重算一次阴影。
function updateExcavatorLOD(exc, camera) {
  const near = camera.position.distanceToSquared(exc.userData.wp) < EXC_NEAR * EXC_NEAR;
  if (near === exc.userData.isNear) return false;
  exc.userData.isNear = near;
  exc.userData.under.visible = near;
  exc.userData.near.visible = near;
  exc.userData.far.visible = !near;
  return true;
}
// 场景里有相机时（update 的 env.camera）逐台切换；没有相机时全部用细节版。返回是否有机器换了细节级别。
function updateExcavators(excavators, camera) {
  if (!camera) return false;
  let changed = false;
  for (const exc of excavators) if (exc.visible && updateExcavatorLOD(exc, camera)) changed = true;
  return changed;
}
function makeTruck(color) {
  const S = sharedMats();
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1 });
  // 货厢：底板 + 两侧板 + 后板 + 前挡板
  g.add(merged([box(5.6, 0.35, 2.5, -1.2, 1.25, 0), box(5.6, 1.3, 0.14, -1.2, 2.05, 1.2), box(5.6, 1.3, 0.14, -1.2, 2.05, -1.2),
    box(0.14, 1.3, 2.5, -3.95, 2.05, 0), box(0.14, 1.6, 2.5, 1.55, 2.2, 0)], paint));
  g.add(merged([box(2.0, 1.9, 2.4, 2.7, 1.95, 0)], S.white));
  g.add(merged([box(2.04, 0.8, 2.44, 2.7, 2.35, 0)], S.glass, false));
  const dark = [box(8.0, 0.5, 2.0, 0, 0.85, 0)];
  for (const wx of [-3.0, -1.6, 2.7]) for (const wz of [-1.1, 1.1]) dark.push(cyl(0.55, 0.45, wx, 0.55, wz, 'z', 24));
  const trim=[];
  for(const side of [-1,1]){
    dark.push(box(.09,.45,.21,3.39,2.36,side*1.43),box(.08,.08,.4,3.39,2.55,side*1.29));
    trim.push(box(5.67,.09,.13,-1.2,2.71,side*1.23));
    for(let j=0;j<6;j++)trim.push(box(.085,1.24,.079,-3.8+j*1.04,2.06,side*1.29));
    for(const wx of [-3,-1.6,2.7])trim.push(cyl(.285,.06,wx,.55,1.328*side,'z',20));
  }
  for(let i=0;i<4;i++)dark.push(box(.09,.065,1.25,3.71,1.34+i*.103,0));
  trim.push(box(2.21,.09,2.56,2.68,2.98,0));
  for(const side of [-1,1]){
    dark.push(box(.11,.88,.11,3.69,2.35,side*1.18),box(.08,.86,.1,2.26,2.35,side*1.22));
    trim.push(box(.12,.11,.6,3.74,1.14,side*.78));
    for(const x of [-3,-1.6,2.7]){
      dark.push(cyl(.13,.052,x,.55,1.37*side,'z',12));
    }
  }
  g.add(merged(trim,S.white));
  g.add(merged(dark, S.dark));
  const hl = merged([box(0.1, 0.3, 0.5, 3.72, 1.3, 0.8), box(0.1, 0.3, 0.5, 3.72, 1.3, -0.8)], S.lamp, false); g.add(hl);
  g.userData.hl = hl;
  return g;
}

// ---------------------------------------------------------------- building
function makeShip(p, u) {
  const A = shipTextures();
  const details = new THREE.Group();
  const L = p.w / 2, W = p.d / 2;
  const woodMat = clipMat({ map: A.wood, normalMap: A.woodNormal, normalScale: new THREE.Vector2(1.25, 1.25), roughness: 0.9, metalness: 0.01 }, u.faClip);
  const ribMat = clipMat({ color: 0x513929, roughness: 0.9 }, u.faClip);
  const railMat = clipMat({ color: 0x65472f, roughness: 0.86 }, u.roofClip);
  const mastMat = clipMat({ color: 0x4f3d2d, roughness: 0.82 }, u.roofClip);
  const ropeMat = clipMat({ color: 0x40382d, roughness: 1 }, u.roofClip);
  const sailMat = clipMat({ map: A.sail, side: THREE.DoubleSide, roughness: 0.96, emissive: 0x7d6747, emissiveIntensity: 0.45 }, u.roofClip);
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
  const up = new THREE.Vector3(0, 1, 0);
  const beam = (a, b, r, mat, parent = details) => {
    const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
    const m = new THREE.Mesh(beamGeo, mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(up, dir.normalize());
    m.scale.set(r, len, r); parent.add(m);
    return m;
  };

  // A bluff, raked Chinese-junk bow and a rounded stern replace the old pointed boat silhouette.
  const outline = [
    [-1, -0.7], [-0.65, -0.9], [-0.2, -1], [0.35, -0.98], [0.72, -0.9], [0.9, -0.82], [1, -0.75],
    [1, 0.75], [0.9, 0.82], [0.72, 0.9], [0.35, 0.98], [-0.2, 1], [-0.65, 0.9], [-1, 0.7],
  ].map(([x, z]) => {
    const bow = Math.max(0, x), stern = Math.max(0, -x);
    return { x: x * L, z: z * W, top: 7.8 + 2.6 * bow ** 3 + 0.8 * stern ** 2 };
  });
  const levels = [
    { f: 0, w: 0.55, bow: -1.7, stern: 0.84 },
    { f: 0.16, w: 0.78, bow: -1.1, stern: 0.92 },
    { f: 0.45, w: 0.94, bow: -0.55, stern: 0.98 },
    { f: 0.76, w: 1, bow: -0.1, stern: 1 },
    { f: 1, w: 1.015, bow: 0.15, stern: 1.015 },
  ];
  const rings = levels.map((lv) => outline.map((o) => {
    const bow = Math.max(0, o.x / L), stern = o.x < 0 ? lv.stern : 1;
    return new THREE.Vector3(o.x * stern + lv.bow * bow * bow, 0.12 + (o.top - 0.12) * lv.f, o.z * lv.w);
  }));
  const pos = [], uv = [], idx = [], cum = [0];
  for (let i = 1; i < outline.length; i++) cum[i] = cum[i - 1] + Math.hypot(outline[i].x - outline[i - 1].x, outline[i].z - outline[i - 1].z);
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    const a = rings[k][i], b = rings[k][j], c = rings[k + 1][j], d = rings[k + 1][i];
    const u0 = cum[i] / 14, u1 = (cum[i] + Math.hypot(outline[j].x - outline[i].x, outline[j].z - outline[i].z)) / 14;
    const o = pos.length / 3;
    pos.push(a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z, b.x, b.y, b.z);
    uv.push(u0, a.y / 10.4, u0, d.y / 10.4, u1, c.y / 10.4, u1, b.y / 10.4);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  hullGeo.setIndex(idx); hullGeo.computeVertexNormals();
  const hull = new THREE.Mesh(hullGeo, woodMat);

  // Exposed oak ribs follow the changing hull section.
  for (let i = 0; i < outline.length; i++) beam(rings[1][i], rings[4][i], 0.105, ribMat);

  const deckShape = new THREE.Shape();
  outline.forEach((o, i) => (i ? deckShape.lineTo(o.x, o.z) : deckShape.moveTo(o.x, o.z)));
  deckShape.closePath();
  const deckGeo = new THREE.ShapeGeometry(deckShape); deckGeo.rotateX(-Math.PI / 2);
  const deck = new THREE.Mesh(deckGeo, clipMat({ map: A.deck, roughness: 0.9 }, u.roofClip));
  deck.position.y = 7.72; details.add(deck);

  // Continuous timber bulwark rails, with closely spaced upright balusters.
  const posts = [];
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length, a = rings[4][i], b = rings[4][j];
    const len = a.distanceTo(b), n = Math.max(1, Math.ceil(len / 1.15));
    for (let k = 0; k < n; k++) posts.push({ p: new THREE.Vector3().lerpVectors(a, b, k / n), h: i === 6 ? 1.35 : 1.15 });
    beam(a.clone().add(new THREE.Vector3(0, 1.08, 0)), b.clone().add(new THREE.Vector3(0, 1.08, 0)), 0.085, railMat);
    beam(a.clone().add(new THREE.Vector3(0, 0.47, 0)), b.clone().add(new THREE.Vector3(0, 0.47, 0)), 0.052, railMat);
  }
  const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 1, 0.16), railMat, posts.length);
  posts.forEach((o, i) => postMesh.setMatrixAt(i, new THREE.Matrix4().compose(
    o.p.clone().add(new THREE.Vector3(0, o.h / 2, 0)), new THREE.Quaternion(), new THREE.Vector3(1, o.h, 1))));
  details.add(postMesh);

  // Dark recessed entrance and its raked timber jambs on the bow.
  const bowStops = rings.map((r) => ({ x: r[6].x, y: r[6].y }));
  const bowX = (y) => {
    for (let i = 0; i < bowStops.length - 1; i++) {
      const a = bowStops[i], b = bowStops[i + 1];
      if (y <= b.y) return lerp(a.x, b.x, clamp01((y - a.y) / (b.y - a.y)));
    }
    return bowStops[bowStops.length - 1].x;
  };
  const bowQuad = (z0, z1, y0, y1, mat, offset = 0.05) => {
    const ys = [y0, ...bowStops.map((s) => s.y).filter((y) => y > y0 && y < y1), y1];
    const pp = [], uu = [], ii = [];
    for (let k = 0; k < ys.length - 1; k++) {
      const a = ys[k], b = ys[k + 1], o = pp.length / 3;
      pp.push(bowX(a) + offset, a, z0, bowX(b) + offset, b, z0, bowX(b) + offset, b, z1, bowX(a) + offset, a, z1);
      uu.push(0, (a - y0) / (y1 - y0), 0, (b - y0) / (y1 - y0), 1, (b - y0) / (y1 - y0), 1, (a - y0) / (y1 - y0));
      ii.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uu, 2));
    geo.setIndex(ii); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); details.add(m); return m;
  };
  const portalMat = clipMat({ color: 0x1c2422, side: THREE.DoubleSide, roughness: 1 }, u.faClip);
  bowQuad(-1.75, 1.75, 0.3, 4.15, portalMat, 0.035);
  for (const s of [-1, 1]) beam(
    new THREE.Vector3(bowX(0.3) + 0.16, 0.3, s * 1.85),
    new THREE.Vector3(bowX(4.2) + 0.16, 4.2, s * 1.28), 0.18, ribMat);
  beam(new THREE.Vector3(bowX(4.2) + 0.16, 4.2, -1.35), new THREE.Vector3(bowX(4.2) + 0.16, 4.2, 1.35), 0.16, ribMat);
  const dragonMat = clipMat({ map: A.dragon, emissiveMap: A.dragon, emissive: 0xffffff, emissiveIntensity: 0.28, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -4 }, u.faClip);
  bowQuad(-2.25, 2.25, 5.15, 9.45, dragonMat, 0.065);

  // Small pale-rimmed portholes visible on the real hull beside the bow.
  const rimMat = clipMat({ color: 0xd2c5a7, roughness: 0.62, metalness: 0.18 }, u.faClip);
  const glassMat = clipMat({ color: 0x213336, roughness: 0.3, metalness: 0.25, side: THREE.DoubleSide }, u.faClip);
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.075, 8, 24), rimMat);
    rim.position.set(L * 0.5, 5.55, s * (W * 0.93 + 0.08)); details.add(rim);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), glassMat);
    glass.position.copy(rim.position); glass.position.z += s * 0.015;
    if (s < 0) glass.rotation.y = Math.PI; details.add(glass);
  }

  // Deck hatch and a compact capstan reward the closer aerial views.
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.22, 1.9), railMat);
  hatch.position.set(-L * 0.3, 7.84, 0); details.add(hatch);
  for (let k = 0; k < 9; k++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.11), mastMat);
    slat.position.set(-L * 0.3, 8, -0.78 + k * 0.195); details.add(slat);
  }
  const capstan = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.48, 1.05, 10), railMat);
  capstan.position.set(-L * 0.72, 8.25, 0); details.add(capstan);
  beam(new THREE.Vector3(-L * 0.72 - 0.85, 8.72, 0), new THREE.Vector3(-L * 0.72 + 0.85, 8.72, 0), 0.065, mastMat);
  beam(new THREE.Vector3(-L * 0.72, 8.72, -0.85), new THREE.Vector3(-L * 0.72, 8.72, 0.85), 0.065, mastMat);

  // Three lug sails: stitched cloth, curved belly, full-width bamboo battens and working rigging.
  const sailPoint = (cx, base, width, height, belly, u0, v) => {
    const taper = 0.9 + 0.1 * v;
    return new THREE.Vector3(
      cx + belly * Math.sin(Math.PI * u0) * Math.sin(Math.PI * v),
      base + v * height + 0.16 * Math.sin(Math.PI * u0) * Math.sin(Math.PI * v),
      (u0 - 0.5) * width * taper);
  };
  const addSail = (cx, base, width, height, belly, battens) => {
    const pos2 = [], uv2 = [], idx2 = [], NU = 12, NV = 14;
    for (let v = 0; v <= NV; v++) for (let i = 0; i <= NU; i++) {
      const pt = sailPoint(cx, base, width, height, belly, i / NU, v / NV);
      pos2.push(pt.x, pt.y, pt.z); uv2.push(i / NU, v / NV);
    }
    for (let v = 0; v < NV; v++) for (let i = 0; i < NU; i++) {
      const a = v * (NU + 1) + i, b = a + 1, d = a + NU + 1, c = d + 1;
      idx2.push(a, b, c, a, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv2, 2));
    geo.setIndex(idx2); geo.computeVertexNormals();
    details.add(new THREE.Mesh(geo, sailMat));
    for (let k = 0; k < battens; k++) {
      const v = k / (battens - 1), pts = [];
      for (let i = 0; i <= 8; i++) pts.push(sailPoint(cx + 0.025, base, width, height, belly, i / 8, v));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, k === 0 || k === battens - 1 ? 0.085 : 0.045, 5, false), mastMat);
      details.add(tube);
    }
    for (const u0 of [0, 1]) {
      const pts = [];
      for (let i = 0; i <= 10; i++) pts.push(sailPoint(cx + 0.02, base, width, height, belly, u0, i / 10));
      details.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.028, 5, false), ropeMat));
    }
  };
  const mastDefs = [
    { x: -L * 0.43, top: 23.4, base: 10.9, width: 7.7, height: 8.8, belly: 0.48, battens: 7 },
    { x: -L * 0.08, top: 30, base: 11.5, width: 11.2, height: 13.4, belly: 0.78, battens: 9 },
    { x: L * 0.39, top: 25.7, base: 10.9, width: 8.8, height: 10.3, belly: 0.58, battens: 8 },
  ];
  for (const m of mastDefs) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.25, m.top - 7.65, 9), mastMat);
    mast.position.set(m.x - 0.12, (m.top + 7.65) / 2, 0); details.add(mast);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.46, 0.42, 8), mastMat);
    cap.position.set(m.x - 0.12, m.top - 0.35, 0); details.add(cap);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.3, 8), railMat);
    collar.position.set(m.x - 0.12, 7.87, 0); details.add(collar);
    addSail(m.x, m.base, m.width, m.height, m.belly, m.battens);
    const mastTop = new THREE.Vector3(m.x - 0.12, m.top - 0.45, 0);
    for (const side of [-1, 1]) {
      beam(mastTop, sailPoint(m.x, m.base, m.width, m.height, m.belly, side < 0 ? 0 : 1, 1), 0.025, ropeMat);
      beam(mastTop, new THREE.Vector3(L * 0.84, 8.75, side * W * 0.56), 0.026, ropeMat);
      beam(mastTop, new THREE.Vector3(-L * 0.88, 8.55, side * W * 0.5), 0.024, ropeMat);
    }
  }

  details.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { hull, details };
}

// ---------------------------------------------------------------- canteen
// 按世界尺度给石材贴图投影 UV（每个三角面取法线主轴），单位 tile 米。
function stoneUV(g, tile = 2.4) {
  const p = g.getAttribute('position'), uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const ax = Math.abs((p.getY(i + 1) - p.getY(i)) * (p.getZ(i + 2) - p.getZ(i)) - (p.getZ(i + 1) - p.getZ(i)) * (p.getY(i + 2) - p.getY(i)));
    const ay = Math.abs((p.getZ(i + 1) - p.getZ(i)) * (p.getX(i + 2) - p.getX(i)) - (p.getX(i + 1) - p.getX(i)) * (p.getZ(i + 2) - p.getZ(i)));
    const az = Math.abs((p.getX(i + 1) - p.getX(i)) * (p.getY(i + 2) - p.getY(i)) - (p.getY(i + 1) - p.getY(i)) * (p.getX(i + 2) - p.getX(i)));
    for (let k = 0; k < 3; k++) {
      const v = i + k;
      let cu, cv;
      if (ay >= ax && ay >= az) { cu = p.getX(v); cv = p.getZ(v); }
      else if (ax >= az) { cu = p.getZ(v); cv = p.getY(v); }
      else { cu = p.getX(v); cv = p.getY(v); }
      uv[v * 2] = cu / tile; uv[v * 2 + 1] = cv / tile;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// 花岗岩面板：错缝排布、细微色差与石粒斑点，画布对应 2.4m × 2.4m。
const graniteCache = new Map();
// Shared by the finished campus and the first-day-of-school shot.
function buildGateCourt(gate) {
  const paving = graniteTexture([191, 181, 163]).clone();
  paving.repeat.set(15, 10);
  paving.needsUpdate = true;
  const court = new THREE.Mesh(new THREE.PlaneGeometry(72, 48),
    new THREE.MeshStandardMaterial({ map: paving, roughness: .82 }));
  court.rotation.x = -Math.PI / 2;
  court.position.set(0, .042, 24);
  court.receiveShadow = true;
  gate.add(court);

  const trims = [], shrubs = [];
  for (const side of [-1,1]) {
    for (const x of [7.2, 14.4, 33.6]) {
      trims.push([side*x, .051, 24, .42, .012, 48, 0x716866],
        [side*(x-.32), .051, 24, .10, .012, 48, 0xeed8a6]);
    }
    for (const z of [4.8, 19.2, 33.6, 45.6]) {
      trims.push([side*18,.051,z,36,.012,.26,0x82766c]);
    }
    for (const z of [10, 26, 40]) {
      const x = side*22;
      trims.push([x,.31,z,11.6,.54,3.7,0x8d736a], [x,.62,z,12,.14,4,0xd6c7ac],
        [x,.71,z,11.5,.06,3.5,0x483731]);
      for (let i=-6; i<=6; i++) {
        shrubs.push([x+i*.83, .89, z-.38, 1.7, 1.1+.26*Math.cos(i*1.7), 2.25,
          [0x45613a,0x607c42,0x526731][(i+6)%3]]);
        for (const dz of [-1,1]) shrubs.push([x+i*.82, .92, z+dz*1.29, .98,.55,.82,
          i%3 ? 0x91a14e : 0xc27258]);
      }
    }
  }
  const dummy = new THREE.Object3D();
  for (const [items, geo] of [[trims,new THREE.BoxGeometry()], [shrubs,new THREE.IcosahedronGeometry(.5,1)]]) {
    const batch = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({roughness:.91}), items.length);
    items.forEach(([x,y,z,w,h,d,color], i) => {
      dummy.position.set(x,y,z);
      dummy.scale.set(w,h,d);
      dummy.updateMatrix();
      batch.setMatrixAt(i,dummy.matrix);
      batch.setColorAt(i,new THREE.Color(color));
    });
    batch.castShadow = batch.receiveShadow = true;
    gate.add(batch);
  }
}

function graniteTexture(rgb = [170, 126, 111], seed = 20241125) {
  const key = rgb.join();
  if (graniteCache.has(key)) return graniteCache.get(key);
  const [c, g] = canvas(256, 256);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let row = 0; row < 4; row++) for (let col = -1; col < 3; col++) {
    const v = Math.round((rnd() - 0.5) * 16);
    g.fillStyle = `rgb(${rgb[0] + v},${rgb[1] + v},${rgb[2] + v})`;
    g.fillRect(col * 128 + (row % 2) * 64, row * 64, 128, 64);
  }
  for (let i = 0; i < 3200; i++) {
    g.fillStyle = `rgba(${rnd() < 0.5 ? '70,44,36' : '240,220,206'},${0.05 + rnd() * 0.12})`;
    g.fillRect(rnd() * 256, rnd() * 256, 1, 1);
  }
  g.strokeStyle = 'rgba(84,56,47,0.5)'; g.lineWidth = 1.5;
  for (let y = 0; y <= 256; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  for (let row = 0; row < 4; row++) for (let x = (row % 2) * 64; x <= 256; x += 128) {
    g.beginPath(); g.moveTo(x, row * 64); g.lineTo(x, row * 64 + 64); g.stroke();
  }
  const t = tex(c, { repeat: true });
  graniteCache.set(key, t);
  return t;
}

// 立面构件工具箱：几何按材质合并（bins: 材质 -> 几何列表），并提供按立面坐标放置的辅助函数。
// 立面坐标 (t 沿立面, y 高, o 向外凸出)。
function facadeKit(W, D, bins, { win, bar }) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const put = (geo, mat, x = 0, y = 0, z = 0, ry = 0, rz = 0, rx = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    e.set(rx, ry, rz, 'YZX');
    g.applyMatrix4(m4.compose(v3.set(x, y, z), q.setFromEuler(e), one));
    // 平面用于贴字牌，保留原有 0-1 UV；其余按石材尺度投影
    if (geo.type !== 'PlaneGeometry') stoneUV(g);
    (bins.get(mat) || bins.set(mat, []).get(mat)).push(g);
  };
  const box = (mat, w, h, d, x, y, z, ry = 0, rz = 0, rx = 0) =>
    put(new THREE.BoxGeometry(w, h, d), mat, x, y, z, ry, rz, rx);
  const ew = (f) => f === 'E' || f === 'W';
  const FACE = {
    S: { rot: 0, at: (t, y, o) => [t, y, D / 2 + o] },
    N: { rot: Math.PI, at: (t, y, o) => [-t, y, -D / 2 - o] },
    E: { rot: Math.PI / 2, at: (t, y, o) => [W / 2 + o, y, t] },
    W: { rot: -Math.PI / 2, at: (t, y, o) => [-W / 2 - o, y, t] },
  };
  const panel = (f, t, geo, mat, y = 0, o = 0, rz = 0) => {
    const [x, yy, z] = FACE[f].at(t, y, o); put(geo, mat, x, yy, z, FACE[f].rot, rz);
  };
  // 贴在立面上的板：len 沿立面，h 高，th 向外厚度，o 为厚度中心的外凸量
  const strip = (f, mat, t, len, y, h, th, o) => {
    const [x, yy, z] = FACE[f].at(t, y, o);
    box(mat, ew(f) ? th : len, h, ew(f) ? len : th, x, yy, z);
  };
  const archShape = (w, h0) => {
    const s = new THREE.Shape(), r = w / 2;
    s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h0); s.absarc(0, h0, r, 0, Math.PI, false); s.closePath();
    return s;
  };
  const archRing = (w, h0, bd, depth) => {
    const s = archShape(w + 2 * bd, h0), r = w / 2, hole = new THREE.Path();
    hole.moveTo(-r, 0); hole.lineTo(-r, h0); hole.absarc(0, h0, r, Math.PI, 0, true); hole.lineTo(r, 0); hole.closePath();
    s.holes.push(hole);
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 18 });
  };
  const rectShape = (w, h) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
    return s;
  };
  const rectRing = (w, h, bd, depth) => {
    const s = rectShape(w + 2 * bd, h + 2 * bd);
    const hole = new THREE.Path(), r = w / 2;
    hole.moveTo(r, 0); hole.lineTo(r, h); hole.lineTo(-r, h); hole.lineTo(-r, 0); hole.closePath();
    s.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); g.translate(0, -bd, 0);
    return g;
  };
  // 拱窗：深色玻璃 + 外凸券洞 + 竖向窗棂
  const archWin = (f, t, w, h0, y, rim, bd, n, o = 0) => {
    panel(f, t, new THREE.ShapeGeometry(archShape(w, h0), 18), win, y, o + 0.03);
    panel(f, t, archRing(w, h0, bd, 0.26), rim, y, o - 0.02);
    const r = w / 2;
    for (let k = 1; k < n; k++) {
      const dx = -r + (k * w) / n, hh = h0 + Math.sqrt(Math.max(0, r * r - dx * dx));
      strip(f, bar, t + dx, 0.07, y + hh / 2, hh, 0.07, o + 0.09);
    }
    strip(f, bar, t, w - 0.1, y + h0, 0.08, 0.07, o + 0.09);
  };
  // 方窗：深色玻璃 + 外凸窗套 + 横档
  const rectWin = (f, t, w, h, y, rim, bd = 0.25, o = 0) => {
    panel(f, t, new THREE.ShapeGeometry(rectShape(w, h)), win, y, o + 0.03);
    panel(f, t, rectRing(w, h, bd, 0.22), rim, y, o - 0.02);
    strip(f, bar, t, w, y + h * 0.62, 0.07, 0.05, o + 0.08);
  };
  return { put, box, ew, FACE, panel, strip, archShape, archRing, rectShape, rectRing, archWin, rectWin };
}

// 合并各材质几何并加上屋面，得到建筑外壳。
function finishShell(shell, bins, W, D, H, u, roofMat = clipMat({ map: roofTexture('flat'), roughness: 0.9 }, u.roofClip)) {
  for (const [mat, geos] of bins) {
    const mesh = new THREE.Mesh(mergeGeometries(geos, false), mat);
    mesh.castShadow = !mat.transparent; mesh.receiveShadow = true;
    shell.add(mesh);
  }
  const roof = new THREE.Mesh(facadeBox(W - 0.4, D - 0.4, 0.2), roofMat);
  roof.position.y = H; roof.castShadow = true; roof.receiveShadow = true;
  shell.add(roof);
  return shell;
}

// 行政楼（B-3）按实景重建：通体棕粉色花岗岩，石壁柱把立面竖分成开间；
// 底层浅拱龛内并列小拱窗与百叶、二层方窗下带百叶、三层通敞凉廊（白色背墙 + 金属栏杆），
// 东立面（面向食堂）中央为四联小拱玻璃门、红色 LED 屏与校名校徽，屋顶沿檐口一排玻璃采光棚。
function buildAdmin(b, p, u, U) {
  const W = p.w, D = p.d, F1 = b.gf, F2 = b.gf + b.fh, H = b.height, F3 = H - F2;
  const shell = new THREE.Group();
  const fa = (params, extra) => clipMat(params, u.faClip, extra);
  const map = graniteTexture([172, 136, 125], 7);
  // 石材按实拍照片取偏灰的玫瑰棕。朝广场的西立面背光，只靠环境光会又暗又闷，所以给石材加一点自发光把背光面提亮
  const lift = { emissive: 0x8a6a5f, emissiveIntensity: 0.3 };
  const stone = fa({ map, roughness: 0.78, ...lift });
  const stoneShade = fa({ map, color: 0xc6b6b0, roughness: 0.9, ...lift });
  const stoneLight = fa({ map, color: 0xe4d8d2, roughness: 0.8, ...lift });
  const white = fa({ color: 0xe9e6df, roughness: 0.9 });
  const frame = fa({ color: 0x45444a, roughness: 0.45, metalness: 0.35 });
  const louver = fa({ color: 0x8b8a8e, roughness: 0.55, metalness: 0.45 });
  const dark = fa({ color: 0x1f1c1c, roughness: 1 });
  const win = fa({ color: 0x2c3a44, roughness: 0.18, metalness: 0.4, emissive: 0xffd08a, emissiveIntensity: 0.9 }, { night: U.night, lit: u.lit });
  const railM = fa({ color: 0xb9bcbf, roughness: 0.35, metalness: 0.7 });
  const step = fa({ color: 0xd2cbc0, roughness: 0.9 });
  const gold = fa({ color: 0xd3a747, roughness: 0.35, metalness: 0.7 });
  const stoneR = clipMat({ map, roughness: 0.8 }, u.roofClip);
  const glassR = clipMat({ color: 0xa9ccd6, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }, u.roofClip);
  const steelR = clipMat({ color: 0x555d60, roughness: 0.4, metalness: 0.65 }, u.roofClip);
  const ledTex = bannerTexture('福州软件职业技术学院', '#2a0606', '#ff3226');
  const led = fa({ map: ledTex, emissive: 0xffffff, emissiveMap: ledTex, emissiveIntensity: 1.3 });

  const bins = new Map();
  const K = facadeKit(W, D, bins, { win, bar: frame });
  const { put, box, panel, strip, ew, FACE, rectShape, rectRing, archShape } = K;
  // 深框玻璃窗：mull 格
  const winBox = (f, t, w, h, y, mull, o = 0, fr = frame) => {
    panel(f, t, new THREE.ShapeGeometry(rectShape(w, h)), win, y, o + 0.03);
    panel(f, t, rectRing(w, h, 0.16, 0.2), fr, y, o - 0.02);
    for (let k = 1; k < mull; k++) strip(f, fr, t - w / 2 + (k * w) / mull, 0.1, y + h / 2, h, 0.08, o + 0.1);
    strip(f, fr, t, w, y + h * 0.72, 0.08, 0.08, o + 0.1);
  };
  // 百叶格栅板
  const louvers = (f, t, w, h, y, o = 0) => {
    panel(f, t, new THREE.ShapeGeometry(rectShape(w, h)), dark, y, o + 0.03);
    panel(f, t, rectRing(w, h, 0.1, 0.16), frame, y, o - 0.02);
    for (let yy = y + 0.12; yy < y + h - 0.06; yy += 0.19) strip(f, louver, t, w - 0.1, yy, 0.06, 0.14, o + 0.09);
  };
  // 浅弧拱（弧形砖拱龛）
  const segArch = (w, h0, ry) => {
    const s = new THREE.Shape(), r = w / 2;
    s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h0); s.absellipse(0, h0, r, ry, 0, Math.PI, false); s.closePath();
    return s;
  };
  const segRing = (w, h0, ry, bd, depth) => {
    const s = segArch(w + 2 * bd, h0, ry + bd), r = w / 2, hole = new THREE.Path();
    hole.moveTo(-r, 0); hole.lineTo(-r, h0); hole.absellipse(0, h0, r, ry, Math.PI, 0, true); hole.lineTo(r, 0); hole.closePath();
    s.holes.push(hole);
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 24 });
  };

  // ---- 主体：下部两层整石体量，三层内退成凉廊，壁柱与四角通到檐口
  const rec = 2.2, pw = 1.8, em = 1.9, y3 = (F2 + H) / 2;
  box(stone, W, F2, D, 0, F2 / 2, 0);
  box(white, W - 2 * rec, F3, D - 2 * rec, 0, y3, 0);
  const bwOf = (L, n) => (L - 2 * em - (n - 1) * pw) / n;
  // 屋顶两端米黄色阁楼层的尺寸：沿长向占一个开间加端部壁柱，比檐口高出 attH
  const attH = 3.8, attL = em + bwOf(D, 5) + pw / 2;
  const centres = (L, n) => Array.from({ length: n }, (_, i) => -L / 2 + em + bwOf(L, n) * (i + 0.5) + i * pw);
  const piers = (L, n) => centres(L, n).slice(0, -1).map((c, i) => c + (bwOf(L, n) + pw) / 2);
  for (const t of piers(D, 5)) for (const sx of [-1, 1]) box(stone, rec, F3, pw, sx * (W / 2 - rec / 2), y3, t);
  for (const t of piers(W, 3)) for (const sz of [-1, 1]) box(stone, pw, F3, rec, t, y3, sz * (D / 2 - rec / 2));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(stone, rec, F3, em, sx * (W / 2 - rec / 2), y3, sz * (D / 2 - em / 2));
    box(stone, em, F3, rec, sx * (W / 2 - em / 2), y3, sz * (D / 2 - rec / 2));
    box(stone, rec, F3, rec, sx * (W / 2 - rec / 2), y3, sz * (D / 2 - rec / 2));
  }
  // 基座
  box(stoneShade, W + 0.5, 0.45, D + 0.5, 0, 0.225, 0);

  for (const f of ['E', 'W', 'N', 'S']) {
    const L = ew(f) ? D : W, n = ew(f) ? 5 : 3, mid = (n - 1) / 2, bw = bwOf(L, n);
    // 壁柱浅浮雕竖带
    for (const t of piers(L, n)) strip(f, stoneLight, t, pw + 0.3, (H + 0.45) / 2, H - 0.45, 0.5, 0.12);
    centres(L, n).forEach((t, i) => {
      // 三层凉廊：白色背墙开门窗洞，外沿金属栏杆
      for (const [dx, w] of [[-2.5, 1.2], [0.5, 1.1], [2.8, 1.2]]) winBox(f, t + dx, w, 2.7, F2 + 0.02, 1, -rec, white);
      const a = t - bw / 2 + 0.2, c = t + bw / 2 - 0.2;
      for (const y of [F2 + 1.1, F2 + 0.75, F2 + 0.4]) strip(f, railM, t, c - a, y, 0.06, 0.06, -0.25);
      for (let x = a; x <= c + 0.01; x += 0.2) strip(f, railM, x, 0.04, F2 + 0.6, 1.1, 0.04, -0.25);
      // 二层：中央开间整幅宽窗，其余开间两樘方窗、窗下百叶
      if (i === mid) winBox(f, t, Math.min(7.0, bw - 1.0), 3.2, F1 + 0.7, 4, 0, white);
      else for (const dx of [-bw * 0.215, bw * 0.215]) {
        const ww = Math.min(2.9, bw * 0.3);
        winBox(f, t + dx, ww, 2.6, F1 + 2.2, 2);
        louvers(f, t + dx, ww, 1.2, F1 + 0.8);
      }
      // 底层：浅拱龛内两樘小拱窗 + 百叶；东立面中央为入口
      if (f === 'E' && i === mid) {
        for (let k = 0; k < 4; k++) {
          const dx = (k - 1.5) * 1.66;
          panel(f, t + dx, new THREE.ShapeGeometry(archShape(1.5, 2.3), 16), win, 0.45, 0.03);
          panel(f, t + dx, K.archRing(1.5, 2.3, 0.12, 0.16), frame, 0.45, -0.02);
          strip(f, frame, t + dx, 0.08, 1.95, 2.9, 0.05, 0.1);
        }
        panel(f, t, new THREE.PlaneGeometry(6.4, 0.8), led, 4.7, 0.1);
        // 校名与校徽：字牌画布为 1024×96、字号 60px，按 0.5m 字宽换算平面尺寸
        // （东立面沿立面方向 t 朝南，字位按 t 取相反符号）
        for (const [txt, dx] of [['福州软件', 1.71], ['职业技术学院', -2.21]]) {
          panel(f, t + dx, new THREE.PlaneGeometry(8.53, 0.8), fa({ map: bannerTexture(txt, '#98766c', '#e0b24c'), roughness: 0.5, metalness: 0.3 }), 9.95, 0.06);
        }
        panel(f, t, new THREE.CircleGeometry(0.46, 24), gold, 9.95, 0.07);
        for (let k = 0; k < 3; k++) strip(f, step, t, 9.6 - k * 0.5, 0.075 * (k + 1), 0.15 * (k + 1), 0.4, 0.85 - k * 0.2);
      } else {
        const aw = Math.min(8.2, bw - 1.0);
        panel(f, t, new THREE.ShapeGeometry(segArch(aw, 2.3, 0.8), 24), stoneShade, 0.45, 0.03);
        panel(f, t, segRing(aw, 2.3, 0.8, 0.35, 0.3), stone, 0.45, -0.02);
        for (const dx of [-aw * 0.185, aw * 0.185]) {
          K.archWin(f, t + dx, 1.2, 1.5, 2.0, frame, 0.1, 1, 0.1);
          louvers(f, t + dx, 1.2, 1.25, 0.62, 0.1);
        }
      }
    });
    // 檐口与女儿墙
    strip(f, stoneLight, 0, L + 1.6, H - 0.35, 0.7, 1.1, 0.25);
    strip(f, stoneR, 0, L + 1.0, H + 0.5, 1.0, 0.6, -0.05);
    strip(f, stoneR, 0, L + 1.2, H + 1.03, 0.14, 0.9, 0.05);
    // 屋顶玻璃采光棚：只做东西立面中段三个开间（两端被米黄色阁楼层占住的部分不设），单坡玻璃外低内高
    if (!ew(f)) continue;
    const run = 2.4, rise = 1.3, sl = Math.hypot(run, rise), ang = Math.atan2(rise, run);
    const h = L - 2 * attL - 2.6, rot = [0, f === 'E' ? -ang : ang, 0];
    for (let x = -h / 2 + 1.1; x <= h / 2 - 1.1 + 0.01; x += 2.5) {
      const [px, py, pz] = FACE[f].at(x, H + 0.3 + rise / 2, -(0.9 + run / 2));
      put(new THREE.BoxGeometry(ew(f) ? sl : 2.2, 0.08, ew(f) ? 2.2 : sl), glassR, px, py, pz, 0, rot[1], rot[0]);
      put(new THREE.BoxGeometry(ew(f) ? sl : 0.12, 0.12, ew(f) ? 0.12 : sl), steelR, px, py + 0.06, pz, 0, rot[1], rot[0]);
      const [qx, qy, qz] = FACE[f].at(x - 1.1, H + 0.25 + rise / 2, -(0.9 + run));
      box(steelR, 0.1, rise + 0.1, 0.1, qx, qy, qz);
    }
    const [lx, ly, lz] = FACE[f].at(0, H + 0.26, -0.92), [hx, hy, hz] = FACE[f].at(0, H + 0.25 + rise + 0.05, -(0.9 + run));
    box(steelR, ew(f) ? 0.16 : h, 0.16, ew(f) ? h : 0.16, lx, ly, lz);
    box(steelR, ew(f) ? 0.16 : h, 0.16, ew(f) ? h : 0.16, hx, hy, hz);
  }
  // ---- 两端的米黄色阁楼层：实拍照片里行政楼两端连着更高的米黄色楼体，
  // 这里在屋顶两端各起一段比檐口高的米黄体量（带浅浮雕饰板和压顶），和棕粉色主体形成双色拼接
  const beige = fa({ map: graniteTexture([222, 206, 176], 13), roughness: 0.88 });
  const beigeDeep = fa({ map: graniteTexture([198, 182, 152], 13), roughness: 0.9 });
  const attW = W - 2 * rec + 0.6;
  // 浅浮雕饰板：外框加内板。onX 为真表示饰板贴在法线朝 x 的面上
  const relief = (cx, cy, cz, w, h, onX, out) => {
    const t = 0.14, d = 0.06, iw = w - 2 * t - 0.3, ih = h - 2 * t - 0.3;
    for (const [ox, oy, ww, hh] of [[0, h / 2, w, t], [0, -h / 2, w, t], [-w / 2, 0, t, h - 2 * t], [w / 2, 0, t, h - 2 * t]])
      box(beigeDeep, onX ? d : ww, hh, onX ? ww : d, cx + (onX ? out : ox), cy + oy, cz + (onX ? ox : out));
    box(beigeDeep, onX ? 0.02 : iw, ih, onX ? iw : 0.02, cx + (onX ? out * 0.3 : 0), cy, cz + (onX ? 0 : out * 0.3));
  };
  for (const sz of [-1, 1]) {
    const zc = sz * (D / 2 - attL / 2), py = H + 2.15;
    box(beige, attW, attH, attL, 0, H + attH / 2, zc);
    box(beigeDeep, attW + 0.5, 0.3, attL + 0.5, 0, H + attH - 0.15, zc);
    for (const sx of [-1, 1]) relief(sx * attW / 2, py, zc, attL - 2.4, 2.1, true, sx * 0.03);
    relief(0, py, sz * D / 2, attW - 4, 2.1, false, sz * 0.03);
  }
  return finishShell(shell, bins, W, D, H, u, clipMat({ color: 0xb5aea4, roughness: 0.95 }, u.roofClip));
}

// 一、二号宿舍（B-2-1 / B-2-2）之间的入口厅：按实景为两层棕粉色花岗岩小楼，
// 中央玻璃门带金属雨篷、两侧竖向凹槽壁柱、成排齿饰，顶部出挑金属檐板，后面退台小阁楼。
function buildDormLink(b, p, u, U) {
  const W = p.w, D = p.d, F1 = b.gf, H = b.height;
  const shell = new THREE.Group();
  const fa = (params, extra) => clipMat(params, u.faClip, extra);
  const map = graniteTexture([152, 118, 108], 7);
  const stone = fa({ map, roughness: 0.78 });
  const stoneShade = fa({ map, color: 0xc6b6b0, roughness: 0.9 });
  const stoneLight = fa({ map, color: 0xe4d8d2, roughness: 0.8 });
  const frame = fa({ color: 0x3a3a3e, roughness: 0.45, metalness: 0.4 });
  const lite = fa({ color: 0xd9d6cc, roughness: 0.5, metalness: 0.2 });
  const louver = fa({ color: 0x8b8a8e, roughness: 0.55, metalness: 0.45 });
  const dark = fa({ color: 0x1f1c1c, roughness: 1 });
  const win = fa({ color: 0x2c3a44, roughness: 0.18, metalness: 0.4, emissive: 0xffd08a, emissiveIntensity: 0.9 }, { night: U.night, lit: u.lit });
  const slabR = clipMat({ color: 0xbfc3c5, roughness: 0.5, metalness: 0.45 }, u.roofClip);
  const lipR = clipMat({ color: 0x3b3e42, roughness: 0.6, metalness: 0.3 }, u.roofClip);
  const stoneR = clipMat({ map, roughness: 0.8 }, u.roofClip);
  const lightR = clipMat({ map, color: 0xe4d8d2, roughness: 0.8 }, u.roofClip);

  const bins = new Map();
  const K = facadeKit(W, D, bins, { win, bar: frame });
  const { box, panel, strip, rectShape, rectRing, archRing } = K;
  const winBox = (f, t, w, h, y, mull, o = 0, fr = frame) => {
    panel(f, t, new THREE.ShapeGeometry(rectShape(w, h)), win, y, o + 0.03);
    panel(f, t, rectRing(w, h, 0.12, 0.18), fr, y, o - 0.02);
    for (let k = 1; k < mull; k++) strip(f, fr, t - w / 2 + (k * w) / mull, 0.07, y + h / 2, h, 0.07, o + 0.09);
    strip(f, fr, t, w, y + h * 0.78, 0.07, 0.07, o + 0.09);
  };
  const grille = (f, t, w, h, y, o = 0) => {
    panel(f, t, new THREE.ShapeGeometry(rectShape(w, h)), dark, y, o + 0.03);
    panel(f, t, rectRing(w, h, 0.08, 0.14), frame, y, o - 0.02);
    for (let yy = y + 0.1; yy < y + h - 0.05; yy += 0.17) strip(f, louver, t, w - 0.08, yy, 0.05, 0.12, o + 0.08);
  };
  const dentils = (f, t0, t1, y) => {
    for (let t = t0; t <= t1 + 0.01; t += 0.42) strip(f, stoneLight, t, 0.22, y, 0.28, 0.24, 0.1);
  };

  // ---- 主体与基座
  box(stone, W, H, D, 0, H / 2, 0);
  box(stoneShade, W + 0.3, 0.35, D + 0.3, 0, 0.175, 0);
  // 开间（自中线向外）：中央 4.6 宽 | 凹槽壁柱 | 窄窗开间 | 外侧素面壁柱
  const pierT = 3.1, winT = 4.4, outT = W / 2 - 0.69;
  for (const [f, front] of [['S', true], ['N', false]]) {
    // 中央：玻璃门、齿饰带、带拱形花饰的宽窗
    winBox(f, 0, 3.4, 3.0, 0.35, 4);
    if (front) {
      box(frame, 5.2, 0.2, 1.7, 0, 3.78, D / 2 + 0.75);
      panel(f, 2.06, new THREE.PlaneGeometry(0.44, 0.165), fa({ map: bannerTexture('学生宿舍', '#efe6d2', '#5a2a22'), roughness: 0.6 }), 3.3, 0.06);
    }
    dentils(f, -2.2, 2.2, F1 + 0.05);
    winBox(f, 0, 4.0, 2.3, 5.2, 3, 0, lite);
    for (const sx of [-1, 1]) panel(f, sx * 0.95, archRing(1.3, 0.9, 0.07, 0.07), lite, 5.3, 0.08);
    dentils(f, -2.2, 2.2, H - 0.55);
    // 凹槽壁柱：一排竖向肋条，上下带柱头柱础
    for (const sx of [-1, 1]) {
      for (let k = -2; k <= 2; k++) strip(f, stoneLight, sx * pierT + k * 0.28, 0.14, 4.0, 7.0, 0.18, 0.08);
      strip(f, stoneLight, sx * pierT, 1.74, H - 0.6, 0.3, 0.32, 0.12);
      strip(f, stoneLight, sx * pierT, 1.74, 0.6, 0.5, 0.32, 0.12);
      // 窄窗开间：上下两樘深框窗，窗下装饰格栅
      winBox(f, sx * winT, 1.0, 2.0, 2.2, 1);
      grille(f, sx * winT, 1.0, 1.3, 0.75);
      winBox(f, sx * winT, 1.0, 1.9, 5.4, 1);
      grille(f, sx * winT, 1.0, 0.7, 4.5);
      // 外侧素面壁柱柱头
      strip(f, stoneLight, sx * outT, 1.3, H - 0.6, 0.3, 0.3, 0.1);
    }
  }
  // ---- 出挑金属檐板（上沿深色压边）与后退的小阁楼
  box(slabR, W + 2.2, 0.35, D + 2.2, 0, H + 0.175, 0);
  box(lipR, W + 1.9, 0.25, D + 1.9, 0, H + 0.475, 0);
  box(stoneR, W - 2.4, 1.0, D - 2.0, 0, H + 1.1, -0.2);
  return finishShell(shell, bins, W, D, H, u, clipMat({ color: 0xb5aea4, roughness: 0.95 }, u.roofClip));
}

// 产业园玻璃幕墙下的蓝白浪山插画（带电路纹样、吉祥物小象和彩色立体字），画布对应整面幕墙下部。
let muralMap = null;
function muralTexture() {
  if (muralMap) return muralMap;
  const MW = 4096, MH = 192;
  const [c, g] = canvas(MW, MH);
  g.fillStyle = '#2b3b45'; g.fillRect(0, 0, MW, MH);
  const scene = (x0, x1, elephant) => {
    const w = x1 - x0, X = (f) => x0 + w * f;
    // 白色大浪与浅蓝水纹
    const wave = (col, yb, amp, ph) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(x0, MH);
      for (let x = x0; x <= x1; x += 16) g.lineTo(x, yb - amp * Math.sin(((x - x0) / w) * Math.PI * 2.2 + ph) - amp * 0.4 * Math.sin(((x - x0) / w) * 9));
      g.lineTo(x1, MH); g.closePath(); g.fill();
    };
    wave('#eef4f8', 128, 14, 0.6); wave('#a9d6ee', 150, 10, 2.1); wave('#5fa6d6', 168, 8, 4);
    // 深蓝山峦
    const peak = (f, h, col) => {
      const px = X(f); g.fillStyle = col; g.beginPath(); g.moveTo(px - h * 0.75, 186); g.lineTo(px, 186 - h); g.lineTo(px + h * 0.75, 186); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(px, 186 - h); g.lineTo(px + h * 0.3, 186 - h * 0.6); g.lineTo(px, 186 - h * 0.6); g.closePath(); g.fill();
    };
    if (elephant) { peak(0.2, 118, '#1d3f7a'); peak(0.42, 84, '#2f5aa3'); peak(0.62, 132, '#1d3f7a'); peak(0.84, 96, '#2f5aa3'); }
    else { peak(0.12, 96, '#2f5aa3'); peak(0.33, 134, '#1d3f7a'); peak(0.55, 110, '#2f5aa3'); peak(0.8, 142, '#1d3f7a'); }
    // 电路纹样与星点
    g.strokeStyle = 'rgba(170,215,245,0.8)'; g.lineWidth = 3;
    for (let k = 0; k < 14; k++) {
      const sx = X(((k * 0.371) % 1)), sy = 18 + ((k * 53) % 70), ex = sx + 60 + ((k * 29) % 90), ey = sy + 22 + ((k * 17) % 30);
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, sy); g.lineTo(ex, ey); g.stroke();
      g.fillStyle = '#cfe8f8'; g.beginPath(); g.arc(sx, sy, 4, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(ex, ey, 4, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#ffffff';
    for (let k = 0; k < 9; k++) {
      const sx = X((k * 0.137 + 0.05) % 1), sy = 14 + ((k * 41) % 110), r = 5 + (k % 3) * 2;
      g.beginPath(); g.moveTo(sx, sy - r); g.lineTo(sx + r * 0.3, sy - r * 0.3); g.lineTo(sx + r, sy); g.lineTo(sx + r * 0.3, sy + r * 0.3); g.lineTo(sx, sy + r); g.lineTo(sx - r * 0.3, sy + r * 0.3); g.lineTo(sx - r, sy); g.lineTo(sx - r * 0.3, sy - r * 0.3); g.closePath(); g.fill();
    }
    // 吉祥物：白色小象 + 金冠
    if (elephant) {
      const ex = X(0.5), ey = 112, k = 1.05;
      g.save(); g.translate(ex, ey); g.scale(k, k);
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(-6, 8, 40, 32, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(30, -8, 27, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.moveTo(52, 2); g.quadraticCurveTo(70, 22, 58, 48); g.stroke();
      g.fillStyle = '#cfe3f2'; g.beginPath(); g.ellipse(12, -2, 15, 21, -0.3, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.fillRect(-30, 30, 12, 24); g.fillRect(6, 32, 12, 22);
      g.fillStyle = '#1b2a44'; g.beginPath(); g.arc(38, -14, 3.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f08a8a'; g.beginPath(); g.ellipse(48, 0, 6, 4, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f2c230'; g.beginPath(); g.moveTo(14, -38); g.lineTo(20, -58); g.lineTo(28, -44); g.lineTo(35, -62); g.lineTo(42, -44); g.lineTo(50, -58); g.lineTo(54, -36); g.closePath(); g.fill();
      g.restore();
    }
  };
  scene(0, MW * 0.47, false); scene(MW * 0.53, MW, true);
  // 彩色立体字：元宇宙电商产业园（位于中央门斗左侧）
  const word = '元宇宙电商产业园', cols = ['#d8322b', '#e8b021', '#2d6fd1', '#2aa06a', '#8a4cc2', '#2d6fd1', '#c9379a', '#d8322b'];
  g.font = "bold 88px 'Microsoft YaHei', 'PingFang SC', sans-serif"; g.textBaseline = 'middle'; g.textAlign = 'center';
  [...word].forEach((ch, i) => {
    const cx = MW * 0.215 + i * 92, cy = 132, col = cols[i % cols.length];
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillText(ch, cx + 5, cy + 6);
    g.fillStyle = col; g.fillText(ch, cx, cy);
  });
  muralMap = tex(c);
  return muralMap;
}

// 福船后方的产业园门厅（原“二楼平台”）：按实景为通高玻璃幕墙 + 上层米色石材、屋顶露台金属栏杆，
// 幕墙下部贴蓝白浪山插画与彩色立体字，中央深色门斗，屋顶露台。
function buildPodium(b, p, u, U) {
  const W = p.w, D = p.d, F1 = b.gf, H = b.height;
  const shell = new THREE.Group();
  const fa = (params, extra) => clipMat(params, u.faClip, extra);
  const gl = fa({ color: 0x2b3b45, roughness: 0.12, metalness: 0.55, emissive: 0xffe2b0, emissiveIntensity: 0.55 }, { night: U.night, lit: u.lit });
  const mull = fa({ color: 0x2a2c2f, roughness: 0.45, metalness: 0.5 });
  const dark = fa({ color: 0x1c1d1f, roughness: 0.6, metalness: 0.3 });
  const win = fa({ color: 0x2c3a44, roughness: 0.18, metalness: 0.4, emissive: 0xffd08a, emissiveIntensity: 0.9 }, { night: U.night, lit: u.lit });
  const stone = fa({ map: graniteTexture([216, 207, 186], 11), roughness: 0.85 });
  const rail = fa({ color: 0xc3c7ca, roughness: 0.35, metalness: 0.7 });
  const railR = clipMat({ color: 0xc3c7ca, roughness: 0.35, metalness: 0.7 }, u.roofClip);
  const mural = fa({ map: muralTexture(), roughness: 0.35, metalness: 0.1 });

  const bins = new Map();
  const K = facadeKit(W, D, bins, { win, bar: mull });
  const { put, box, strip } = K;

  // ---- 下层玻璃幕墙、顶部深色金属压顶、上层米色石材
  box(gl, W, F1, D, 0, F1 / 2, 0);
  box(mull, W + 0.3, 0.9, D + 0.3, 0, F1 - 0.2, 0);
  box(stone, W, H - F1, D, 0, (F1 + H) / 2, 0);
  // 幕墙竖挺与横档（东西两面）
  for (const sx of [-1, 1]) {
    for (let z = -D / 2 + 0.75; z < D / 2; z += 1.5) box(mull, 0.12, F1 - 0.6, 0.14, sx * (W / 2 + 0.05), (F1 - 0.6) / 2, z);
    for (const y of [0.3, 1.8, 3.4, 4.65]) box(mull, 0.12, 0.1, D, sx * (W / 2 + 0.05), y, 0);
  }
  // 东立面（面向福船）：幕墙下部插画、中央门斗
  put(new THREE.PlaneGeometry(D - 0.5, 3.25), mural, W / 2 + 0.04, 1.95, 0, Math.PI / 2);
  box(dark, 1.5, 3.9, 6.6, W / 2 + 0.72, 1.95, 0);
  box(gl, 0.1, 3.4, 5.8, W / 2 + 1.5, 1.75, 0);
  for (const z of [-1.9, 0, 1.9]) box(mull, 0.08, 3.4, 0.08, W / 2 + 1.56, 1.75, z);
  // 西立面：上层一排深色窗
  for (let z = -D / 2 + 2.4; z < D / 2 - 2; z += 3.2) strip('W', win, z, 2.0, F1 + 1.9, 1.5, 0.06, 0.03);
  // ---- 屋顶露台金属栏杆（南翼只在临宿舍的南面设栏杆，其余三面压在主体屋面下；
  // 主体的南边紧贴南翼屋面，原来那条栏杆立在露台中间，按用户要求去掉）
  const railLen = { E: D, W: D, N: W, S: W };
  for (const f of b.id === 'podium_s' ? ['S'] : ['E', 'W', 'N']) {
    for (const y of [H + 0.55, H + 1.1]) strip(f, railR, 0, railLen[f], y, 0.06, 0.06, -0.12);
    for (let t = -railLen[f] / 2; t <= railLen[f] / 2 + 0.01; t += 1.6) strip(f, railR, t, 0.07, H + 0.55, 1.1, 0.07, -0.12);
  }
  // ---- 主楼南边的楔形盖板：南翼是旋转约 10° 的斜楼，露在主体屋面南侧的是一块楔形屋面，
  // 铺装方向和标高（低 0.12m）都和主体对不上，接缝很明显。这里在主体屋面标高处补一块同纹理的盖板把它盖住，
  // 铺装网格按主体屋面的规则取 UV，整片露台就连成一体了。
  if (b.id === 'podium') {
    const wing = BUILDINGS.find((o) => o.id === 'podium_s').parts[0];
    const th = (wing.rot * Math.PI) / 180, ax = Math.cos(th), az = Math.sin(th), nx = -Math.sin(th), nz = Math.cos(th);
    const hl = wing.w / 2, hd = wing.d / 2, south = p.cz + p.d / 2, east = p.cx + p.w / 2;
    // n 指向南翼的南侧：sw、se 是南翼的西南角和东南角
    const sw = [wing.cx - hl * ax + hd * nx, wing.cz - hl * az + hd * nz], se = [wing.cx + hl * ax + hd * nx, wing.cz + hl * az + hd * nz];
    const wx = sw[0] - ((sw[1] - south) / nz) * nx;                  // 南翼西端面与主体南边的交点
    // shell 挂在以主体中心为原点的组里，所以上面算出的绝对坐标要换算成相对主体中心的局部坐标，
    // 否则盖板会被主体的位置再偏移一次，跑到围墙外面（之前就是这样在西南角穿出了围墙）。
    const poly = [sw, se, [east, south - 0.5], [wx, south - 0.5]].map(([x, z]) => [x - p.cx, z - p.cz]);   // 北边多压进主体屋面 0.5m，避免留缝
    // finishShell 的屋面板顶面在 H+0.1、铺装 UV 以 (W-0.4)x(D-0.4) 的屋面板为基准，盖板与它对齐（高出 5mm 防止重叠闪烁）。
    const top = H + 0.105, hgt = 0.42;
    const uvOf = (x, z) => [(x + (p.w - 0.4) / 2) / 20, ((p.d - 0.4) / 2 - z) / 20];
    const pos = [], nor = [], uvs = [];
    const tri = (a, c, d, n, ua, uc, ud) => { pos.push(...a, ...c, ...d); nor.push(...n, ...n, ...n); uvs.push(...ua, ...uc, ...ud); };
    const up = [0, 1, 0];
    for (let i = 1; i + 1 < poly.length; i++)
      tri([poly[0][0], top, poly[0][1]], [poly[i][0], top, poly[i][1]], [poly[i + 1][0], top, poly[i + 1][1]], up, uvOf(...poly[0]), uvOf(...poly[i]), uvOf(...poly[i + 1]));
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], c = poly[(i + 1) % poly.length];
      const n = [-(c[1] - a[1]), 0, c[0] - a[0]], m = Math.hypot(n[0], n[2]);
      n[0] /= m; n[2] /= m;                                            // 朝外的侧面法线
      const A = [a[0], top, a[1]], B = [c[0], top, c[1]], C = [c[0], top - hgt, c[1]], Dp = [a[0], top - hgt, a[1]];
      const ua = uvOf(...a), uc = uvOf(...c);
      tri(A, C, B, n, ua, uc, uc); tri(A, Dp, C, n, ua, ua, uc);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    const cap = new THREE.Mesh(geo, clipMat({ map: roofTexture('deck'), roughness: 0.9 }, u.roofClip));
    cap.castShadow = true; cap.receiveShadow = true; shell.add(cap);
  }
  return finishShell(shell, bins, W, D, H, u, clipMat({ map: roofTexture('deck'), roughness: 0.9 }, u.roofClip));
}

// 食堂（B-1）按实景重建：下部两层粉色花岗岩、三层米黄墙身、平屋顶 + 西立面低缓山花山墙。
// 西立面（面向行政楼）：中央粉石门楼、两层通高窗、带横条窗的两翼；
// 东立面（接风雨长廊）：底层大拱窗、二层开敞外廊、三层高窄拱窗，交接处包两层玻璃厅。
function buildCanteen(b, p, u, U) {
  const W = p.w, D = p.d, F1 = b.gf, F2 = b.gf + b.fh, H = b.height;
  const shell = new THREE.Group();
  const fa = (params, extra) => clipMat(params, u.faClip, extra);
  const pink = fa({ map: graniteTexture(), roughness: 0.88 });
  const pinkDark = fa({ color: 0x8a6257, roughness: 0.92 });
  const cream = fa({ color: 0xdccfa4, roughness: 0.9 });
  const trim = fa({ color: 0xe9dfbd, roughness: 0.8 });
  const dark = fa({ color: 0x241c19, roughness: 1 });
  const win = fa({ color: 0x31424a, roughness: 0.2, metalness: 0.35, emissive: 0xffc98a, emissiveIntensity: 0.9 }, { night: U.night, lit: u.lit });
  const bar = fa({ color: 0x8f8a80, roughness: 0.5, metalness: 0.4 });
  const rail = fa({ color: 0x3c3a36, roughness: 0.5, metalness: 0.5 });
  const steel = fa({ color: 0x596466, roughness: 0.4, metalness: 0.65 });
  const glass = fa({ color: 0xc4e2ea, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  const floor = fa({ color: 0xcfc6b4, roughness: 0.9 });

  // 同材质几何合并成一个网格，减少绘制调用。
  const bins = new Map();
  const { put, box, panel, strip, archShape, archRing, archWin, rectWin, FACE } = facadeKit(W, D, bins, { win, bar });
  const ew = (f) => f === 'E' || f === 'W';
  // 小方通风孔：带小雨棚和窗台
  const vent = (f, t, y) => {
    strip(f, dark, t, 0.8, y, 0.8, 0.06, 0.03);
    strip(f, trim, t, 1.3, y + 0.52, 0.16, 0.5, 0.2);
    strip(f, trim, t, 1.2, y - 0.5, 0.1, 0.3, 0.12);
  };

  // ---- 主体：两层粉石、三层米黄；东立面二层内退形成外廊
  const rec = 2.8, pier = 3.4;
  box(pink, W, F1, D, 0, F1 / 2, 0);
  box(pink, W - rec, F2 - F1, D, -rec / 2, (F1 + F2) / 2, 0);
  for (const sz of [-1, 1]) box(pink, rec, F2 - F1, pier, (W - rec) / 2, (F1 + F2) / 2, sz * (D / 2 - pier / 2));
  box(cream, W, H - F2, D, 0, (F2 + H) / 2, 0);

  // 玻璃厅范围（包住长廊与食堂的交接段）
  const hall = { x0: W / 2 - 0.3, x1: W / 2 + 9.2, z0: -5.6, z1: 4.5, r: 1.8, h: 13.4 };

  // ---- 南北立面：底层拱窗、二层带雨棚的竖向凹龛、三层拱窗
  for (const f of ['N', 'S']) {
    for (let k = 0; k < 11; k++) {
      const t = -31 + k * 6.2;
      archWin(f, t, 4.6, 1.8, 0.5, pinkDark, 0.3, 5);
      strip(f, dark, t, 1.5, F1 + 2.6, 3.7, 0.06, 0.03);
      strip(f, trim, t, 2.1, F1 + 4.62, 0.2, 0.5, 0.2);
    }
    for (let k = 0; k < 15; k++) {
      const t = -30.8 + k * 4.4;
      archWin(f, t, 2.0, 2.7, F2 + 1, trim, 0.22, 3);
      if (k % 2 === 0 && k < 14) vent(f, t + 2.2, F2 + 3);
    }
    strip(f, trim, 0, W + 0.6, F1, 0.5, 0.4, 0.12);
    strip(f, trim, 0, W + 0.6, F2, 0.7, 0.5, 0.15);
  }

  // ---- 东立面：底层大拱窗、三层高窄拱窗
  const gl = D / 2 - pier;
  for (let k = 0; k < 8; k++) archWin('E', -18.9 + k * 5.4, 4.6, 1.8, 0.5, pinkDark, 0.3, 5);
  for (let k = 0; k < 11; k++) {
    const t = -22 + k * 4.4;
    archWin('E', t, 2.0, 2.7, F2 + 1, trim, 0.22, 3);
    if (k % 2 === 0 && k < 10) vent('E', t + 2.2, F2 + 3);
  }
  // 转角粉石墩：二层竖向凹龛
  for (const sz of [-1, 1]) for (const dz of [-0.85, 0.85]) {
    const z = sz * (D / 2 - pier / 2 + dz);
    strip('E', dark, z, 1.2, F1 + 2.6, 3.7, 0.06, 0.03);
    strip('E', trim, z, 1.7, F1 + 4.62, 0.2, 0.5, 0.2);
  }
  // 二层开敞外廊：石柱、栏杆，玻璃厅范围内断开
  const bay = (2 * gl) / 9;
  const cols = Array.from({ length: 8 }, (_, k) => -gl + (k + 1) * bay).filter((z) => z < hall.z0 || z > hall.z1);
  for (const z of cols) box(pink, 0.8, F2 - F1, 0.8, W / 2 - 0.5, (F1 + F2) / 2, z);
  const chains = [[-gl, ...cols.filter((z) => z < hall.z0), hall.z0], [hall.z1, ...cols.filter((z) => z > hall.z1), gl]];
  for (const ch of chains) for (let i = 0; i < ch.length - 1; i++) {
    const a = ch[i], c = ch[i + 1], zc = (a + c) / 2, gx = W / 2 - 0.5;
    box(rail, 0.1, 0.08, c - a - 0.8, gx, F1 + 1.1, zc);
    box(rail, 0.1, 0.08, c - a - 0.8, gx, F1 + 0.12, zc);
    for (let z = a + 0.55; z < c - 0.4; z += 0.33) box(rail, 0.04, 0.95, 0.04, gx, F1 + 0.6, z);
    rectWin('E', zc, 2.4, 3.4, F1 + 0.4, trim, 0.22, -rec + 0.02);
  }
  box(trim, 0.6, 0.6, 2 * gl, W / 2 + 0.05, F2 - 0.02, 0);

  // ---- 西立面（面向行政楼）
  const pw = 5.5, bayW = 6, wingW = 9; // 半开间：门楼 | 通高窗 | 两翼 | 端部
  const wo = 0.9, po = 1.8;
  // 中央粉石门楼：大拱门、小方窗、牌匾、檐口
  box(pink, po, 12.7, pw * 2, -W / 2 - po / 2, 12.7 / 2, 0);
  box(pink, 2.4, 0.5, pw * 2 + 0.6, -W / 2 - 0.75, 12.45, 0);
  panel('W', 0, new THREE.ShapeGeometry(archShape(4.6, 2.9), 24), dark, 0, po + 0.03);
  panel('W', 0, archRing(4.6, 2.9, 0.32, 0.22), pinkDark, 0, po - 0.02);
  strip('W', win, 0, 3.8, 1.7, 3.3, 0.06, po + 0.08);
  for (const dx of [-0.95, 0, 0.95]) strip('W', bar, dx, 0.08, 1.7, 3.2, 0.05, po + 0.12);
  rectWin('W', 0, 2.7, 2.4, 8.4, trim, 0.25, po);
  panel('W', 0, new THREE.PlaneGeometry(1.7, 0.75), fa({ map: bannerTexture('学生食堂', '#584634', '#f1ddb3'), roughness: 0.65 }), 7.55, po + 0.06);
  // 两翼：外凸粉石墙体 + 横条窗（深凹槽内一排短墩）+ 底层玻璃门
  const letterbox = (tc, len, o) => {
    strip('W', dark, tc, len, 8.6, 1.4, 0.06, o + 0.02);
    const n = Math.max(2, Math.round(len / 1.72));
    for (let i = 0; i <= n; i++) strip('W', pink, tc - len / 2 + (i * len) / n, 0.5, 8.6, 1.7, 0.5, o + 0.22);
    strip('W', pink, tc, len + 0.6, 9.55, 0.45, 0.7, o + 0.3);
  };
  for (const s of [-1, 1]) {
    const tc = s * (pw + bayW + wingW / 2), te = s * (pw + bayW + wingW + 2.5);
    box(pink, wo, 11.5, wingW, -W / 2 - wo / 2, 11.5 / 2, tc);
    box(pink, 1.4, 0.4, wingW + 0.5, -W / 2 - 0.45, 11.3, tc);
    letterbox(tc, wingW - 2.2, wo);
    letterbox(te, 3.2, 0);
    for (const dx of [-2.2, 2.2]) rectWin('W', tc + dx, 2.6, 3.6, 0.25, trim, 0.25, wo);
    rectWin('W', te, 2.4, 3.6, 0.25, trim, 0.25);
    // 门楼两侧的两层通高窗：米色窗套内两組三联竖窗
    const tb = s * (pw + bayW / 2);
    strip('W', trim, tb, bayW - 0.6, 5.3, 9, 0.3, 0.13);
    strip('W', win, tb, 4.9, 5.3, 8.2, 0.06, 0.3);
    for (const dx of [-0.95, 0, 0.95]) strip('W', trim, tb + dx, dx ? 0.2 : 0.5, 5.3, 8.3, 0.1, 0.36);
    strip('W', bar, tb, 4.9, F1 + 0.1, 0.08, 0.05, 0.36);
  }
  strip('W', pink, 0, D + 0.3, F1, 0.6, 0.2, 0.08);
  strip('W', pink, 0, D + 0.3, F2, 0.45, 0.2, 0.1);
  // 三层：成组高窗 + 中央小阳台栏杆
  for (let k = 0; k <= 4; k++) for (const s of k ? [-1, 1] : [1]) {
    const t = s * 4.8 * k;
    strip('W', trim, t, 3.9, F2 + 2.45, 4.1, 0.32, 0.14);
    for (const dx of [-1.2, 0, 1.2]) strip('W', win, t + dx, 0.95, F2 + 2.45, 3.3, 0.06, 0.32);
    strip('W', bar, t, 3.3, F2 + 3.1, 0.08, 0.05, 0.36);
  }
  for (const y of [F2 + 0.12, F2 + 1.08]) strip('W', rail, 0, 3.6, y, 0.08, 0.1, 0.75);
  for (let t = -1.7; t <= 1.71; t += 0.38) strip('W', rail, t, 0.05, F2 + 0.6, 0.95, 0.05, 0.75);
  vent('W', 23, F2 + 3); vent('W', -23, F2 + 3);

  // ---- 檐口与西立面女儿墙上的低缓山花
  for (const f of ['N', 'S']) strip(f, trim, 0, W + 1.4, H - 0.3, 0.6, 0.9, 0.3);
  strip('E', trim, 0, D + 1.4, H - 0.3, 0.6, 0.9, 0.3);
  strip('W', trim, 0, D + 1.4, H - 0.3, 0.6, 0.9, 0.3);
  const gh = 20, gr = 2.3, gy = H + 1.05;
  const ped = new THREE.Shape();
  ped.moveTo(-gh, 0); ped.lineTo(gh, 0); ped.lineTo(0, gr); ped.closePath();
  panel('W', 0, new THREE.ExtrudeGeometry(ped, { depth: 1, bevelEnabled: false }), cream, gy, -0.4);
  const slope = Math.atan2(gr, gh), rl = Math.hypot(gh, gr);
  for (const s of [-1, 1]) {
    const [x, y, z] = FACE.W.at(s * gh / 2, gy + gr / 2 + 0.05, 0.3);
    put(new THREE.BoxGeometry(rl + 0.6, 0.4, 1.5), trim, x, y, z, FACE.W.rot, -s * slope);
  }

  // ---- 玻璃厅：幕墙与竖挺横档、圆弧转角、玻璃坡屋顶山花朝外
  const { x0: hx0, x1: hx1, z0: hz0, z1: hz1, r: hr, h: hh } = hall;
  const zc = (hz0 + hz1) / 2, hlen = hx1 - hr - hx0, dlen = hz1 - hz0 - 2 * hr;
  const rise = 3.4, halfZ = (hz1 - hz0) / 2, sl = Math.hypot(halfZ, rise), ang = Math.atan2(rise, halfZ);
  for (const z of [hz0, hz1]) box(glass, hlen, hh, 0.06, (hx0 + hx1 - hr) / 2, hh / 2, z);
  box(glass, 0.06, hh, dlen, hx1, hh / 2, zc);
  for (const [cz, th0] of [[hz1 - hr, 0], [hz0 + hr, Math.PI / 2]]) {
    put(new THREE.CylinderGeometry(hr, hr, hh, 14, 1, true, th0, Math.PI / 2), glass, hx1 - hr, hh / 2, cz);
  }
  const gab = new THREE.Shape();
  gab.moveTo(-halfZ, 0); gab.lineTo(halfZ, 0); gab.lineTo(0, rise); gab.closePath();
  put(new THREE.ShapeGeometry(gab), glass, hx1, hh, zc, Math.PI / 2);
  const cx = (hx0 + hx1) / 2;
  put(new THREE.BoxGeometry(hx1 - hx0, 0.08, sl), glass, cx, hh + rise / 2, zc - halfZ / 2, 0, 0, ang);
  put(new THREE.BoxGeometry(hx1 - hx0, 0.08, sl), glass, cx, hh + rise / 2, zc + halfZ / 2, 0, 0, ang);
  // 二层楼板
  box(floor, hx1 - hx0 - 1.2, 0.35, hz1 - hz0 - 0.6, cx - 0.3, F1 - 0.175, zc);
  // 幕墙骨架
  const levels = [0.2, F1, F1 + 4, hh];
  for (const z of [hz0, hz1]) {
    for (let x = hx0 + 0.6; x <= hx1 - hr + 0.01; x += 1.7) box(steel, 0.16, hh, 0.2, x, hh / 2, z);
    for (const y of levels) box(steel, hlen, 0.2, 0.22, (hx0 + hx1 - hr) / 2, y, z);
  }
  for (let z = hz0 + hr; z <= hz1 - hr + 0.01; z += 1.7) box(steel, 0.2, hh, 0.16, hx1, hh / 2, z);
  for (const y of levels) box(steel, 0.22, 0.2, dlen, hx1, y, zc);
  for (const [cz, th0] of [[hz1 - hr, 0], [hz0 + hr, Math.PI / 2]]) {
    for (let k = 0; k <= 2; k++) {
      const th = th0 + (k * Math.PI) / 4;
      box(steel, 0.18, hh, 0.18, hx1 - hr + hr * Math.sin(th), hh / 2, cz + hr * Math.cos(th));
    }
    for (const y of levels) put(new THREE.TorusGeometry(hr, 0.1, 6, 12, Math.PI / 2), steel, hx1 - hr, y, cz, 0, 0, th0 ? -Math.PI / 2 : Math.PI / 2);
  }
  for (const sz of [-1, 1]) put(new THREE.BoxGeometry(0.2, 0.26, sl + 0.3), steel, hx1, hh + rise / 2, zc + (sz * halfZ) / 2, 0, 0, ang);
  box(steel, hx1 - hx0, 0.26, 0.26, cx, hh + rise, zc);
  for (const sz of [-1, 1]) box(steel, hx1 - hx0, 0.14, 0.14, cx, hh + rise / 2 + 0.1, zc + (sz * halfZ) / 2);
  return finishShell(shell, bins, W, D, H, u);
}

function buildPart(b, p, U, root) {
  const S = sharedMats();
  const H = b.height;
  const grp = new THREE.Group();
  grp.position.set(p.cx, 0, p.cz);
  grp.rotation.y = (-p.rot * Math.PI) / 180;
  root.add(grp);
  const u = b.U;
  const tex = facadeTextures(b.style, b.floors, b.gf / H, !!b.glass && p === b.parts[0], b.tint);
  const fMat = clipMat({ map: tex.map, emissiveMap: tex.emissive, emissive: 0xffffff, roughness: 0.82, metalness: 0.02, normalMap: tex.normal, normalScale: new THREE.Vector2(.78, .78) }, u.faClip, { night: U.night, lit: u.lit, facade:U });
  const rMat = clipMat({ map: roofTexture(b.style === 'gym' ? 'gym' : b.style === 'podium' ? 'deck' : 'flat'), roughness: 0.9 }, u.roofClip);
  let shell;
  if (b.style === 'ship') {
    const ship = makeShip(p, u);
    shell = ship.hull;
    grp.add(ship.details);
  } else if (b.style === 'stand') {
    const sh = new THREE.Shape(); sh.moveTo(-p.w / 2, 0); sh.lineTo(p.w / 2, 0); sh.lineTo(p.w / 2, 2); sh.lineTo(-p.w / 2, H); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: p.d, bevelEnabled: false }); geo.translate(0, 0, -p.d / 2);
    shell = new THREE.Mesh(geo, clipMat({ color: 0xbfc4c8, roughness: 0.8 }, u.faClip));
    const roof = new THREE.Mesh(new THREE.BoxGeometry(p.w * 0.9, 0.4, p.d), clipMat({ color: 0xf3f3f3, roughness: 0.5 }, u.roofClip));
    roof.position.set(-p.w * 0.1, H + 4, 0); roof.rotation.z = -0.12; grp.add(roof);
    if (p.flip) grp.rotation.y += Math.PI;
  } else if (b.id === 'corridor') {
    // 实景为双层通廊：下层车行人行拱洞与上层拱窗均真正镂空。
    shell = new THREE.Group();
    const stone = clipMat({ color: 0xa58d83, roughness: 0.9 }, u.faClip);
    const cream = clipMat({ color: 0xd9cda9, roughness: 0.86 }, u.faClip);
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(p.w + 0.45, 0.38, p.d + 0.45),
      clipMat({ color: 0xc7ad96, roughness: 0.86 }, u.faClip)
    );
    slab.position.y = b.gf;
    shell.add(slab);

    // 跨护城河段做成一跨过河：河内不设墩，桥台落在两岸。
    const moatLo = ux(SITE.moatRing.outer.x0) - p.cx, moatHi = ux(SITE.moatRing.inner.x0) - p.cx;
    const clear = { x: (moatLo + moatHi) / 2, r: (moatHi - moatLo) / 2 - 1.2, ry: 0.9, spring: 3.3 };
    const openings = [
      { x: 0, r: 4.3, ry: 2.25, spring: 2.05 },
      ...[-1, 1].flatMap((side) => [
        { x: side * 8.9, r: 3.0, ry: 1.75, spring: 2.35 },
        { x: side * 20.0, r: 2.3, ry: 1.55, spring: 2.45 },
        { x: side * 31.0, r: 1.55, ry: 1.25, spring: 2.55 },
      ]),
      clear,
    ].filter((o) => o === clear || Math.abs(o.x - clear.x) > o.r + clear.r);
    openings.sort((a, b) => a.x - b.x);
    // 门楼对准跨河桥跨的中点；两侧上层拱窗按剩余长度重新分开间。
    const portalHalf = 6.8, portalX = clear.x;
    const upperWindows = [-1, 1].flatMap((side) => {
      const span = p.w / 2 - side * portalX - portalHalf, n = Math.max(1, Math.round(span / 7.57)), bw = span / n;
      return Array.from({ length: n }, (_, i) => ({
        x: portalX + side * (portalHalf + (i + 0.5) * bw),
        r: Math.min(1.35, bw * 0.23), sill: 0.35, rectH: 1.25,
      }));
    });
    grp.userData.arcadeOpenings = openings;
    grp.userData.upperWindows = upperWindows;
    grp.userData.portalHalf = portalHalf;
    grp.userData.portalX = portalX;

    const arcadeShape = new THREE.Shape();
    arcadeShape.moveTo(-p.w / 2, 0); arcadeShape.lineTo(p.w / 2, 0);
    arcadeShape.lineTo(p.w / 2, b.gf); arcadeShape.lineTo(-p.w / 2, b.gf); arcadeShape.closePath();
    for (const { x, r, ry, spring } of openings) {
      const opening = new THREE.Path();
      opening.moveTo(x - r, 0); opening.lineTo(x - r, spring);
      opening.absellipse(x, spring, r, ry, Math.PI, 0, true, 0);
      opening.lineTo(x + r, 0); opening.closePath();
      arcadeShape.holes.push(opening);
    }
    const upperShape = new THREE.Shape();
    upperShape.moveTo(-p.w / 2, 0); upperShape.lineTo(p.w / 2, 0);
    upperShape.lineTo(p.w / 2, b.fh); upperShape.lineTo(-p.w / 2, b.fh); upperShape.closePath();
    for (const { x, r, sill, rectH } of upperWindows) {
      const opening = new THREE.Path();
      opening.moveTo(x - r, sill); opening.lineTo(x - r, sill + rectH);
      opening.absarc(x, sill + rectH, r, Math.PI, 0, true);
      opening.lineTo(x + r, sill); opening.closePath();
      upperShape.holes.push(opening);
    }
    for (const side of [-1, 1]) {
      const lowerGeo = new THREE.ExtrudeGeometry(arcadeShape, { depth: 0.75, bevelEnabled: false, curveSegments: 20 });
      lowerGeo.translate(0, 0, -0.375);
      const lower = new THREE.Mesh(lowerGeo, stone);
      lower.position.z = side * (p.d / 2 - 0.375);
      shell.add(lower);
      const upperGeo = new THREE.ExtrudeGeometry(upperShape, { depth: 0.55, bevelEnabled: false, curveSegments: 20 });
      upperGeo.translate(0, 0, -0.275);
      const upper = new THREE.Mesh(upperGeo, cream);
      upper.position.set(0, b.gf, side * (p.d / 2 - 0.275));
      shell.add(upper);
    }
    shell.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  } else if (b.id === 'canteen') {
    shell = buildCanteen(b, p, u, U);
  } else if (b.id === 'admin') {
    shell = buildAdmin(b, p, u, U);
  } else if (b.id === 'dorm_link') {
    shell = buildDormLink(b, p, u, U);
  } else if (b.id === 'podium' || b.id === 'podium_s') {
    shell = buildPodium(b, p, u, U);
  } else if (b.sky) {
    // 架空连廊：底层留空让道路通过，幕墙只取立面贴图的上部楼层，四角设支撑柱。
    const g = facadeBox(p.w, p.d, H - b.gf, BAY[b.style] || 30), uvA = g.getAttribute('uv'), g0 = b.gf / H;
    for (let i = 0; i < uvA.count; i++) uvA.setY(i, g0 + uvA.getY(i) * (1 - g0));
    shell = new THREE.Mesh(g, [fMat, rMat]);
    shell.position.y = b.gf;
    // 支撑柱：玻璃连廊用深色金属柱，城堡式连廊用浅色石柱。
    const glazed = !!b.glass;
    const pierMat = clipMat({ color: glazed ? 0x3f4648 : 0xcfc3a6, roughness: glazed ? 0.5 : 0.9, metalness: glazed ? 0.3 : 0 }, u.faClip);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.7, b.gf, 0.7), pierMat);
      pier.position.set(sx * (p.w / 2 - 0.5), b.gf / 2, sz * (p.d / 2 - 2.0));
      pier.castShadow = true; grp.add(pier);
    }
  } else {
    shell = new THREE.Mesh(facadeBox(p.w, p.d, H, BAY[b.style] || 30), [fMat, rMat]);
  }
  shell.castShadow = true; shell.receiveShadow = true;
  grp.add(shell);

  if (b.id === 'corridor') {
    // 实景细部：灰瓦坡顶、连续线脚、齿饰、壁柱框和带阳台的三角山花香槟色门楼。
    const trim = clipMat({ color: 0xc7ad96, roughness: 0.84 }, u.faClip);
    const cream = clipMat({ color: 0xe1d5b3, roughness: 0.84 }, u.faClip);
    const inset = clipMat({ color: 0xbfb294, roughness: 0.88, side: THREE.DoubleSide }, u.faClip);
    const roofMat = clipMat({ color: 0x747773, roughness: 0.92 }, u.roofClip);
    const openings = grp.userData.arcadeOpenings;
    const upperWindows = grp.userData.upperWindows;
    const portalHalf = grp.userData.portalHalf;
    const portalX = grp.userData.portalX;
    const addBox = (w, h, d, x, y, z, mat = cream) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z); grp.add(mesh); return mesh;
    };
    const archFrame = (x, baseY, z, r, rectH, ry, face, mat = trim, thickness = 0.14) => {
      const points = Array.from({ length: 33 }, (_, i) => {
        const a = (i / 32) * Math.PI;
        return new THREE.Vector3(x + Math.cos(a) * (r + 0.1), baseY + rectH + Math.sin(a) * (ry + 0.1), z + face * 0.035);
      });
      const arch = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, thickness, 7, false), mat);
      grp.add(arch);
      for (const sx of [-1, 1]) addBox(thickness * 1.8, rectH, 0.2, x + sx * (r + 0.1), baseY + rectH / 2, z + face * 0.035, mat);
    };

    // 低矮双坡屋顶位于上层拱窗之后，屋脊沿长廊方向布置。
    const roofHalf = p.d / 2 + 0.25, roofRise = 0.85;
    const roofSlope = Math.atan2(roofRise, roofHalf);
    for (const side of [-1, 1]) {
      const roof = addBox(p.w - 0.7, 0.16, Math.hypot(roofHalf, roofRise), 0, H + roofRise / 2, side * roofHalf / 2, roofMat);
      roof.rotation.x = side * roofSlope;
    }
    addBox(p.w - 0.5, 0.18, 0.28, 0, H + roofRise, 0, roofMat);

    // 下层各柱间增加实景中的矩形凹框，拱门轮廓按真实椭圆起拱描绘。
    const sorted = [...openings].sort((a, b) => a.x - b.x);
    const pierRanges = [];
    let cursor = -p.w / 2;
    for (const opening of sorted) {
      pierRanges.push([cursor, opening.x - opening.r]); cursor = opening.x + opening.r;
    }
    pierRanges.push([cursor, p.w / 2]);
    for (const side of [-1, 1]) {
      const z = side * (p.d / 2 + 0.06);
      for (const { x, r, ry, spring } of openings) archFrame(x, 0, z, r, spring, ry, side, trim, r > 4 ? 0.2 : 0.13);
      for (const [a, c] of pierRanges) {
        if (c - a < 1.15) continue;
        const x = (a + c) / 2, w = Math.min(0.72, (c - a) * 0.34);
        addBox(w + 0.24, 1.72, 0.12, x, 1.7, z, trim);
        addBox(w, 1.46, 0.14, x, 1.7, z + side * 0.04, inset);
      }
      addBox(p.w + 0.65, 0.24, 0.5, 0, b.gf - 0.02, z, cream);
      addBox(p.w + 0.35, 0.18, 0.38, 0, H - 0.12, z, cream);
      for (let x = -p.w / 2 + 0.7; x < p.w / 2; x += 1.55) {
        addBox(0.5, 0.42, 0.42, x, b.gf - 0.32, side * (p.d / 2 + 0.16), trim);
      }
      for (const { x, r, sill, rectH } of upperWindows) {
        archFrame(x, b.gf + sill, side * (p.d / 2 + 0.08), r, rectH, r, side, cream, 0.11);
      }

      // 中央突出门楼本身也开真拱洞，保持上下层和两侧的通透关系。
      const portalH = b.fh + 0.9, portalR = 1.75, portalSill = 0.32, portalRect = 1.65;
      const portalShape = new THREE.Shape();
      portalShape.moveTo(-portalHalf, 0); portalShape.lineTo(portalHalf, 0);
      portalShape.lineTo(portalHalf, portalH); portalShape.lineTo(-portalHalf, portalH); portalShape.closePath();
      const portalHole = new THREE.Path();
      portalHole.moveTo(-portalR, portalSill); portalHole.lineTo(-portalR, portalSill + portalRect);
      portalHole.absarc(0, portalSill + portalRect, portalR, Math.PI, 0, true);
      portalHole.lineTo(portalR, portalSill); portalHole.closePath(); portalShape.holes.push(portalHole);
      // 门楼整体随 portalX 平移（网格位置），形体本身仍以自身中线为原点。
      const portalGeo = new THREE.ExtrudeGeometry(portalShape, { depth: 0.82, bevelEnabled: false, curveSegments: 24 });
      portalGeo.translate(0, 0, -0.41);
      const portal = new THREE.Mesh(portalGeo, cream);
      portal.position.set(portalX, b.gf, side * (p.d / 2 + 0.55)); grp.add(portal);
      const portalFace = side * (p.d / 2 + 1.0);
      archFrame(portalX, b.gf + portalSill, portalFace, portalR, portalRect, portalR, side, trim, 0.16);
      for (const x of [portalX - portalHalf + 0.45, portalX + portalHalf - 0.45]) {
        addBox(0.42, portalH - 0.25, 0.24, x, b.gf + portalH / 2, portalFace, trim);
      }

      // 阳台栏板：实体栏柱、上下扶手及两侧回弯。
      addBox(11.0, 0.28, 1.65, portalX, b.gf + 0.06, side * (p.d / 2 + 1.25), trim);
      const railZ = side * (p.d / 2 + 2.0);
      addBox(10.2, 0.18, 0.28, portalX, b.gf + 1.08, railZ, cream);
      addBox(10.2, 0.16, 0.3, portalX, b.gf + 0.18, railZ, cream);
      for (let x = -4.8; x <= 4.81; x += 0.8) addBox(0.18, 0.82, 0.22, portalX + x, b.gf + 0.61, railZ, cream);
      for (const x of [-5.0, 5.0]) addBox(0.24, 0.18, 1.55, portalX + x, b.gf + 1.08, side * (p.d / 2 + 1.25), cream);

      // 三角山花带内凹三角面和三层轮廓线。
      const pedimentShape = new THREE.Shape();
      pedimentShape.moveTo(-7.1, 0); pedimentShape.lineTo(7.1, 0); pedimentShape.lineTo(0, 2.35); pedimentShape.closePath();
      const pedimentGeo = new THREE.ExtrudeGeometry(pedimentShape, { depth: 0.82, bevelEnabled: false });
      pedimentGeo.translate(0, 0, -0.41);
      const pediment = new THREE.Mesh(pedimentGeo, cream);
      pediment.position.set(portalX, H + 0.75, side * (p.d / 2 + 0.55)); grp.add(pediment);
      const innerShape = new THREE.Shape();
      innerShape.moveTo(-5.85, 0); innerShape.lineTo(5.85, 0); innerShape.lineTo(0, 1.78); innerShape.closePath();
      const inner = new THREE.Mesh(new THREE.ShapeGeometry(innerShape), inset);
      inner.position.set(portalX, H + 1.02, side * (p.d / 2 + 0.99)); grp.add(inner);
      addBox(14.5, 0.2, 0.24, portalX, H + 0.77, portalFace, trim);
      const slope = Math.atan2(2.35, 7.1), beamLength = Math.hypot(7.1, 2.35);
      for (const sx of [-1, 1]) {
        const beam = addBox(beamLength, 0.2, 0.24, portalX + sx * 3.55, H + 1.925, portalFace, trim);
        beam.rotation.z = -sx * slope;
      }
    }
    grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  }

  // architectural relief for the castle complex: belt course, cornice, projecting pilasters, parapet merlons
  if (['castle', 'gate', 'atrium'].includes(b.style)) {
    const dm = clipMat({ color: 0xe9d5ab, roughness: 0.85 }, u.faClip);
    // 实例网格单独用一份同参数的材质：同一份材质既给实例网格又给普通网格用时，
    // three.js 每次在两者之间切换都要重算一遍着色器参数（实测每帧 160 多次，占主线程约两成）。
    const dmInst = clipMat({ color: 0xe9d5ab, roughness: 0.85 }, u.faClip);
    const pinkM = clipMat({ color: 0xa98a80, roughness: 0.8 }, u.faClip);
    if (b.style !== 'gate') {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.9, 0.7, p.d + 0.9), dm); belt.position.y = b.gf - 0.1; belt.castShadow = true; grp.add(belt);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.5, 0.9, p.d + 0.5), pinkM); plinth.position.y = 0.45; grp.add(plinth);
    }
    const corn = new THREE.Mesh(new THREE.BoxGeometry(p.w + 1.3, 0.8, p.d + 1.3), dm); corn.position.y = H - 0.5; corn.castShadow = true; grp.add(corn);
    const corn2 = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.8, 0.35, p.d + 0.8), dm); corn2.position.y = H - 1.2; grp.add(corn2);
    const bay = (BAY[b.style] || 30) / 4, ph2 = H - b.gf - 0.3;
    const pg = new THREE.BoxGeometry(1.0, ph2, 0.45); pg.translate(0, b.gf + ph2 / 2, 0);
    const pil = [];
    for (let x = -p.w / 2; x <= p.w / 2 + 0.01; x += bay) {
      const inPortal = b.style === 'gate' && Math.abs(x) < p.w * 0.36 + 1;
      if (!inPortal) pil.push([x, p.d / 2 + 0.2, 0]);
      pil.push([x, -p.d / 2 - 0.2, 0]);
    }
    for (let z = -p.d / 2; z <= p.d / 2 + 0.01; z += bay) pil.push([p.w / 2 + 0.2, z, Math.PI / 2], [-p.w / 2 - 0.2, z, Math.PI / 2]);
    const pim = new THREE.InstancedMesh(pg, dmInst, pil.length);
    const q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    pil.forEach(([x, z, r], i) => pim.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r), one)));
    pim.castShadow = true; grp.add(pim);
  }

  // projecting stone window sills and lintels give the flat facade real depth up close
  if (['castle', 'gate', 'atrium'].includes(b.style) && !b.glass) {
    const bay = (BAY[b.style] || 30) / 4;
    const winW = Math.min(2.4, bay * 0.21 + 0.55);
    const sm = [], lm = [];
    const push = (arr, x, y, z, sx, sz) => arr.push(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, 1, sz)));
    const faces = [[p.w, 'z', 1], [p.w, 'z', -1], [p.d, 'x', 1], [p.d, 'x', -1]];
    for (const [len, axis, sign] of faces) {
      const n = Math.ceil(len / bay);
      for (let i = 1; i < b.floors; i++) {
        const ys = b.gf + (i - 0.8) * b.fh - 0.09;
        const yt = b.gf + (i - 0.2) * b.fh + 0.07;
        for (let j = 0; j < n; j++) for (const f of [0.315, 0.655]) {
          const t = -len / 2 + (j + f) * bay;
          if (Math.abs(t) > len / 2 - 0.8) continue;
          if (axis === 'z') {
            push(sm, t, ys, sign * (p.d / 2 + 0.17), winW, 0.36);
            push(lm, t, yt, sign * (p.d / 2 + 0.15), winW + 0.35, 0.3);
          } else {
            push(sm, sign * (p.w / 2 + 0.17), ys, t, 0.36, winW);
            push(lm, sign * (p.w / 2 + 0.15), yt, t, 0.3, winW + 0.35);
          }
        }
      }
    }
    const sillMat = clipMat({ color: 0xe3cda2, roughness: 0.82 }, u.faClip);
    const sillGeo = new THREE.BoxGeometry(1, 0.15, 1);
    for (const list of [sm, lm]) {
      const im = new THREE.InstancedMesh(sillGeo, sillMat, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = true; grp.add(im);
    }
  }

  // dormitory facade relief: protruding charcoal piers, stone sills, AC boxes and corner downpipes
  if (b.style === 'dormC') {
    const bay = (BAY.dormC || 14) / 4;
    const q = new THREE.Quaternion();
    const mat4 = (x, y, z, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
    const sills = [], acs = [];
    const addWin = (len, axis, sign) => {
      const n = Math.ceil(len / bay);
      for (let i = 1; i < b.floors; i++) {
        const ys = b.gf + (i - 0.77) * b.fh - 0.06;
        for (let j = 0; j < n; j++) {
          const c0 = -len / 2 + (j + 0.5) * bay;
          for (const off of [-0.57, 0.57]) {
            const t = c0 + off;
            if (Math.abs(t) > len / 2 - 0.5) continue;
            if (axis === 'z') sills.push(mat4(t, ys, sign * (p.d / 2 + 0.18), 1.22, 0.1, 0.24));
            else sills.push(mat4(sign * (p.w / 2 + 0.18), ys, t, 0.24, 0.1, 1.22));
          }
          if (i >= 2 && i <= 5 && j % 2 === 0) {
            const t = c0 + 0.57;
            if (Math.abs(t) < len / 2 - 0.7) {
              const ya = ys - 0.5;
              if (axis === 'z') acs.push(mat4(t, ya, sign * (p.d / 2 + 0.48), 0.72, 0.5, 0.42));
              else acs.push(mat4(sign * (p.w / 2 + 0.48), ya, t, 0.42, 0.5, 0.72));
            }
          }
        }
      }
    };
    addWin(p.w, 'z', 1); addWin(p.w, 'z', -1); addWin(p.d, 'x', 1); addWin(p.d, 'x', -1);
    const sillMat = clipMat({ color: 0xb9c3bf, roughness: 0.85 }, u.faClip);
    const sill = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), sillMat, sills.length);
    sills.forEach((m, i) => sill.setMatrixAt(i, m));
    sill.castShadow = true; grp.add(sill);
    const acMat = clipMat({ map: acTexture(), roughness: 0.8 }, u.faClip);
    const ac = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), acMat, acs.length);
    acs.forEach((m, i) => ac.setMatrixAt(i, m));
    ac.castShadow = true; grp.add(ac);
    const dpGeo = new THREE.CylinderGeometry(0.1, 0.12, 1, 6); dpGeo.translate(0, 0.5, 0);
    const dpMat = clipMat({ color: 0x4f5658, roughness: 0.7 }, u.faClip);
    const dpm = new THREE.InstancedMesh(dpGeo, dpMat, 4);
    let di = 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) dpm.setMatrixAt(di++, mat4(sx * (p.w / 2 - 0.3), 0.1, sz * (p.d / 2 + 0.16), 1, H - 0.4, 1));
    dpm.castShadow = true; grp.add(dpm);
  }

  // one entrance porch and a rooftop solar water heater per dorm block
  if (b.style === 'dormC' && p === b.parts[0]) {
    const sgn = b.doorFace || 1;
    const faceZ = (off) => sgn * (p.d / 2 + off);
    const glassM = clipMat({ color: 0x263840, roughness: 0.2, metalness: 0.4, emissive: 0x2a1a0a, emissiveIntensity: 0.55 }, u.faClip);
    const lightM = clipMat({ color: 0xdfe3df, roughness: 0.7 }, u.faClip);
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3.2, 0.12), glassM);
    door.position.set(0, 1.75, faceZ(0.07)); grp.add(door);
    for (const sx of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.4, 0.12), lightM);
      bar.position.set(sx * 1.6, 1.8, faceZ(0.14)); grp.add(bar);
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.85, 0.14), lightM);
      col.position.set(sx * 2.2, 1.93, faceZ(1.55)); grp.add(col);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), S.lamp);
      lamp.position.set(sx * 1.85, 2.95, faceZ(0.18)); grp.add(lamp);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.12), lightM);
    topBar.position.set(0, 3.46, faceZ(0.14)); grp.add(topBar);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 1.9), lightM);
    canopy.position.set(0, 3.95, faceZ(0.85)); canopy.castShadow = true; grp.add(canopy);
    for (const [w, h, z] of [[6.0, 0.16, 1.35], [5.4, 0.32, 0.65]]) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.9), lightM);
      step.position.set(0, h / 2, faceZ(z)); step.receiveShadow = true; grp.add(step);
    }
    const num = (b.id.match(/\d+/) || ['1'])[0];
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.34), clipMat({ map: bannerTexture(`${num}号楼`, '#3f4648', '#f0e0bc'), roughness: 0.6 }, u.faClip));
    plaque.position.set(0, 4.55, faceZ(0.08));
    if (sgn < 0) plaque.rotation.y = Math.PI;
    grp.add(plaque);

    const solar = new THREE.Group(); grp.add(solar);
    const panelM = clipMat({ color: 0x2d4358, roughness: 0.34, metalness: 0.5 }, u.roofClip);
    const tankM = clipMat({ color: 0x9aa19f, roughness: 0.65 }, u.roofClip);
    for (const sx of [-1, 1]) {
      const pan = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 1.35), panelM);
      pan.position.set(sx * 1.35, H + 1.55, -0.35); pan.rotation.x = -0.36; solar.add(pan);
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 2.6, 12), tankM);
    tank.rotation.z = Math.PI / 2; tank.position.set(0, H + 1.85, -1.35); solar.add(tank);
  }

  // slender mullions and transoms over the glass curtain wall
  if (b.glass) {
    const mm = clipMat({ color: 0xdde8ef, roughness: 0.25, metalness: 0.55 }, u.faClip);
    const list = [];
    const push = (x, y, z, sx, sy, sz) => list.push(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)));
    const y0 = b.sky ? b.gf : 0, ym = (H + y0) / 2, yh = H - y0 - 0.3;
    for (const sign of [1, -1]) {
      for (let t = -p.w / 2 + 1.2; t <= p.w / 2 - 1.2; t += 2.4) push(t, ym, sign * (p.d / 2 + 0.12), 0.13, yh, 0.2);
      for (let t = -p.d / 2 + 1.2; t <= p.d / 2 - 1.2; t += 2.4) push(sign * (p.w / 2 + 0.12), ym, t, 0.2, yh, 0.13);
      for (let i = 0; i < b.floors; i++) {
        const y = b.gf + i * b.fh;
        push(0, y, sign * (p.d / 2 + 0.13), p.w, 0.13, 0.22);
        push(sign * (p.w / 2 + 0.13), y, 0, 0.22, 0.13, p.d);
      }
    }
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mm, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    grp.add(im);
  }

  // 连廊上下各一道边框（架空连廊的框自净空高度起算）：玻璃连廊为深色金属框并带四角立柱，
  // 城堡式连廊只用一道浅色石质底梁托住廊身，不再加深色框和角柱。
  if (b.link) {
    const glazed = !!b.glass;
    const fm = clipMat({ color: glazed ? 0x3f4648 : 0xd9cba8, roughness: glazed ? 0.5 : 0.9, metalness: glazed ? 0.3 : 0 }, u.faClip);
    const y0 = b.sky ? b.gf : 0;
    if (glazed) {
      const top = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.5, 0.35, p.d + 0.5), fm);
      top.position.y = H - 0.18; top.castShadow = true; grp.add(top);
    }
    const bot = new THREE.Mesh(new THREE.BoxGeometry(p.w + (glazed ? 0.4 : 0.12), 0.4, p.d + (glazed ? 0.4 : 0.12)), fm);
    bot.position.y = y0 + 0.2; grp.add(bot);
    if (glazed) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, H - y0, 0.32), fm);
      col.position.set(sx * (p.w / 2), (H + y0) / 2, sz * (p.d / 2)); grp.add(col);
    }
  }

  // parapet / crenellations（行政楼、宿舍入口厅自带女儿墙）
  if (!['ship', 'stand', 'gym'].includes(b.style) && !['admin', 'dorm_link', 'podium', 'podium_s'].includes(b.id)) {
    const cr = new THREE.Group(); cr.position.y = H; grp.add(cr);
    const pmColor = (b.style === 'dormC' || (b.link && b.glass)) ? 0x4a5052 : 0xe6d3ad;
    const pm = clipMat({ color: pmColor, roughness: 0.9 }, u.roofClip);
    const pmInst = clipMat({ color: pmColor, roughness: 0.9 }, u.roofClip);   // 实例网格专用，理由同 dmInst
    const ph = b.crenel ? 1.2 : 1.1;
    const band = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.6, ph, p.d + 0.6), pm);
    band.position.y = ph / 2;
    cr.add(band);
    if (b.style === 'dormC') {
      // light roof railing posts seen on the real C-shaped dorm
      const postGeo = new THREE.BoxGeometry(0.55, 0.62, 0.55);
      const postMat = clipMat({ color: 0xd2d8d4, roughness: 0.85 }, u.roofClip);
      const pts = [];
      for (let x = -p.w / 2 + 0.8; x <= p.w / 2 - 0.8; x += 2.7) pts.push([x, -p.d / 2, 0], [x, p.d / 2, 0]);
      for (let z = -p.d / 2 + 0.8; z <= p.d / 2 - 0.8; z += 2.7) pts.push([-p.w / 2, z, 1], [p.w / 2, z, 1]);
      const im = new THREE.InstancedMesh(postGeo, postMat, pts.length);
      const q = new THREE.Quaternion();
      pts.forEach(([x, z, r], i) => im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, ph + 0.3, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r * Math.PI / 2), new THREE.Vector3(1, 1, 1))));
      im.castShadow = true; cr.add(im);
    }
    if (!b.crenel && ['castle', 'gate'].includes(b.style)) {
      const mg = new THREE.BoxGeometry(1.1, 1.2, 0.7);
      const per = [];
      for (let x = -p.w / 2 + 1; x <= p.w / 2 - 1; x += 2.4) per.push([x, -p.d / 2, 0], [x, p.d / 2, 0]);
      for (let z = -p.d / 2 + 1; z <= p.d / 2 - 1; z += 2.4) per.push([-p.w / 2, z, 1], [p.w / 2, z, 1]);
      const im = new THREE.InstancedMesh(mg, pmInst, per.length);
      const q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
      per.forEach(([x, z, r], i) => im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, ph + 0.6, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r * Math.PI / 2), one)));
      im.castShadow = true; cr.add(im);
    }
    if (b.crenel) {
      const mg = new THREE.BoxGeometry(1.3, 1.6, 1.3);
      const per = [];
      const nx = Math.max(2, Math.round(p.w / 2.6)), nz = Math.max(2, Math.round(p.d / 2.6));
      for (let i = 0; i <= nx; i++) { const x = -p.w / 2 + (i / nx) * p.w; per.push([x, -p.d / 2], [x, p.d / 2]); }
      for (let i = 1; i < nz; i++) { const z = -p.d / 2 + (i / nz) * p.d; per.push([-p.w / 2, z], [p.w / 2, z]); }
      const im = new THREE.InstancedMesh(mg, pmInst, per.length);
      per.forEach(([x, z], i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, ph + 0.8, z)));
      im.castShadow = true; cr.add(im);
      // small roof turret with a copper dome and a gilded finial
      const tur = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.7, 3.4, 12), pm); tur.position.set(0, ph + 1.7, 0); cr.add(tur);
      const domeMat = clipMat({ color: 0x8d5f52, roughness: 0.55, metalness: 0.25 }, u.roofClip);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.9, 14, 9, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
      dome.position.set(0, ph + 3.4, 0); dome.scale.y = 1.15; dome.castShadow = true; cr.add(dome);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.12, 6, 20), domeMat); rim.rotation.x = Math.PI / 2; rim.position.y = ph + 3.4; cr.add(rim);
      const gold = clipMat({ color: 0xd6ab52, roughness: 0.3, metalness: 0.85 }, u.roofClip);
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.5, 6), gold); fin.position.set(0, ph + 6.2, 0); cr.add(fin);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), gold); ball.position.set(0, ph + 6.98, 0); cr.add(ball);
    } else if (!['canteen', 'admin', 'dorm_link'].includes(b.id) && ['castle', 'dorm', 'dormC', 'arcade', 'atrium'].includes(b.style)) {
      // rooftop equipment boxes
      const n = Math.floor((p.w * p.d) / 900);
      for (let i = 0; i < Math.min(n, 4); i++) {
        const bx = new THREE.Mesh(new THREE.BoxGeometry(3 + rand() * 4, 2 + rand() * 1.5, 3 + rand() * 3), pm);
        bx.position.set((rand() - 0.5) * (p.w - 8), ph + 1, (rand() - 0.5) * (p.d - 8)); bx.castShadow = true; cr.add(bx);
      }
    }
  }
  if (b.id === 'corridor') {
    // 二层楼面缓坡对齐两端标高；地面墙脚保持落地，拱门随高度平滑过渡。
    const rise = BUILDINGS.find((item) => item.id === 'tb_w').gf - b.gf;
    grp.traverse((o) => {
      if (!o.isMesh) return;
      const pos = o.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const t = THREE.MathUtils.clamp((pos.getX(i) + o.position.x + p.w / 2) / p.w, 0, 1);
        const worldY = pos.getY(i) + o.position.y;
        const heightWeight = THREE.MathUtils.clamp(worldY / b.gf, 0, 1);
        pos.setY(i, pos.getY(i) + t * rise * heightWeight);
      }
      pos.needsUpdate = true;
      o.geometry.computeVertexNormals();
      o.geometry.computeBoundingSphere();
    });
  }
  if (b.style === 'atrium') {
    const dome = new THREE.Mesh(new THREE.BoxGeometry(p.w * 0.7, 2.2, p.d * 0.85), clipMat({ color: 0xe9d7b0, roughness: 0.85, metalness: 0.02 }, u.roofClip));
    dome.position.y = H + 2.2; grp.add(dome);
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(p.w * 0.35, p.w * 0.35, p.d * 0.85, 16, 1, false, -Math.PI / 2, Math.PI), clipMat({ color: 0xe9d7b0, roughness: 0.85, metalness: 0.02 }, u.roofClip));
    ridge.rotation.x = Math.PI / 2; ridge.scale.set(1, 1, 0.35); ridge.position.y = H + 3.3; grp.add(ridge);
  }
  if (b.style === 'gate') {
    // grand three-bay entrance: arched glass portal, granite archivolt, paired columns and steps
    const r = p.w * 0.36, rectH = 7.0, topH = rectH + r;
    const glassMat = clipMat({ color: 0x24414c, roughness: 0.18, metalness: 0.5, emissive: 0x3b2410, emissiveIntensity: 1.0 }, u.faClip);
    const granite = clipMat({ color: 0xb4958a, roughness: 0.78 }, u.faClip);
    const cream = clipMat({ color: 0xf0e0bc, roughness: 0.78 }, u.faClip);
    const bronze = clipMat({ color: 0x7a5a35, roughness: 0.35, metalness: 0.7 }, u.faClip);
    const sh = new THREE.Shape();
    sh.moveTo(-r, 0); sh.lineTo(r, 0); sh.lineTo(r, rectH); sh.absarc(0, rectH, r, 0, Math.PI, false); sh.lineTo(-r, 0);
    const portal = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.35, bevelEnabled: false }), glassMat);
    portal.position.set(0, 0.25, p.d / 2 - 0.2); grp.add(portal);
    // glazing bars and bronze door leaves
    for (let k = -1; k <= 1; k++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, topH - 0.4, 0.18), bronze);
      bar.position.set((k * r) / 1.6, (topH - 0.4) / 2 + 0.25, p.d / 2 + 0.18); grp.add(bar);
    }
    for (const y of [2.6, 5.2, 7.4]) {
      const tr = new THREE.Mesh(new THREE.BoxGeometry(r * 1.75, 0.14, 0.18), bronze); tr.position.set(0, y, p.d / 2 + 0.18); grp.add(tr);
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(r * 0.9, 3.4, 0.16), bronze); door.position.set(0, 1.95, p.d / 2 + 0.22); grp.add(door);
    const split = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.4, 0.2), glassMat); split.position.set(0, 1.95, p.d / 2 + 0.24); grp.add(split);
    // granite archivolt and jambs
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.55, 0.55, 8, 30, Math.PI), granite);
    ring.position.set(0, rectH + 0.25, p.d / 2 + 0.35); grp.add(ring);
    for (const sx of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(1.1, rectH, 1.1), granite);
      jamb.position.set(sx * (r + 0.55), rectH / 2 + 0.25, p.d / 2 + 0.35); grp.add(jamb);
      // paired columns on pedestals
      const ped = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 1.5), cream); ped.position.set(sx * (r + 2.15), 0.25, p.d / 2 + 2.1); grp.add(ped);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 11.2, 14), cream); col.position.set(sx * (r + 2.15), 6.1, p.d / 2 + 2.1); col.castShadow = true; grp.add(col);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.55, 1.35), cream); cap.position.set(sx * (r + 2.15), 11.95, p.d / 2 + 2.1); grp.add(cap);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), S.lamp); lamp.position.set(sx * (r + 1.35), 6.9, p.d / 2 + 0.8); grp.add(lamp);
    }
    const key = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.9, 1.2), cream); key.position.set(0, topH + 0.35, p.d / 2 + 0.35); grp.add(key);
    const ent = new THREE.Mesh(new THREE.BoxGeometry(r * 2 + 5.6, 1.05, 3.3), cream); ent.position.set(0, topH + 1.8, p.d / 2 + 1.1); ent.castShadow = true; grp.add(ent);
    const ent2 = new THREE.Mesh(new THREE.BoxGeometry(r * 2 + 4.9, 0.35, 2.9), granite); ent2.position.set(0, topH + 1.2, p.d / 2 + 1.1); grp.add(ent2);
    for (let k = 0; k < 4; k++) {
      const sw = r * 2 + 7.2 - k * 1.1, shh = 0.22 * (4 - k);
      const stp = new THREE.Mesh(new THREE.BoxGeometry(sw, shh, 1.0), cream);
      stp.position.set(0, shh / 2, p.d / 2 + 3.4 + k * 0.9); stp.receiveShadow = true; grp.add(stp);
    }
    // building name on the entrance entablature
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 1.25), clipMat({ map: bannerTexture('福州软件职业技术学院', '#a98a80', '#f5e4b8'), roughness: 0.4, metalness: 0.3 }, u.faClip));
    plate.position.set(0, topH + 1.8, p.d / 2 + 2.96); grp.add(plate);
    const plate2 = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 1.6), clipMat({ map: bannerTexture('福州软件职业技术学院', '#b3893c', '#fffaf0'), roughness: 0.4, metalness: 0.3 }, u.roofClip));
    plate2.position.set(0, H - 3, p.d / 2 + 0.7); grp.add(plate2);
  }

  // skeleton (concrete frame), slabs and scaffold net
  const sk = skeletonTexture().clone(); sk.needsUpdate = true;
  sk.repeat.set(1, 1);
  const skMat = clipMat({ map: sk, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.95, color: 0xdedad0 }, u.skClip);
  const skBox = new THREE.Mesh(boxUV(p.w - 0.4, p.d - 0.4, H, 7, b.fh, b.gf), [skMat, skMat, HIDDEN, HIDDEN, skMat, skMat]);
  skBox.castShadow = true;
  if (b.style !== 'ship' && b.style !== 'stand') grp.add(skBox);
  const slabGeo = tileBox(p.w, 0.35, p.d, 12);
  const slabs = [];
  for (let i = 1; i <= b.floors; i++) {
    const y = b.gf + (i - 1) * b.fh;
    const s = new THREE.Mesh(slabGeo, S.concrete); s.position.y = Math.min(y, H) - 0.17; s.castShadow = true; s.receiveShadow = true; grp.add(s);
    slabs.push(s);
  }
  const netMat = clipMat({ map: netTexture(), transparent: true, opacity: 0.93, side: THREE.DoubleSide,   roughness: 1, depthWrite: true }, u.netClip);
    const net = new THREE.Mesh(boxUV(p.w + 2.4, p.d + 2.4, H + 2.5, 4, 1.6, 1.6, true), [netMat, netMat, HIDDEN, HIDDEN, netMat, netMat]);
    if (!['ship', 'stand', 'gym'].includes(b.style)) grp.add(net);

  // pit: textured walls and floor, crown beam with edge rails, then the raft foundation with its rebar mat
  const pitDepth = H > 20 ? 7 : 4.5;
  const pit = new THREE.Group(); grp.add(pit);
  const pw = p.w + 6, pd = p.d + 6;
  const pitWalls = new THREE.Mesh(pitGeometry(pw, pd), [S.pitWall, S.pitFloor]);
  pitWalls.receiveShadow = true;
  pit.add(pitWalls);
  pit.add(merged([pitRimGeometry(pw, pd)], S.concrete));
  pit.add(merged([pitRailGeometry(pw, pd)], S.yellow, false));
  const found = new THREE.Mesh(tileBox(p.w + 2, 1, p.d + 2, 12), S.concrete); found.geometry.translate(0, -0.5, 0); found.receiveShadow = true; pit.add(found);
  const rebar = new THREE.Mesh(tilePlane(p.w + 1.6, p.d + 1.6, 2.4), S.rebarMat); pit.add(rebar);
  const mound = new THREE.Mesh(moundGeometry(), S.mound); mound.position.set(pw / 2 + 9, 0, 0); mound.castShadow = true; mound.receiveShadow = true; grp.add(mound);
  const exc = makeExcavator(); grp.add(exc);

  // 性能：每帧 update() 只改下面这几个节点的变换（位置、旋转、缩放），其余子节点建好就不再动
  // （外壳、门窗、装饰靠裁剪 uniform 变化）。关掉它们的自动矩阵更新，省下每帧重算几千个矩阵。
  // 关掉后父节点（grp）变化时子节点的世界矩阵仍会跟着更新，画面不变。
  const moving = new Set([pit, found, rebar, mound, exc, skBox, net, ...slabs]);
  markStatic(grp, moving);

  return { grp, skBox, slabs, net, pit, pitWalls, found, rebar, pitDepth, mound, exc, pw, pd, part: p };
}

// 把 subtree 下不会移动的节点标成静态（matrixAutoUpdate = false），整棵静态子树一起标。
// exclude 里的节点及其子树保持自动更新：它们每帧会被 update() 改位置、旋转或缩放。
// subtree 自己也标成静态：它每帧都重算本地矩阵的话，three.js 会把整棵子树的世界矩阵强制重算一遍。
function markStatic(subtree, exclude = new Set()) {
  const visit = (node) => {
    if (exclude.has(node)) return;
    // 必须先把当前位置、旋转、缩放算进本地矩阵：关掉自动更新后，three.js 不会再算，
    // 节点会带着单位矩阵被画到父节点的原点。
    node.updateMatrix();
    node.matrixAutoUpdate = false;
    for (const child of node.children) visit(child);
  };
  visit(subtree);
}

// box geometry with UVs scaled so one texture repeat == one bay x one floor (skeleton/net)
function boxUV(w, d, h, bayW, fh, gf, unitH = false) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nx = nor.getX(i), ny = nor.getY(i);
    if (Math.abs(ny) > 0.5) { uv.setXY(i, x / bayW, z / bayW); continue; }
    const horiz = Math.abs(nx) > 0.5 ? z : x;
    const v = unitH ? y / fh : (y < gf ? (y / gf) : 1 + (y - gf) / fh);
    uv.setXY(i, horiz / bayW, v);
  }
  return g;
}

// ---------------------------------------------------------------- site extras
function makeFence(U) {
  const S = sharedMats();
  const g = new THREE.Group();
  const pts = SITE.campus.map(([x, y]) => new THREE.Vector2(ux(x), uz(y)));
  const fenceMat = new THREE.MeshStandardMaterial({ map: hoardingTexture(), roughness: 0.7 });
  const slogans = ['安全第一 质量为本', '精心施工 筑梦福软', '厚德笃行 励学强技', '百年大计 质量第一', '文明施工 和谐共建'];
  let si = 0;
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = a.distanceTo(b);
    if (L < 1) continue;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const m = new THREE.Mesh(new THREE.BoxGeometry(L, 2.6, 0.2), fenceMat); m.geometry.translate(L / 2, 1.3, 0);
    // 压型钢板的肋每 8m 一个贴图周期
    const uv = m.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) * L) / 8);
    m.position.set(a.x, 0, a.y); m.rotation.y = -ang; m.castShadow = true; g.add(m);
    segs.push(m);
    for (let t = 30; t < L - 30; t += 120) {
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(16, 1.5), new THREE.MeshStandardMaterial({ map: bannerTexture(slogans[si++ % slogans.length]), side: THREE.DoubleSide, roughness: 0.8 }));
      ban.position.set(a.x + Math.cos(ang) * t, 1.25, a.y + Math.sin(ang) * t); ban.rotation.y = -ang;
      ban.translateZ(0.2); g.add(ban); segs.push(ban);
    }
  }
  void S;
  return { g, segs };
}

// 永久围墙（实景）：米色石砌方柱之间嵌黑色竖杆铁艺栏杆，柱顶上方三道刺铁丝，校门处留口。
function makeWallFence() {
  const g = new THREE.Group();
  g.name = 'fence';   // 便于在场景里直接找到围墙
  const steel = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.5, metalness: 0.6 });
  const pierMat = new THREE.MeshStandardMaterial({ color: 0xccc2ac, roughness: 0.86 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xb9ae95, roughness: 0.86 });
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0xb6b1a6, roughness: 0.95 });
  const pts = SITE.fenceLine, n = pts.length;
  const gates = [[SITE.schoolGate, 70], ...SITE.sideGates.map((gt) => [gt, gt.w])]
    .map(([p, w]) => ({ p: new THREE.Vector2(ux(p.x), uz(p.y)), half: w / 2 }));
  const kerbs = [], frames = [], bars = [], piers = [], caps = [], bases = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  // 沿校园边界逐边布置；经过校门（主校门、西侧次校门）的边挖掉门口那一段
  for (let i = 0; i < n; i++) {
    const a = new THREE.Vector2(ux(pts[i][0]), uz(pts[i][1])), b = new THREE.Vector2(ux(pts[(i + 1) % n][0]), uz(pts[(i + 1) % n][1]));
    const d = b.clone().sub(a), L = d.length();
    if (L < 1) continue;
    d.divideScalar(L);
    const ang = Math.atan2(d.y, d.x), rot = q.setFromAxisAngle(up, -ang);
    const local = (arr, w, h, dd, s, y) => {
      const geo = new THREE.BoxGeometry(w, h, dd);
      geo.applyMatrix4(m4.compose(new THREE.Vector3(a.x + d.x * s, y, a.y + d.y * s), rot, one));
      arr.push(geo);
    };
    const inst = (list, s, y) => list.push(m4.clone().compose(new THREE.Vector3(a.x + d.x * s, y, a.y + d.y * s), rot, one));
    let spans = [[0, L]];
    for (const { p: gate, half } of gates) {
      const sGate = (gate.x - a.x) * d.x + (gate.y - a.y) * d.y;
      if (sGate <= -half || sGate >= L + half || Math.abs((gate.x - a.x) * -d.y + (gate.y - a.y) * d.x) > 3) continue;
      spans = spans.flatMap(([s0, s1]) => {
        // 挖掉门口区间与本段的重叠部分；门口落在段端附近时只挖重叠的那一截。
        // 主校门离南墙这一段的起点只有 34.8m，而门宽半径是 35m：若要求整口都在段内才挖，这一段就一点没挖，围栏会横在校门和影壁墙里。
        const c0 = Math.max(s0, sGate - half), c1 = Math.min(s1, sGate + half);
        if (c0 >= c1) return [[s0, s1]];
        return [...(c0 > s0 + 0.3 ? [[s0, c0]] : []), ...(c1 < s1 - 0.3 ? [[c1, s1]] : [])];
      });
    }
    for (const [s0, s1] of spans) {
      const len = s1 - s0;
      if (len < 1) continue;
      const sm = (s0 + s1) / 2;
      local(kerbs, len, 0.22, 0.36, sm, 0.11);                 // 混凝土勒脚
      local(frames, len, 0.07, 0.07, sm, 2.0);                 // 上横杆
      local(frames, len, 0.05, 0.05, sm, 1.78);                // 次横杆
      local(frames, len, 0.06, 0.06, sm, 0.32);                // 下横杆
      for (const y of [2.56, 2.73, 2.9]) local(frames, len, 0.018, 0.018, sm, y); // 刺铁丝
      const nb = Math.max(1, Math.round(len / 0.135));
      for (let k = 0; k <= nb; k++) inst(bars, s0 + (k * len) / nb, 1.13);
      const np = Math.max(1, Math.round(len / 5.4));
      for (let k = 0; k <= np; k++) {
        const s = s0 + (k * len) / np;
        inst(piers, s, 1.175); inst(caps, s, 2.42); inst(bases, s, 0.15);
        local(frames, 0.06, 0.62, 0.06, s, 2.73);              // 柱顶挂刺铁丝的小立杆
      }
    }
  }
  const meshOf = (geos, mat) => {
    const m = new THREE.Mesh(mergeGeometries(geos, false), mat);
    m.castShadow = true; m.receiveShadow = true; g.add(m);
  };
  meshOf(kerbs, kerbMat); meshOf(frames, steel);
  const instMesh = (list, w, h, dd, mat) => {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(w, h, dd), mat, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = true; g.add(im);
  };
  instMesh(bars, 0.035, 1.82, 0.035, steel);
  instMesh(piers, 0.6, 2.35, 0.6, pierMat);
  instMesh(caps, 0.78, 0.12, 0.78, capMat);
  instMesh(bases, 0.74, 0.3, 0.74, capMat);
  return { g };
}

function makeCamp() {
  const S = sharedMats();
  const g = new THREE.Group();
  const roofBlue = new THREE.MeshStandardMaterial({ map: corrugatedTexture('#2b5fa8'), roughness: 0.55, metalness: 0.2 });
  const wall = new THREE.MeshStandardMaterial({ map: containerTexture(), roughness: 0.8 });
  const endWall = new THREE.MeshStandardMaterial({ map: corrugatedTexture('#eeeeea'), roughness: 0.8 });
  // 每间板房是一间带门窗的集装箱：四个立面按材质合并成两个网格，屋顶一个；整片临建再按这三类各实例化一次，
  // 这样 72 间板房只有 3 次绘制（逐间分开是 360 次）。
  const body = new THREE.BoxGeometry(6, 2.8, 3).toNonIndexed();
  // BoxGeometry 的面顺序是 +x -x +y -y +z -z，每个面 6 个顶点；只取需要的立面
  const faces = (indices) => mergeGeometries(indices.map((i) => {
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const a = body.attributes[name];
      g.setAttribute(name, new THREE.BufferAttribute(a.array.slice(i * 6 * a.itemSize, (i + 1) * 6 * a.itemSize), a.itemSize));
    }
    return g;
  }), false);
  const longGeo = faces([4, 5]), endGeo = faces([0, 1]);
  const units = [];
  const add = (x, z, rows, cols, rot = 0) => {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (let lv = 0; lv < 2; lv++) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x + c * 6.4, 1.4 + lv * 2.9, z + r * 7), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(1, 1, 1));
      units.push({ m, day: 6 + ((units.length * 2) % 20) });   // 沿用原来逐间进场的时间：第 6 天起每间依次出现
    }
  };
  add(ux(560), uz(760), 3, 6);
  add(ux(1240), uz(470), 2, 5);
  add(ux(170), uz(250), 2, 4);
  units.sort((a, b) => a.day - b.day);
  const days = units.map((u) => u.day);
  const inst = (geo, mat) => {
    const im = new THREE.InstancedMesh(geo, mat, units.length);
    units.forEach((u, i) => im.setMatrixAt(i, u.m));
    im.castShadow = true; im.receiveShadow = true; g.add(im);
    return im;
  };
  // 屋顶板和板房共用同一组实例矩阵，所以几何体自己要先抬到板房顶面（板房中心到顶 1.4m，再留 0.15m 檐口）
  const walls = [inst(longGeo, wall), inst(endGeo, endWall), inst(tileBox(6.3, 0.22, 3.3, 1.6).translate(0, 1.55, 0), roofBlue)];
  walls[0].name='camp-units';
  // project sign board：文字两端留白，板宽按标语实际宽度定
  const signText = '福州软件职业技术学院 · 新校区建设项目部';
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(34, 3.2), new THREE.MeshStandardMaterial({ map: bannerTexture(signText, '#1d4f9a'), roughness: 0.7 }));
  sign.position.set(ux(600), 9, uz(758) - 0.3); sign.rotation.y = 0; g.add(sign);
  // 板房按进场天数逐间显示：用实例数控制，不拆成更多绘制
  const life=campLife(g,units,ux(560)+7.6,uz(760)+3.5);
  const update = (siteDay,t,env) => {
    let n = 0;
    while (n < days.length && days[n] < siteDay) n++;
    for (const im of walls) im.count = n;
    sign.visible = siteDay > 10;
    life(n,t,env);
    const remaining=Math.ceil(bays*(env.machinery?.yardRemaining??1));
    for(const batch of yard.children)batch.count=remaining;
  };
  // material yard on the sports field: rebar bundles & formwork stacks
  const yard = new THREE.Group();
  // Each bay is a matched pair of bundles. Clear the south end first.
  const pallets=[],bands=[],sheets=[],steel=[];
  for(const dz of [-2.25,2.25]){
    for(const x of [-4,0,4])pallets.push(box(.36,.21,3.35,x,.12,dz));
    for(const x of [-3.55,3.55])bands.push(box(.14,1.26,3.09,x,.84,dz));
  }
  for(let k=0;k<5;k++)sheets.push(box(10.4,.224,3,0,.346+k*.249,2.25));
  steel.push(box(11.1,1.02,3,0,.744,-2.25));
  for(let k=0;k<10;k++)steel.push(cyl(.143,11.1,0,1.31,-3.6+k*.30,'x',8));
  const parts=[[pallets,S.plywood],[bands,S.dark],[sheets,S.plywood],[steel,S.rebar]];
  const bays=40;
  for(const [pieces,material] of parts){
    const batch=new THREE.InstancedMesh(mergeGeometries(pieces,false),material,bays);
    const matrix=new THREE.Matrix4();
    for(let n=0;n<bays;n++){
      const row=Math.floor(n/4),col=n%4;
      matrix.makeScale(.96+.035*((row+col)%3),.85+.12*((row*3+col)%4),1);
      matrix.setPosition(ux(1120)+[-25,-12,12,25][col],.025,uz(542)+(row-4.5)*14);
      batch.setMatrixAt(n,matrix);
    }
    batch.castShadow=batch.receiveShadow=true;
    yard.add(batch);
  }
  // Preserve the legacy random stream used for the rest of the campus.
  for(let i=0;i<70*7;i++)rand();
  g.add(yard);
  return { g, yard, update };
}

// ---------------------------------------------------------------- landmarks: flag platform, fountain, school gate
function flagTexture() {
  const [c, g] = canvas(600, 400);
  g.fillStyle = '#de2910'; g.fillRect(0, 0, 600, 400);
  const u = 20;
  const star = (cx, cy, r, rot) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot - Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.382 : r;
      g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    g.closePath(); g.fillStyle = '#ffde00'; g.fill();
  };
  star(5 * u, 5 * u, 3 * u, 0);
  for (const [x, y] of [[10, 2], [12, 4], [12, 7], [10, 9]]) {
    const rot = Math.atan2(5 - y, 5 - x) + Math.PI / 2;
    star(x * u, y * u, u, rot);
  }
  const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

function makeLandmarks(U) {
  const S = sharedMats();
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0xd8cdbd, roughness: 0.85 });
  const pink = new THREE.MeshStandardMaterial({ color: 0xa98a80, roughness: 0.8 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xe8ecef, roughness: 0.25, metalness: 0.8 });

  // flag platform beside the field
  const fl = new THREE.Group(); fl.position.set(ux(SITE.flag.x), 0, uz(SITE.flag.y)); g.add(fl);
  [[13, 0.45], [10, 0.45], [7, 0.45]].forEach(([s, h], i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), i === 0 ? pink : stone); m.position.y = h / 2 + i * h; m.castShadow = m.receiveShadow = true; fl.add(m);
  });
  const rail = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.9, 7.2), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4, wireframe: false, transparent: true, opacity: 0.35 }));
  rail.position.y = 1.35 + 0.45; fl.add(rail);
  const poleH = 19;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, poleH, 10), metal); pole.position.y = 1.35 + poleH / 2; pole.castShadow = true; fl.add(pole);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd4a640, metalness: 0.9, roughness: 0.3 })); knob.position.y = 1.35 + poleH + 0.15; fl.add(knob);
  const fw = 4.8, fh = 3.2;
  const flagGeo = new THREE.PlaneGeometry(fw, fh, 24, 12); flagGeo.translate(fw / 2, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.7 });
  flagMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float k = position.x / ${fw.toFixed(1)};
        transformed.z += k * (0.38 * sin(position.x * 1.7 - uTime * 6.0) + 0.12 * sin(position.y * 2.3 + position.x * 2.9 - uTime * 9.0));
        transformed.y -= k * k * 0.25;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        { float k = position.x / ${fw.toFixed(1)}; float d = k * 0.38 * 1.7 * cos(position.x * 1.7 - uTime * 6.0);
          objectNormal = normalize(vec3(-d, 0.0, 1.0)); }`);
  };
  flagMat.customProgramCacheKey = () => 'flag';
  const flag = new THREE.Mesh(flagGeo, flagMat); flag.position.set(0.12, 1.35 + poleH - fh / 2 - 0.3, 0); flag.rotation.y = -0.6; flag.castShadow = true; fl.add(flag);

  // 两面屋顶旗帜跟随门楼塔楼的位置和实际高度。
  const roofFlags = new THREE.Group(); g.add(roofFlags);
  for (const b of BUILDINGS.filter((item) => item.roofFlag)) {
    const px = b.parts[0].cx, pz = b.parts[0].cz, baseY = b.height + 1.2;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 11, 8), metal); pole.position.set(px, baseY + 5.5, pz); pole.castShadow = true; roofFlags.add(pole);
    const knob2 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd4a640, metalness: 0.9, roughness: 0.3 })); knob2.position.set(px, baseY + 11.1, pz); roofFlags.add(knob2);
    const fgeo = new THREE.PlaneGeometry(3.6, 2.2, 16, 4); fgeo.translate(1.8, 0, 0);
    const fp = fgeo.attributes.position;
    for (let i = 0; i < fp.count; i++) { const x = fp.getX(i); fp.setZ(i, Math.sin(x * 2.2) * 0.2 * (x / 3.6)); }
    fgeo.computeVertexNormals();
    const fl2 = new THREE.Mesh(fgeo, new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.75 }));
    fl2.position.set(px + 0.12, baseY + 9.4, pz); fl2.rotation.y = -0.55; fl2.castShadow = true; roofFlags.add(fl2);
  }

  // low hedges and shrubs replace the two roads that used to flank the gate stone
  // 绿篱是一条整的：断面两侧垂直、顶上圆弧，下面暗上面亮。灌木球是不规则的球，每四棵里有一棵开粉花。
  const hedges = new THREE.Group(); g.add(hedges);
  const hedgeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const bushMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  const hedgeGeo = (L) => {
    const hw = 1.075, s = new THREE.Shape();
    s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(hw, 0.42);
    s.bezierCurveTo(hw, 0.66, hw * 0.6, 0.8, 0, 0.8);
    s.bezierCurveTo(-hw * 0.6, 0.8, -hw, 0.66, -hw, 0.42);
    s.lineTo(-hw, 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false, curveSegments: 5 });
    geo.rotateY(-Math.PI / 2); geo.translate(L / 2, 0, 0);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const k = 0.7 + 0.36 * Math.min(1, pos.getY(i) / 0.8); col[i * 3] = k * 0.05; col[i * 3 + 1] = k * 0.155; col[i * 3 + 2] = k * 0.038; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  };
  const hsh = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
  const bushGeo = (flower) => {
    const geo = new THREE.IcosahedronGeometry(0.8, 1), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = 1 + (hsh(Math.round(x * 1e4), Math.round(y * 1e4), Math.round(z * 1e4)) - 0.5) * 0.26;
      pos.setXYZ(i, x * k, y * k * 0.82, z * k);
    }
    geo.computeVertexNormals();
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 3) {
      const h = hsh(pos.getX(i) * 9.7, pos.getY(i) * 5.3, pos.getZ(i) * 7.9), bloom = flower && h < 0.3, k = 0.72 + 0.34 * Math.min(1, (pos.getY(i) + 0.8) / 1.6), b = 0.94 + 0.12 * h;
      for (let j = 0; j < 3; j++) { col[(i + j) * 3] = (bloom ? 0.9 : 0.035) * k * b; col[(i + j) * 3 + 1] = (bloom ? 0.26 : 0.12) * k * b; col[(i + j) * 3 + 2] = (bloom ? 0.42 : 0.025) * k * b; }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  };
  const bushGreen = bushGeo(false), bushPink = bushGeo(true);
  for (const [pa, pb] of SITE.beds) {
    const ax = ux(pa[0]), az = uz(pa[1]), bx = ux(pb[0]), bz = uz(pb[1]);
    const L = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax);
    const h = new THREE.Mesh(hedgeGeo(L - 2.4), hedgeMat);
    h.position.set(ax + Math.cos(ang) * L / 2, 0, az + Math.sin(ang) * L / 2);
    h.rotation.y = -ang; h.castShadow = true; hedges.add(h);
    let n = 0;
    for (let d = 2.5; d < L - 1; d += 6.5) for (const off of [-2.0, 2.0]) {
      const bush = new THREE.Mesh(++n % 4 === 2 ? bushPink : bushGreen, bushMat);
      bush.position.set(ax + Math.cos(ang) * d - Math.sin(ang) * off, 0.5, az + Math.sin(ang) * d + Math.cos(ang) * off);
      bush.rotation.y = rand() * 6.28; bush.castShadow = true; hedges.add(bush);
    }
  }

  // fountain in the middle of the boulevard
  const fo = new THREE.Group(); fo.position.set(ux(SITE.fountain.x), 0, uz(SITE.fountain.y)); g.add(fo);
  const R0 = SITE.fountain.r;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R0, 0.45, 8, 48), stone); rim.rotation.x = Math.PI / 2; rim.position.y = 0.45; rim.castShadow = true; fo.add(rim);
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x3f7f96, roughness: 0.05, metalness: 0.3, emissive: 0x0b2630 });
  const water = new THREE.Mesh(new THREE.CircleGeometry(R0, 48), waterMat); water.rotation.x = -Math.PI / 2; water.position.y = 0.55; fo.add(water);
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 2.2, 0.6, 32), stone); tier1.position.y = 1.6; fo.add(tier1);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 1.6, 16), stone); stem.position.y = 0.9; fo.add(stem);
  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.0, 0.45, 24), stone); tier2.position.y = 3.0; fo.add(tier2);
  const stem2 = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 1.2, 12), stone); stem2.position.y = 2.3; fo.add(stem2);
  const N = 1800;
  const sprayGeo = new THREE.BufferGeometry();
  const seeds = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) seeds.set([rand(), rand(), rand()], i * 3);
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  sprayGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  const sprayMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.time, uNight: U.night, uOn: { value: 0 } },
    vertexShader: `attribute vec3 aSeed; uniform float uTime, uOn; varying float vA;
      void main(){
        float jet = floor(aSeed.x * 9.0); float life = 1.6; float t = fract(uTime / life + aSeed.y) * life;
        vec3 p; vec3 v;
        if (jet < 1.0) { p = vec3(0.0, 3.3, 0.0); v = vec3((aSeed.z - 0.5) * 1.2, 7.5, (fract(aSeed.z * 7.3) - 0.5) * 1.2); }
        else { float a = jet / 8.0 * 6.2831 + aSeed.z * 0.2; p = vec3(cos(a) * ${(R0 - 0.6).toFixed(2)}, 0.6, sin(a) * ${(R0 - 0.6).toFixed(2)}); v = vec3(-cos(a) * 2.6, 4.2, -sin(a) * 2.6); }
        p += v * t + vec3(0.0, -4.9, 0.0) * t * t;
        p.y = max(p.y, 0.55);
        vA = (1.0 - t / life) * uOn;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = 900.0 / -mv.z * (0.6 + aSeed.z);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uNight; varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float d = dot(c, c); if (d > 0.25) discard;
        gl_FragColor = vec4(mix(vec3(0.85,0.93,1.0), vec3(1.0,0.86,0.6), uNight) , vA * (0.25 - d) * 1.6); }`,
  });
  const spray = new THREE.Points(sprayGeo, sprayMat); spray.frustumCulled = false; fo.add(spray);
  // 灯挂在常驻的地标组 g 上，不跟着喷泉组显隐：场景里灯光数量一变，three.js 会把所有受光材质重新编译一遍，
  // 实测场地日 585→595（喷泉出现）单帧卡 3 秒。灯只调亮度，位置按喷泉的世界坐标给。
  const foLight = new THREE.PointLight(0xffd59a, 0, 40, 1.5); foLight.position.set(fo.position.x, 2, fo.position.z); g.add(foLight);

  // school gate at the south end of the boulevard
  const gt = new THREE.Group(); gt.position.set(ux(SITE.schoolGate.x), 0, uz(SITE.schoolGate.y)); g.add(gt);
  for (const sx of [-1, 1]) {
    for (const off of [17, 33]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7.5, 2.6), pink); pier.position.set(sx * off, 3.75, 0); pier.castShadow = true; gt.add(pier);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 3.2), stone); cap.position.set(sx * off, 7.85, 0); gt.add(cap);
      const lampG = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), S.lamp); lampG.position.set(sx * off, 8.6, 0); lampG.userData.lamp = true; gt.add(lampG);
    }
    // 影壁墙刚好卡在内外两个门墩之间（x 18.3..31.7），不再插进墩体；比门墩薄并加一道石色压顶，从正面看和门墩有明确的分界。
    const wall = new THREE.Mesh(new THREE.BoxGeometry(13.4, 3.2, 1.0), pink); wall.position.set(sx * 25, 1.6, 0); wall.castShadow = true; gt.add(wall);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.3, 1.2), stone); coping.position.set(sx * 25, 3.35, 0); coping.castShadow = true; gt.add(coping);
  }
  buildGateCourt(gt);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 1.25), new THREE.MeshStandardMaterial({ map: bannerTexture('福州软件职业技术学院', '#a98a80', '#f5e4b8'), roughness: 0.4, metalness: 0.3 }));
  plate.position.set(-25, 2.0, 0.62); gt.add(plate);
  const plate2 = plate.clone(); plate2.material = new THREE.MeshStandardMaterial({ map: bannerTexture('厚德笃行 · 励学强技', '#a98a80', '#f5e4b8'), roughness: 0.4, metalness: 0.3 }); plate2.position.set(25, 2.0, 0.62); gt.add(plate2);

  // 次校门：都开在道路尽端的围墙上。南侧那处车道多，中央安全岛分出两个车道并各设一台红白抬杆道闸；西侧那处只留一对小门墩。
  const FL = SITE.fenceLine;
  const fenceYaw = (p) => {
    const c = new THREE.Vector2(ux(p.x), uz(p.y));
    for (let i = 0; i < FL.length; i++) {
      const a = new THREE.Vector2(ux(FL[i][0]), uz(FL[i][1])), b = new THREE.Vector2(ux(FL[(i + 1) % FL.length][0]), uz(FL[(i + 1) % FL.length][1]));
      const d = b.clone().sub(a), len = d.length(); d.divideScalar(len);
      const s = (c.x - a.x) * d.x + (c.y - a.y) * d.y;
      // 局部 +x 沿围墙，+z 朝校内
      if (s > 0 && s < len && Math.abs((c.x - a.x) * -d.y + (c.y - a.y) * d.x) < 3) return -Math.atan2(d.y, d.x);
    }
    return 0;
  };
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x505357, roughness: 0.95 });
  const kerb = new THREE.MeshStandardMaterial({ color: 0xb6b1a6, roughness: 0.95 });
  const cabMat = new THREE.MeshStandardMaterial({ color: 0xf2b21b, roughness: 0.5 });
  const armRed = new THREE.MeshStandardMaterial({ color: 0xd8352b, roughness: 0.5 });
  const armWhite = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5 });
  const sideGates = [];
  for (const sg of SITE.sideGates) {
    const grp = new THREE.Group(); grp.position.set(ux(sg.x), 0, uz(sg.y)); grp.rotation.y = fenceYaw(sg); g.add(grp); sideGates.push(grp);
    const lanes = sg.lanes, ps = lanes ? 2 : 1.2, ph = lanes ? 3.4 : 2.6, off = (sg.w - ps) / 2;
    if (lanes) {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(10, 0.06, 9), asphalt); apron.position.y = 0.03; apron.receiveShadow = true; grp.add(apron);
    }
    for (const sx of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(ps, ph, ps), pink); pier.position.set(sx * off, ph / 2, 0); pier.castShadow = true; grp.add(pier);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(ps + 0.6, 0.3, ps + 0.6), stone); cap.position.set(sx * off, ph + 0.15, 0); cap.castShadow = true; grp.add(cap);
      const lampG = new THREE.Mesh(new THREE.SphereGeometry(ps * 0.15, 10, 8), S.lamp); lampG.position.set(sx * off, ph + 0.5, 0); lampG.userData.lamp = true; grp.add(lampG);
    }
    if (!lanes) continue;
    const island = new THREE.Mesh(new THREE.BoxGeometry(1, 0.22, 5), kerb); island.position.set(0, 0.14, 0.5); island.castShadow = true; grp.add(island);
    for (const sx of [-1, 1]) {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.05, 0.4), cabMat); cab.position.set(sx * 0.28, 0.745, 2.0); cab.castShadow = true; grp.add(cab);
      for (let k = 0; k < 7; k++) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.09, 0.05), k % 2 ? armWhite : armRed);
        seg.position.set(sx * (0.76 + k * 0.6), 1.38, 2.0); seg.castShadow = true; grp.add(seg);
      }
    }
  }

  // FSVC gate monument: one long rectangular granite block on a low plinth
  const st = new THREE.Group(); st.position.set(ux(SITE.stone.x), 0, uz(SITE.stone.y)); g.add(st);
  const pinkStone = new THREE.MeshStandardMaterial({ color: 0xb98f84, roughness: 0.55, metalness: 0.03 });
  const pinkLight = new THREE.MeshStandardMaterial({ color: 0xcbb8a6, roughness: 0.6 });
  const [gc, gg] = canvas(256, 256);
  gg.fillStyle = '#b28b81'; gg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1100; i++) {
    const v = rand(), s = 1.4 + rand() * 2.8;
    gg.fillStyle = v < 0.55 ? `rgba(244,224,214,${0.07 + rand() * 0.13})` : `rgba(74,48,44,${0.06 + rand() * 0.11})`;
    gg.fillRect(rand() * 256, rand() * 256, s, s);
  }
  const graniteTex = tex(gc);
  graniteTex.wrapS = graniteTex.wrapT = THREE.RepeatWrapping; graniteTex.repeat.set(2, 1);
  const pinkGranite = new THREE.MeshStandardMaterial({ map: graniteTex, roughness: 0.72, metalness: 0.02 });
  const addStone = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; st.add(m); return m;
  };
  addStone(10.9, 0.22, 2.5, pinkLight, 0, 0.11, 0);
  addStone(10.5, 0.22, 2.3, pinkStone, 0, 0.33, 0);
  const slabShape = new THREE.Shape();
  slabShape.moveTo(-4.9, -1.3); slabShape.lineTo(4.9, -1.3); slabShape.lineTo(4.9, 1.3); slabShape.lineTo(-4.9, 1.3); slabShape.closePath();
  const slabGeo = new THREE.ExtrudeGeometry(slabShape, { depth: 1.5, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 });
  slabGeo.translate(0, 0, -0.75);
  const slab = new THREE.Mesh(slabGeo, pinkGranite);
  slab.position.y = 1.74; slab.castShadow = slab.receiveShadow = true; st.add(slab);
  const [lc, lg] = canvas(1024, 280);
  lg.clearRect(0, 0, 1024, 280);
  lg.textAlign = 'center'; lg.textBaseline = 'middle';
  lg.font = 'bold 180px "Times New Roman", Georgia, serif';
  if ('letterSpacing' in lg) lg.letterSpacing = '16px';
  lg.fillStyle = 'rgba(255,240,220,0.35)'; lg.fillText('FSVC', 515, 100);
  const goldGrad = lg.createLinearGradient(0, 20, 0, 185);
  goldGrad.addColorStop(0, '#5e3c25'); goldGrad.addColorStop(0.55, '#3c2113'); goldGrad.addColorStop(1, '#210f08');
  lg.fillStyle = goldGrad; lg.fillText('FSVC', 512, 97);
  lg.strokeStyle = 'rgba(92,58,35,0.8)'; lg.lineWidth = 2.5;
  lg.beginPath(); lg.moveTo(214, 168); lg.lineTo(810, 168); lg.stroke();
  lg.save(); lg.translate(512, 168); lg.rotate(Math.PI / 4); lg.fillStyle = '#6d4326'; lg.fillRect(-5, -5, 10, 10); lg.restore();
  if ('letterSpacing' in lg) lg.letterSpacing = '4px';
  lg.font = '72px "Noto Serif SC","SimSun",serif';
  lg.fillStyle = 'rgba(255,240,220,0.35)'; lg.fillText('厚德笃行，励学强技', 515, 223);
  const mottoGrad = lg.createLinearGradient(0, 182, 0, 260);
  mottoGrad.addColorStop(0, '#5e3c25'); mottoGrad.addColorStop(0.55, '#3c2113'); mottoGrad.addColorStop(1, '#210f08');
  lg.fillStyle = mottoGrad; lg.fillText('厚德笃行，励学强技', 512, 219);
  const ltex = tex(lc);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(8.7, 2.38), new THREE.MeshStandardMaterial({
    map: ltex, transparent: true, roughness: 0.62, metalness: 0.08, polygonOffset: true, polygonOffsetFactor: -3,
  }));
  label.position.set(0, 1.76, 0.84); st.add(label);
  const uplightMat = new THREE.MeshStandardMaterial({ color: 0x2a2b2c, roughness: 0.4, metalness: 0.6 });
  const uplightGlow = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  for (const sx of [-4.2, -1.4, 1.4, 4.2]) {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.28, 10), uplightMat);
    can.position.set(sx, 0.58, 1.45); st.add(can);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.11, 10), uplightGlow);
    glow.rotation.x = -Math.PI / 2; glow.position.set(sx, 0.73, 1.45); st.add(glow);
  }
  for (const sx of [-1, 1]) {
    addStone(0.7, 0.4, 1.1, pinkStone, sx * 6.1, 0.44, 0);
    addStone(0.8, 0.08, 1.2, pinkLight, sx * 6.1, 0.68, 0);
    for (const dz of [-0.27, 0.27]) {
      const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 0), bushMat);
      shrub.position.set(sx * 6.1, 0.79, dz); shrub.scale.set(1, 1.2, 1); shrub.castShadow = true; st.add(shrub);
    }
  }
  // 同喷泉灯：常驻场景，只调亮度（见 foLight 处的说明）
  const stoneLight = new THREE.PointLight(0xffd2a0, 0, 22, 2);
  stoneLight.position.set(st.position.x, 1.4, st.position.z + 2.2); g.add(stoneLight);

  // small football pitch and two basketball courts in front of the south dorm
  const sports = new THREE.Group(); g.add(sports);
  const whiteMetal = new THREE.MeshStandardMaterial({ color: 0xf2f3ef, roughness: 0.45, metalness: 0.35 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd6512f, roughness: 0.5, metalness: 0.2 });
  const goalPost = (x, z) => {
    const grp = new THREE.Group(); grp.position.set(ux(x), 0, uz(z)); sports.add(grp);
    for (const dz of [-1.5, 1.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2, 8), whiteMetal);
      post.position.set(0, 1, dz); post.castShadow = true; grp.add(post);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 8), whiteMetal);
    bar.rotation.x = Math.PI / 2; bar.position.set(0, 2, 0); bar.castShadow = true; grp.add(bar);
  };
  goalPost(1006, 749.5); goalPost(1071, 749.5);
  // yaw 不传时朝向由 dir 决定（篮架在西端、篮板臂朝东，或相反）；南北向的场地直接传朝向角。
  const hoop = (x, dir, z = 749, yaw) => {
    const grp = new THREE.Group(); grp.position.set(ux(x), 0, uz(z)); grp.rotation.y = yaw !== undefined ? yaw : dir > 0 ? 0 : Math.PI; sports.add(grp);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.4, 8), whiteMetal);
    pole.position.y = 1.7; pole.castShadow = true; grp.add(pole);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 8), whiteMetal);
    arm.rotation.z = -Math.PI / 2; arm.position.set(0.57, 3.28, 0); grp.add(arm);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 1.8), whiteMetal);
    board.position.set(1.15, 3.45, 0); board.castShadow = true; grp.add(board);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.03, 6, 14), rimMat);
    ring.rotation.x = -Math.PI / 2; ring.position.set(1.38, 3.05, 0); grp.add(ring);
  };
  hoop(1086, 1); hoop(1130, -1); hoop(1136, 1); hoop(1180, -1);
  // 西北宿舍西侧四片篮球场的篮架：场地一列四片、长边南北向（见 world.js：每片 x 192..218，场心 y = -14 + i*83，长 44px）。
  // 篮板臂朝场地内：北端的朝南（-90°），南端的朝北（+90°）。
  for (let i = 0; i < 4; i++) { const cy = -14 + i * 83; hoop(205, 1, cy - 22, -Math.PI / 2); hoop(205, -1, cy + 22, Math.PI / 2); }

  const update = (day, t, night) => {
    const on = day > 560;
    st.visible = day > 615;
    stoneLight.intensity = st.visible ? night * 22 : 0;
    sports.visible = day > 605;
    fl.visible = day > 600; flag.visible = day > 640;
    roofFlags.visible = day > 648;
    hedges.visible = day > 600;
    fo.visible = day > 590; sprayMat.uniforms.uOn.value = day > 630 ? 1 : 0;
    foLight.intensity = night * 120 * (day > 630 ? 1 : 0);
    gt.visible = on;
    gt.children.forEach((m) => { if (m.userData.lamp) m.visible = night > 0.3; });
    for (const grp of sideGates) {
      grp.visible = on;
      grp.children.forEach((m) => { if (m.userData.lamp) m.visible = night > 0.3; });
    }
  };
  return { g, update };
}

// ---------------------------------------------------------------- public API
function makeSiteTraffic(root, count = 14) {
  // trucks on a haul loop
  const loop = [[757, 900], [757, 720], [560, 720], [560, 240], [960, 240], [960, 720], [757, 720]].map(([x, y]) => new THREE.Vector3(ux(x), 0, uz(y)));
  const loop2 = [[960, 520], [1560, 520], [1560, 300], [1245, 300], [1245, 845], [1000, 845]].map(([x, y]) => new THREE.Vector3(ux(x), 0, uz(y)));
  const paths = [new THREE.CatmullRomCurve3(loop, true, 'catmullrom', 0.1), new THREE.CatmullRomCurve3(loop2, true, 'catmullrom', 0.1)];
  const trucks = [];
  for (let i = 0; i < count; i++) {
    const t = makeTruck([0xd4882b, 0x2f6fb5, 0xe2c044, 0x9c3b2e][i % 4]);
    t.name='site-hauler';
    t.userData.path = paths[i % 2]; t.userData.off = rand(); t.userData.speed = 0.012 + rand() * 0.006;
    root.add(t); trucks.push(t);
  }
  return trucks;
}

function updateSiteTraffic(trucks, siteDay, t, night, machinery) {
  // trucks
  trucks.forEach((tr, i) => {
    const on = !machinery?.stopped && !machinery?.preparing && machinery?.staffed!==false && siteDay > 6 + i * 2 && siteDay < 600 - i * 3;
    tr.visible = on;
    if (!on) return;
    const path = tr.userData.path;
    const u = (tr.userData.off + t * tr.userData.speed) % 1;
    const p = path.getPointAt(u), q = path.getTangentAt(u);
    tr.position.copy(p);
    tr.rotation.y = Math.atan2(-q.z, q.x);
    tr.userData.hl.visible = night > 0.3;
  });

}

// 惊蛰短章只覆盖场平，不实例化这一段不会出现的楼、基坑、塔吊与网架。
export function createEarlySiteConstruction(U) {
  const root = new THREE.Group();
  root.name = 'early-site-construction';
  const fence = makeFence(U);
  const marks = makeLandmarks(U);
  const camp = makeCamp();
  camp.g.name = 'worker-camp';   // 游戏层按名字找工棚（台风抢险要点击它）
  root.add(fence.g, marks.g, camp.g);
  const trucks = makeSiteTraffic(root, 5);
  const excavators = [];   // 早期工地没有基坑和挖掘机；保留空数组让调用处一致
  function update(day, t, env) {
    const siteDay = env.siteDay ?? (typeof day === 'number' ? day : 0);
    marks.update(siteDay, t, env.night);
    const fk = lin(siteDay, 2, 16);
    fence.g.visible = fk > 0;
    fence.segs.forEach((mesh, i) => { mesh.visible = (i / fence.segs.length) < fk; });
    camp.g.visible = siteDay > 6;
    camp.update(siteDay,t,env);
    camp.yard.visible = siteDay > 11;
    updateExcavators(excavators, env.camera);
    updateSiteTraffic(trucks, siteDay, t, env.night,env.machinery);
  }
  markStatic(fence.g);
  markStatic(marks.g);
  markStatic(camp.g);
  root.updateMatrixWorld(true);
  return { root, update, pitCount: 0, lodChanged: false };
}

export async function createConstruction(U, report) {
  // 分批搭建，保持楼栋及随机数顺序，在主线程上给首次决策和加载动画留出响应时间。
  let lastYield = performance.now(), count = 0;
  const checkpoint = async () => {
    count++;
    if (performance.now() - lastYield < 45) return;
    report?.(count / (BUILDINGS.length * 2));
    if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
    else await new Promise(resolve => setTimeout(resolve, 0));
    lastYield = performance.now();
  };
  const S = sharedMats();
  const root = new THREE.Group();
  const parts = [];
  const cranes = [];
  for (const b of BUILDINGS) {
    b.U = {
      faClip: { value: new THREE.Vector2(0, 0) }, roofClip: { value: new THREE.Vector2(0, -1) },
      skClip: { value: new THREE.Vector2(0, 0) }, netClip: { value: new THREE.Vector2(0, 0) }, lit: { value: 0 },
    };
    b.seed = rand();
    b._parts = b.parts.map((p) => buildPart(b, p, U, root));
    await checkpoint();
  }
  // ---- crane placement: keep masts clear of every footprint and jibs above everything they can reach
  const foot = [];
  for (const b of BUILDINGS) for (const p of b.parts) foot.push({ b, p, top: b.height + (b.crenel ? 8.5 : b.style === 'atrium' ? 6 : 3.5) });
  const distTo = (x, z, p) => {
    const a = (p.rot * Math.PI) / 180, dx = x - p.cx, dz = z - p.cz;
    const lx = Math.cos(a) * dx + Math.sin(a) * dz, lz = -Math.sin(a) * dx + Math.cos(a) * dz;
    const qx = Math.max(Math.abs(lx) - p.w / 2, 0), qz = Math.max(Math.abs(lz) - p.d / 2, 0);
    const out = Math.hypot(qx, qz);
    return out > 0 ? out : -Math.min(p.w / 2 - Math.abs(lx), p.d / 2 - Math.abs(lz));
  };
  const clearance = (x, z) => Math.min(...foot.map((f) => distTo(x, z, f.p)));
  const placed = [];
  for (const b of BUILDINGS) {
    b._cranes = b.cranes.map(([x0, z0], i) => {
      let best = [x0, z0];
      const ok = (x, z) => clearance(x, z) >= 6 && placed.every(([px, pz]) => Math.hypot(px - x, pz - z) > 14);
      if (!ok(x0, z0)) {
        let found = false;
        for (let r = 2; r <= 60 && !found; r += 2) for (let k = 0; k < 24 && !found; k++) {
          const a = (k / 24) * Math.PI * 2, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
          if (ok(x, z)) { best = [x, z]; found = true; }
        }
      }
      placed.push(best);
      const reach = 56;
      const need = Math.max(b.height + 16, ...foot.filter((f) => distTo(best[0], best[1], f.p) < reach).map((f) => f.top + 7));
      const c = makeCrane(need);
      c.position.set(best[0], 0, best[1]); c.userData.phase = rand() * 6.28; c.userData.b = b; c.userData.i = i;
      c.name = 'tower-crane';   // 游戏层按名字找塔吊（台风抢险要点击它）
      c.userData.siteKey = b.id + ':' + i;
      root.add(c); cranes.push(c);
      return c;
    });
    parts.push(...b._parts);
    await checkpoint();
  }
  // gym steel truss + crawler crane
  const gym = BUILDINGS.find((b) => b.id === 'gym');
  const gp = gym.parts[0];
  // 龙门架轨道在屋面外侧 2.6 m，另给端梁和塔臂宽度留出余量。
  // 按整圈回转半径筛选，避免只看进场时的朝向，随后塔臂又扫进来。
  let manualTruss = false;
  const nearGym = new Set(cranes.filter(c => {
    const dx = Math.max(0, Math.abs(c.position.x - gp.cx) - gp.w / 2 - 5);
    const dz = Math.max(0, Math.abs(c.position.z - gp.cz) - gp.d / 2 - 5);
    return Math.hypot(dx, dz) <= c.userData.jibL + 2;
  }));
  const trussG = new THREE.Group(); trussG.position.set(gp.cx, gym.height, gp.cz); trussG.name = 'gym-truss';   // 游戏层按名字找原网架（亲手吊装时先藏起来）
  root.add(trussG);
  const latMat = S.mast.clone(); latMat.map = S.mast.map.clone(); latMat.map.repeat.set(gp.w / 2.5, 1); latMat.map.needsUpdate = true; latMat.color.set(0xd8dde2);
  const NS = 12, trussSecs = [];
  for (let i = 0; i < NS; i++) {
    const sec = new THREE.Group();
    const z = -gp.d / 2 + ((i + 0.5) / NS) * gp.d;
    const arch = new THREE.Mesh(new THREE.BoxGeometry(gp.w, 2.6, gp.d / NS - 0.3), latMat); arch.position.set(0, 1.3, 0);
    const curve = new THREE.Mesh(new THREE.CylinderGeometry(gp.w * 0.9, gp.w * 0.9, gp.d / NS - 0.3, 24, 1, true, -0.55, 1.1), latMat);
    curve.rotation.z = Math.PI / 2; curve.rotation.y = Math.PI / 2; curve.rotation.set(Math.PI / 2, 0, 0); curve.rotation.z = 0;
    curve.geometry.rotateX(Math.PI / 2); curve.geometry.rotateZ(0);
    void curve;
    sec.add(arch); sec.position.z = z; sec.userData.z = z; trussG.add(sec); trussSecs.push(sec);
  }
  const gymRoof = new THREE.Mesh(new THREE.BoxGeometry(gp.w + 2, 1.2, gp.d + 2), new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.35, metalness: 0.5 }));
  gymRoof.position.set(gp.cx, gym.height + 2.2, gp.cz); gymRoof.castShadow = true; root.add(gymRoof);
  const crawler = new THREE.Group(); root.add(crawler);
  for (const sz of [-2.2, 2.2]) {
    const track = new THREE.Mesh(new THREE.BoxGeometry(9.4, 1.25, 1.35), S.dark); track.position.set(0, 0.62, sz); track.castShadow = true; crawler.add(track);
    for (let k = -3; k <= 3; k++) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.5, 8), S.dark); wh.rotation.x = Math.PI / 2; wh.position.set(k * 1.25, 0.38, sz); crawler.add(wh); }
  }
  const cBase = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.0, 4.4), S.red); cBase.position.y = 2.2; cBase.castShadow = true; crawler.add(cBase);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.1, 2.2), S.white); cab.position.set(2.2, 3.4, 1.1); cab.castShadow = true; crawler.add(cab);
  const cw = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 4.0), S.concrete); cw.position.set(-3.1, 2.5, 0); crawler.add(cw);
  const boomP = new THREE.Group(); boomP.position.set(2, 3, 0); crawler.add(boomP);
  const boomMat = S.mast.clone(); boomMat.map = S.mast.map.clone(); boomMat.map.repeat.set(18, 1); boomMat.map.needsUpdate = true; boomMat.color.set(0xff3b2b);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(30, 1.2, 1.2), boomMat); boom.geometry.translate(15, 0, 0); boomP.add(boom); boom.castShadow = true;
  boomP.rotation.z = 1.3;
  const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 4), S.dark); root.add(hook);
  const lifted = new THREE.Mesh(new THREE.BoxGeometry(gp.w * 0.95, 2.6, gp.d / NS - 0.3), latMat); root.add(lifted);
  crawler.rotation.y = Math.PI / 2; // local +x (boom direction) -> world -z
  crawler.position.set(gp.cx, 0, gp.cz);

  const fence = makeFence(U); root.add(fence.g);
  const wallFence = makeWallFence(); root.add(wallFence.g);
  const marks = makeLandmarks(U); root.add(marks.g);
  const camp = makeCamp(); camp.g.name = 'worker-camp'; root.add(camp.g);

  const trucks = makeSiteTraffic(root);
  const trails=roadEffects(root,trucks);
  const updateCrew = fieldCrew(root);
  // night welding sparks
  const sparkN = 400;
  const sparkGeo = new THREE.BufferGeometry(); sparkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sparkN * 3), 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xffb04a, size: 1.4, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sparks.frustumCulled = false; root.add(sparks);
  // site floodlight posts
  const lights = new THREE.Group(); root.add(lights);
  for (const [x, y] of [[560, 720], [960, 720], [560, 240], [960, 240], [300, 420], [300, 650], [1245, 300], [1245, 700], [1500, 520], [420, 120]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 22, 6), S.dark); pole.position.set(ux(x), 11, uz(y)); lights.add(pole);
    const l = new THREE.Mesh(new THREE.BoxGeometry(3, 1.4, 0.6), S.lamp); l.position.set(ux(x), 22, uz(y)); lights.add(l);
  }

  // pits for the ground shader
  const pitList = parts.filter((p) => p.part).map((p) => p);
  const excavators = parts.map((P) => P.exc);
  let crewDistance=Infinity;
  let lodChanged = false;   // 本次 update 是否有挖掘机换了细节级别（游戏循环据此重算阴影）

  function update(day, t, env) {
    const night = env.night;
    // 向后兼容：day 可以是数字（旧调用，所有楼用同一个全局日）或函数 dayOf(b)（游戏模式，每栋楼各自的虚拟日）
    const dayOf = typeof day === 'function' ? day : () => day;
    const siteDay = env.siteDay ?? (typeof day === 'number' ? day : 666);
    marks.update(siteDay, t, night);
    const fleet = [];
    let pi = 0;
    for (const b of BUILDINGS) {
      const bd = dayOf(b);
      // 风雨长廊与连廊一样不做基础底板和基坑：长廊跨河，否则河面上会浮着一条混凝土板。
      const s = b.sched, H = b.height, isLink = !!b.link || b.id === 'corridor';
      const kSt = lin(bd, s.st0, s.st1);
      // structure height snaps floor by floor with a short pour transition
      const floorsF = kSt * b.floors;
      const fl = Math.floor(floorsF), fr = floorsF - fl;
      const hAt = (n) => (n <= 0 ? 0 : b.gf + (n - 1) * b.fh);
      const Hs = kSt >= 1 ? H : hAt(fl) + (hAt(fl + 1) - hAt(fl)) * ss(fr, 0.2, 0.9);
      const kFa = lin(bd, s.fa0, s.fa1);
      const netTop = bd < s.fa0 ? Hs + (kSt < 1 ? 1.8 : 1.2) : (1 - kFa) * (H + 1.2);
      const facadeMin = bd < s.fa0 ? 1e9 : netTop - 0.2;
      b.U.skClip.value.set(-1, kSt > 0 ? Hs : -2);
      b.U.netClip.value.set(kSt > 0.02 ? 0 : 99, kFa >= 1 ? -1 : netTop);
      b.U.faClip.value.set(kFa >= 1 ? -50 : facadeMin, kFa >= 1 ? 999 : (bd < s.fa0 ? -1 : H + 0.01));
      b.U.roofClip.value.set(-50, bd > s.fa0 + 4 ? 999 : -50);
      b.U.lit.value = kFa >= 1 ? 1 : 0;
      for (const P of b._parts) {
        const pd = P.pitDepth;
        const kEx = lin(bd, s.ex0, s.fd0);
        const kFd = lin(bd, s.fd0, s.st0);
        const pitOn = bd >= s.ex0 && bd < s.st0 + 6;
        const depth = kEx * pd;
        P.pit.visible = pitOn && !isLink;
        P.pitWalls.scale.y = Math.max(0.01, depth);
        P.found.visible = bd > s.fd0 && !isLink;
        P.found.scale.y = Math.max(0.01, (kFd * 0.85 + 0.15 * (bd >= s.st0 ? 1 : 0)) * depth);
        P.found.position.y = -depth + P.found.scale.y;
        P.rebar.visible = P.found.visible && kSt < 0.5;
        P.rebar.position.y = P.found.position.y + 0.04;
        const moundK = bd < s.fd0 ? kEx : 1 - lin(bd, s.fd0, s.fd0 + 20);
        P.mound.visible = !isLink && moundK > 0.01 && P.part.w * P.part.d > 1500;
        P.mound.scale.set(Math.max(0.01, moundK) * 10, Math.max(0.01, moundK) * 5, Math.max(0.01, moundK) * 10);
        P.mound.position.y = 0;
        P.exc.visible = !isLink && bd > s.ex0 && bd < s.fd0 + 4;
        // 暂停的基坑保留挖机原位，复工后再驱动连杆。
        if (!env.machinery || env.machinery.digging(b.id)) {
          P.exc.position.set(Math.sin(t * 0.2 + b.seed * 9) * P.pw * 0.25, -depth, Math.cos(t * 0.15) * P.pd * 0.2);
          // 世界坐标：挖掘机挂在带旋转的楼栋分组里，判断镜头距离要用世界位置
          P.exc.userData.wp.copy(P.exc.position).applyAxisAngle(Y_AXIS, P.grp.rotation.y).add(P.grp.position);
          P.exc.userData.body.rotation.y = Math.sin(t * 0.8 + b.seed * 6) * 1.2;
          P.exc.userData.arm.rotation.z = Math.sin(t * 1.3 + b.seed) * 0.3 - 0.2;
          P.exc.userData.stick.rotation.z = -0.35 + Math.sin(t * 1.3 + b.seed + 1.1) * 0.35;
          P.exc.userData.bucket.rotation.z = 0.1 + Math.sin(t * 1.3 + b.seed + 2.2) * 0.6;
        }
        P.slabs.forEach((sl, i) => {
          const isGymRoof = b.style === 'gym' && i === P.slabs.length - 1;
          sl.visible = !isGymRoof && kSt > 0 && sl.position.y <= Hs + 0.1 && kFa < 1;
        });
        P.skBox.visible = kSt > 0 && kFa < 1;
        P.net.visible = kSt > 0.02 && kFa < 1;
        P.grp.visible = bd >= s.ex0;
        if (pitOn && !isLink && pi < U.pits.value.length) {
          U.pits.value[pi].set(P.grp.position.x, P.grp.position.z, P.pw / 2, P.pd / 2);
          U.pitInfo.value[pi].set(-P.grp.rotation.y, 1, 0, 0);
          pi++;
        }
      }
      for (const c of b._cranes) {
        const on0 = s.st0 - 10, off0 = s.fa0 + 18;
        const up = lin(bd, on0, on0 + 6), down = 1 - lin(bd, off0, off0 + 6);
        const k = Math.min(up, down);
        const wasVisible = c.visible;
        c.visible = k > 0.001 && !(manualTruss && nearGym.has(c));
        if (!c.visible) continue;
        const mode = env.machinery?.crane(c.userData.siteKey, b.id) ?? 'working';
        if (mode === 'absent') { c.visible = false; continue; }
        if (env.machinery) {
          // 优先展示实际派工和已经加固的塔吊。停工时沿用原机位。
          fleet.push({ c, priority: (mode === 'idle' ? 0 : 2) + Number(wasVisible) });
        }
        const secured = mode === 'secured';
        const working = mode === 'working';
        const mastH = Math.max(14, c.userData.height * Math.min(1, (Hs + 16) / (b.height + 16)));
        // 防台时卸下臂架，只留短塔身。退租才移除整台设备。
        const height = mastH * k * (secured ? 0.28 : 1);
        c.userData.mast.scale.y = height;
        c.userData.mast.material.map.repeat.y = height / 2;
        c.userData.head.position.y = height;
        c.userData.head.visible = !secured && k > 0.95;
        c.userData.load.children[1].visible = working;
        const ph = c.userData.phase;
        if (working) c.userData.head.rotation.y = ph + Math.sin(t * 0.35 + ph) * 1.4 + bd * 0.03;
        const tr = 16 + 22 * (0.5 + 0.5 * Math.sin(t * 0.5 + ph * 2));
        c.userData.trolley.position.x = working ? tr : 4;
        const hookY = !working ? 2 : Math.max(4, mastH * k - (Hs + 4) + 6 * (0.5 + 0.5 * Math.sin(t * 0.7 + ph)));
        c.userData.cable.scale.y = hookY; c.userData.cable.position.y = -hookY / 2; c.userData.load.position.y = -hookY;
        c.userData.lamps.forEach((l) => { l.visible = night > 0.3; });
      }
    }
    if (env.machinery && fleet.length > env.machinery.count) {
      fleet.sort((a, b) => b.priority - a.priority);
      for (const { c } of fleet.slice(env.machinery.count)) c.visible = false;
    }
    for (let i = pi; i < U.pits.value.length; i++) U.pitInfo.value[i].set(0, 0, 0, 0);
    updateExcavators(excavators, env.camera);

    // gym truss
    const gymDay = dayOf(gym);
    const tk = lin(gymDay, gym.truss.d0, gym.truss.d1);
    const nDone = tk * NS;
    trussSecs.forEach((sec, i) => { sec.visible = i < Math.floor(nDone) && gymDay < gym.sched.fa1 + 5; });
    const lifting = tk > 0 && tk < 1;
    if (lifting) {
      // the crawler waits on the apron outside the south wall and lifts the last section over the
      // roof edge with a short luffed boom; the boom stays clear of the wall and the steel truss
      const tz = gp.cz + gp.d / 2 - 3.6;
      const CR_L = 30, zBase = gp.cz + gp.d / 2 + 12;
      crawler.position.set(gp.cx, 0, zBase);
      const ang = THREE.MathUtils.degToRad(63);
      boomP.rotation.z = ang;
      const tipY = 3 + Math.sin(ang) * CR_L;
      const f = (t * 0.14 + 0.25) % 1;
      const ly = lerp(gym.height + 9.5, gym.height + 0.2, ss(f, 0.08, 0.92));
      lifted.position.set(gp.cx, ly, tz);
      const top = ly + 1.3;
      hook.position.set(gp.cx, (tipY + top) / 2, tz);
      hook.scale.y = Math.max(0.1, tipY - top);
      hook.rotation.set(0, 0, 0);
    } else if (tk >= 1) {
      crawler.position.set(gp.cx, 0, gp.cz + gp.d / 2 + 14);
    }
    crawler.visible = !manualTruss && (lifting || tk >= 1) && gymDay > gym.truss.d0 - 8 && gymDay < gym.truss.d1 + 6;
    hook.visible = lifted.visible = !manualTruss && lifting;
    gymRoof.visible = !manualTruss && gymDay > gym.truss.d1 + 6;
    gymRoof.scale.z = lin(gymDay, gym.truss.d1 + 6, gym.truss.d1 + 30) || 0.001;
    gymRoof.position.z = gp.cz - (gp.d + 2) / 2 * (1 - gymRoof.scale.z);

    // fence: erected days 2-16, removed 632-648
    const fk = Math.min(lin(siteDay, 2, 16), 1 - lin(siteDay, 632, 648));
    fence.g.visible = fk > 0;
    fence.segs.forEach((m, i) => { m.visible = (i / fence.segs.length) < fk; });
    // 永久围墙：施工围挡拆除前（第 610 天起）建成
    wallFence.g.visible = siteDay > 610;
    camp.g.visible = siteDay > 6 && siteDay < 640;
    camp.update(siteDay,t,env);
    camp.yard.visible = siteDay > 150 && (env.machinery ? !env.machinery.yardCleared : siteDay < 548);
    lodChanged = updateExcavators(excavators, env.camera);
    lights.visible = siteDay > 20 && siteDay < 640;
    lights.children.forEach((l) => { if (l.material === S.lamp) l.visible = night > 0.3; });

    updateSiteTraffic(trucks, siteDay, t, night,env.machinery);
    trails(t,env);
    crewDistance=updateCrew(BUILDINGS, env.machinery, env.camera, t);

    // sparks at structure tops at night
    const sp = sparks.geometry.attributes.position;
    let n = 0;
    if (!env.machinery?.stopped && night > 0.3) {
      const active = BUILDINGS.filter((b) => (!env.machinery || env.machinery.welding(b.id)) && dayOf(b) > b.sched.st0 && dayOf(b) < b.sched.fa1);
      for (let i = 0; i < sparkN && active.length; i++) {
        const b = active[(i * 7) % active.length];
        const P = b._parts[i % b._parts.length].part;
        const ph = Math.floor(t * 12 + i * 3.7);
        const r1 = Math.abs(Math.sin(ph * 12.9898 + i * 78.233)) % 1, r2 = Math.abs(Math.sin(ph * 39.3468 + i * 11.135)) % 1;
        const s = b.sched;
        const bd = dayOf(b);
        const kSt = lin(bd, s.st0, s.st1);
        const y = bd < s.fa0 ? kSt * b.height : b.height * (1 - lin(bd, s.fa0, s.fa1));
        if (r1 > 0.55) continue;
        sp.setXYZ(n++, P.cx + (r2 - 0.5) * P.w, y + r1 * 2, P.cz + (r1 - 0.25) * P.d);
      }
    }
    for (let i = n; i < sparkN; i++) sp.setXYZ(i, 0, -1000, 0);
    sp.needsUpdate = true;
    sparks.material.opacity = night;
  }
  // 性能：场景根下这几组建好后不再移动（每帧只改可见性），标成静态；
  // 卡车、吊钩、被吊构件、屋顶、履带吊（整机位置和吊臂角度都在变）保持自动更新。
  markStatic(fence.g);
  markStatic(wallFence.g);
  markStatic(marks.g);
  markStatic(camp.g);
  markStatic(trussG);
  markStatic(lights);
  root.updateMatrixWorld(true);

  return {
    root, update, pitCount: pitList.length,
    get crewDistance(){return crewDistance;},
    get lodChanged() { return lodChanged; },
    setManualTruss(active) {
      manualTruss = active;
      trussG.visible = !active;
    },
  };
}





