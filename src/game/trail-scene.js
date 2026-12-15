import { TRAIL_CLUES } from './data/trail.js';
import { TRAIL_SPOTS, TRAIL_RELATION, TRAIL_SCENE_TEXT as T } from './data/trail-scene.js';
import { addMemory } from './memory.js';

function hasClue(state, id) {
  if (!state.flags?.well) return false;
  const index = TRAIL_CLUES.findIndex((clue) => clue.id === id);
  const stage = TRAIL_CLUES.findIndex((clue) => clue.stage === state.flags.trail);
  return index >= 0 && (stage >= index || state.trail?.found?.includes(id));
}

export function trailSceneStatus(state) {
  const site = state.trail?.scene;
  const spots = TRAIL_SPOTS.map((spot) => ({
    ...spot,
    ...(spot.moved && state.flags.well === 'moved' ? { ...spot.moved, title: spot.movedTitle } : {}),
    ...(spot.buriedTitle && state.flags.well === 'buried' ? { title: spot.buriedTitle, hint: spot.buriedHint } : {}),
    available: !!hasClue(state, spot.clue), observed: Number.isFinite(site?.observed?.[spot.id]),
  }));
  return { spots, well: state.flags.well, plaque: !!state.flags._wellFollowup && state.flags.well !== 'buried', complete: !!site?.completeDay, canResolve: hasClue(state, 'X5') && spots.every((spot) => spot.observed) };
}

export function observeTrailSpot(state, id) {
  const spot = trailSceneStatus(state).spots.find((item) => item.id === id);
  if (state.phase !== 'play' || !spot?.available || spot.observed) return false;
  const scene = (state.trail ||= {}).scene ||= { observed: {} };
  scene.observed[id] = state.day;
  return true;
}

export function resolveTrailScene(state, choice) {
  const { complete, canResolve } = trailSceneStatus(state);
  if (state.phase !== 'play' || complete || !canResolve) return 'unavailable';
  if (choice !== TRAIL_RELATION.correct) return 'retry';
  state.trail.scene.completeDay = state.day;
  state.facts.push({ day: state.day, text: T.fact, w: 4 });
  addMemory(state, 'huang', { text: T.memory, w: 4, s: 1 });
  return 'complete';
}
