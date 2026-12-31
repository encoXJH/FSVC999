import campusNames from '../campus-building-names.json' with { type: 'json' };

// Campus layout traced from the 1920x1080 satellite crop (0.58 m per px).
// Satellite-pixel coordinates are converted to metres with the teaching
// building centre at the origin, +x east, +z south.
export const MPP = 0.58;
export const U0 = { x: 757, y: 481 };
export const ux = (x) => (x - U0.x) * MPP;
export const uz = (y) => (y - U0.y) * MPP;
// 正方形沙盘覆盖西侧宿舍至主操场和 AB 栋，单位为米。
export const DIORAMA = { x: ux(667), z: uz(415), size: 1090 * MPP };
export const SAT = { x0: ux(0), z0: uz(0), x1: ux(1920), z1: uz(1080) };

// Box part from a satellite pixel rect
const R = (x0, y0, x1, y1, extra = {}) => ({
  cx: (ux(x0) + ux(x1)) / 2, cz: (uz(y0) + uz(y1)) / 2,
  w: Math.abs(ux(x1) - ux(x0)), d: Math.abs(uz(y1) - uz(y0)), rot: 0, ...extra,
});
// Box part from centre/size in satellite px; rot in degrees (clockwise from above)
const C = (cx, cy, w, d, rot = 0, extra = {}) => ({ cx: ux(cx), cz: uz(cy), w: w * MPP, d: d * MPP, rot, ...extra });

// Schedules in days: ex0 excavation, fd0 foundation, st0..st1 structure, fa0..fa1 facade
const S = (ex0, fd0, st0, st1, fa0, fa1) => ({ ex0, fd0, st0, st1, fa0, fa1 });
const B1 = S(40, 95, 128, 300, 318, 432);   // teaching complex + library
const B2 = S(58, 112, 140, 312, 328, 452);  // west dorms / canteen / admin
const B3 = S(86, 140, 170, 330, 352, 470);  // east & south group

export const BUILDINGS = [];
const add = (b) => { BUILDINGS.push(b); return b; };

// A-1 按总图体块设置 4—7 层，保留现有城堡式立面。
const TB = { style: 'castle', gf: 5.6, fh: 3.8, sched: B1, group: 'tb', planId: 'A-1' };
add({ id: 'tb_n', name: 'A-1 教学楼北翼', ...TB, floors: 5, fh: 4.15, parts: [R(612, 345, 892, 386)], cranes: [[-55, -42], [55, -42]] });
add({ id: 'tb_s', name: 'A-1 教学楼南翼', ...TB, floors: 5, fh: 4.15, glass: true, parts: [R(612, 590, 892, 627)], cranes: [[-60, 72], [60, 72]] });
add({ id: 'tb_w', name: 'A-1 教学楼西翼', ...TB, floors: 6, fh: 4.16, parts: [R(603, 345, 634, 627), R(634, 455, 692, 506)], cranes: [[-70, 20]] });
add({ id: 'tb_e', name: 'A-1 教学楼东翼', ...TB, floors: 6, fh: 4.16, parts: [R(870, 345, 901, 627), R(814, 455, 870, 506)], cranes: [[70, -20]] });
add({ id: 'tb_hall', name: 'A-1 中央大厅', ...TB, floors: 5, style: 'atrium', parts: [R(741, 386, 773, 590)] });
for (const [x0, y0, floors] of [[690, 436, 6], [777, 436, 4], [690, 503, 4], [777, 503, 6]])
  add({ id: `tb_pv${x0}_${y0}`, name: 'A-1 庭院体块', ...TB, floors, parts: [R(x0, y0, x0 + 44, y0 + 27)] });
const towers = [
  [601, 330, 636, 362, 7], [868, 330, 903, 362, 7], [601, 605, 636, 636, 7], [868, 605, 903, 636, 7],
  [722, 600, 745, 637, 7], [769, 600, 792, 637, 7],
  [686, 603, 707, 632, 6], [807, 603, 828, 632, 6],
  [684, 330, 702, 350, 6], [720, 332, 740, 352, 6], [774, 332, 794, 352, 6], [810, 330, 828, 350, 6],
  [601, 470, 636, 492, 6], [868, 470, 903, 492, 6],
];
towers.forEach(([x0, y0, x1, y1, floors], i) =>
  add({ id: `tb_t${i}`, name: 'A-1 塔楼', ...TB, floors, crenel: true, roofFlag: i === 4 || i === 5, parts: [R(x0, y0, x1, y1)] }));
