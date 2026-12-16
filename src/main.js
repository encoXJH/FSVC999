import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { setupControls } from './controls.js';
import { WEATHER } from './game/data/climate.js';
import { BUILDINGS } from './layout.js';
import { buildSiteCanvases, createGround, createSky, createSea, createHills, createTown, createTrees, createRain, MAX_PITS } from './world.js';
import { createConstruction, createEarlySiteConstruction } from './construction.js';
import { facadeTextures, loadTexture, setSeed } from './textures.js';
import * as TL from './timeline.js';

const W = window.innerWidth, H = window.innerHeight;
const BAR = 104; // letterbox bar height in px (~2.2:1 picture)
const ss = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;

setSeed(20231);
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.domElement.id = 'scene-canvas';
// CSS 始终填满页面；WebGL 缓冲独立按视口与画质同步。
renderer.setSize(W, H, false);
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
let constr, trees, rain, sky, panoTex;

// 加载进度：每完成一步更新一次提示，并让出一帧把进度画出来
const loading = document.getElementById('loading'), loadBar = document.getElementById('loadBar'), loadText = document.getElementById('loadText'), loadPct = document.getElementById('loadPct');
const step = async (pct, label) => {
  loadBar.style.width = pct + '%';
  loadPct.textContent = pct + '%';
  if (label) loadText.textContent = label;
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 20)));
};

