// 10-JIEQI §5.1：点位为游戏摆件，不是校史遗址坐标。坐标使用 layout 的卫星像素。
export const TRAIL_SPOTS = Object.freeze([
  { id: 'stone', clue: 'X1', x: 515, z: 462, moved: { x: 553, z: 464 },
    title: '古井旁的绳槽', movedTitle: '河边移存的井栏', buriedTitle: '古井留样台',
    hint: '两道槽不到一指宽，槽壁却磨得发亮。黄师傅把麻绳绕过去，石头就能稳稳吊起来。',
    buriedHint: '井已回填，这块石头是回填前留存的样件。两道绳槽磨得发亮。' },
  { id: 'hull', clue: 'X3', x: 975, z: 630, title: '水系边的隔舱模型',
    hint: '这是一段剖开的福船教学模型：横板从船底接到两侧，把船舱分成几格。模型的一格涂成水色，隔板另一侧保持干燥。' },
]);

export const TRAIL_RELATION = Object.freeze({
  options: [
    { id: 'record', label: '太平港等风出发 → 岸上石塔辨方向 → 碑记留下航行史料' },
    { id: 'grain', label: '太平港等风出发 → 岸上石塔存粮 → 碑记用来辨认港口方向' },
    { id: 'signal', label: '碑记指示季风 → 岸上石塔记录航程 → 太平港用来躲避海浪' },
  ],
  correct: 'record',
});

export const TRAIL_SCENE_TEXT = Object.freeze({
  title: '三维现场寻迹', locate: '前往现场', observe: '记入手记', back: '返回', checked: '已观察',
  locked: '先解开对应的寻迹线索。', map: '镜头会带你到附近。请在画面中点击金色标记观察；也可按 Enter 检视镜头正中的点位。',
  nextClue: '新现场点位已记在节气册 → 寻迹手记。去现场看看，再把观察记下来。',
  help: '取得对应线索后，可以在校园里观察两件模型。原有五条线索仍可独立完成。',
  relation: '拼合港、塔、碑', relationHint: '结合手记里的候风、航标与碑记，哪一条关系符合现场线索？',
  relationRetry: '再对照一下手记：塔帮助船队辨方向，碑和塔的用途不一样。',
  relationLocked: '还需完成五条寻迹线索，并在现场观察两件模型。',
  done: '校园寻迹已完成，井样旁的木牌记下了这段故事。',
  plaque: '从井石读到海路', plaqueText: '井石上的绳槽、水系边的隔舱模型，以及太平港、石塔与碑记的关系，都已收进寻迹手记。',
  fact: '项目经理在校园实地观察了压舱石和隔舱模型，串起太平港候风、石塔辨向和碑记存史的线索',
  memory: '你不是光坐着答题，还跑到井边和水边看过，最后把港、塔、碑连了起来',
});