add({ id: 'tb_gate', name: 'A-1 教学楼主入口', ...TB, floors: 6, style: 'gate', parts: [R(745, 606, 769, 642)] });

// 西侧生活区按总图恢复 9F、8F、13F 三类宿舍。
const DORM = { style: 'dorm', floors: 9, gf: 4.5, fh: 3.1, sched: B2, group: 'west' };
const NORTH_DORM = { ...DORM, style: 'castle', floors: 9, fh: 2.7375 };
const northIds = ['B-2-9', 'B-2-5', 'B-2-4', 'B-2-3'];
const nwCenters = [[418, 30], [388, 113], [352, 200], [322, 287]];
nwCenters.forEach(([x, y], i) =>
  add({ id: `dorm_nw${i}`, name: `${northIds[i]} 宿舍`, planId: northIds[i], ...NORTH_DORM, parts: [C(x, y, 112, 30, 22)], cranes: [[ux(x) + 22, uz(y) - 24]] }));
// 上述四栋宿舍之间的二层架空连廊：接在相邻两楼靠东南一端约 21% 处（按用户标注比原来向楼中间挪了约 4.6m），
// 楼面与宿舍二层齐平，底下立柱留空。
// 这些连廊用与宿舍一致的城堡式立面（米色墙面带窗、屋顶带垛口），不再是深色玻璃廊。
const NW_LINK = { style: 'castle', glass: false, link: true, sky: true, floors: 2, gf: DORM.gf, fh: NORTH_DORM.fh, group: 'west', sched: S(300, 330, 360, 420, 440, 520) };
for (let i = 1; i < nwCenters.length; i++) {
  const [ax, ay] = nwCenters[i - 1], [bx, by] = nwCenters[i];
  const L = Math.hypot(bx - ax, by - ay), rx = (bx - ax) / L, ry = (by - ay) / L;
  const along = 56 - 0.21 * 112;                                    // 连廊中线沿宿舍长轴的偏移（px），从楼体中点指向东南端
  add({ id: `nw_link${i}`, name: `${northIds[i - 1]}–${northIds[i]} 宿舍连廊`, planId: northIds[i - 1], ...NW_LINK,
    parts: [C((ax + bx) / 2 + Math.cos((22 * Math.PI) / 180) * along, (ay + by) / 2 + Math.sin((22 * Math.PI) / 180) * along,
      10, L - 30 + 1, (Math.atan2(rx, -ry) * 180) / Math.PI)] });
}
const ROW_DORM = { ...NORTH_DORM, floors: 8, fh: 3.128571 };
add({ id: 'dorm_row', name: 'B-2-1 宿舍', planId: 'B-2-1', ...ROW_DORM, parts: [R(240, 366, 362, 402)], cranes: [[ux(300), uz(352)]] });
add({ id: 'dorm_row_e', name: 'B-2-2 宿舍', planId: 'B-2-2', ...ROW_DORM, parts: [R(368, 366, 490, 402)], cranes: [[ux(430), uz(352)]] });
// 一、二号宿舍之间的两层入口厅（实景），南面与宿舍齐平并略向前凸。
add({ id: 'dorm_link', name: 'B-2-1/B-2-2 入口厅', planId: 'B-2-1', style: 'arcade', floors: 2, gf: 4.3, fh: 4.1, sched: B2, group: 'west',
  parts: [R(354, 389, 376, 403)] });
// B-2-7 整体西移 14px：原来东南角压在护城河环路（圆弧外沿）上，现在路边与楼角留出约 2m。
[['B-2-8', R(452, 158, 500, 196)], ['B-2-7', R(486, 222, 526, 256)], ['B-2-6', R(446, 285, 482, 320)]].forEach(([planId, part], i) =>
  add({ id: `dorm_aux${i + 1}`, name: `${planId} 宿舍`, planId, ...DORM, style: 'castle', floors: 13, parts: [part] }));
