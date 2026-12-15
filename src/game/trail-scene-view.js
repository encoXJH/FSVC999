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
  well.visible = false;
  group.add(well);
  const plaque = new THREE.Group();
  plaque.name = 'trail-plaque';
  piece(plaque, wood, [0.4, 3, 0.4], [0, 1.5, 0]);
  piece(plaque, wood, [4.5, 1.8, 0.25], [0, 3.2, 0]);
  piece(plaque, gold, [3.7, 0.12, 0.29], [0, 3.4, 0]);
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
      well.position.set(sampled.x - 5.6, sampled.y, sampled.z);
      well.visible = status.well === 'protected' || status.well === 'moved';
      pool.visible = status.well === 'protected';
      plaque.position.set(sampled.x + 6, 0.26, sampled.z);
      plaque.visible = status.complete || status.plaque;
    },
    setVisible(visible) { group.visible = visible; },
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
