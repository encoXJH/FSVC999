import { PACKAGES } from './data/packages.js';
import { WEATHER } from './data/climate.js';
import { RESULT_VIEW as VIEW } from './data/project-results.js';
import { siteDay, targetVday } from './visual-bridge.js';

const byBuilding = new Map(Object.values(PACKAGES).flatMap((pkg) => pkg.buildings.map((id) => [id, pkg])));

export function captureCampusComparison(core, state) {
  if (!state.milestones.M4.done) return null;
  const { camera, renderer } = core;
  const [x, y, z] = VIEW.target;
  const zoom = Math.min(VIEW.maxZoomOut, Math.max(1, 1 / camera.aspect));
  const pos = VIEW.position.map((v, i) => VIEW.target[i] + (v - VIEW.target[i]) * zoom);
  camera.position.set(...pos);
  camera.up.set(0, 1, 0);
  camera.lookAt(x, y, z);
  camera.fov = VIEW.fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  core.rain.visible = false;
  function capture(day, dayOf) {
    const env = { day, siteDay: day, tod: 10, ...WEATHER.sunny.env, t: VIEW.lensTime };
    env._derived = core.applyEnvironment(env);
    core.updateScene(dayOf, VIEW.lensTime, { siteDay: day, night: env._derived.night });
    core.renderFrame(env, { usePostProcessing: true, updateShadow: true, draw: true, bar: 0, fade: 0, pano: 0, endDim: 0, flash: 0 });
    try { return renderer.domElement.toDataURL('image/jpeg', 0.86); } catch { return null; }
  }
  const before = capture(0, (building) => building.sched.ex0 - 1);
  const after = capture(siteDay(state), (building) => {
    const def = byBuilding.get(building.id);
    const pkg = def && state.packages[def.id];
    return !def || pkg?.doneDay ? 666 : targetVday(building, pkg, def);
  });
  return before?.startsWith('data:image/') && after?.startsWith('data:image/') && before !== after ? { before, after } : null;
}