// 上述楼栋之间的二层架空连廊（按用户画的红线）：B-2-1↔B-2-3、B-2-2↔B-2-6 各一条直廊，样式与西北四栋宿舍间的连廊相同。
// 三栋高宿舍以 B-2-7 为中间楼：B-2-8 接 B-2-7，B-2-7 再接 B-2-6，左右两栋（B-2-8 与 B-2-6）之间不直接相连。
// B-2-6 在 B-2-7 的西南侧，两楼只在角上靠近，所以这条连廊略带斜度（22.5°），两端落在 B-2-6 东北角和 B-2-7 西南角的墙面上。
const WEST_LINK = { ...NW_LINK, fh: DORM.fh };
// B-2-3 是旋转 22° 的斜楼，连廊北端多伸出 1px，保证连廊西角也插进斜墙。
add({ id: 'row_link_w', name: 'B-2-1–B-2-3 宿舍连廊', planId: 'B-2-1', ...WEST_LINK, parts: [C(346, 338, 10, 57, 0)] });
add({ id: 'row_link_e', name: 'B-2-2–B-2-6 宿舍连廊', planId: 'B-2-2', ...WEST_LINK, parts: [C(456, 343, 10, 47, 0)] });
// 食堂北面到 B-2-2 宿舍南面的连廊：x 取在食堂北立面两扇拱窗之间，两端各插进楼体约 2px。
add({ id: 'canteen_link', name: 'B-1–B-2-2 食堂连廊', planId: 'B-1', ...WEST_LINK, parts: [C(437, 419.5, 8, 39, 0)] });
add({ id: 'aux_link_d', name: 'B-2-6–B-2-7 宿舍连廊', planId: 'B-2-6', ...WEST_LINK, parts: [C(484, 270.5, 7, 35, 22.5)] });
add({ id: 'aux_link_n', name: 'B-2-7–B-2-8 宿舍连廊', planId: 'B-2-7', ...WEST_LINK, parts: [C(493, 209, 10, 27, 0)] });
// 行政楼实景为三层：底层拱龛、二层方窗、三层凉廊；立面样式不变，体量略放大、层高略加高显得气派。
// 中心比原来向北挪 4px，南端与南侧道路之间留约 1m 多。
add({ id: 'admin', name: 'B-3 后勤楼', planId: 'B-3', style: 'arcade', floors: 3, gf: 6.0, fh: 5.6, sched: B2, group: 'west',
  parts: [C(226, 476, 72, 110, 8)], cranes: [[ux(272), uz(470)]] });
add({ id: 'canteen', name: 'B-1 食堂', planId: 'B-1', style: 'arcade', floors: 3, gf: 5.5, fh: 5.42, sched: B2, group: 'west',
  parts: [R(346, 437, 475, 525)], cranes: [[ux(410), uz(424)]] });
add({ id: 'corridor', name: 'B-1 至 A-1 廊桥', planId: 'B-1/A-1', style: 'arcade', floors: 2, gf: 4.5, fh: 3.5, group: 'west',
  sched: S(300, 330, 360, 420, 440, 520), parts: [R(475, 473, 603, 487)] });

