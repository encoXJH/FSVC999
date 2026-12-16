import { readSave } from '../save.js';
import { packageWu } from '../effects.js';
import { FILM_TEXT, START_TEXT } from '../data/text.js';
import { TITLE_TEXT } from '../data/campus.js';
import { JUDGE_CHAPTER } from '../data/judge-chapter.js';
import { attachTitleFilm } from './title-film.js';
import { createChapterPicker } from './title-chapters.js';

function element(tag, cls, text = '') {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
}

export function showTitle({
  panel, live,
  shouldConfirmNew = () => readSave().ok,
  stones = [],
  saveError = '',
  chapters = [],
  onSettings,
  onFilmChange,
  onChooseDifficulty,
} = {}) {
  return new Promise((resolve) => {
    const overlay = element('div', '');
    overlay.id = 'title-screen';
    const video = element('video', 'title-film-video');
    video.muted = video.playsInline = true;
    video.preload = 'none';
    video.setAttribute('aria-hidden', 'true');
    const content = element('main', 'title-content');
    const mast = element('header', 'cover-mast');
    const school = element('span', 'cover-school', TITLE_TEXT.school);
    const nav = element('nav', 'cover-nav');
    mast.append(school, nav);
    const hero = element('section', 'cover-hero');
    const heading = element('h1', 'cover-heading', '999');
    heading.append(element('span', '', '天'));
    hero.append(
      element('div', 'cover-overline', '工地频道　 /　THE MAKING OF A CAMPUS'),
      heading,
      element('div', 'cover-subtitle', '一座校园的诞生'),
      element('p', 'cover-copy', '从第一铲土，到第一声上课铃。')
    );
    const actions = element('div', 'cover-actions');
    hero.append(actions);
    const foot = element('footer', 'cover-foot');
    content.append(mast, hero, foot);
    overlay.append(video, content);
    function finish(choice) {
      overlay.remove();
      resolve(choice);
    }
    const film = attachTitleFilm({
      overlay,
      content,
      video,
      src: '/assets/game/video/home.mp4',
      onChange: onFilmChange,
      onFallback: () => finish({ action: 'film' }),
    });
    function add(parent, label, action, cls = '') {
      const button = element('button', cls, label);
      button.type = 'button';
      button.addEventListener('click', action);
      parent.append(button);
      return button;
    }
    function chapter(id) {
      finish({ action: 'chapter', chapter: id });
    }
    const levels = [
      ['experience','体验模式','李工全程提示缺口，可一键招募。'],
      ['standard','标准模式','前 30 天详细教学，之后逐步减少提示。'],
      ['challenge','挑战模式','自主调度，关闭托管与主动用工建议。'],
    ];
    function sheet(label) {
      const dialog = element('dialog','cover-sheet');
      dialog.setAttribute('aria-label',label);
      const head = element('header','',label);
      add(head,'×',()=>dialog.close()).setAttribute('aria-label','关闭');
      dialog.append(head);
      dialog.onkeydown = e => e.stopPropagation();
      dialog.onclick = e => { if (e.target === dialog) {
        const r = dialog.getBoundingClientRect();
        if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close();
      }};
      overlay.append(dialog);
      return dialog;
    }
    const difficulty = sheet('选择经营难度');
    difficulty.append(element('p','','完整经营 · 999 天内交付校园。开局后可在设置中调整。'));
    const options = levels.map(([key,label,desc])=>{
      const button = add(difficulty,label,()=>select(key),'level');
      if (key==='standard') button.append(element('em','','推荐'));
      button.append(element('small','',desc));
      return button;
    });
    let selected;
    function select(key) {
      selected = key;
      options.forEach((button,i)=>button.setAttribute('aria-pressed',String(levels[i][0]===key)));
    }
    add(difficulty,'确认开工  →',()=>{
      if (shouldConfirmNew() && !window.confirm(START_TEXT.confirmReplace)) return;
      panel.setDifficulty(selected);
      difficulty.close();
      finish({action:'start'});
    },'confirm-build');
    function start() {
      select(panel.difficulty);
      difficulty.showModal();
      onChooseDifficulty?.();
      options[levels.findIndex(([key])=>key===selected)].focus();
    }
    const preview = element('aside','mode-preview');
    preview.setAttribute('aria-hidden','true');
    const dock = element('div','mode-dock');
    actions.replaceWith(dock);
    dock.append(actions,preview);
    function entry(cls,name,sub,detail,art,run) {
      const button = add(actions,name,run,cls);
      button.append(element('small','',sub));
      button.setAttribute('aria-description',detail);
      const show = () => {
        preview.replaceChildren(element('strong','',name),element('p','',detail));
        preview.style.setProperty('--art','url(/assets/game/img/'+art+'.webp)');
        overlay.dataset.preview = art;
      };
      const hide = () => { delete overlay.dataset.preview; };
      button.onpointerenter = e => { if(e.pointerType==='mouse') show(); };
      button.onpointerleave = button.onblur = hide;
      button.onfocus = () => { if(button.matches(':focus-visible')) show(); };
      button.onclick = hide;
      if (cls === 'cover-brief' || cls === 'judge-entry') {
        button.append(element('span','touch-summary',cls === 'cover-brief' ? '从挖土到验收，体验关键剧情。' : '亲自派工，按成绩冲击排行榜。'));
      }
      return button;
    }
    function renderModes() {
      actions.replaceChildren();
      const save = live || readSave().state;
      let sub = '完整经营 · 999 天建设之旅';
      if (save) {
        const ids = Object.keys(save.packages);
        const total = ids.reduce((sum,id)=>sum+packageWu(save,id),0);
        const progress = ids.every(id=>save.packages[id].doneDay) ? 100 : Math.min(99,Math.round(save.stats.wuDone/total*100));
        sub = '第 '+save.day+' 天 · 进度 '+progress+'% · '+levels.find(([key])=>key===panel.difficulty)[1];
      }
      const main = entry('cover-primary cover-build',save?'继续建设':'开始建设',sub,
        '调度队伍、控制预算、应对台风，在 999 天内交付校园。进度自动保存。','blueprint',
        save?()=>finish({action:'continue'}):start);
      main.append(element('i','','→'));
      const quick = entry('cover-brief','快速体验','剧情精选 · 约 3 分钟',
        '亲手挖下第一铲土，决定防台方案，一路体验到竣工验收。不影响正式存档。','groundbreaking',()=>chapter('brief'));
      if (!save) quick.append(element('em','','初次推荐'));
      entry('judge-entry','限时挑战','210 天评星 · 约 8 分钟',
        '亲自调度，不开放托管。按基础进度、安全、收支和节气表现评星。成绩计入本机榜单，不影响正式存档。','truss',()=>chapter(JUDGE_CHAPTER.id));
      if (save) add(actions,'重新开始',start,'restart-build');
    }
    renderModes();
    if (saveError) hero.append(element('div','title-save-error',saveError));
    add(nav,'校园漫游',()=>finish({action:'viewer'}));
    const archive = sheet('典藏馆');
    const archiveOpener = add(nav,'典藏馆',()=>archive.showModal());
    if (chapters.length) {
      const picker = createChapterPicker(overlay, chapters, chapter);
      picker.addEventListener('click',()=>archive.close(),true);
      archive.append(picker);
    }
    add(archive,FILM_TEXT.watch,()=>{archive.close();film.open(archiveOpener);});
    archive.append(element('p','','校石题字'));
    for (const item of stones.slice().reverse()) archive.append(element('blockquote','',item.text));
    if (!stones.length) archive.append(element('blockquote','','完成校园建设后，你的题字会收藏在这里。'));
    add(nav,'设置',()=>onSettings?.(renderModes));
    const stone = element('div', 'cover-stone');
    stone.append(element('span', '', '校石题字'), document.createTextNode(stones.at(-1)?.text || '楼记得'));
    const comparison = element('div', 'cover-switch');
    comparison.setAttribute('role', 'group');
    comparison.setAttribute('aria-label', '同机位开工与竣工对照');
    const first = add(comparison, '开工', () => compare(0));
    const track = element('input','campus-reveal');
    track.type='range';
    track.min=0;
    track.max=100;
    track.setAttribute('aria-label','拖动对照开工与竣工');
    track.title='拖动看校园变化';
    comparison.append(track);
    const last = add(comparison, '竣工', () => compare(100));
    const split = element('div','cover-split');
    split.setAttribute('aria-hidden','true');
    content.append(split);
    function compare(percent) {
      track.value=percent;
      overlay.style.setProperty('--reveal',percent+'%');
      overlay.classList.toggle('comparing',percent>0 && percent<100);
      first.setAttribute('aria-pressed',String(percent===0));
      last.setAttribute('aria-pressed',String(percent===100));
      track.setAttribute('aria-valuetext',percent===0?'开工':percent===100?'竣工':'左侧竣工，右侧开工');
    }
    track.oninput=()=>compare(Number(track.value));
    track.addEventListener('input',()=>overlay.classList.add('still-campus'));
    comparison.addEventListener('click',()=>overlay.classList.add('still-campus'));
    compare(100);
    foot.append(stone, comparison);
    document.body.appendChild(overlay);
    document.getElementById('ui').style.display = 'none';
  });
}
