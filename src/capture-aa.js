import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

// Halton (2, 3), centered on the pixel.
const jitter = [[0,-1/6],[-1/4,1/6],[1/4,-7/18],[-3/8,-1/18],
  [1/8,5/18],[-1/8,-5/18],[3/8,1/18],[-7/16,7/18]];

const temporalShader = {
  uniforms: {
    tDiffuse: { value: null }, depthMap: { value: null }, history: { value: null },
    resolution: { value: new THREE.Vector2() }, previousFromCurrent: { value: new THREE.Matrix4() },
    valid: { value: false }
  },
  vertexShader: FXAAShader.vertexShader,
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tDiffuse, depthMap, history;
    uniform vec2 resolution;
    uniform mat4 previousFromCurrent;
    uniform bool valid;
    void main() {
      vec4 now = texture2D(tDiffuse, vUv);
      gl_FragColor = now;
      float depth = texture2D(depthMap, vUv).r;
      if (!valid || now.a == 0.0 || depth >= 1.0) return;
      vec4 last = previousFromCurrent * vec4(vec3(vUv, depth)*2.0-1.0, 1.0);
      if (last.w <= 0.0) return;
      vec2 uv = last.xy / last.w * 0.5 + 0.5;
      if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return;
      float speed = length((uv - vUv) / resolution);
      float weight = 0.84 * (1.0 - smoothstep(5.0, 24.0, speed));
      // Bound reprojected color and coverage at newly exposed edges.
      vec4 lo = now, hi = now;
      for (int y=-1; y<=1; ++y) for (int x=-1; x<=1; ++x) {
        vec4 c = texture2D(tDiffuse, vUv + vec2(x,y)*resolution);
        lo = min(lo,c);
        hi = max(hi,c);
      }
      vec4 old = clamp(texture2D(history,uv), lo, hi);
      gl_FragColor = mix(now, old, weight);
    }`
};

export function createCaptureAA(renderer, mode) {
  const temporal = mode === 'taa';
  const { x: w, y: h } = renderer.getDrawingBufferSize(new THREE.Vector2());
  const frame = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType, samples: Math.min(4, renderer.capabilities.maxSamples),
    depthTexture: temporal ? new THREE.DepthTexture(w, h) : null
  });
  const buffer = () => new THREE.WebGLRenderTarget(w, h, {
    depthBuffer: false, type: temporal ? THREE.HalfFloatType : THREE.UnsignedByteType
  });
  let write = buffer(), read = temporal ? buffer() : null;
  const filter = new ShaderPass(temporal ? temporalShader : FXAAShader);
  const output = new OutputPass();
  filter.renderToScreen = !temporal;
  output.renderToScreen = temporal;
  const u = filter.uniforms;
  u.resolution.value.set(1/w, 1/h);
  const previous = new THREE.Matrix4(), current = new THREE.Matrix4();
  let index = 0;

  function render(scene, camera, reset) {
    renderer.setRenderTarget(frame);
    if (!temporal) {
      renderer.render(scene, camera);
      output.render(renderer, write, frame);
      filter.render(renderer, null, write);
      return;
    }
    if (reset) index = 0;
    const projection = camera.projectionMatrix;
    current.multiplyMatrices(projection, camera.matrixWorldInverse);
    // Preserve the diorama's off-center framing and reproject pixel centers.
    const e = projection.elements, axis = camera.isOrthographicCamera ? 12 : 8;
    const x = e[axis], y = e[axis+1];
    const [jx, jy] = jitter[index % jitter.length];
    try {
      if (index) {
        e[axis] += 2*jx/w;
        e[axis+1] += 2*jy/h;
        camera.projectionMatrixInverse.copy(projection).invert();
      }
      renderer.render(scene, camera);
    } finally {
      e[axis] = x;
      e[axis+1] = y;
      camera.projectionMatrixInverse.copy(projection).invert();
    }
    u.previousFromCurrent.value.copy(current).invert().premultiply(previous);
    u.valid.value = index > 0;
    u.depthMap.value = frame.depthTexture;
    u.history.value = read.texture;
    filter.render(renderer, write, frame);
    output.render(renderer, null, write);
    previous.copy(current);
    [read, write] = [write, read];
    index++;
  }

  return {
    render,
    dispose() {
      for (const resource of [frame, read, write, filter, output]) resource?.dispose();
    }
  };
}