// 10 号宿舍：六个主体层，七组体块由连廊连接。
// two blocks on the north bar, two on the curved west end, three on the slanted south bar.
{
  const T = 26, cx = 218, cy = 637, r = 63;
  const arcSegs = (t0, t1, n) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = t0 + ((t1 - t0) * i) / n, b = t0 + ((t1 - t0) * (i + 1)) / n, tm = (a + b) / 2;
      const x = cx - Math.sin(tm) * r, y = cy - Math.cos(tm) * r;
      const len = 2 * r * Math.sin((b - a) / 2) + 1.2;
      const rot = (Math.atan2(Math.sin(tm), -Math.cos(tm)) * 180) / Math.PI;
      out.push(C(x, y, len, T, rot));
    }
    return out;
  };
  const gapA = 5 / r;
  const arcN = arcSegs(0, Math.PI / 2 - gapA, 4);
  const arcS = arcSegs(Math.PI / 2 + gapA, Math.PI, 4);
  const CW = { ...DORM, style: 'dormC', floors: 6, gf: 4.9, fh: 3.6, sched: B2, planId: '10号宿舍楼' };
  add({ id: 'dorm_c1', name: '宿舍楼', ...CW, doorFace: -1, parts: [R(364, 561, 490, 587)], cranes: [[ux(430), uz(550)]] });
  add({ id: 'dorm_c2', name: '宿舍楼', ...CW, parts: [R(228, 561, 354, 587)], cranes: [[ux(280), uz(550)]] });
  add({ id: 'dorm_c3', name: '宿舍楼', ...CW, parts: arcN, cranes: [[ux(170), uz(600)]] });
  add({ id: 'dorm_c4', name: '宿舍楼', ...CW, parts: arcS });
  add({ id: 'dorm_c5', name: '宿舍楼', ...CW, doorFace: -1, parts: [C(269.9, 709.6, 85.6, T, 10.44)] });
  add({ id: 'dorm_c6', name: '宿舍楼', ...CW, doorFace: -1, parts: [C(364.0, 726.9, 85.6, T, 10.44)], cranes: [[ux(360), uz(765)]] });
  add({ id: 'dorm_c7', name: '宿舍楼', ...CW, doorFace: -1, parts: [C(458.0, 744.2, 85.6, T, 10.44)] });
  const LINK = { style: 'modern', glass: true, floors: 3, gf: 4.0, fh: 3.2, group: 'west', planId: '10号宿舍连廊',
    link: true, sched: S(300, 330, 360, 420, 440, 520) };
  add({ id: 'dorm_l1', name: '连廊', ...LINK, parts: [R(354, 561, 364, 587)] });
  add({ id: 'dorm_l2', name: '连廊', ...LINK, parts: [R(218, 561, 228, 587)] });
  add({ id: 'dorm_l3', name: '连廊', ...LINK, parts: [C(155, 637, 10, T, 90)] });
  add({ id: 'dorm_l4', name: '连廊', ...LINK, parts: [C(222.9, 700.9, 10, T, 10.44)] });
  add({ id: 'dorm_l5', name: '连廊', ...LINK, parts: [C(316.96, 718.23, 10, T, 10.44)] });
  add({ id: 'dorm_l6', name: '连廊', ...LINK, parts: [C(411.0, 735.55, 10, T, 10.44)] });
  // 食堂南面到 U 形宿舍北翼的架空玻璃连廊：底层净空 4.8m，中间那条路从下面通过。
  add({ id: 'canteen_link', name: '食堂至宿舍连廊', planId: 'B-1/10号宿舍', ...LINK, sky: true, floors: 3, gf: 4.8, fh: 3.2,
    parts: [R(410, 523, 420, 563)] });
}
// 福船后方、U 形宿舍合抱的产业园门厅（实景：下层通高玻璃幕墙，上层米色石材，屋顶露台）。
// 按红线扩大：主体向西、向北铺满宿舍合抱的院子，东面与福船之间仍留约 16m 广场；
// 南翼顺着南侧斜向宿舍的走向布置，北端略压进主体，屋面比主体低 0.12m，避免两块屋面重叠闪烁。与宿舍各留约 2m 间距。
const PODIUM = { style: 'podium', floors: 2, gf: 5.4, fh: 3.4, group: 'west', sched: S(70, 120, 150, 200, 340, 420) };
add({ id: 'podium', name: '元宇宙电商产业园', ...PODIUM, parts: [R(250, 591, 440, 688)] });
add({ id: 'podium_s', name: '元宇宙电商产业园南翼', ...PODIUM, fh: 3.28,
  parts: [{ cx: -239.53, cz: 120.15, w: 109.47, d: 20.35, rot: 10.44 }] });
add({ id: 'ship', name: '船', style: 'ship', floors: 3, gf: 4, fh: 3.5, group: 'west',
  sched: S(380, 400, 420, 470, 480, 560), parts: [C(492, 652, 46, 14, -8)] });

