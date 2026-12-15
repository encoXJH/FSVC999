import {startExcavator, stepExcavator, excavatorAim} from './excavator.js';
import {EXC_DIG_ANGLE} from './data/config.js';

// The brief stops at the first successful dump. Use the same limits, soil and
// cylinder travel as the two-truck chapter, but assist one axis at a time.
export function firstScoop() {
  const session = startExcavator();
  Object.assign(session, {angle: EXC_DIG_ANGLE, bucket: 1, boom: .44});
  return {session, stage: 0, progress: 0};
}

export function advanceScoop(run, seconds) {
  const s = run.session, stage = run.stage;
  if (stage >= 3 || seconds <= 0) return {};
  let events = {};
  for (let left = seconds; left > 1e-8 && stage === run.stage;) {
    const dt = Math.min(left, 1/90);
    left -= dt;
    let input;
    if (stage === 0) input = excavatorAim(s).ready ? {bucketClose:true} : {boomDown:true};
    else if (stage === 1) input = s.boom > .32 ? {boomUp:true} : {slewLeft:true};
    else input = {bucketOpen:true};
    events = stepExcavator(s,input,dt*.75);
    if (stage === 0) {
      run.progress = .53 * Math.min(1,(s.boom-.44)/.41) + .47*(1-s.bucket)/.75;
      if (events.dug) run.stage++;
    } else if (stage === 1) {
      const turn = Math.abs(excavatorAim(s).turn);
      run.progress = .18 * Math.min(1,(.86-s.boom)/.54) + .82 * (1-turn/Math.PI);
      if (turn < .001 && excavatorAim(s).ready) run.stage++;
    } else {
      run.progress = (s.bucket-.24)/.51;
      if (events.dumped) run.stage++;
    }
  }
  if (stage !== run.stage) run.progress = 0;
  run.progress = Math.max(0, Math.min(1,run.progress));
  return events;
}
