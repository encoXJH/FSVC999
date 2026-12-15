// Solve two equal leg segments in the sagittal plane.
// Stance sweeps backwards at a constant speed. Only the returning foot lifts.
export function stride(phase,side,hip,forward=1,walking=true){
  const cycle = ((phase/(Math.PI*2)+(side<0?.5:0))%1+1)%1;
  const swing = Math.max(0,cycle*2-1);
  const z = walking ? forward*.28*(cycle<.5 ? 1-4*cycle : -Math.cos(Math.PI*swing)) : 0;
  const ankle = .115 + (walking ? .135*Math.sin(Math.PI*swing)**2 : 0);
  const reach = Math.hypot(hip-ankle,z);
  const theta = Math.atan2(-z,hip-ankle);
  const bend = Math.acos(Math.min(1,reach/.84))*forward;
  const thigh=theta-bend, shin=theta+bend;
  const kneeY=hip-.42*Math.cos(thigh), kneeZ=-.42*Math.sin(thigh);
  return {thigh,shin,kneeY,kneeZ,ankle,z,arm:z*1.25};
}
