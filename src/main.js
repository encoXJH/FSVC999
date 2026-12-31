import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createCaptureAA } from './capture-aa.js';
import { setupControls } from './controls.js';
import { BUILDINGS, BUILDING_LABELS, BUILDING_STEPS, EAST_NEIGHBORS, DIORAMA } from './layout.js';
import { buildSiteCanvases, createGround, createSky, createSea, createHills, createTown, createTrees, createRain, MAX_PITS } from './world.js';
import { createConstruction } from './construction.js';
import { facadeTextures, loadTexture, setSeed } from './textures.js';
import * as TL from './timeline.js';

const W = window.innerWidth, H = window.innerHeight;
const BAR = 104; // letterbox bar height in px (~2.2:1 picture)
const ss = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;

setSeed(20231);
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xbfd0dd, 0.0008);
const camera = new THREE.PerspectiveCamera(50, W / H, 1, 9000);

const U = {
  day: { value: 0 }, wet: { value: 0 }, rain: { value: 0 }, night: { value: 0 }, time: { value: 0 }, cloud: { value: 0.3 }, stars: { value: 0 },
  sunDir: { value: new THREE.Vector3(1, 0.3, 0) }, sunColor: { value: new THREE.Color(1, 1, 1) },
  skyZenith: { value: new THREE.Color() }, skyHorizon: { value: new THREE.Color() }, cloudColor: { value: new THREE.Color() },
  pits: { value: Array.from({ length: MAX_PITS }, () => new THREE.Vector4()) },
  pitInfo: { value: Array.from({ length: MAX_PITS }, () => new THREE.Vector4()) },
};

const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -560, right: 560, top: 560, bottom: -560, near: 10, far: 3000 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xbcd4ff, 0x5a5040, 1.0);
scene.add(hemi);
const siteLights = [[-60, 40, 120], [80, 40, -100], [-250, 40, 0], [300, 40, -50], [200, 40, 150]].map(([x, y, z]) => {
  const l = new THREE.PointLight(0xffd7a0, 0, 380, 1.2); l.position.set(x, y, z); scene.add(l); return l;
});

let ready = false, viewerReady = false;
let constr, trees, rain, sky, panoTex, cameraRig, ground;
const surroundings = new THREE.Group();
scene.add(surroundings);

// 加载进度：每完成一步更新一次提示，并让出一帧把进度画出来
const loading = document.getElementById('loading'), loadBar = document.getElementById('loadBar'), loadText = document.getElementById('loadText'), loadPct = document.getElementById('loadPct');
const step = async (pct, label) => {
  loadBar.style.width = pct + '%';
  loadPct.textContent = pct + '%';
  if (label) loadText.textContent = label;
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 20)));
};

async function init() {
  // 只准备主校园：地面、天空、海面、山体、建筑和雨。周边城镇和树木放到第一帧之后再补。
  await step(4, '加载卫星底图…');
  const sat = await loadTexture('/assets/sat_ground.jpg');
  sat.flipY = false; sat.needsUpdate = true;
  await step(14, '绘制校园地面…');
  const site = buildSiteCanvases();
  ground = createGround(sat, site, U);
  scene.add(ground);
  sky = createSky(U);
  surroundings.add(sky, createSea(U), createHills());
  await step(34, '搭建校园建筑…');
  constr = createConstruction(U); scene.add(constr.root);
  rain = createRain(U); scene.add(rain);
  panoTex = await loadTexture('/assets/pano_aerial_front.jpg');
  panoTex.wrapS = THREE.RepeatWrapping;
  gradePass.uniforms.tPano.value = panoTex;
  ready = true;
}

// 分批编译着色器：第一帧只编译画面里用得上的，剩下的按场景顶层分组陆续编译，进度条也能一直动
async function compileRest() {
  const children = scene.children.filter((c) => c.visible);   // 当前不可见的（比如雨）不用提前编译
  for (let i = 0; i < children.length; i++) {
    await step(60 + Math.round((i / children.length) * 18), '后台编译着色器…');
    await renderer.compileAsync(children[i], camera, scene);   // 第三个参数带上真正的场景，雾效、灯光才和正式渲染一致
  }
}

// 第一帧出来之后再补周边：先在后台把新物件的着色器编译好，再挂进场景，避免画面卡住
async function initSurroundings() {
  await step(82, '补齐周边城镇…');
  const town = createTown(facadeTextures('modern', 8, 0.15), U);
  await renderer.compileAsync(town, camera, scene);
  surroundings.add(town);
  await step(92, '补齐树木绿化…');
  trees = await createTrees('/assets/sat.jpg', U);
  await renderer.compileAsync(trees, camera, scene);
  scene.add(trees);
  trees.userData.update(U.day.value, MODEL_TIME, shooting);
  renderer.shadowMap.needsUpdate = true;   // 阴影是静态缓存的，新物件进场后要重算一次
}