// 三区 D 栋、二区已建单体及 F-4。
const EAST = { floors: 5, gf: 4.5, fh: 3.8, sched: B3, group: 'east' };
add({ id: 'east_a', name: 'D-1 宿舍楼', planId: 'D-1', style: 'modern', ...EAST, floors: 6, gf: 4.45, fh: 3,
  parts: [R(1207, 215, 1300, 237), R(1207, 290, 1300, 312), R(1207, 237, 1232, 290), R(1276, 237, 1300, 290)],
  cranes: [[ux(1253), uz(201)]] });
add({ id: 'gym', name: 'D-2 食堂、风雨操场', planId: 'D-2', style: 'gym', floors: 2, gf: 5.5, fh: 8.3, group: 'east',
  sched: S(86, 140, 170, 300, 525, 562), truss: { d0: 468, d1: 520 }, parts: [R(1305, 222, 1420, 282)] });
add({ id: 'east_c', name: 'D-3 教学楼', planId: 'D-3', style: 'modern', ...EAST, floors: 4, gf: 4.5, fh: 4.3,
  parts: [R(1440, 297, 1597, 333), R(1440, 395, 1597, 430), R(1440, 333, 1508, 395), R(1566, 333, 1597, 395)],
  cranes: [[ux(1520), uz(284)]] });
add({ id: 'east_d1', name: '二区已建单体 A', style: 'colorful', ...EAST, floors: 4, parts: [R(1375, 555, 1440, 650)], cranes: [[ux(1358), uz(602)]] });
add({ id: 'east_d2', name: '二区已建单体 B', style: 'colorful', ...EAST, floors: 4, parts: [R(1440, 555, 1530, 635)] });
add({ id: 'east_e', name: '二区已建单体 C', style: 'colorful', ...EAST, floors: 4, parts: [R(1370, 655, 1530, 715), R(1410, 715, 1520, 773)],
  cranes: [[ux(1420), uz(643)]] });
add({ id: 'dorm_s', name: 'F-4 宿舍', planId: 'F-4', ...DORM, floors: 11, gf: 4.6, fh: 2.88, tint: 'green', sched: B3, group: 'east',
  parts: [R(1000, 778, 1094, 814), R(1108, 786, 1205, 822)],
  cranes: [[ux(1047), uz(764)], [ux(1157), uz(772)]] });

// 四区 C-1，北侧沿斜路，南侧退台面向食堂广场。
const hallOutline = [[520,24],[712,78],[712,125],[700,125],[700,158],
  [686,172],[652,172],[652,184],[584,184],[503,83]];
add({ id: 'new_canteen', name: '新食堂', planId: 'C-1', style: 'modern', floors: 2,
  gf: 6.5, fh: 6.45, sched: B2, group: 'west',
  parts: [R(503,24,712,184,{ outline: hallOutline.map(([x,y]) => [ux(x),uz(y)]) })] });

for (const b of BUILDINGS) {
  b.height = b.gf + (b.floors - 1) * b.fh;
  b.cranes = b.cranes || [];
}

// 底图编号对应具体楼体。连廊有自己的条目，即使沿用某栋楼的总图编号。
const buildingsById = new Map(BUILDINGS.map((building) => [building.id, building]));
const annotatedBuildings = {
  '01': [buildingsById.get('dorm_nw0')],
  '02': [buildingsById.get('dorm_nw1')],
  '03': [buildingsById.get('dorm_nw2')],
  '04': [buildingsById.get('dorm_nw3')],
  '05': [buildingsById.get('dorm_aux1')],
  '06': [buildingsById.get('dorm_aux2')],
  '07': [buildingsById.get('dorm_aux3')],
  '08': [buildingsById.get('dorm_row')],
  '09': [buildingsById.get('dorm_row_e')],
  '10': [buildingsById.get('admin')],
  '11': [buildingsById.get('canteen')],
  '12': [buildingsById.get('dorm_c2'), ...BUILDINGS.filter((b) => b.id.startsWith('dorm_c') && b.id !== 'dorm_c2')],
  '13': [buildingsById.get('podium'), buildingsById.get('podium_s')],
  '14': [buildingsById.get('ship')],
  '15': [buildingsById.get('new_canteen')],
  '18': [buildingsById.get('tb_hall'), ...BUILDINGS.filter((b) => b.planId === 'A-1' && b.id !== 'tb_hall')],
  '25': [buildingsById.get('dorm_s')],
};

