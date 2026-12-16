const ease = x => {
  x = Math.min(1, Math.max(0, x));
  return x*x*(3-2*x);
};
const hold = (t,start,end,rise,fall) => ease((t-start)/rise)*ease((end-t)/fall);
const pulse = (t,at,width) => ease(1-Math.abs(t-at)/width);

// Keep each performance tied to its work front, even when the camera culls neighbours.
export function crewMotion(role, time, seed, stridePhase, turnLead=0) {
  const clock = time + seed*17 + role*2.23;
  const t = ((clock%8)+8)%8;
  const signal = role===0, reading = role===1;
  const check = reading ? hold(t,.42,5.42,.68,.55) : 0;
  const lift = signal ? hold(t,1.05,5.8,.84,.92) : 0;
  const cue = signal ? hold(t,1.86,4.82,.38,.42) : 0;
  const beat = (t-2)*5.1;
  const nod = pulse(t,6.08,.23)+.48*pulse(t,6.49,.17);
  const glance = hold(t,.12,4.96,.16,.14)-hold(t,5.65,7.6,.17,.16);
  const follow = hold(t,.26,5.22,.58,.49)-hold(t,5.8,7.95,.52,.45);
  const scan = Math.sin(clock*3.7);
  const yaw = turnLead + .29*follow*(1-check)+.045*scan*check;
  const pitch = reading ? .015+.54*check+.14*nod : signal ?
    -.04-.23*lift+.086*nod+.026*Math.sin(clock*1.7) :
    .045+.026*Math.sin(stridePhase*2)+.1*follow;
  const blink = 1-.96*Math.max(hold(t,.21,.43,.065,.135),
    hold(t,3.64,3.84,.065,.12),hold(t,5.56,5.76,.07,.12));
  return {
    yaw,pitch,blink,
    gazeX:.005*(glance-.65*follow)*(1-check)+.004*check*scan,
    gazeY:blink*(.002*lift-.0025*check),
    brow:.004*lift-.003*check-.002*(1-blink),
    call:cue*(.75*pulse(t,2.32,.19)+pulse(t,2.71,.23)+.85*pulse(t,4.12,.27)),
    upper:-.08-1.81*lift+.21*cue*Math.sin(beat),
    lower:-.34-2.52*hold(t,.94,5.99,.97,1.02)+.34*cue*Math.sin(beat-.52),
    wrist:lift*.1+cue*.21*Math.sin(beat-1.05),
    board:.055*check+.012*Math.sin(clock*1.8)
  };
}

export function walkingHeading(phase) {
  return Math.PI*(ease(.5+1.6*Math.cos(phase))-.5);
}
