// src/game/pit-pump-view.js — 基坑抽水的场景层
// 只负责把规则层的状态画出来：基坑、每处积水的水面、安全线、抽水管和抽水时的水流。
// 判定全在规则层（pit-pump.js）；这里不读状态、不结算、不碰时钟。
// 场景是游戏层自建的临时摆件：只在抽水进行时显示。
//
// 画面上的约定（和规则层的坐标一致）：规则层 x 向右（-PUMP_FIELD.x .. PUMP_FIELD.x），积水处从左到右。
// 镜头从基坑正南侧上方看：画面里 ← → 和规则层一致。
import * as THREE from 'three';
import { PUMP_FIELD, PUMP_SPOTS, PUMP_SAFE_LEVEL } from './data/config.js';
import { spotCenter } from './pit-pump.js';

export const PIT = Object.freeze({ depth: 6, depthZ: 18 });   // 基坑深度、前后进深（米）
const COLOR = Object.freeze({
  pipe: 0xe39a1c, pipeDark: 0xb97a12, frame: 0x4a5157, safe: 0x82eca9,
  water: 0x3d6f8f, shallow: 0x86b6cc, jet: 0xcdeef8, ground: 0xb9bdba, wall: 0xb7a68a, floor: 0xa08a6e,
});
const RAIL_Y = 1.6;   // 抽水管轨道离地的高度（米）

function material(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
}

function box(w, h, d, color, x, y, z, extra) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color, extra));
  mesh.position.set(x, y, z);
  return mesh;
}

export function createPitPumpView(scene, center = { x: 60, z: -180 }) {
  const root = new THREE.Group();
  root.name = 'pit-pump';
  root.visible = false;
  // 整个基坑抬到地面以上：场景里的地面是一整块实心平面，坑要是挖在地面以下，
  // 从上往下看和从侧面看都会被地面挡住，看不到坑里的水和安全线。
  // 抬升后坑底刚好在地面上，坑口高出地面 depth 米，四周再堆一圈土围起来，看上去像地面挖开后堆起的土。
  const { depth, depthZ } = PIT;
  root.position.set(center.x, depth, center.z);
  scene.add(root);
  const width = PUMP_FIELD.x * 2 + 4;    // 基坑宽度（米）：比抽水管的活动范围略宽

  // 基坑底面（泥）和四壁
  const floor = box(width, 0.3, depthZ, COLOR.floor, 0, -depth, 0);
  floor.receiveShadow = true;
  root.add(floor);
  for (const side of [-1, 1]) {
    root.add(box(width, depth, 0.6, COLOR.wall, 0, -depth / 2, side * (depthZ / 2 + 0.3)));
    root.add(box(0.6, depth, depthZ + 1.2, COLOR.wall, side * (width / 2 + 0.3), -depth / 2, 0));
    root.add(box(width + 2, 0.4, 1.4, COLOR.ground, 0, 0.2, side * (depthZ / 2 + 1.2)));
  }

  // 安全线：前后坑壁上各一条绿色横线（水位低于这条线才算安全）
  const safeY = -depth + depth * PUMP_SAFE_LEVEL;
  const safeMaterial = new THREE.MeshBasicMaterial({ color: COLOR.safe, toneMapped: false });
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(width, 0.14, 0.14), safeMaterial);
    line.position.set(0, safeY, side * (depthZ / 2 + 0.65));
    root.add(line);
  }

  // 每处积水的水面：一块从坑底往上升的半透明水块，高度按水位
  const span = (PUMP_FIELD.x * 2) / PUMP_SPOTS;
  const waters = [];
  for (let i = 0; i < PUMP_SPOTS; i++) {
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(span - 0.3, 1, depthZ - 0.6),
      new THREE.MeshStandardMaterial({ color: COLOR.water, transparent: true, opacity: 0.72, roughness: 0.2, metalness: 0.1 }),
    );
    water.position.set(spotCenter(i), -depth, 0);
    water.scale.y = 0.001;
    root.add(water);
    waters.push(water);
  }

  // 轨道（固定）：坑口前后两条横梁，抽水管挂在上面左右移动
  for (const side of [-1, 1]) root.add(box(width, 0.2, 0.2, COLOR.frame, 0, RAIL_Y, side * 1.3, { metalness: 0.6, roughness: 0.4 }));

  // 抽水管：立管从轨道伸到坑底附近，顶上是泵机
  const pipe = new THREE.Group();
  const mastLength = RAIL_Y + depth * 0.75;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, mastLength, 10), material(COLOR.pipe, { metalness: 0.35, roughness: 0.5 }));
  mast.position.y = RAIL_Y - mastLength / 2;
  pipe.add(mast);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 3.4, 10), material(COLOR.pipe, { metalness: 0.35, roughness: 0.5 }));
  arm.rotation.x = Math.PI / 2;
  arm.position.y = RAIL_Y;
  pipe.add(arm);
  pipe.add(box(1.4, 1.1, 1.4, COLOR.pipeDark, 0, RAIL_Y + 0.85, 0, { metalness: 0.3 }));
  const intakeY = RAIL_Y - mastLength;   // 进水口的高度
  pipe.add(box(0.6, 0.6, 0.6, COLOR.frame, 0, intakeY, 0, { metalness: 0.5 }));
  root.add(pipe);

  // 抽水时的水流：进水口四周一小圈发亮的水，抽水时才显示
  const jet = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), new THREE.MeshBasicMaterial({ color: COLOR.jet, transparent: true, opacity: 0.8, toneMapped: false }));
  jet.visible = false;
  root.add(jet);

  return {
    root,
    // 镜头要看的点：基坑中部（水面和安全线都在画面里）
    center: new THREE.Vector3(center.x, -depth * 0.3, center.z),
    // 镜头机位：基坑正南侧上方俯视。这样画面里 ← → 和规则层一致。
    cameraFrom: new THREE.Vector3(center.x, depth + 28, center.z + 46),
    show() { root.visible = true; },
    hide() { root.visible = false; },
    // 按规则层的状态刷新画面
    sync(session) {
      pipe.position.x = session.x;
      const pumping = session.pumping && session.phase === 'pump';
      jet.visible = pumping;
      jet.position.set(session.x, intakeY, 0);
      for (let i = 0; i < PUMP_SPOTS; i++) {
        const level = session.levels[i];
        const water = waters[i];
        const safe = level <= PUMP_SAFE_LEVEL;
        water.scale.y = Math.max(0.001, level * depth);
        water.position.y = -depth + water.scale.y / 2;
        water.material.color.setHex(safe ? COLOR.shallow : COLOR.water);
        water.material.opacity = safe ? 0.5 : 0.72;
      }
    },
    get visible() { return root.visible; },
  };
}
