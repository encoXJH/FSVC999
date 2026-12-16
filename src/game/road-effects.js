import {BufferGeometry,BufferAttribute,Points,ShaderMaterial} from 'three';

// Two trails per axle. Reconstruct the tyre path behind the truck, including bends.
export function roadEffects(root,trucks){
  const geometry=new BufferGeometry(),capacity=trucks.length*20;
  const position=new BufferAttribute(new Float32Array(capacity*3),3);
  const age=new BufferAttribute(new Float32Array(capacity),1);
  geometry.setAttribute('position',position);
  geometry.setAttribute('age',age);
  const material=new ShaderMaterial({
    depthWrite:false,transparent:true,uniforms:{wet:{value:0},light:{value:1}},
    vertexShader:`
      attribute float age;
      uniform float wet;
      varying float fade;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        fade=(1.-age)*(1.-smoothstep(65.,140.,-p.z));
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(mix(180.+age*610.,26.,wet)/max(1.,-p.z),1.,96.);
      }`,
    fragmentShader:`
      uniform float wet,light;
      varying float fade;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(mix(vec3(.58,.39,.22),vec3(.65,.78,.82),wet)*light,
          fade*mix(.19,.65,wet)*(1.-smoothstep(.08,1.,r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const cloud=new Points(geometry,material);
  cloud.frustumCulled=false;
  cloud.visible=false;
  root.add(cloud);
  return (t,env)=>{
    cloud.visible=false;
    if(env.low || !env.camera || env.machinery?.stopped || env.machinery?.preparing) return;
    const wet=Math.min(1,Math.max(env.wet||0,env.rain||0)*1.6);
    material.uniforms.wet.value=wet;
    material.uniforms.light.value=1-.8*env.night;
    let n=0;
    for(const tr of trucks){
      if(!tr.visible || tr.position.distanceToSquared(env.camera.position)>144**2)continue;
      const {off,path,speed}=tr.userData;
      const sin=Math.sin(tr.rotation.y),cos=Math.cos(tr.rotation.y);
      for(let k=0;k<10;k++){
        const a=(t*(.74+wet*2.4)+k*.1+off)%1;
        const p=path.getPointAt((off+t*speed-a*speed*(1-.86*wet)+1)%1);
        for(const side of [-1,1]){
          const width=side*(1.12+a*(.42+wet*.92));
          position.setXYZ(n,p.x-3*cos+width*sin,.16+(1-wet)*a*.91+wet*1.9*a*(1-a),p.z+3*sin+width*cos);
          age.setX(n++,a);
        }
      }
    }
    if(!n)return;
    geometry.setDrawRange(0,n);
    position.needsUpdate=age.needsUpdate=true;
    cloud.visible=true;
  };
}
