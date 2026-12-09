// src/game/pit-pump-view.js — 基坑抽水的场景层
// 只负责把规则层的状态画出来；判定全在规则层（pit-pump.js），这里不读状态、不结算、不碰时钟。
//
// 作业面是一个高出周围地面的土台，基坑挖在土台里（两级放坡，中间留平台）。
// 场景里的地面是一整块实心平面，坑要是直接挖在地面以下，从上面看和从侧面看都会被地面挡住，
// 所以先把土台垫高，让坑底也不低于地面。
// 坑里的积水是一整块水面：顶点高度按规则层 5 处积水的水位插值，所以水位不匀时水面是倾斜起伏的；
// 用自定义着色器画出波纹、反光和深浅变色。抽水时正下方出现漩涡，排水口喷出水柱。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { soilTexture, pitWallTexture, bannerTexture } from '../textures.js';
import { PUMP_FIELD, PUMP_SPOTS, PUMP_SAFE_LEVEL } from './data/config.js';
import { spotCenter } from './pit-pump.js';

export const PIT = Object.freeze({ depth: 7, depthZ: 20, mound: 7.4 });   // 基坑深度、进深、土台的高度（米）

const W = PUMP_FIELD.x * 2 + 6;          // 基坑坑口宽度（米）
const COLOR = Object.freeze({
  machine: 0xe39a1c, machineDark: 0xb97a12, steel: 0xb9c2c8, steelDark: 0x4a5157,
  hose: 0xd9682a, sand: 0xb09a74, tarp: 0x2f6e8f, rail: 0xd8b23a,
});

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

function box(w, h, d, x, y, z, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _one));
  return g;
}
// 两点之间的一根杆（圆管或方钢）
function strut(a, b, t = 0.2, round = false) {
  const p = new THREE.Vector3(...a), r = new THREE.Vector3(...b);
  const dir = r.clone().sub(p), len = dir.length();
  const g = round ? new THREE.CylinderGeometry(t / 2, t / 2, len, 8) : new THREE.BoxGeometry(t, len, t);
  g.applyMatrix4(_m.compose(p.add(r).multiplyScalar(0.5), _q.setFromUnitVectors(UP, dir.normalize()), _one));
  return g;
}
function mesh(parts, material, shadow = true) {
  const m = new THREE.Mesh(mergeGeometries(parts, false), material);
  m.castShadow = shadow; m.receiveShadow = shadow;
  return m;
}
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05, ...extra });

// 水尺贴图：一根竖直的尺子，安全线以下涂绿、以上涂红，带刻度
function rulerTexture() {
  const c = document.createElement('canvas');
  c.width = 48; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#f2efe6'; g.fillRect(0, 0, 48, 512);
  const yOf = (v) => 512 - v * 512;   // v = 0（坑底）在最下面
  g.fillStyle = '#5fbf82'; g.fillRect(0, yOf(PUMP_SAFE_LEVEL), 48, 512 - yOf(PUMP_SAFE_LEVEL));
  g.fillStyle = '#e0584c'; g.fillRect(0, 0, 48, yOf(PUMP_SAFE_LEVEL));
  g.fillStyle = 'rgba(20,24,28,0.8)';
  for (let v = 0; v <= 1.001; v += 0.1) g.fillRect(0, yOf(v) - 1, v % 0.5 < 0.01 ? 22 : 13, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 积水的着色器：深处的颜色深、浅处透出泥土色，表面有波纹和天光的反光，边缘一圈浅色的水线。
const waterVertex = /* glsl */`
  uniform float uTime;
  uniform float uWave;
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vWorld;
  // 两层方向不同的正弦波叠出细碎的波纹；uWave 是波纹强度（雨越大、抽得越急，水面越不平）
  float wave(vec2 p) {
    return sin(p.x * 1.3 + uTime * 1.7) * 0.045 + sin(p.y * 1.9 - uTime * 1.3) * 0.035
         + sin((p.x + p.y) * 3.1 + uTime * 2.6) * 0.02;
  }
  void main() {
    vec3 p = position;
    float h = wave(p.xz) * uWave;
    p.y += h;
    // 用相邻两点的波高估算法线
    float e = 0.25;
    float hx = wave(p.xz + vec2(e, 0.0)) * uWave - h;
    float hz = wave(p.xz + vec2(0.0, e)) * uWave - h;
    vNormal = normalize(vec3(-hx / e, 1.0, -hz / e));
    vPos = p;
    vec4 world = modelMatrix * vec4(p, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const waterFragment = /* glsl */`
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform vec3 uCam;
  uniform vec3 uPipe;
  uniform float uPumping;
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vWorld;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 viewDir = normalize(uCam - vWorld);
    // 积水里带着泥沙：深水处是浑浊的褐绿色，浅水处透出泥土的黄褐色
    vec3 base = mix(uShallow, uDeep, smoothstep(0.0, 1.2, vPos.y + 0.6));
    // 细碎的杂质，让水看着不是一块纯色
    float grit = sin(vPos.x * 2.3 + sin(vPos.z * 1.7) * 2.0 + uTime * 0.3) * sin(vPos.z * 2.9 - uTime * 0.2);
    base += grit * 0.03;
    // 天光的反光：视线越接近反射方向，反光越强（积水在阴天里泛着灰白的光）
    vec3 refl = reflect(-viewDir, n);
    float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 2.2);
    float spec = pow(max(dot(refl, normalize(vec3(0.25, 1.0, 0.35))), 0.0), 90.0);
    vec3 color = mix(base, uSky, fresnel * 0.55 + spec * 0.7);
    // 抽水时：抽水管正下方的水面被往下吸，出现一圈一圈往外荡的涟漪
    float d = distance(vPos.xz, uPipe.xz);
    float ring = sin(d * 4.2 - uTime * 7.0) * smoothstep(5.0, 0.4, d) * uPumping;
    color += ring * 0.06;
    color = mix(color, vec3(0.82, 0.88, 0.90), smoothstep(5.0, 0.5, d) * uPumping * 0.35);
    gl_FragColor = vec4(color, 0.82);
  }