export const BUILDING_LABELS = Object.entries(annotatedBuildings).map(([number, buildings]) => {
  const entry = campusNames[number];
  for (const building of buildings) Object.assign(building, entry, { mapNumber: number });
  const [anchor] = buildings;
  const [{ cx, cz }] = anchor.parts;
  return { ...entry, number, position: [cx, anchor.height + 4, cz] };
});

// 首批宿舍和连廊同步施工，10 号宿舍区单独排期。
const partsForNumber = (number) => annotatedBuildings[number];
const dormLinks = BUILDINGS.filter((b) => /^(nw_link|aux_link|row_link|dorm_link)/.test(b.id));
const dorm10Links = BUILDINGS.filter((b) => b.planId === '10号宿舍连廊');
const diningLink = BUILDINGS.find((b) => b.id === 'canteen_link' && b.planId === 'B-1');
// 操场东侧的校外建筑（底图 19–24），一次性显示。
export const EAST_NEIGHBORS = ['east_a', 'gym', 'east_c', 'east_d1', 'east_d2', 'east_e']
  .map((id) => buildingsById.get(id));
export const BUILDING_STEPS = [
  [
    ...['08', '09', '04', '03', '02', '07', '05', '06', '01', '25'].flatMap(partsForNumber),
    ...dormLinks,
  ],
  [...partsForNumber('11'), ...partsForNumber('15'), ...partsForNumber('10'), diningLink],
  [...partsForNumber('12'), ...partsForNumber('13'), ...dorm10Links],
  partsForNumber('14'),
  EAST_NEIGHBORS,
  [...partsForNumber('18'), buildingsById.get('corridor')],
];

