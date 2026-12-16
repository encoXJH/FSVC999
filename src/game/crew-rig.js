import { Bone, Vector3 } from 'three';

// Rigid skinning: evaluate one worker in local space, then write the joints into
// shared instance batches. No per-person scene subtree or bone texture.
export function createCrewRig() {
  function joint(parent,name,x,y,z=0){
    const b=new Bone();
    b.name=name;
    b.position.set(x,y,z);
    parent?.add(b);
    return b;
  }
  const pelvis=joint(null,'pelvis',0,0);
  const chest=joint(pelvis,'chest',0,.25);
  const neck=joint(chest,'neck',0,.258);
  const sides=[-1,1].map(side=>{
    const upper=joint(chest,'shoulder',side*.247,.184);
    const elbow=joint(upper,'elbow',0,-.31);
    const hand=joint(elbow,'hand',0,-.31);
    const thigh=joint(pelvis,'hip',side*.106,0);
    const knee=joint(thigh,'knee',0,-.42);
    const ankle=joint(knee,'ankle',0,-.42);
    return {upper,elbow,hand,thigh,knee,ankle,shoulder:new Vector3(),wrist:new Vector3(),bend:new Vector3(),patella:new Vector3()};
  });
  const head=new Vector3();
  return {
    pelvis,head,
    torso(role,phase,bob){
      pelvis.position.y=.906+bob;
      chest.rotation.x=role===1?.084+.032*Math.sin(phase):role===2?.044:.018*Math.sin(phase);
      neck.rotation.y=.18*Math.sin(phase*.56);
      pelvis.updateMatrix();pelvis.matrixWorld.copy(pelvis.matrix);
      chest.updateWorldMatrix(false,false);
      neck.updateWorldMatrix(false,false);
      head.setFromMatrixPosition(neck.matrixWorld);
    },
    solve(side,leg,hip,arm,fore){
      const s=sides[side>0?1:0];
      // At a long stride the requested pelvis height can exceed leg reach.
      // Settle the hip instead of stretching the shin or lifting the planted foot.
      s.hipY=Math.min(hip,leg.ankle+Math.sqrt(Math.max(0,.84**2-leg.z**2)));
      s.thigh.position.y=s.hipY-pelvis.position.y;
      s.thigh.rotation.x=s.hipY<hip?Math.atan2(-leg.z,s.hipY-leg.ankle):leg.thigh;
      s.knee.rotation.x=leg.shin-leg.thigh;
      s.ankle.rotation.x=-leg.shin;
      s.upper.rotation.x=arm-chest.rotation.x;
      s.elbow.rotation.x=fore-arm;
      s.hand.rotation.x=-.12;
      s.upper.updateWorldMatrix(false,true);
      s.thigh.updateWorldMatrix(false,true);
      s.shoulder.setFromMatrixPosition(s.upper.matrixWorld);
      s.bend.setFromMatrixPosition(s.elbow.matrixWorld);
      s.wrist.setFromMatrixPosition(s.hand.matrixWorld);
      s.patella.setFromMatrixPosition(s.knee.matrixWorld);
      return s;
    }
  };
}
