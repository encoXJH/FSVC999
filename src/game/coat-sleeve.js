import {Bone,Skeleton,SkinnedMesh,MeshStandardMaterial,BufferGeometry,Float32BufferAttribute,
  Uint16BufferAttribute,Color,Vector3,Quaternion,DoubleSide} from 'three';

// Radius along the pattern, in metres. The extra elbow bone preserves volume at deep bends.
const profile=[[-.065,.008],[-.055,.047],[-.025,.081],[.02,.098],[.075,.093],
  [.113,.083],[.114,.085],[.143,.085],[.144,.083],[.185,.078],[.211,.082],
  [.225,.074],[.243,.081],[.267,.075],[.288,.08],[.31,.081],[.332,.08],
  [.36,.076],[.381,.079],[.422,.075],[.47,.067],[.5,.074],[.518,.065],
  [.533,.072],[.55,.065],[.551,.067],[.596,.062],[.598,.047],[.6,.001]];
export function coatSleeve(parent,side){
  const p=[],colors=[],indices=[],weights=[],faces=[],n=20;
  profile.forEach(([d,r],i)=>{
    const color=new Color(d>.55?0x213547:d>=.114 && d<=.143?0xe1dfb9:0x364e64);
    const w=Math.max(0,1-Math.abs(d-.31)/.085);
    for(let j=0;j<n;j++){
      const a=j*2*Math.PI/n;
      const radius=r*(1+.026*Math.sin(a*5+d*17));
      p.push(radius*Math.cos(a)-side*.053*Math.max(0,(.13-d)/.195),-d,radius*Math.sin(a));
      colors.push(color.r,color.g,color.b);
      indices.push(d<.31?0:2,1,0,0);
      weights.push(1-w,w,0,0);
      if(i){
        const u=(i-1)*n+j,v=(i-1)*n+(j+1)%n;
        faces.push(u,v,u+n,v,v+n,u+n);
      }
    }
  });
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(p,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.setAttribute('skinIndex',new Uint16BufferAttribute(indices,4));
  geo.setAttribute('skinWeight',new Float32BufferAttribute(weights,4));
  geo.setIndex(faces);geo.computeVertexNormals();
  const mesh=new SkinnedMesh(geo,new MeshStandardMaterial({vertexColors:true,roughness:.92,side:DoubleSide}));
  const arm=new Bone(),fold=new Bone(),fore=new Bone();
  mesh.add(arm); arm.add(fold,fore);
  fore.position.y=fold.position.y=-.31;
  mesh.bind(new Skeleton([arm,fold,fore]));
  mesh.frustumCulled=false;
  parent.add(mesh);
  const down=new Vector3(0,-1,0),delta=new Vector3(),q=new Quaternion();
  return (a,b,c)=>{
    arm.position.copy(a);
    arm.quaternion.setFromUnitVectors(down,delta.subVectors(b,a).normalize());
    q.copy(arm.quaternion).invert();
    delta.subVectors(c,b).applyQuaternion(q);
    fore.quaternion.setFromUnitVectors(down,delta.normalize());
    fold.quaternion.identity().slerp(fore.quaternion,.5);
  };
}
