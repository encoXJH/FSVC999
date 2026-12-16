import * as THREE from 'three';
import { ux, uz } from '../layout.js';
import { TRAIL_SPOTS } from './data/trail-scene.js';

function piece(group, material, dimensions, position) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...dimensions), material);
  mesh.position.set(...position);
  group.add(mesh);
  return mesh;
}

// 游戏专用摆件，不写入校园布局、影片时间轴或查看器。
export function createTrailSceneView(scene, camera, canvas) {
  const group = new THREE.Group();
  group.name = 'trail-scene';
  scene.add(group);
  const stone = new THREE.MeshStandardMaterial({ color: 0xa2a090, roughness: 0.95 });
  const groove = new THREE.MeshBasicMaterial({ color: 0x393a35 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x875631, roughness: 0.85 });
  const water = new THREE.MeshBasicMaterial({ color: 0x43879a });
  const gold = new THREE.MeshBasicMaterial({ color: 0xf3c873, side: THREE.DoubleSide });
  const markers = new Map();
  // 石块展台由寻迹解锁，井栏随古井事件本身出现。
  const well = new THREE.Group();
  well.name = 'site-well';
  const rim = new THREE.MeshStandardMaterial({ color: 0xc6c4b4, roughness: 0.92 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.63, 1.63, 0.12, 16), groove);
  shaft.position.y = 0.25;
  well.add(shaft);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.57, 16), water);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.38;
  well.add(pool);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 16; i++) {
      const angle = (i + (row % 2) * 0.5) * Math.PI / 8;
      const r = row === 2 ? 1.93 : 1.87;
      const block = piece(well, row === 2 ? rim : stone, [0.72, 0.48, row === 2 ? 0.8 : 0.62],
        [Math.sin(angle) * r, 0.25 + row * 0.5, Math.cos(angle) * r]);
      block.rotation.y = angle;
    }
  }
  // 井圈的石块按弦长收口，消除楔形缺口。
  for (const block of well.children.slice(2)) {
    block.castShadow = block.receiveShadow = true;
  }
  // 按石块所在半径收窄内侧，井口不再有贯穿的三角缝隙。
  for (const block of well.children.slice(2)) {
    const positions=block.geometry.attributes.position;
    const radius=Math.hypot(block.position.x,block.position.z);
    for(let i=0;i<positions.count;i++){
      const width=(radius+positions.getZ(i))*Math.tan(Math.PI/16)-.007;
      positions.setX(i,Math.sign(positions.getX(i))*width);
    }
    block.geometry.computeVertexNormals();
  }
  const earth = new THREE.Mesh(new THREE.CircleGeometry(2.36,32),
    new THREE.MeshStandardMaterial({color:0x88694b,roughness:1}));
  earth.rotation.x = -Math.PI/2;
  const ground = earth.geometry;
  const v=ground.attributes.position;
  const colors=[];
  for(let i=0;i<v.count;i++){
    const a=i===v.count-1?1:i;
    const r=1+.08*Math.sin(a*7)+.06*Math.sin(a*2.3);
    v.setXY(i,v.getX(i)*r,v.getY(i)*r);
    colors.push(...(i===0?[1,.88,.72]:[.52,.91,.41]));
  }
  ground.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  earth.material.vertexColors=true;
  const tufts=new THREE.InstancedMesh(new THREE.ConeGeometry(.075,.32,4),new THREE.MeshStandardMaterial({color:0x768337}),108);
  const stem=new THREE.Object3D();
  for(let i=0;i<108;i++){
    const a=i*2.39996,r=1.13+.98*Math.sin(i*.77)**2;
    stem.position.set(r*Math.cos(a),r*Math.sin(a),.035);
    stem.rotation.set(1.57+.45*Math.sin(i),a,.2*Math.cos(i));
    stem.scale.setScalar(.4+.55*Math.sin(i*7)**2);
    stem.updateMatrix();tufts.setMatrixAt(i,stem.matrix);
  }
  earth.add(tufts);
  earth.visible=false;
  group.add(earth);
  const edging = new THREE.Mesh(new THREE.RingGeometry(2.18,2.73,32),
    new THREE.MeshBasicMaterial({color:0x342c21,transparent:true,opacity:.32,depthWrite:false}));
  edging.rotation.x=-Math.PI/2;
  edging.position.y=.025;
  well.add(edging);
  well.visible = false;
  group.add(well);
  const plaque = new THREE.Group();
  plaque.name = 'trail-plaque';
  piece(plaque, wood, [0.4, 3, 0.4], [0, 1.5, 0]);
  piece(plaque, wood, [4.5, 1.8, 0.25], [0, 3.2, 0]);
  piece(plaque, gold, [3.7, 0.12, 0.29], [0, 3.4, 0]);
  // 木牌面向漫游镜头，保留原展板的独立位置。
  const marker = new THREE.Group();
  piece(marker,wood,[.16,1.25,.16],[0,.625,0]);
  piece(marker,wood,[1.94,.75,.15],[0,1.38,0]);
  if (typeof document !== 'undefined') {
    const board=document.createElement('canvas');
    board.width=512; board.height=180;
    const ctx=board.getContext('2d');
    if(ctx){
      ctx.fillStyle='#553523';ctx.fillRect(0,0,512,180);
      ctx.textAlign='center';ctx.fillStyle='#ffe4ae';ctx.font='bold 64px serif';
      ctx.fillText('百 年 古 井',256,80);
      ctx.font='34px serif';ctx.fillText('建设者留',256,144);
      const map=new THREE.CanvasTexture(board);
      map.colorSpace=THREE.SRGBColorSpace;
      const face=new THREE.Mesh(new THREE.PlaneGeometry(1.88,.69),new THREE.MeshBasicMaterial({map}));
      face.position.set(0,1.38,.081);
      marker.add(face);
    }
  }
  marker.visible=false;
  group.add(marker);
  plaque.visible = false;
  group.add(plaque);

  for (const spot of TRAIL_SPOTS) {
    const point = new THREE.Group();
    point.name = `trail-${spot.id}`;
    if (spot.id === 'stone') {
      piece(point, wood, [5.8, 0.8, 4.2], [0, 0.45, 0]);
      piece(point, stone, [3.8, 1.5, 2.6], [0, 1.6, 0]);
      for (const x of [-1.05, 1.05]) piece(point, groove, [0.22, 0.1, 2.64], [x, 2.36, 0]);
    } else {
      piece(point, wood, [9.5, 0.5, 4.5], [0, 0.4, 0]);
      for (const z of [-2.15, 2.15]) piece(point, wood, [9.5, 1.5, 0.28], [0, 1.3, z]);
      for (const x of [-4.6, -1.55, 1.55, 4.6]) piece(point, wood, [0.3, 1.5, 4.5], [x, 1.3, 0]);
      piece(point, water, [2.7, 0.35, 4.0], [-3.05, 0.83, 0]);
    }
    const pin = new THREE.Mesh(new THREE.OctahedronGeometry(1.55), gold);
    pin.position.y = 5;
    point.add(pin);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(9, 8, 7), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.y = 3;
    proxy.userData.spot = spot.id;
    point.add(proxy);
    point.visible = false;
    group.add(point);
    markers.set(spot.id, { point, pin, proxy });
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pointOf(id) {
    const point = markers.get(id)?.point;
    return group.visible && point?.visible ? point.position.clone().add(new THREE.Vector3(0, 3, 0)) : null;
  }
  return {
    update(status) {
      for (const spot of status.spots) {
        const { point, pin } = markers.get(spot.id);
        point.visible = spot.available;
        pin.visible = !spot.observed;
        point.position.set(ux(spot.x), 0.28, uz(spot.z));
      }
      const sampled = markers.get('stone').point.position;
      well.position.set(sampled.x, .035, sampled.z + 5.6);
      well.visible = status.well === 'protected' || status.well === 'moved';
      pool.visible = status.well === 'protected';
      plaque.position.set(sampled.x + 6, 0.26, sampled.z);
      plaque.visible = status.complete;
      marker.visible = well.visible && status.plaque;
      marker.position.copy(well.position);
      marker.position.x+=2.66;
      marker.position.z+=1.55;
      earth.visible=status.well==='buried';
      earth.position.copy(well.position);
    },
    setVisible(visible) { group.visible = visible; },
    landmark: () => well.position.clone(),
    pointOf,
    pick(clientX, clientY) {
      if (!group.visible) return null;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      ndc.set((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2);
      camera.updateMatrixWorld();
      group.updateMatrixWorld(true);
      raycaster.setFromCamera(ndc, camera);
      const objects = [...markers.values()].filter(({ point }) => point.visible).map(({ proxy }) => proxy);
      return raycaster.intersectObjects(objects, false)[0]?.object.userData.spot || null;
    },
  };
}