async function init({ earlySite = false } = {}) {
  // 只准备主校园：地面、天空、海面、山体、建筑和雨。周边城镇和树木放到第一帧之后再补。
  await step(4, '加载卫星底图…');
  const sat = await loadTexture('/assets/sat_ground.jpg');
  sat.flipY = false; sat.needsUpdate = true;
  await step(14, '绘制校园地面…');
  const site = buildSiteCanvases();
  scene.add(createGround(sat, site, U));
  sky = createSky(U); scene.add(sky);
  scene.add(createSea(U));
  scene.add(createHills());
  await step(34, earlySite ? '准备早期工地…' : '搭建校园建筑…');
  constr = earlySite ? createEarlySiteConstruction(U) : await createConstruction(U, (progress) => {
    const pct = Math.round(34 + progress * 14) + '%';
    loadBar.style.width = loadPct.textContent = pct;
  });
  scene.add(constr.root);
  rain = createRain(U); scene.add(rain);
  if (!earlySite) {
    panoTex = await loadTexture('/assets/pano_aerial_front.jpg');
    panoTex.wrapS = THREE.RepeatWrapping;
    gradePass.uniforms.tPano.value = panoTex;
  }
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

// 预热施工阶段会用到的着色器：把场景推进到几个有代表性的时刻，各渲染一帧再恢复原状。
// 为什么不用 compileAsync：它按"画到屏幕"的目标编译（sRGB 输出 + 色调映射），
// 游戏实际画到后期合成器的离屏目标（线性、无色调映射），是另一套着色器变体，预热出来的程序一个都用不上。
// 为什么必须提前：塔吊、挖掘机、后期景观、雨线、夜间灯光这些材质第一次出现时 three.js 才编译，
// 实测第 658 天一次编译 6 个程序卡了 400 毫秒；放到加载阶段就没有游玩中的停顿。
// 每一帧都要连阴影一起重算：阴影那一遍用的是另一套深度着色器，只画主画面的话它没被预热，
// 游戏里阴影定期重算时遇到新出现的物体仍要现编译。
// 预热期间把相机抬到能俯瞰全校的位置并关掉视锥裁剪：否则视野外的物体被裁掉，材质根本没被编译
// （实测默认机位下 85 个楼栋部件里只有 18 个在视锥内，第 658 天的福船材质就是这样漏掉的）。
// 画布有 preserveDrawingBuffer，预热帧会被下一帧覆盖，不会显示出来；进度条在两帧之间照常刷新。
// dayOf(b) 给出每栋楼各自的虚拟日：同一时刻各楼处在不同阶段，所以要让每栋楼都走完自己的各个阶段。
const WARM_STAGES = [
  { label: '场平与临建', siteDay: 20, dayOf: () => 30, night: 0, rain: 0 },                                              // 围挡、临建、卡车
  { label: '基坑与基础', siteDay: 120, dayOf: (b) => b.sched.ex0 + 2, night: 0, rain: 0 },                                // 基坑、挖掘机、基础板
  { label: '主体与塔吊', siteDay: 260, dayOf: (b) => (b.sched.st0 + b.sched.st1) / 2, night: 0, rain: 0 },               // 塔吊、脚手架安全网、现浇框架
  { label: '外墙与屋面', siteDay: 400, dayOf: (b) => (b.sched.fa0 + b.sched.fa1) / 2, night: 0, rain: 0 },               // 立面、屋面、网架
  { label: '网架吊装', siteDay: 440, dayOf: (b) => (b.truss ? (b.truss.d0 + b.truss.d1) / 2 : b.sched.st1), night: 0, rain: 0 },   // 履带吊、被吊构件
  { label: '建成', siteDay: 666, dayOf: () => 666, night: 0, rain: 0 },                                                   // 永久围墙、屋顶旗、绿篱、喷泉、校石
  { label: '雨夜', siteDay: 666, dayOf: () => 666, night: 1, rain: 0.8 },                                                // 雨线、夜间灯光、发光材质
];
// 等所有已生成的着色器程序编译完成。显卡不支持查询编译状态时最多等一小段时间就继续。
async function waitProgramsReady(timeoutMs = 8000) {
  const t0 = performance.now();
  while (performance.now() - t0 < timeoutMs) {
    const pending = renderer.info.programs.filter((p) => p.isReady && !p.isReady());
    if (!pending.length) return pending.length;
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
  return renderer.info.programs.filter((p) => p.isReady && !p.isReady()).length;
}

async function warmConstructionShaders({ before = 0, after = 0, label = '预热施工画面…', extra = [] } = {}) {
  if (!constr) return 0;
  const savedDay = U.day.value, savedTime = U.time.value, savedNight = U.night.value, savedRain = U.rain.value, savedCloud = U.cloud.value, savedWet = U.wet.value;
  const rainVisible = rain.visible;
  const savedCam = camera.position.clone(), savedQuat = camera.quaternion.clone(), savedFov = camera.fov;
  // 俯瞰全校：视野外的物体也要编译
  camera.position.set(0, 1900, 30); camera.lookAt(0, 0, 10); camera.updateMatrixWorld();
  const culled = [];
  constr.root.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
  // 游戏层额外加进场景的标记（聚焦光圈、动手玩法的道具等）只在预热期间临时显示一下
  const hidden = extra.filter((o) => !o.visible);
  for (const o of hidden) o.visible = true;
  // 预热期间不读着色器日志：读了就会阻塞等显卡编译完，预热本身就卡住。
  // 让显卡在后台编译，最后再统一等它们就绪（见下面的 waitPrograms）。
  const prevCheck = renderer.debug.checkShaderErrors;
  renderer.debug.checkShaderErrors = false;
  const span = after - before;
  let compiled = 0;
  for (let i = 0; i < WARM_STAGES.length; i++) {
    const s = WARM_STAGES[i];
    await step(before + Math.round(((i + 1) / WARM_STAGES.length) * span), label);
    const env = { day: s.siteDay, tod: s.night ? 21 : 10, cloud: s.rain ? 0.9 : 0.3, rain: s.rain, wet: s.rain ? 0.6 : 0, fog: 0.0006, t: 1, siteDay: s.siteDay };
    env._derived = applyEnvironment(env);
    constr.update(s.dayOf, 1, { night: s.night, siteDay: s.siteDay, camera });
    rain.material.uniforms.uCam.value.copy(camera.position);
    rain.visible = env._derived.rainK > 0.01;
    const before2 = renderer.info.programs.length;
    renderFrame(env, { usePostProcessing: true, updateShadow: true, draw: true, bar: 0, pano: 0, fade: 1, endDim: 0 });
    // 游戏里楼是分批开工的（例如第 87 天 17 栋、第 134 天 6 栋），每批带进画面的"材质 + 阴影"组合不同，
    // 只按各阶段的施工日渲染会漏掉中间的组合，玩家推进到那批楼时仍要现场编译着色器（每次约 0.4 秒）。
    // 所以前两个阶段再把场景里所有网格强制显示渲染一次，把之后会出现的组合都提前编译。
    // 只在前两个阶段做：实测新程序几乎都在这两个阶段编完（34 个里 29 个），后面阶段再渲染一遍补不到几个，却要多等好几秒。
    if (i < 2) {
      const hiddenNow = [];
      constr.root.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine) && !o.visible) { hiddenNow.push(o); o.visible = true; } });
      renderFrame(env, { usePostProcessing: true, updateShadow: true, draw: true, bar: 0, pano: 0, fade: 1, endDim: 0 });
      for (const o of hiddenNow) o.visible = false;
    }
    compiled += renderer.info.programs.length - before2;
  }
  renderer.debug.checkShaderErrors = prevCheck;
  // 预热期间显卡在后台编译，这里统一等它们全部就绪，不让等待落到玩家的第一帧上
  await waitProgramsReady();
  for (const o of culled) o.frustumCulled = true;
  for (const o of hidden) o.visible = false;
  // 恢复加载前的相机和环境参数；场景本身由调用方随后用真实状态更新一次
  camera.position.copy(savedCam); camera.quaternion.copy(savedQuat); camera.fov = savedFov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  U.day.value = savedDay; U.time.value = savedTime; U.night.value = savedNight; U.rain.value = savedRain; U.cloud.value = savedCloud; U.wet.value = savedWet;
  rain.visible = rainVisible;
  renderer.shadowMap.needsUpdate = true;   // 预热帧的阴影是按建成态算的，交给游戏循环按真实状态重算一次
  return compiled;
}