// ----------------------------------------------------------- post
const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.35, 0.55, 0.9);
composer.addPass(bloom);
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, tPano: { value: null }, uSunUV: { value: new THREE.Vector2(0.5, 0.5) }, uSunVis: { value: 0 },
    uRay: { value: 0.3 }, uTime: { value: 0 }, uBar: { value: BAR / H }, uFade: { value: 0 }, uPano: { value: 0 }, uYaw: { value: 0 },
    uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uTint: { value: new THREE.Vector3(1, 1, 1) },
    uSat: { value: 1 }, uEndDim: { value: 0 }, uFlash: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse, tPano; uniform vec2 uSunUV; uniform float uSunVis,uRay,uTime,uBar,uFade,uPano,uYaw,uSat,uEndDim,uFlash;
    uniform mat4 uInvProj, uCamWorld; uniform vec3 uTint; varying vec2 vUv;
    float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float v=0.,a=.5; for(int i=0;i<5;i++){v+=a*vn(p);p*=2.;a*=.5;} return v; }
    void main(){
      vec3 c=texture2D(tDiffuse,vUv).rgb;
      // god rays toward the sun
      if(uSunVis>0.001){
        vec2 d=(uSunUV-vUv)/48.; vec2 p=vUv; float decay=1.; vec3 acc=vec3(0.);
        for(int i=0;i<48;i++){ p+=d; vec3 s=texture2D(tDiffuse,clamp(p,0.,1.)).rgb; float l=max(dot(s,vec3(.3,.59,.11))-0.82,0.); acc+=s*l*decay; decay*=0.965; }
        c+=acc*uRay*uSunVis/48.*6.;
      }
      // grade: gentle teal shadows / warm highlights
      float L=dot(c,vec3(.2126,.7152,.0722));
      c=mix(vec3(L),c,uSat);
      c*=uTint;
      c=mix(c, c*vec3(0.94,1.0,1.06), (1.-smoothstep(0.,.45,L))*0.6);
      c=mix(c, c*vec3(1.05,1.0,0.93), smoothstep(.5,1.,L)*0.5);
      // real panorama dissolve
      if(uPano>0.){
        vec4 ndc=vec4(vUv*2.-1.,1.,1.); vec4 v=uInvProj*ndc; v/=v.w; vec3 dir=normalize((uCamWorld*vec4(v.xyz,0.)).xyz);
        vec2 puv=vec2(atan(dir.x,-dir.z)/6.2831853+0.5+uYaw, asin(clamp(dir.y,-1.,1.))/3.14159265+0.5);
        vec3 pc=texture2D(tPano,puv).rgb;
        float n=fbm(vUv*vec2(6.,3.4))*0.75+fbm(vUv*28.)*0.25;
        float th=uPano*1.25-0.12;
        float m=smoothstep(th-0.03,th,n);
        float edge=smoothstep(0.06,0.,abs(n-th+0.015))*step(0.01,uPano)*step(uPano,0.99);
        c=mix(pc,c,m)+vec3(1.,.75,.4)*edge*1.6;
      }
      c+=uFlash;
      c*=1.-uEndDim*0.72;
      // vignette + grain
      vec2 q=vUv-.5; c*=1.-dot(q,q)*0.55;
      c+=(h21(vUv*vec2(1920.,1080.)+fract(uTime*7.31)*91.)-.5)*0.013;
      c*=1.-uFade;
      if(vUv.y<uBar||vUv.y>1.-uBar) c=vec3(0.);
      gl_FragColor=vec4(c,1.);
    }`,
};
const gradePass = new ShaderPass(GradeShader);
composer.addPass(new OutputPass());
composer.addPass(gradePass);

// ----------------------------------------------------------- sky / lighting model
const C = (h) => new THREE.Color(h);
const SKY = [
  // elevation(deg), zenith, horizon, sun colour, sun intensity, hemi sky, hemi ground, hemi I
  [-18, C(0x03060f), C(0x0b1222), C(0x000000), 0.0, C(0x1c2a48), C(0x0c0c10), 0.35],
  [-8, C(0x0b1530), C(0x2c3558), C(0x000000), 0.0, C(0x2e3f66), C(0x151519), 0.45],
  [-2, C(0x203a6e), C(0xd9805a), C(0xff6a30), 0.0, C(0x6a7aa8), C(0x3a3030), 0.65],
  [3, C(0x3a64a6), C(0xf2a46b), C(0xff9a50), 1.6, C(0x8fa6cf), C(0x5a4a3c), 0.85],
  [10, C(0x3c74bd), C(0xf2cfa2), C(0xffc58a), 2.8, C(0xa8c0e2), C(0x645646), 1.0],
  [25, C(0x2f6fc0), C(0xbcd6ec), C(0xfff0dc), 3.4, C(0xb8d0ef), C(0x6d6250), 1.05],
  [70, C(0x2a66b8), C(0xb4cfe8), C(0xffffff), 3.6, C(0xbcd4f2), C(0x706452), 1.1],
];
function skyAt(el) {
  let i = 0;
  while (i < SKY.length - 2 && el > SKY[i + 1][0]) i++;
  const a = SKY[i], b = SKY[i + 1];
  const k = THREE.MathUtils.clamp((el - a[0]) / (b[0] - a[0]), 0, 1);
  const L = (j) => (a[j].isColor ? a[j].clone().lerp(b[j], k) : lerp(a[j], b[j], k));
  return { zen: L(1), hor: L(2), sunC: L(3), sunI: L(4), hs: L(5), hg: L(6), hi: L(7) };
}
function sunVector(tod) {
  const lat = THREE.MathUtils.degToRad(26.1), dec = THREE.MathUtils.degToRad(8);
  const Hh = THREE.MathUtils.degToRad((tod - 12.2) * 15);
  const up = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(Hh);
  const east = -Math.cos(dec) * Math.sin(Hh);
  const north = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(Hh);
  return new THREE.Vector3(east, up, -north).normalize();
}

// ----------------------------------------------------------- camera
const v3 = (a) => new THREE.Vector3(...a);
function sampleShot(t) {
  const s = TL.SHOTS.find((x) => t >= x.t0 && t < x.t1) || TL.SHOTS[TL.SHOTS.length - 1];
  let u = THREE.MathUtils.clamp((t - s.t0) / (s.t1 - s.t0), 0, 1);
  const uu = s.e === 'lin' ? u : s.e === 'io' ? TL.ease(u) * 0.5 + u * 0.5 : u;
  let pos, tgt;
  if (s.orbit) {
    const o = s.orbit, a = THREE.MathUtils.degToRad(lerp(o.a0, o.a1, uu)), r = lerp(o.r0, o.r1, uu), h = lerp(o.h0, o.h1, uu);
    pos = new THREE.Vector3(o.c[0] + Math.sin(a) * r, h, o.c[2] + Math.cos(a) * r);
    tgt = v3(o.c);
  } else {
    if (!s._p) { s._p = new THREE.CatmullRomCurve3(s.pos.map(v3), false, 'centripetal'); s._t = new THREE.CatmullRomCurve3(s.tgt.map(v3), false, 'centripetal'); }
    pos = s._p.getPoint(uu); tgt = s._t.getPoint(uu);
  }
  // subtle handheld drift
  pos.x += Math.sin(t * 0.7) * 0.6; pos.y += Math.sin(t * 0.9 + 1) * 0.4;
  return { pos, tgt, fov: s.fov || 42 };
}

// ----------------------------------------------------------- HUD
const $ = (id) => document.getElementById(id);
const constructionControls = $('construction-controls'), constructionToggle = $('construction-toggle');
const constructionPanel = $('construction-panel'), buildNext = $('build-next'), constructionReset = $('construction-reset');
const constructionStatus = $('construction-status'), constructionProgress = $('construction-progress');
const stepByBuilding = new Map();
const stepByNumber = new Map();
const stepNames = BUILDING_STEPS.map((buildings, index) => {
  if (index === 0) return '宿舍群';
  if (buildings === EAST_NEIGHBORS) return '操场东侧（校外）';
  const names = new Set(buildings.filter((b) => b.mapNumber).map((b) => b.name));
  return [...names].join('和');
});
BUILDING_STEPS.forEach((buildings, step) => {
  for (const building of buildings) {
    stepByBuilding.set(building, step);
    if (building.mapNumber) stepByNumber.set(building.mapNumber, step);
  }
});

const FINISHED_DAY = TL.TOTAL_DAYS / TL.SHOW_SCALE;
const shootToggle = $('shoot-toggle'), shootPanel = $('shoot-panel');
const shootProgress = $('shoot-progress'), shootStatus = $('shoot-status');
let shooting = false, shootDirty = false;
const shootAA = $('shoot-aa');
let captureAA;
function resetCaptureAA() {
  captureAA?.dispose();
  captureAA = shooting && shootAA.value !== 'native'
    ? createCaptureAA(renderer, shootAA.value) : null;
}
shootAA.addEventListener('change', resetCaptureAA);
let savedView;
const shootView = $('shoot-view');
const squareCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 3000);
squareCamera.position.set(DIORAMA.x, 1200, DIORAMA.z);
squareCamera.up.set(0, 0, -1);
squareCamera.lookAt(DIORAMA.x, 0, DIORAMA.z);
const squareView = () => shooting && shootView.value === 'square';

function updateShootView() {
  const square = squareView();
  cameraRig.controls.enabled = !square;
  $('shoot-spin').hidden = square;
  shootDirty = true;
  if (square) frameDiorama();
}
shootView.addEventListener('change', updateShootView);

function frameDiorama() {
  const { innerWidth: width, innerHeight: height } = window;
  if (squareView()) {
    const half = DIORAMA.size * 0.525 / Math.min(width, height);
    squareCamera.left = -width * half;
    squareCamera.right = width * half;
    squareCamera.top = height * half;
    squareCamera.bottom = -height * half;
    squareCamera.updateProjectionMatrix();
    return;
  }
  const controls = cameraRig.controls;
  const distance = DIORAMA.size * Math.max(1.88, 1.84 / camera.aspect);
  camera.position.sub(controls.target).setLength(distance).add(controls.target);
  camera.setViewOffset(width, height, 0, height * 0.085, width, height);
}

// 沙盘只播放校内的五段可逆动画。
const shootSteps = BUILDING_STEPS.filter((group) => group !== EAST_NEIGHBORS);
function seekDiorama() {
  const progress = shootProgress.valueAsNumber / 100;
  const position = progress * shootSteps.length;
  const group = shootSteps[Math.floor(position)];
  const current = group ? BUILDING_STEPS.indexOf(group) : BUILDING_STEPS.length;
  const fraction = position - Math.floor(position);
  const phase = progress === 0 ? '空地' : progress === 1 ? '校园建成' : stepNames[current];
  shootStatus.value = `${phase} · ${shootProgress.value}%`;
  shootProgress.setAttribute('aria-valuetext', shootStatus.value);
  window.envOverride.day = progress * FINISHED_DAY;
  window.envOverride.buildingDay = (building) => {
    const step = stepByBuilding.get(building);
    if (step < current) return FINISHED_DAY;
    if (step > current || fraction === 0) return 0;
    const { st0, st1, fa1 } = building.sched;
    // 主体逐层升起占每段的前 75%，后 25% 拆架并完成外立面。
    return fraction < 0.75 ? lerp(st0, st1, fraction / 0.75) : lerp(st1, fa1 + 1, (fraction - 0.75) * 4);
  };
  shootDirty = true;
}

shootProgress.addEventListener('input', seekDiorama);
shootToggle.addEventListener('click', () => {
  shooting = !shooting;
  resetCaptureAA();
  document.body.classList.toggle('shooting', shooting);
  shootToggle.setAttribute('aria-pressed', String(shooting));
  shootToggle.textContent = shooting ? '退出拍摄' : '沙盘拍摄';
  shootPanel.hidden = !shooting;
  constructionToggle.hidden = labelToggle.hidden = shooting;
  surroundings.visible = !shooting;
  shootView.value = 'orbit';
  updateShootView();
  const controls = cameraRig.controls;
  if (shooting) {
    savedView = {
      position: camera.position.clone(), target: controls.target.clone(), panelHidden: constructionPanel.hidden,
      labelsHidden: labelLayer.hidden, maxPolarAngle: controls.maxPolarAngle, maxDistance: controls.maxDistance,
    };
    constructionPanel.hidden = labelLayer.hidden = true;
    controls.minPolarAngle = controls.maxPolarAngle = Math.PI / 4;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 2;
    $('shoot-spin').textContent = '暂停旋转';
    controls.maxDistance = 5000;
    controls.target.set(DIORAMA.x, 0, DIORAMA.z);
    camera.position.copy(controls.target).add(new THREE.Vector3(0.5, 1, 0.866));
    frameDiorama();
    seekDiorama();
  } else {
    camera.position.copy(savedView.position);
    camera.clearViewOffset();
    controls.target.copy(savedView.target);
    controls.autoRotate = false;
    controls.minPolarAngle = 0;
    document.body.classList.remove('clean-shot');
    controls.maxPolarAngle = savedView.maxPolarAngle;
    controls.maxDistance = savedView.maxDistance;
    constructionPanel.hidden = savedView.panelHidden;
    labelLayer.hidden = savedView.labelsHidden;
    constructionDirty = true;
  }
  controls.update();
});

$('shoot-spin').addEventListener('click', () => {
  const controls = cameraRig.controls;
  controls.autoRotate = !controls.autoRotate;
  $('shoot-spin').textContent = controls.autoRotate ? '暂停旋转' : '继续旋转';
});
for (const color of ['green', 'white']) {
  $(`shoot-${color}`).addEventListener('click', () => {
    document.body.classList.toggle('white-screen', color === 'white');
    $('shoot-green').setAttribute('aria-pressed', String(color === 'green'));
    $('shoot-white').setAttribute('aria-pressed', String(color === 'white'));
  });
}
$('shoot-hide').addEventListener('click', () => document.body.classList.add('clean-shot'));
window.addEventListener('keydown', (event) => {
  if (!shooting || event.repeat) return;
  if (event.code === 'KeyH') document.body.classList.toggle('clean-shot');
  if (event.code === 'Escape') document.body.classList.remove('clean-shot');
});

let constructionStep = 0, stepProgress = 0, buildingInProgress = false, constructionDirty = false;

function dayForBuilding(building) {
  const step = stepByBuilding.get(building);
  if (step < constructionStep) return FINISHED_DAY;
  if (step !== constructionStep || !buildingInProgress) return 0;
  const { ex0, fa1 } = building.sched;
  return lerp(ex0, fa1 + 1, stepProgress);
}

function advanceConstruction(dt) {
  if (buildingInProgress) {
    const [building] = BUILDING_STEPS[constructionStep];
    const duration = 1.5 + building.floors * 0.1;
    stepProgress = Math.min(stepProgress + dt / duration, 1);
    if (stepProgress === 1) {
      constructionStep++;
      buildingInProgress = false;
    }
    constructionDirty = true;
  }
  if (!constructionDirty) return false;
  constructionDirty = false;
  const active = !constructionPanel.hidden;
  const [building] = BUILDING_STEPS[constructionStep] || [];
  const position = constructionStep + (buildingInProgress ? stepProgress : 0);
  window.envOverride.day = active ? FINISHED_DAY * position / BUILDING_STEPS.length : FINISHED_DAY;
  window.envOverride.buildingDay = active ? dayForBuilding : undefined;
  constructionProgress.value = buildingInProgress ? stepProgress : Number(!building);
  buildNext.disabled = !building || buildingInProgress;
  const stepName = stepNames[constructionStep];
  const grouped = building && BUILDING_STEPS[constructionStep].some((b) => b.mapNumber && b.mapNumber !== building.mapNumber);
  const eastNeighbors = BUILDING_STEPS[constructionStep] === EAST_NEIGHBORS;
  buildNext.textContent = eastNeighbors ? '一键建成东侧片区' : grouped ? `建${stepName}` : '建下一栋';
  buildNext.hidden = !building;
  constructionReset.disabled = constructionStep === 0 && !buildingInProgress;
  let status = '校园已建成';
  if (building) {
    const prefix = `${constructionStep + 1}/${BUILDING_STEPS.length} · ${stepName}`;
    let phase = grouped ? '同步开建' : '下一栋';
    if (buildingInProgress) {
      const { fd0, st0, st1, fa0 } = building.sched;
      const day = dayForBuilding(building);
      if (day < fd0) phase = '开挖基坑';
      else if (day < st0) phase = '浇筑基础';
      else if (day < st1) {
        const floor = Math.min(building.floors, Math.floor((day - st0) / (st1 - st0) * building.floors) + 1);
        phase = grouped ? '逐层搭建' : `搭建第 ${floor} 层`;
      } else if (day < fa0) phase = '主体封顶';
      else phase = '安装外立面与拆架';
    }
    status = eastNeighbors ? prefix : `${prefix} · ${phase}`;
  }
  if (constructionStatus.textContent !== status) constructionStatus.textContent = status;
  return true;
}

function resetConstruction() {
  constructionStep = 0;
  stepProgress = 0;
  buildingInProgress = false;
  constructionDirty = true;
}

constructionToggle.addEventListener('click', () => {
  constructionPanel.hidden = !constructionPanel.hidden;
  constructionToggle.setAttribute('aria-pressed', String(!constructionPanel.hidden));
  resetConstruction();
});
constructionReset.addEventListener('click', resetConstruction);
buildNext.addEventListener('click', () => {
  if (buildingInProgress || constructionStep >= BUILDING_STEPS.length) return;
  if (BUILDING_STEPS[constructionStep] === EAST_NEIGHBORS) {
    stepProgress = 1;
    buildingInProgress = true;
    return;
  }
  const [building] = BUILDING_STEPS[constructionStep];
  const [{ cx, cz }] = building.parts;
  const target = new THREE.Vector3(cx, building.height / 2, cz);
  const point = target.clone().project(camera);
  if (constructionStep === 0) {
    // 从南侧俯看，给分散在校园两端的宿舍和塔吊留出空间。
    const distance = Math.max(720, 900 / camera.aspect);
    cameraRig.controls.target.set(5, 15, -35);
    camera.position.set(5, 15 + distance * 0.8, -35 + distance * 0.6);
    cameraRig.controls.update();
  } else if (Math.abs(point.x) > 0.85 || Math.abs(point.y) > 0.8 || Math.abs(point.z) > 1) {
    camera.position.add(target.clone().sub(cameraRig.controls.target));
    cameraRig.controls.target.copy(target);
    cameraRig.controls.update();
  }
  stepProgress = 0;
  buildingInProgress = true;
});

const labelToggle = $('building-label-toggle'), labelLayer = $('building-labels');
const buildingLabels = BUILDING_LABELS.map(({ name, number, position, siteOnly }) => {
  const element = document.createElement('span');
  element.className = siteOnly ? 'building-label site' : 'building-label';
  element.dataset.mapNumber = number;
  element.textContent = siteOnly ? `${name}用地` : name;
  labelLayer.append(element);
  return { element, step: stepByNumber.get(number) ?? BUILDING_STEPS.length - 1, anchor: new THREE.Vector3(...position) };
});
labelToggle.addEventListener('click', () => {
  labelLayer.hidden = !labelLayer.hidden;
  labelToggle.setAttribute('aria-pressed', String(!labelLayer.hidden));
});

const labelPoint = new THREE.Vector3();
function updateBuildingLabels() {
  if (labelLayer.hidden) return;
  const { clientWidth: width, clientHeight: height } = labelLayer;
  for (const { element, step, anchor } of buildingLabels) {
    const { x, y, z } = labelPoint.copy(anchor).project(camera);
    element.hidden = (!constructionPanel.hidden && step >= constructionStep)
      || z < -1 || z > 1 || Math.abs(x) > 1 || Math.abs(y) > 1;
    if (!element.hidden) {
      element.style.transform = `translate(${(x + 1) * width / 2}px, ${(1 - y) * height / 2}px) translate(-50%, -100%)`;
    }
  }
}

const ui = { title: $('title'), caption: $('caption'), counter: $('counter'), chapter: $('chapter'), hudL: $('hudL'), hudR: $('hudR'), prog: $('prog'),
  big666: $('big666'), weather: $('weather'), slogan: $('slogan') };
const win = (t, a, b, f = 0.8) => Math.min(ss(t, a, a + f), 1 - ss(t, b - f, b));
function phaseText(day) {
  if (day < 4) return '场地移交 · 测量放线';
  if (day < 20) return '围挡搭设 · 临时设施';
  if (day < 40) return '场地平整 · 施工便道';
  const act = [];
  const counts = {};
  for (const b of BUILDINGS) {
    const s = b.sched;
    let p = null;
    if (day >= s.ex0 && day < s.fd0) p = '基坑开挖';
    else if (day >= s.fd0 && day < s.st0) p = '基础浇筑';
    else if (day >= s.st0 && day < s.st1) p = '主体结构';
    else if (day >= s.fa0 && day < s.fa1) p = '外立面装饰';
    if (p) counts[p] = (counts[p] || 0) + 1;
  }
  if (day > 468 && day < 520) counts['钢网架吊装'] = 9;
  if (day > 548 && day < 640) counts['道路 · 绿化 · 跑道'] = 8;
  if (day >= 640) return '竣工验收 · 交付使用';
  for (const [k, v] of Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 2)) act.push(k);
  return act.join(' / ') || '设备安装 · 内部装修';
}
function setText(el, html) { if (el._h !== html) { el.innerHTML = html; el._h = html; } }
function updateHUD(t, env) {
  ui.title.style.opacity = win(t, 1.6, 8.6, 1.2);
  const cap = TL.CAPTIONS.find((c) => t >= c.t0 - 1 && t < c.t1 + 1);
  ui.caption.style.opacity = cap ? win(t, cap.t0, cap.t1, 0.8) : 0;
  if (cap) setText(ui.caption, `${cap.zh}<small>${cap.en}</small>`);
  const sl = TL.SLOGANS.find((c) => t >= c.t0 - 1 && t < c.t1 + 1);
  ui.slogan.style.opacity = sl ? win(t, sl.t0, sl.t1, 0.8) : 0;
  if (sl) setText(ui.slogan, sl.text);
  // reverse counter
  const cOp = win(t, 29.8, 40.6, 0.9);
  ui.counter.style.opacity = cOp;
  if (cOp > 0) {
    const n = Math.max(1, Math.round(env.day * TL.SHOW_SCALE));
    setText(ui.counter.querySelector('.n'), String(n).padStart(3, '0'));
    setText(ui.counter.querySelector('.l'), t < 34.2 ? '它用了 999 天' : t < 39.6 ? '回到起点' : '第 1 天');
  }
  const ch = TL.chapterAt(t);
  if (ch) {
    const k = t - ch.t0;
    ui.chapter.style.opacity = Math.min(ss(k, 0.1, 0.7), 1 - ss(k, 2.6, 3.3));
    setText(ui.chapter.querySelector('.no'), `CHAPTER ${ch.no}`);
    setText(ui.chapter.querySelector('.zh'), ch.zh);
    setText(ui.chapter.querySelector('.en'), ch.en);
    ui.chapter.querySelector('.bar').style.width = `${ss(k, 0.3, 1.6) * 260}px`;
    setText(ui.hudL, `<span class="no">${ch.no}</span><span class="zh">${ch.zh}</span><span class="en">${ch.en}</span>`);
    setText(ui.weather, ch.weather);
  } else ui.chapter.style.opacity = 0;
  const hud = win(t, 40.5, 108.5, 0.7);
  ui.hudL.style.opacity = ui.hudR.style.opacity = ui.prog.style.opacity = hud;
  ui.weather.style.opacity = hud * 0.8;
  if (hud > 0) {
    const d = Math.max(1, Math.round(env.day * TL.SHOW_SCALE));
    setText(ui.hudR.querySelector('.d'), `第 <b>${String(d).padStart(3, '0')}</b><span> / 999 天</span>`);
    setText(ui.hudR.querySelector('.m'), `${TL.dateOf(d)}　${phaseText(env.day)}`);
    ui.prog.firstElementChild.style.width = `${(d / 999) * 100}%`;
  }
  ui.big666.style.opacity = win(t, 109.5, 116.8, 1.0);
}

// ----------------------------------------------------------- frame
const tmpV = new THREE.Vector3();
function renderAt(t, updateCamera = true, updateEnvironment = true, usePostProcessing = updateEnvironment, draw = true) {
  if (!ready) return false;
  const env = Object.assign(TL.envAt(t), window.envOverride || {});
  const { day, tod, cloud, rain: rainK, wet, fog } = env;
  U.day.value = day; U.time.value = t + day * 2.2; U.cloud.value = cloud; U.rain.value = rainK; U.wet.value = wet;

  const sd = sunVector(tod);
  const el = THREE.MathUtils.radToDeg(Math.asin(sd.y));
  const S = skyAt(el);
  const night = ss(-1, -10, el) ? 1 - ss(el, -10, -1) : 0;
  U.night.value = night;
  U.stars.value = ss(-el, 6, 14) * (1 - cloud * 0.8);
  const grey = new THREE.Color(0x8d969e).multiplyScalar(lerp(1, 0.25, night));
  const ov = ss(cloud, 0.45, 0.95);
  U.skyZenith.value.copy(S.zen).lerp(grey.clone().multiplyScalar(0.85), ov);
  U.skyHorizon.value.copy(S.hor).lerp(grey, ov);
  U.sunDir.value.copy(sd);
  U.sunColor.value.copy(S.sunC).multiplyScalar(1 - ov * 0.85);
  U.cloudColor.value.copy(S.hor).lerp(new THREE.Color(1, 1, 1), 0.45 * (1 - night)).multiplyScalar(lerp(1, 0.55, ov) * lerp(1, 0.3, night));

  // sun or moon light
  const moon = el < -4;
  const ld = moon ? new THREE.Vector3(-0.4, 0.75, 0.35).normalize() : sd.clone();
  if (!moon) ld.y = Math.max(ld.y, 0.05);
  const center = new THREE.Vector3(60, 0, 0);
  sun.position.copy(center).addScaledVector(ld, 1500); sun.target.position.copy(center);
  sun.color.copy(moon ? new THREE.Color(0x9fb4e0) : S.sunC);
  sun.intensity = moon ? 0.35 * night : S.sunI * (1 - ov * 0.82);
  hemi.color.copy(S.hs).lerp(new THREE.Color(0xa7adb3), ov);
  hemi.groundColor.copy(S.hg);
  hemi.intensity = S.hi * lerp(1, 1.15, ov);
  const constructing = day > 15 && day < 640;
  siteLights.forEach((l) => { l.intensity = constructing ? night * 2.6e3 / 1000 * 30 : 0; });

  const fogCol = U.skyHorizon.value.clone().lerp(U.skyZenith.value, 0.25).lerp(new THREE.Color(0xaab3b8).multiplyScalar(lerp(1, 0.2, night)), ss(fog, 0.0009, 0.0019) * 0.7);
  scene.fog.color.copy(fogCol);
  scene.fog.density = shooting ? 0 : fog + rainK * 0.001;
  renderer.toneMappingExposure = lerp(1.0, 1.55, night) * lerp(1, 1.12, ov);

  if (updateEnvironment) {
    ground.userData.setDiorama(shooting, day);
    constr.update(day, t, { night, buildingDay: env.buildingDay, diorama: shooting });
    if (trees) trees.userData.update(day, t, shooting);
  }

  if (updateCamera) {
    const cam = window.camOverride ? { ...window.camOverride, pos: v3(window.camOverride.pos), tgt: v3(window.camOverride.tgt) } : sampleShot(t);
    camera.up.set(...(window.camOverride && window.camOverride.up ? window.camOverride.up : [0, 1, 0]));
    camera.position.copy(cam.pos);
    camera.lookAt(cam.tgt);
    camera.fov = cam.fov; camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
  rain.material.uniforms.uCam.value.copy(camera.position);
  rain.visible = rainK > 0.01;

  // post uniforms
  const g = gradePass.uniforms;
  tmpV.copy(camera.position).addScaledVector(sd, 5000).project(camera);
  const facing = tmpV.z < 1 && Math.abs(tmpV.x) < 1.6 && Math.abs(tmpV.y) < 1.6;
  g.uSunUV.value.set(tmpV.x * 0.5 + 0.5, tmpV.y * 0.5 + 0.5);
  g.uSunVis.value = usePostProcessing && facing ? (1 - ov) * ss(el, -2, 3) * (1 - ss(el, 30, 50)) : 0;
  g.uTime.value = t;
  g.uBar.value = window.camOverride ? 0 : BAR / H;
  g.uFade.value = 1 - ss(t, 0, 1.4);
  g.uPano.value = ss(t, TL.PANO.t0, TL.PANO.t1);
  g.uYaw.value = TL.PANO.yawDeg / 360;
  g.uInvProj.value.copy(camera.projectionMatrixInverse);
  g.uCamWorld.value.copy(camera.matrixWorld);
  g.uSat.value = lerp(1.04, 0.82, ov) * lerp(1, 0.9, night);
  g.uEndDim.value = ss(t, 122.6, 124);
  g.uFlash.value = 0;
  bloom.strength = lerp(0.22, 0.5, night);
  bloom.threshold = lerp(0.92, 0.75, night);

  if (updateEnvironment) renderer.shadowMap.needsUpdate = true;
  if (!draw) return true;
  const shotCamera = squareView() ? squareCamera : camera;
  if (captureAA) captureAA.render(scene, shotCamera, updateEnvironment);
  else if (usePostProcessing && !shooting) composer.render();
  else renderer.render(scene, shotCamera);
  if (updateEnvironment) updateHUD(t, env);
  return true;
}

window.renderAt = renderAt;
window.TL = TL;
window.sceneReady = () => viewerReady;

// 静态建成校园查看器：仅在加载完成或手动操作时重新渲染。
const MODEL_TIME = 15;
window.envOverride = { day: FINISHED_DAY, tod: 10, cloud: 0.3, rain: 0, wet: 0, fog: 0.0006 };
window.camOverride = { pos: [300, 215, 480], tgt: [0, 24, 80], fov: 50 };
$('ui').style.display = 'none';

// 调试和诊断用的入口（渲染器、场景、相机）
window.__viewer = { renderer, scene, camera };

init().then(async () => {
  // 先把场景更新到建成状态但不画，再让显卡并行编译着色器。
  // 以前是先渲染再编译：第一个画面会把所有着色器挨个同步编译，刷新后要黑屏三十多秒，看起来像打不开。
  await step(46, '更新到建成状态…');
  renderAt(MODEL_TIME, true, true, false, false);
  // 先出第一帧：只编译当前画面用得上的着色器，剩下的放到后台分批编译
  await step(56, '渲染主校园…');
  renderAt(MODEL_TIME, false, false, true);
  renderer.shadowMap.autoUpdate = false;
  cameraRig = setupControls(camera, renderer.domElement);
  labelToggle.hidden = false;
  constructionControls.hidden = false;
  if (location.hash === '#square') {
    shootToggle.click();
    shootView.value = 'square';
    updateShootView();
    document.body.classList.add('clean-shot');
  }
  const clock = new THREE.Clock();

  window.addEventListener('resize', () => {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    if (shooting) frameDiorama();
    if (squareView()) camera.setViewOffset(w, h, 0, h * 0.085, w, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    if (shooting) resetCaptureAA();
  });
  function animate() {
    const elapsed = clock.getDelta();
    const dt = Math.min(elapsed, 0.1);
    if (!squareView()) cameraRig.update(dt);
    const updated = shooting ? shootDirty : advanceConstruction(Math.min(elapsed, 0.25));
    shootDirty = false;
    renderAt(MODEL_TIME + (constructionPanel.hidden ? 0 : window.envOverride.day / 24), false, updated, true);
    updateBuildingLabels();
    requestAnimationFrame(animate);
  }
  animate();
  // 主校园已经可以看了，加载层退成角落里的小提示，周边在后台继续补齐
  loading.classList.add('lite');
  await compileRest();
  await initSurroundings();
  viewerReady = true;
  await step(100, '完成');
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 800);
}).catch((e) => {
  console.error(e); window.initError = String(e.stack || e);
  loadText.textContent = '加载失败：' + (e && e.message ? e.message : e);
});