`;

export function createPitPumpView(scene, center = { x: 150, z: -240 }) {
  const root = new THREE.Group();
  root.name = 'pit-pump';
  root.visible = false;
  root.position.set(center.x, 0, center.z);
  scene.add(root);
  const { depth, depthZ, mound } = PIT;
  const top = mound;                     // 土台顶面（也就是基坑的坑口）
  const bottom = mound - depth;         // 坑底

  // ---------- 1. 地面：坑口以外的土台，中间留出基坑的坑口 ----------
  // 不能用一个实心的大方块当土台：坑挖在土台里，实心的方块会把坑从里面挡住，画面上只剩一片平地（第一版就是这样）。
  // 所以土台由坑口四周的四块板拼成，中间是空的，基坑的坑口露出来。
  const soilTex = soilTexture().clone();
  soilTex.wrapS = soilTex.wrapT = THREE.RepeatWrapping;
  soilTex.repeat.set(18, 18);
  soilTex.needsUpdate = true;
  const groundMat = new THREE.MeshStandardMaterial({ map: soilTex, roughness: 1 });
  const outerW = W + 36, outerD = depthZ + 30;    // 土台的外沿
  const groundParts = [
    box(outerW, mound, (outerD - depthZ) / 2, 0, mound / 2, (outerD + depthZ) / 4),    // 坑口前面
    box(outerW, mound, (outerD - depthZ) / 2, 0, mound / 2, -(outerD + depthZ) / 4),   // 坑口后面
    box((outerW - W) / 2, mound, depthZ, (outerW + W) / 4, mound / 2, 0),              // 坑口右面
    box((outerW - W) / 2, mound, depthZ, -(outerW + W) / 4, mound / 2, 0),             // 坑口左面
  ];
  const ground = mesh(groundParts, groundMat);
  ground.receiveShadow = true;
  root.add(ground);

  // ---------- 2. 基坑：两级放坡，中间留平台 ----------
  // 用一层层往里收的"环"叠出放坡：每一环是一个方框（外框到内框之间是坡面）。越往下越窄。
  const wallTex = pitWallTexture().clone();
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
  wallTex.repeat.set(10, 1);
  wallTex.needsUpdate = true;
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 });
  const LAYERS = 14;
  const pitParts = [];
  for (let i = 0; i < LAYERS; i++) {
    const k0 = i / LAYERS, k1 = (i + 1) / LAYERS;
    const y0 = top - k0 * depth, y1 = top - k1 * depth;
    // 放坡的轮廓：上面 3.5 米是缓坡（每米往里收 0.8 米），下面 3.5 米是陡坡（每米收 0.35 米），中间一层是平台
    const insetAt = (y) => {
      const below = top - y;
      if (below <= depth * 0.5) return below * 0.8;
      return depth * 0.5 * 0.8 + (below - depth * 0.5) * 0.35;
    };
    const i0 = insetAt(y0), i1 = insetAt(y1);
    // 每一环用四个斜面的方框拼：外圈尺寸是坑口减 2×i，内圈是减 2×i1
    const outerW = W - 2 * i0, outerD = depthZ - 2 * i0;
    const innerW = W - 2 * i1, innerD = depthZ - 2 * i1;
    const midY = (y0 + y1) / 2, h = y0 - y1;
    const slope = Math.hypot(innerW - outerW, h * 2) / Math.max(1e-3, innerW - outerW);
    // 四个坡面：前后两个（沿 x 方向的长边）和左右两个
    pitParts.push(box(outerW, h, outerD - innerD, 0, midY, (outerD + innerD) / 4));
    pitParts.push(box(outerW, h, outerD - innerD, 0, midY, -(outerD + innerD) / 4));
    pitParts.push(box(outerW - innerW, h, innerD, (outerW + innerW) / 4, midY, 0));
    pitParts.push(box(outerW - innerW, h, innerD, -(outerW + innerW) / 4, midY, 0));
  }
  root.add(mesh(pitParts, wallMat));
  // 坑底
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W - 2 * (depth * 0.5 * 0.8 + depth * 0.5 * 0.35) + 0.2, 0.3, depthZ - 2 * (depth * 0.5 * 0.8 + depth * 0.5 * 0.35) + 0.2), new THREE.MeshStandardMaterial({ map: soilTex, color: 0x8a765e, roughness: 1 }));
  floor.position.y = bottom;
  root.add(floor);

  // ---------- 3. 积水：一整块水面，高度按 5 处的水位插值 ----------
  const waterGeo = new THREE.PlaneGeometry(W - 6, depthZ - 6, 64, 32);
  waterGeo.rotateX(-Math.PI / 2);
  const waterUniforms = {
    uTime: { value: 0 },
    uWave: { value: 0.6 },
    uDeep: { value: new THREE.Color(0x2c4a3e) },
    uShallow: { value: new THREE.Color(0x8c7a52) },
    uSky: { value: new THREE.Color(0xcfd8dc) },
    uCam: { value: new THREE.Vector3() },
    uPipe: { value: new THREE.Vector3() },
    uPumping: { value: 0 },
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: waterVertex,
    fragmentShader: waterFragment,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  root.add(water);
  // 水位是规则层每处的 0..1：换算成高度（坑底 → 坑口）。5 处之间线性插值，水面因此是连着的。
  const levelAt = (x, levels) => {
    const span = (PUMP_FIELD.x * 2) / PUMP_SPOTS;
    const p = (x + PUMP_FIELD.x) / span;
    const i = Math.max(0, Math.min(PUMP_SPOTS - 1, Math.floor(p)));
    const f = Math.max(0, Math.min(1, p - i));
    const a = levels[i], b = levels[Math.min(PUMP_SPOTS - 1, i + 1)];
    // 中间平滑一点，不然水面在各处的中心有折角
    const s = f * f * (3 - 2 * f);
    return a + (b - a) * s;
  };

  // ---------- 4. 水尺：立在坑口正面的一块大标尺牌，指针跟着最高水位走 ----------
  // 第一版把水尺贴在坑壁上，被积水淹没，画面里只露出一小块红色。
  // 现在立在坑口正面、轨道的左侧，朝上朝镜头倾斜；牌面上安全线以下涂绿、以上涂红，指针指着当前最高的水位。
  const rulerH = 4.6, rulerW = 1.5;
  const rulerX = -W / 2 + 3.2, rulerZ = depthZ / 2 + 2.6;
  const rulerFace = new THREE.Group();
  rulerFace.position.set(rulerX, top + rulerH / 2 + 0.2, rulerZ);
  rulerFace.rotation.x = -0.5;         // 往后仰，镜头从前上方看得清牌面
  const rulerBoard = new THREE.Mesh(new THREE.BoxGeometry(rulerW, rulerH, 0.1), new THREE.MeshStandardMaterial({ map: rulerTexture(), roughness: 0.75 }));
  rulerFace.add(rulerBoard);
  // 指针：一根横向的白杆，跟着最高水位上下移动；降到安全线以下变绿
  const rulerPointerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const rulerPointer = new THREE.Mesh(new THREE.BoxGeometry(rulerW * 1.5, 0.12, 0.06), rulerPointerMat);
  rulerPointer.position.set(0, 0, 0.08);
  rulerFace.add(rulerPointer);
  root.add(rulerFace);
  // 牌子的支撑：一根立柱从地面立在牌子背后，牌子固定在它上面（牌子往后仰，立柱是直的）
  root.add(mesh([strut([rulerX, top, rulerZ - 0.1], [rulerX, top + rulerH + 0.3, rulerZ - 0.1], 0.16, true)], std(COLOR.steelDark), false));
  // 水位（规则层的 0..1，0 = 坑底，1 = 坑口）换算成牌面上的纵向位置
  const rulerY = (level) => (level - 0.5) * rulerH;

  // ---------- 5. 坑口的护栏：一圈黄色钢管，两道横杆 ----------
  const railH = 1.2, rim = 1.0;         // 护栏高度、离坑口的距离
  const railParts = [];
  const rx = W / 2 + rim, rz = depthZ / 2 + rim;
  for (let x = -rx; x <= rx + 0.01; x += 2.2) {
    if (Math.abs(x) > 1.2) railParts.push(strut([x, top, rz], [x, top + railH, rz], 0.09, true));   // 正面留一个口子给排水管
    railParts.push(strut([x, top, -rz], [x, top + railH, -rz], 0.09, true));
  }
  for (let z = -rz; z <= rz + 0.01; z += 2.2) {
    railParts.push(strut([-rx, top, z], [-rx, top + railH, z], 0.09, true));
    railParts.push(strut([rx, top, z], [rx, top + railH, z], 0.09, true));
  }
  for (const y of [top + railH, top + railH * 0.5]) {
    railParts.push(strut([-rx, y, -rz], [rx, y, -rz], 0.07, true));
    railParts.push(strut([-rx, y, rz], [-1.2, y, rz], 0.07, true), strut([1.2, y, rz], [rx, y, rz], 0.07, true));
    railParts.push(strut([-rx, y, -rz], [-rx, y, rz], 0.07, true), strut([rx, y, -rz], [rx, y, rz], 0.07, true));
  }
  root.add(mesh(railParts, std(COLOR.rail, { roughness: 0.55, metalness: 0.2 }), false));

  // ---------- 6. 沙袋和防水布：码在下边坡的坡脚，防水布铺在坡面上 ----------
  const sandMat = std(COLOR.sand, { roughness: 1 });
  const bags = [];
  const bagLine = depth * 0.5 * 0.8 + depth * 0.5 * 0.35 + 0.5;    // 坡脚离坑口的距离
  for (let row = 0; row < 2; row++) {
    for (let x = -W / 2 + bagLine + 0.8 + row * 0.9; x < W / 2 - bagLine - 0.6; x += 1.8) {
      const z = -depthZ / 2 + bagLine + 0.7 + row * 0.9;
      bags.push(box(1.5, 0.45, 0.8, x, bottom + 0.25 + row * 0.45, z, 0.08));
    }
  }
  root.add(mesh(bags, sandMat));
  // 防水布：铺在背面的上边坡上，蓝色，略微起皱
  const tarp = new THREE.Mesh(new THREE.PlaneGeometry(W - 4, Math.hypot(depth * 0.5, depth * 0.5 * 0.8), 12, 4), std(COLOR.tarp, { roughness: 0.6, side: THREE.DoubleSide }));
  tarp.position.set(0, top - depth * 0.25, -depthZ / 2 + depth * 0.5 * 0.4);
  tarp.rotation.x = Math.PI / 2 - Math.atan2(depth * 0.5, depth * 0.5 * 0.8);
  root.add(tarp);

  // ---------- 7. 警示牌：立在坑口正面 ----------
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 0.9), new THREE.MeshBasicMaterial({ map: bannerTexture('基坑危险 · 禁止靠近', '#c3161c', '#ffffff'), toneMapped: false, side: THREE.DoubleSide }));
  sign.position.set(0, top + railH + 0.75, depthZ / 2 + rim);
  root.add(sign);
  root.add(mesh([strut([-3.4, top, depthZ / 2 + rim], [-3.4, top + railH + 1.2, depthZ / 2 + rim], 0.09, true), strut([3.4, top, depthZ / 2 + rim], [3.4, top + railH + 1.2, depthZ / 2 + rim], 0.09, true)], std(COLOR.steelDark), false));

  // ---------- 8. 抽水管车：架在坑口正面轨道上的移动小车 ----------
  const machineMat = std(COLOR.machine, { roughness: 0.5, metalness: 0.25 });
  const machineDark = std(COLOR.machineDark, { roughness: 0.55, metalness: 0.3 });
  const steelMat = std(COLOR.steel, { roughness: 0.4, metalness: 0.6 });
  const trackZ = depthZ / 2 + 1.8;
  for (const dz of [-0.7, 0.7]) root.add(mesh([box(W + 2, 0.2, 0.26, 0, top + 0.1, trackZ + dz)], steelMat, false));
  const carriage = new THREE.Group();
  carriage.position.set(0, top, trackZ);
  // 底盘、车轮、卷筒支架、卷筒、操作箱
  carriage.add(mesh([
    box(3.4, 0.5, 2.2, 0, 0.45, 0),
    box(0.5, 1.4, 0.5, -1.2, 1.4, -0.7), box(0.5, 1.4, 0.5, 1.2, 1.4, -0.7),
    box(0.5, 1.4, 0.5, -1.2, 1.4, 0.7), box(0.5, 1.4, 0.5, 1.2, 1.4, 0.7),
    box(3.0, 0.3, 1.9, 0, 2.2, 0),
  ], machineDark));
  for (const x of [-1.3, 1.3]) for (const z of [-0.7, 0.7]) {
    carriage.add(mesh([new THREE.CylinderGeometry(0.3, 0.3, 0.3, 12).rotateX(Math.PI / 2).translate(x, 0.3, z)], steelMat));
  }
  // 卷筒：一根横着的圆筒，软管绕在上面
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.0, 16).rotateX(Math.PI / 2), std(COLOR.hose, { roughness: 0.85 }));
  drum.position.set(0, 1.6, 0);
  carriage.add(drum);
  // 操作箱和指示灯
  carriage.add(mesh([box(0.9, 0.9, 0.7, -1.5, 1.1, 0.6)], machineMat));
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0x6ee787, toneMapped: false }));
  lamp.position.set(-1.5, 1.7, 0.6);
  carriage.add(lamp);
  root.add(carriage);

  // ---------- 9. 潜水泵和软管：泵沉在水里，软管从小车垂到泵 ----------
  const pump = new THREE.Group();
  pump.add(mesh([
    new THREE.CylinderGeometry(0.5, 0.5, 1.3, 14).translate(0, 0.65, 0),     // 泵体
    box(0.5, 0.3, 0.5, 0, 0.15, 0),                                          // 底座
    new THREE.CylinderGeometry(0.16, 0.16, 0.6, 8).translate(0, 1.55, 0),    // 出水口
  ], machineMat));
  // 泵顶的浮环和提手：浮在水面上，从镜头里一眼能看到泵在哪（泵体本身沉在水里）
  const pumpFloat = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.22, 10, 20).rotateX(Math.PI / 2), std(0xf3c873, { roughness: 0.5 }));
  pumpFloat.position.y = 1.95;
  pump.add(pumpFloat);
  root.add(pump);
  // 软管：一串首尾相连的短管，从小车顶上垂到泵的出水口
  const HOSE_SEGS = 10;
  const hoseMat = std(COLOR.hose, { roughness: 0.85 });
  const hoseSegs = [];
  for (let i = 0; i < HOSE_SEGS; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1, 8), hoseMat);
    root.add(seg);
    hoseSegs.push(seg);
  }
  // 排水管：从小车沿地面铺出去，排水口喷出水柱
  const drain = mesh([
    strut([1.6, top + 0.5, trackZ], [W / 2 + 5, top + 0.5, trackZ + 5], 0.42, true),
    strut([W / 2 + 5, top + 0.5, trackZ + 5], [W / 2 + 9, top + 0.5, trackZ + 9], 0.42, true),
  ], std(0xd6d2c6, { roughness: 0.6 }));
  root.add(drain);
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1, 8), new THREE.MeshBasicMaterial({ color: 0xdff3f8, transparent: true, opacity: 0.8, toneMapped: false }));
  jet.visible = false;
  root.add(jet);

  return {
    root,
    center: new THREE.Vector3(center.x, top - depth * 0.35, center.z),
    cameraFrom: new THREE.Vector3(center.x, top + 24, center.z + 34),
    show() { root.visible = true; },
    hide() { root.visible = false; },
    // time 是给水面波纹用的时钟（秒），camera 是镜头（算水面反光的方向用），都由调用方传进来：画面层自己不读时钟、不保存镜头
    sync(session, time = 0, camera = null) {
      waterUniforms.uTime.value = time;
      if (camera) waterUniforms.uCam.value.copy(camera.position);
      // 水面每一处的高度
      const pos = waterGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const level = levelAt(x, session.levels);
        pos.setY(i, bottom + 0.1 + level * (depth - 0.2));
      }
      pos.needsUpdate = true;
      waterUniforms.uPipe.value.set(session.x, 0, 0);
      waterUniforms.uPumping.value = session.pumping ? 1 : 0;
      // 水尺的指针：指着当前最高的水位；降到安全线以下变绿
      const highest = Math.max(...session.levels);
      rulerPointer.position.y = rulerY(highest);
      rulerPointerMat.color.setHex(highest <= PUMP_SAFE_LEVEL ? 0x1f8f56 : highest <= PUMP_SAFE_LEVEL + 0.15 ? 0xf3c873 : 0xffffff);
      // 雨越大、抽得越急，水面越不平
      waterUniforms.uWave.value = 0.45 + (session.rain || 0) * 0.35 + (session.pumping ? 0.25 : 0);

      // 抽水管车沿坑口的轨道左右移动；潜水泵沉在正下方的水里，泵顶露出水面一点
      const pumping = session.pumping && session.phase === 'pump';
      carriage.position.x = session.x;
      const localLevel = levelAt(session.x, session.levels);
      const waterY = bottom + 0.1 + localLevel * (depth - 0.2);
      const pumpX = session.x, pumpZ = 0;          // 泵在基坑中央的前后位置
      pump.position.set(pumpX, Math.max(bottom + 0.2, waterY - 1.95), pumpZ);
      // 软管：从小车顶上的卷筒垂下来，弯到泵的出水口（用两段之间的贝塞尔曲线取点）
      const from = new THREE.Vector3(session.x, top + 1.6, trackZ - 0.3);
      const to = new THREE.Vector3(pumpX, pump.position.y + 1.85, pumpZ);
      const mid = new THREE.Vector3(session.x, Math.max(from.y, to.y) + 1.2, (trackZ + pumpZ) / 2);
      for (let i = 0; i < HOSE_SEGS; i++) {
        const t0 = i / HOSE_SEGS, t1 = (i + 1) / HOSE_SEGS;
        const a = hosePoint(from, mid, to, t0), b = hosePoint(from, mid, to, t1);
        const seg = hoseSegs[i];
        seg.position.copy(a).add(b).multiplyScalar(0.5);
        const len = a.distanceTo(b);
        seg.scale.set(1, len, 1);
        seg.quaternion.setFromUnitVectors(UP, b.sub(a).normalize());
      }
      // 卷筒：抽水时转动；指示灯：抽水时绿色，停着时黄色
      drum.rotation.y += pumping ? 0.12 : 0;
      lamp.material.color.setHex(pumping ? 0x6ee787 : 0xf3c873);
      // 排水口的水柱：抽水时从排水管末端喷出来，呈弧线落下
      jet.visible = pumping;
      if (jet.visible) {
        const tip = new THREE.Vector3(W / 2 + 9, top + 0.5, trackZ + 9);
        jet.position.set(tip.x + 1.6, tip.y + 0.5, tip.z + 1.2);
        jet.scale.set(1, 1.6 + Math.sin(time * 11) * 0.25, 1);
        jet.rotation.set(0.5, 0, -1.1);
      }
    },
    get visible() { return root.visible; },
  };
}

// 二次贝塞尔曲线上的点：软管从卷筒垂下、再弯到泵的出水口
function hosePoint(a, b, c, t) {
  const u = 1 - t;
  return new THREE.Vector3(
    u * u * a.x + 2 * u * t * b.x + t * t * c.x,
    u * u * a.y + 2 * u * t * b.y + t * t * c.y,
    u * u * a.z + 2 * u * t * b.z + t * t * c.z,
  );
}