// ---------------- Site plan (satellite px) ----------------
const eastBridge = [918, 474, 996, 488];
const eastBridgeCenterY = (eastBridge[1] + eastBridge[3]) / 2;
export const SITE = {
  // 校园草坪随外移后的围墙一起外扩：西、北、南三边都铺到新围墙外侧约 4px 处（边缘有 6px 的柔化过渡，
  // 这样贴着围墙内侧走的道路整个路宽都落在实色草坪上，不会靠墙一侧发白），让新加的几条沿墙道路都能画到地面上。
  campus: [[145.4, -128.6], [568.6, -60.5], [568, 211], [545, 212], [1200, 212], [1612, 226], [1614, 625], [1505, 848], [1320, 848],
    [1000, 838], [960, 888], [560.1, 890.7], [-19.9, 899.4]],
  // 永久围墙走向（按用户在截图上画的红线）：东边不变；西段整体外移，西北角挪到 (151,-123)、西南角挪到 (-16,895)，
  // 北段在 (653,-43) 处接回原北围墙，南段在主校门东侧 (817,883) 处接回原南围墙并穿过主校门中心。
  fenceLine: [[653, -43], [1686, -52], [1636, 901], [817, 883], [-16, 895], [151, -123]],
  // 两处小门向校外接出的马路（按用户画的箭头）：西侧小门一直向西，南侧次校门一直向南。
  // 长度收到场地画布边缘以内。门外的树不删，在 world.js 里统一挪到路两侧。
  outRoads: [
    [[75, 338], [-14, 338]],
    [[560, 885], [560, 1005]],
  ],
  ring: { x0: 522, y0: 228, x1: 1000, y1: 724, r: 78, w: 16 },
  moatRing: {
    outer: { x0: 536, y0: 250, x1: 968, y1: 712, r: 56 },
    inner: { x0: 570, y0: 300, x1: 934, y1: 655, r: 24 },
    // 恢复整圈护城河及北、南、东三座连接桥，西侧仍不设置桥梁。
    bridges: [[750, 232, 764, 314], [746, 650, 768, 720], eastBridge],
  },
  innerRoad: { x0: 586, y0: 314, x1: 918, y1: 650, r: 18, w: 9 },
  innerPave: { x0: 582, y0: 312, x1: 922, y1: 648 },
  frontGarden: { x0: 680, y0: 733, x1: 834, y1: 884 },
  fountain: { x: 757, y: 772, r: 9, plaza: 26 },
  stone: { x: 757, y: 818 },
  schoolGate: { x: 757, y: 884 },
  // 次校门：开在道路尽端的围墙上。w 为围墙开口宽度（米），lanes 表示带中央安全岛和两台道闸。西侧那处随围墙外移到 x=75。
  sideGates: [{ x: 560, y: 885, w: 14, lanes: true }, { x: 75, y: 338, w: 10 }],
  // 石碑两侧的绿化带；西侧那条在南北向道路处断开，不再横在路中间。
  beds: [[[495, 795], [540, 799]], [[580, 802], [680, 811]], [[834, 824], [960, 835]]],
  // 升旗台与主操场共用东侧桥的中心线。
  flag: { x: 1022, y: eastBridgeCenterY },
  track1: { cx: 1120, cy: eastBridgeCenterY, rot: 0, straight: 84.39, r: 36.5, lanes: 8, w: 1.22, field: { w: 68, h: 104 } },
  track2: { cx: 1292, cy: 612, rot: -13, straight: 62, r: 26, lanes: 6, w: 1.22, field: { w: 44, h: 82 } },
  blueCourt: { cx: 1352, cy: 385, straight: 38, r: 21, rot: 0, lanes: 6, w: 1.22, field: { w: 36, h: 68 } },
  courts: { x0: 1382, y0: 478, x1: 1560, y1: 550 },
  kidsPlay: { x0: 1206, y0: 342, x1: 1280, y1: 414 },
  roundPlay: [[1272, 760, 30], [1238, 736, 11], [1255, 800, 14]],
  // 停车场北边与二区单体 C 的南墙（y=773）留出约 3m 间距，不再压进楼里。
  parking: [{ x0: 1325, y0: 778, x1: 1475, y1: 832 }],
  // poly 为实际铺装范围：西边沿行政楼（旋转 8°）东墙外侧约 2px 走向，与行政楼、食堂都不重合。
  westPlaza: { x0: 254, y0: 410, x1: 346, y1: 545, poly: [[274, 410], [344, 410], [344, 545], [255, 545]] },
  dormForecourt: { x0: 330, y0: 404, x1: 400, y1: 436 },
  diningPlaza: { x0: 572, y0: 151, x1: 724, y1: 212,
    poly: [[572,176],[687,151],[724,151],[724,212],[590,212]] },
  roads: [
    [[757, 228], [757, 212]],
    [[522, 481], [205, 481]],
    [[557, 212.16], [1000, 218.5]],  // 北路：西端接在沿北围墙那条路的中线上，东端到护城河东北角的环路中线，以东到东围墙那段已去掉
    [[75, 338], [522, 338]],
    // 这条路到沿西围墙那条路为止，不再伸到围墙底下（那里没有门）。
    [[50.55, 545], [522, 545]],
    // 贴着新西围墙内侧的南北向道路（按用户画的红线）：从西北角沿围墙向南一直到西南角，
    // 中途与一、二号宿舍北侧那条路和 10 号宿舍北侧那条路相接。
    [[156.9, -103.5], [84.3, 339.5], [50.3, 546.5], [-4.6, 882.5]],
    // 贴着新北围墙内侧的东西向道路（西北角外那一段）：从西侧围墙路向东，到护城河环路西北角外折向南，接上环路北侧那条路。
    [[158.3, -112.2], [557, -48.7], [557, 212.16]],   // 南端到北路中线：圆头底部刚好与北路的南缘齐平
    // 贴着新南围墙内侧的东西向道路：从西南角沿围墙向东，接到带道闸的次校门那条南北向道路上。
    [[-4, 884], [559.9, 877.8]],
    [[560, 885], [560, 795], [560, 724]],
  ],
};