// 第一帧出来之后再补周边：先在后台把新物件的着色器编译好，再挂进场景，避免画面卡住
async function initSurroundings({ reportProgress = true, optional = false } = {}) {
  try {
    if (reportProgress) await step(82, '补齐周边城镇…');
    const town = createTown(facadeTextures('modern', 8, 0.15), U);
    await renderer.compileAsync(town, camera, scene);
    scene.add(town);
    if (reportProgress) await step(92, '补齐树木绿化…');
    trees = await createTrees('/assets/sat.jpg', U);
    await renderer.compileAsync(trees, camera, scene);
    scene.add(trees);
    trees.userData.update(Object.assign(TL.envAt(MODEL_TIME), window.envOverride).day, MODEL_TIME);
    renderer.shadowMap.needsUpdate = true;   // 阴影是静态缓存的，新物件进场后要重算一次
    return true;
  } catch (error) {
    // 短章可以先玩，可选远景失败时保留纯工地，不把它当成全局运行错误。
    if (!optional) throw error;
    return false;
  }
}

// ----------------------------------------------------------- post
const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
// 高画质复用主场景深度。成对取样抵消斜面坡度，限制采样距离以免轮廓发黑。
const contact = new ShaderPass({
  uniforms:{lens:{value:0},tDiffuse:{value:null},depthMap:{value:null},planes:{value:new THREE.Vector2()}},
  vertexShader:'varying vec2 uv0; void main(){ uv0=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader:`
    uniform sampler2D tDiffuse,depthMap; uniform float lens;
    uniform vec2 planes;
    varying vec2 uv0;
    float depthAt(vec2 uv){
      return planes.x*planes.y / (planes.y-texture2D(depthMap,uv).r*(planes.y-planes.x));
    }
    void main(){
      vec4 color=texture2D(tDiffuse,uv0);
      float z=depthAt(uv0);
      vec2 size=vec2(textureSize(depthMap,0));
      // Gather only behind the focus plane. Reject foreground samples at silhouettes.
      if(lens>0.){
        float radius=smoothstep(1.16,4.,z/lens)*min(10.,size.y*.012);
        if(radius>.45){
          vec3 sum=color.rgb;
          float weight=1.;
          for(int i=0;i<16;i++){
            float a=float(i)*2.399963;
            vec2 uv=uv0+vec2(cos(a),sin(a))*sqrt((float(i)+.5)/16.)*radius/size;
            float w=smoothstep(1.15,1.8,depthAt(uv)/lens);
            sum+=texture2D(tDiffuse,uv).rgb*w;
            weight+=w;
          }
          color.rgb=sum/weight;
        }
        gl_FragColor=color;
        return;
      }
      float r=clamp(size.y*0.65/z,2.,15.);
      float ao=0.;
      for(int j=0;j<4;j++){
        float a=float(j)*2.4;
        vec2 d=vec2(cos(a),sin(a))*r*(.46+.18*float(j))/size;
        vec2 h=z-vec2(depthAt(uv0+d),depthAt(uv0-d));
        float unit=z*r/size.y;
        ao+=smoothstep(.12,1.5,(h.x+h.y)/unit)*(1.-smoothstep(2.,7.,length(h)/unit));
      }
      gl_FragColor=vec4(color.rgb*(1.-ao*.067*(1.-smoothstep(450.,850.,z))),color.a);
    }`,
});
contact.enabled=false;
const drawContact=contact.render.bind(contact);
contact.render=(renderer,write,read,...args)=>{
  contact.uniforms.depthMap.value=read.depthTexture;
  contact.uniforms.planes.value.set(camera.near,camera.far);
  drawContact(renderer,write,read,...args);
};
composer.addPass(contact);
function focusShot(distance){
  const wasEnabled=contact.enabled,low=composer.renderTarget1.samples===0;
  if(!wasEnabled && !low) setContactShadows(true,false);
  contact.uniforms.lens.value=distance;
  const restore=()=>{
    contact.uniforms.lens.value=0;
    if(!wasEnabled && !low) setContactShadows(false,false);
  };
  restore.set=distance=>{contact.uniforms.lens.value=distance;};
  return restore;
}
function setContactShadows(enabled, low=false){
  const samples=low?0:4;
  if(contact.enabled===enabled && composer.renderTarget1.samples===samples) return;
  for(const target of [composer.renderTarget1,composer.renderTarget2]){
    target.dispose();
    target.samples=samples;
    target.depthTexture=enabled ? new THREE.DepthTexture(target.width,target.height) : null;
  }
  contact.enabled=enabled;
}
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.35, 0.55, 0.9);
composer.addPass(bloom);
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, tPano: { value: null }, uSunUV: { value: new THREE.Vector2(0.5, 0.5) }, uSunVis: { value: 0 },
    uStory: {value:0}, uRay: { value: 0.3 }, uTime: { value: 0 }, uBar: { value: BAR / H }, uFade: { value: 0 }, uPano: { value: 0 }, uYaw: { value: 0 },
    uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uTint: { value: new THREE.Vector3(1, 1, 1) },
    uSat: { value: 1 }, uEndDim: { value: 0 }, uFlash: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse, tPano; uniform vec2 uSunUV; uniform float uStory,uSunVis,uRay,uTime,uBar,uFade,uPano,uYaw,uSat,uEndDim,uFlash;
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
      // Lift cool blacks and roll bright paving into a warmer shoulder.
      if(uStory>0.){
        float shade=1.-smoothstep(.02,.48,L);
        vec3 ink=c+vec3(.013,.031,.039)*shade;
        ink += vec3(.036,.012,-.025)*smoothstep(.19,.8,L);
        ink -= .055*smoothstep(vec3(.78),vec3(1.06),ink);
        c=mix(c,ink,uStory);
      }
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

// 拆分 renderAt 为三个可复用函数（02-TECH §5.4）
// applyEnvironment：天空、太阳和月亮、雾、曝光、U 系列 uniform
function applyEnvironment(env) {
  const { day, tod, cloud, rain: rainK, wet, fog } = env;
  U.day.value = day; U.time.value = (env.t ?? 0) + day * 2.2; U.cloud.value = cloud; U.rain.value = rainK; U.wet.value = wet;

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
  const siteDay = env.siteDay ?? day;
  const constructing = siteDay > 15 && siteDay < 640;
  siteLights.forEach((l) => { l.intensity = constructing ? night * 2.6e3 / 1000 * 30 : 0; });

  const fogCol = U.skyHorizon.value.clone().lerp(U.skyZenith.value, 0.25).lerp(new THREE.Color(0xaab3b8).multiplyScalar(lerp(1, 0.2, night)), ss(fog, 0.0009, 0.0019) * 0.7);
  scene.fog.color.copy(fogCol);
  scene.fog.density = fog + rainK * 0.001;
  renderer.toneMappingExposure = lerp(1.0, 1.55, night) * lerp(1, 1.12, ov);
  return { sd, el, night, ov, rainK };
}

// updateScene：constr.update 和 trees.update
function updateScene(dayOrFn, t, env) {
  constr.update(dayOrFn, t, { ...env, camera });
  if (trees) trees.userData.update(env.siteDay ?? (typeof dayOrFn === 'number' ? dayOrFn : 666), t);
}

// renderFrame：后期参数，包括 bar、pano、fade、endDim、sunVis 等
function renderFrame(env, opts = {}) {
  if (opts.draw !== false) resize();
  const { sd, el, night, ov, rainK } = env._derived;
  const t = env.t ?? 0;
  const g = gradePass.uniforms;
  tmpV.copy(camera.position).addScaledVector(sd, 5000).project(camera);
  const facing = tmpV.z < 1 && Math.abs(tmpV.x) < 1.6 && Math.abs(tmpV.y) < 1.6;
  g.uSunUV.value.set(tmpV.x * 0.5 + 0.5, tmpV.y * 0.5 + 0.5);
  g.uSunVis.value = opts.usePostProcessing && facing ? (1 - ov) * ss(el, -2, 3) * (1 - ss(el, 30, 50)) : 0;
  const season = (env.season ?? 0)*(1-night);
  const amber=(1-ss(el,5,24))*ss(el,-3,5)*(1-ov);
  const cold=Math.min(1,env.wet||0)*(1-night);
  g.uTint.value.set(1-.016*season+.056*amber-.028*cold,1+.012*season,1+.032*season-.061*amber+.037*cold);
  g.uStory.value=opts.story ?? 0;
  g.uTime.value = t;
  g.uBar.value = opts.bar ?? (window.camOverride ? 0 : BAR / window.innerHeight);
  g.uFade.value = opts.fade ?? (1 - ss(t, 0, 1.4));
  g.uPano.value = opts.pano ?? ss(t, TL.PANO.t0, TL.PANO.t1);
  g.uYaw.value = TL.PANO.yawDeg / 360;
  g.uInvProj.value.copy(camera.projectionMatrixInverse);
  g.uCamWorld.value.copy(camera.matrixWorld);
  g.uSat.value = lerp(1.04, 0.82, ov) * lerp(1, 0.9, night);
  g.uEndDim.value = opts.endDim ?? ss(t, 122.6, 124);
  g.uFlash.value = opts.flash ?? 0;
  bloom.strength = lerp(0.22, 0.5, night);
  bloom.threshold = lerp(0.92, 0.75, night);

  if (opts.updateShadow) renderer.shadowMap.needsUpdate = true;
  if (opts.draw === false) return true;
  if (opts.usePostProcessing) composer.render();
  else renderer.render(scene, camera);
  return true;
}

function renderAt(t, updateCamera = true, updateEnvironment = true, usePostProcessing = updateEnvironment, draw = true) {
  if (!ready) return false;
  const env = Object.assign(TL.envAt(t), window.envOverride || {});
  env.t = t;
  const derived = applyEnvironment(env);
  env._derived = derived;

  // 镜头先于场景更新：施工场景按镜头距离切换机械细节
  if (updateCamera) {
    const cam = window.camOverride ? { ...window.camOverride, pos: v3(window.camOverride.pos), tgt: v3(window.camOverride.tgt) } : sampleShot(t);
    camera.up.set(...(window.camOverride && window.camOverride.up ? window.camOverride.up : [0, 1, 0]));
    camera.position.copy(cam.pos);
    camera.lookAt(cam.tgt);
    camera.fov = cam.fov; camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();

  if (updateEnvironment) {
    updateScene(env.day, t, { night: derived.night, siteDay: env.siteDay ?? env.day });
  }
  rain.material.uniforms.uCam.value.copy(camera.position);
  rain.visible = derived.rainK > 0.01;

  renderFrame(env, { usePostProcessing, updateShadow: updateEnvironment, draw });
  if (updateEnvironment) updateHUD(t, env);
  return true;
}

window.renderAt = renderAt;
window.TL = TL;
window.sceneReady = () => viewerReady || (ready && !!trees);

let viewWidth = W, viewHeight = H;
function resize(w = window.innerWidth, h = window.innerHeight) {
  if (w <= 0 || h <= 0 || (w === viewWidth && h === viewHeight)) return false;
  viewWidth = w;
  viewHeight = h;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  renderer.shadowMap.needsUpdate = true;
  return true;
}

// 静态建成校园查看器：仅在加载完成或手动操作时重新渲染。
const MODEL_TIME = 15;

// 把原来的"模块加载即启动查看器"包成函数，由 boot.js 按模式调用。
// 渲染核心对象通过 core 导出，供游戏模式复用。
const core = {
  renderer, scene, camera, composer, focusShot, setContactShadows, U, sun, hemi, siteLights, gradePass, bloom,
  get constr() { return constr; }, get trees() { return trees; }, get rain() { return rain; },
  renderAt, setupControls, init, initSurroundings, resize, sampleShot,
  applyEnvironment, updateScene, renderFrame, warmConstructionShaders,
  setTrees: (t) => { trees = t; },
  ready: () => ready, viewerReady: () => viewerReady,
};

async function startViewer() {
  const env = { day: 666, tod: 10, ...WEATHER.sunny.env };
  window.envOverride = env;
  window.camOverride = { pos: [300, 215, 480], tgt: [0, 24, 80], fov: 50 };
  $('ui').style.display = 'none';
  window.__viewer = { renderer, scene, camera };

  await init();
  // 先把场景更新到建成状态但不画，再让显卡并行编译着色器。
  await step(46, '更新到建成状态…');
  renderAt(MODEL_TIME, true, true, false, false);
  // 先出第一帧：只编译当前画面用得上的着色器，剩下的放到后台分批编译
  await step(56, '渲染主校园…');
  renderAt(MODEL_TIME, false, false, true);
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;
  const cameraRig = setupControls(camera, canvas);
  // 漫游松手即停，避免低帧率下按帧衰减的惯性持续数秒。
  cameraRig.controls.enableDamping = false;
  const dragEvents = new AbortController();
  const dragOptions = { signal: dragEvents.signal, capture: true };
  let mouseId = null;
  function stopDrag() {
    if (mouseId === null) return;
    const pointerId = mouseId;
    mouseId = null;
    canvas.dispatchEvent(new PointerEvent('pointercancel', { pointerId, pointerType: 'mouse' }));
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') mouseId = e.pointerId;
  }, dragOptions);
  for (const type of ['pointerup','pointercancel']) {
    canvas.addEventListener(type, e => { if (mouseId === e.pointerId) mouseId = null; }, dragOptions);
  }
  canvas.addEventListener('lostpointercapture', e => { if (mouseId === e.pointerId) stopDrag(); }, dragOptions);
  canvas.addEventListener('pointermove', e => {
    if (mouseId === e.pointerId && !e.buttons) stopDrag();
  }, dragOptions);
  window.addEventListener('blur', stopDrag, dragOptions);
  document.addEventListener('visibilitychange', stopDrag, dragOptions);
  const clock = new THREE.Clock();

  let needsRender = true;
  let weatherTransition = null;
  let running = true;
  let raf = 0;
  const previousPosition = camera.position.clone();
  const previousQuaternion = camera.quaternion.clone();
  function animate(now = performance.now()) {
    if (!running) return;
    cameraRig.update(Math.min(clock.getDelta(), 0.1));
    const transitioning = !!weatherTransition;
    if (weatherTransition) {
      const { from, to, start } = weatherTransition;
      const progress = THREE.MathUtils.clamp((now - start) / 1500, 0, 1);
      for (const key of ['cloud', 'rain', 'wet', 'fog']) env[key] = lerp(from[key], to[key], progress);
      if (progress === 1) weatherTransition = null;
    }
    const resized = resize();
    const moved = previousPosition.distanceToSquared(camera.position) > 1e-8 || previousQuaternion.angleTo(camera.quaternion) > 1e-6;
    if (resized || needsRender || moved || transitioning || env.rain > 0.01) {
      const frame = { ...env, t: now / 1000 };
      frame._derived = applyEnvironment(frame);
      camera.updateMatrixWorld();
      rain.material.uniforms.uCam.value.copy(camera.position);
      rain.visible = frame._derived.rainK > 0.01;
      renderFrame(frame, { usePostProcessing: true, updateShadow: resized || needsRender, bar: 0, pano: 0, fade: 0, endDim: 0 });
      previousPosition.copy(camera.position);
      previousQuaternion.copy(camera.quaternion);
      needsRender = false;
    }
    raf = requestAnimationFrame(animate);
  }
  animate();
  // 主校园已经可以看了，加载层退成角落里的小提示，周边在后台继续补齐
  loading.classList.add('lite');
  await compileRest();
  await initSurroundings();
  needsRender = true;
  viewerReady = true;
  await step(100, '完成');
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 800);
  return {
    reset: cameraRig.reset,
    toggleTop: cameraRig.toggleTop,
    visit(eye, target) {
      if (!running) return;
      stopDrag();
      cameraRig.reset();
      cameraRig.controls.minDistance = Math.hypot(...eye.map((n,i)=>n-target[i])) < 40 ? 7 : 40;
      camera.position.fromArray(eye);
      cameraRig.controls.target.fromArray(target);
      cameraRig.controls.update();
      needsRender = true;
    },
    setWeather(key) {
      if (!running || !Object.hasOwn(WEATHER, key)) return;
      weatherTransition = { from: { ...env }, to: WEATHER[key].env, start: performance.now() };
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      dragEvents.abort();
      cameraRig.dispose();
      window.envOverride = null;
      window.camOverride = null;
    },
  };
}

export { core, startViewer, renderAt, init };
window.__main = { core, get construction() { return constr; } };   // 调试与截图脚本用，不影响游戏逻辑




