import {BufferGeometry, Float32BufferAttribute, Color} from 'three';

// A single stitched surface. Place section edges on the reflective tape
// so both horizontal bands and the shoulder strips follow the folds.
export function vestGeometry(lead) {
  const rings=[
    [.897,.202,.134],[.912,.218,.15],[.933,.214,.148],[.951,.219,.148],
    [.987,.203,.14],[1.001,.205,.144],[1.034,.208,.145],[1.048,.206,.144],
    [1.073,.209,.147],[1.088,.208,.146],[1.11,.207,.144],[1.16,.22,.15],
    [1.224,.229,.154],[1.27,.23,.148],[1.30,.229,.142],[1.34,.209,.126],
    [1.37,.172,.102],[1.389,.111,.085],[1.393,.06,.06]
  ];
  const quarter=[0,.035,.1,.22,.34,.403,.428,.59,.615,.75,.93,1.13,1.36,Math.PI/2];
  const angles=[];
  for(let i=0;i<4;i++)for(const a of quarter.slice(0,-1))
    angles.push(i*Math.PI/2+(i%2?Math.PI/2-quarter[quarter.length-1-quarter.indexOf(a)]:a));
  const p=[],idx=[],rgb=[];
  const dye=new Color(lead?0xe9b627:0xe96420),web=new Color(0x233443),tape=new Color(0xe3ead8);
  const n=angles.length;
  for(let k=0;k<rings.length;k++){
    const [y,w,d]=rings[k];
    for(let i=0;i<n;i++){
      const a=angles[i],x=Math.sin(a),z=Math.cos(a);
      const fold=1+.015*Math.sin(11*a+7*y)+.009*Math.cos(23*a-16*y);
      p.push(x*w*fold,y,d*z*fold);
      if(!k)continue;
      const j=(k-1)*n+i,q=(k-1)*n+(i+1)%n;
      idx.push(j,q,j+n,q,q+n,j+n);
      const angle=(a+(angles[i+1]??Math.PI*2))*.5;
      const dx=Math.abs(Math.sin(angle)),front=Math.cos(angle)>0;
      const stripe=dx>.392&&dx<.577;
      const shade=(front&&dx<.035)||k<=1||k>=18|| (front&&k>13&&dx<(k-13)*.085);
      const reflective=k===6||k===8||(stripe&&k>9);
      const edge=(k>9&&dx>.39&&dx<.6&&!stripe)||k===5||k===9;
      const color=(shade?web:reflective?tape:dye).clone().multiplyScalar(
        (edge ? .68:1)*(k===3||k===10 ? .84:1)*(.76+.24*Math.max(0,Math.cos(angle))));
      for(let v=0;v<6;v++)rgb.push(color.r,color.g,color.b);
    }
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(p,3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const cloth=g.toNonIndexed();
  cloth.setAttribute('color',new Float32BufferAttribute(rgb,3));
  return cloth;
}
