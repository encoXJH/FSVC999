// src/game/ui/term-card.js — 节气卡 / 寻迹线索卡（10-JIEQI §7、§4.4）
// 所有文字用 textContent 写入；判定和数值都在规则层，界面只把读数或接线结果交回去。
import { TERM_CARD_TEXT as T, WIDGET_READOUTS, SEASON_NAMES } from '../data/solar-terms.js';
import { TERM_TASK_TEXT as K } from '../data/term-tasks.js';
import { TRAIL_TEXT } from '../data/trail.js';
import { ECHO_TEXT } from '../data/echo-trial.js';
import { NPCS } from '../data/npcs.js';
import { placeTool, removeLast, wiringComplete } from '../term-tasks.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

export function createTermCard(root, onChoice, { onClose, onTask = null, onWiring = null, onDefer = null, onExpand = null, onHidden = null } = {}) {
  let mask = null, kind = null;
  let wiring = null, pickedTool = null, taskArea = null, submitted = false;
  let minimized = false;
  let expandCurrent = null;   // 当前卡片"从小窗展开"的方法；没有卡片时为 null

  function hide() {
    const had = !!mask;
    if (mask) { mask.remove(); mask = null; kind = null; }
    wiring = null; pickedTool = null; taskArea = null; submitted = false;
    minimized = false;
    expandCurrent = null;
    // 主循环据此清掉"稍后选择"标记；卡片被别的流程关掉时，事件会按正常方式重新弹出。
    if (had) onHidden?.();
  }

  function buildSide(event) {
    const card = event.card;
    const side = el('div', 'term-side');
    if (event.kind === 'trail') {
      side.append(el('div', 'term-name', TRAIL_TEXT.badge), el('div', 'term-no', fill(T.trailNo, card)));
      side.appendChild(el('div', 'term-hou', card.name));
      return side;
    }
    side.dataset.season = card.season;
    side.append(
      el('div', 'term-season', SEASON_NAMES[card.season] || ''),
      el('div', 'term-name', card.name),
      el('div', 'term-no', fill(T.termNo, card)),
    );
    const hou = el('div', 'term-hou');
    hou.appendChild(el('span', 'term-label', T.hou));
    for (const line of card.hou.split('，')) hou.appendChild(el('div', '', line));
    const saying = el('div', 'term-saying');
    saying.append(el('span', 'term-label', T.saying), el('div', '', card.saying));
    side.append(hou, saying);
    return side;
  }

  function showResult(body, answerArea, quiz, picked, guided, taskKind) {
    answerArea.remove();
    const result = el('div', `term-result ${quiz.correct ? 'ok' : 'miss'}`);
    result.setAttribute('role', 'status');
    result.appendChild(el('div', 'term-verdict', quiz.verdict));
    const labels = K[taskKind === 'wiring' ? 'wiring' : 'match'];
    if (quiz.task?.label) {
      const mine = el('div', 'term-picked');
      mine.append(el('span', 'term-label', labels.picked), el('span', '', quiz.task.label));
      result.appendChild(mine);
    } else if (picked) result.appendChild(el('div', 'term-picked', picked));
    if (quiz.task?.summary) result.appendChild(el('div', 'term-task-summary', quiz.task.summary));
    if (quiz.answer && !(quiz.task && quiz.correct)) {
      const answer = el('div', 'term-answer');
      answer.append(el('span', 'term-label', quiz.task ? labels.answer : T.answerLabel), el('span', '', quiz.answer));
      result.appendChild(answer);
    }
    if (quiz.explain) result.appendChild(el('div', 'term-explain', quiz.explain));
    if (quiz.effect && !guided) result.appendChild(el('div', 'term-effect', quiz.effect));
    if (guided || quiz.followUp) result.appendChild(el('div', 'term-followup', guided ? ECHO_TEXT.choiceSaved : quiz.followUp));
    const next = el('button', 'term-next', guided ? ECHO_TEXT.visit : T.next);
    next.addEventListener('click', () => { hide(); onClose?.(); });
    result.appendChild(next);
    body.appendChild(result);
    next.focus?.();
  }

  // 动手题面板：两列按钮（器材 / 端子），状态文字和通电按钮。
  // 接线状态由本组件持有；每次变化都通知主循环，让三维配电箱同步画线和高亮。
  function buildTask(event, card, answerArea, body, guided) {
    const task = card.task;
    // 文字按题目类型取：接线题说"器材、端子、通电"，配位题说"东西、位置、提交"
    const W = K[task.kind === 'wiring' ? 'wiring' : 'match'];
    wiring = {};
    pickedTool = null;
    submitted = false;
    const status = el('div', 'term-task-status');
    status.setAttribute('role', 'status');
    const tools = el('div', 'term-task-tools');
    const terminals = el('div', 'term-task-terminals');
    const toolButtons = new Map(), terminalButtons = new Map();
    const label = (list, id) => list.find((item) => item.id === id)?.label || id;
    const refresh = () => {
      const left = task.terminals.filter((terminal) => !Object.values(wiring).includes(terminal.id)).length;
      status.textContent = left ? fill(W.left, { n: left }) : W.ready;
      for (const tool of task.tools) {
        const placed = wiring[tool.id];
        const { button, note } = toolButtons.get(tool.id);
        button.classList.toggle('placed', !!placed);
        button.classList.toggle('picked', pickedTool === tool.id);
        button.setAttribute('aria-pressed', String(pickedTool === tool.id));
        note.textContent = placed ? `${W.placed} ${label(task.terminals, placed)}` : pickedTool === tool.id ? W.unplaced : tool.note;
      }
      for (const terminal of task.terminals) {
        const holder = Object.keys(wiring).find((toolId) => wiring[toolId] === terminal.id);
        const { button, note } = terminalButtons.get(terminal.id);
        button.classList.toggle('filled', !!holder);
        note.textContent = holder ? label(task.tools, holder) : terminal.note;
        button.disabled = !pickedTool;
      }
      submit.disabled = !wiringComplete(task, wiring);
      onWiring?.(wiring, pickedTool, false);
    };
    const place = (terminalId) => {
      if (!pickedTool) return;
      // 一个端子只接一样器材：后接的顶掉先接的，并明确告诉玩家换了什么
      const holder = Object.keys(wiring).find((toolId) => wiring[toolId] === terminalId);
      notice.textContent = holder ? fill(W.replaced, { terminal: label(task.terminals, terminalId), from: label(task.tools, holder), to: label(task.tools, pickedTool) }) : '';
      wiring = placeTool(task, wiring, pickedTool, terminalId);
      pickedTool = null;
      refresh();
    };
    const notice = el('div', 'term-task-notice');
    notice.setAttribute('role', 'status');
    const clearNotice = () => { notice.textContent = ''; };
    for (const tool of task.tools) {
      const button = el('button', 'term-task-tool');
      const note = el('span', '', tool.note);
      button.append(el('strong', '', tool.label), note);
      button.addEventListener('click', () => { pickedTool = pickedTool === tool.id ? null : tool.id; clearNotice(); refresh(); });
      toolButtons.set(tool.id, { button, note });
      tools.appendChild(button);
    }
    for (const terminal of task.terminals) {
      const button = el('button', 'term-task-terminal');
      const note = el('span', '', terminal.note);
      button.append(el('strong', '', terminal.label), note);
      button.addEventListener('click', () => place(terminal.id));
      terminalButtons.set(terminal.id, { button, note });
      terminals.appendChild(button);
    }
    const actions = el('div', 'term-task-actions');
    const undo = el('button', 'term-task-undo', W.undo);
    undo.addEventListener('click', () => { wiring = removeLast(wiring); pickedTool = null; clearNotice(); refresh(); });
    const reset = el('button', 'term-task-undo', W.reset);
    reset.addEventListener('click', () => { wiring = {}; pickedTool = null; clearNotice(); refresh(); });
    const submit = el('button', 'term-next', W.submit);
    submit.addEventListener('click', () => {
      const result = onTask(event.id, { ...wiring });
      if (!result?.ok) { status.textContent = result?.error || W.incomplete; return; }   // 规则层按题目类型给的报错
      submitted = true;   // 通电后三维配电箱不再接受点选，画线按判定结果上色
      onWiring?.({ ...wiring }, null, true, result.quiz?.task);
      showResult(body, answerArea, result.quiz, '', guided, task.kind);
    });
    actions.append(undo, reset, submit);
    answerArea.append(el('div', 'term-task-goal', `${event.title} · ${K.badge}`), el('p', 'term-task-brief', task.goal), el('p', 'term-task-hint', W.hint),
      el('div', 'term-task-label', W.tools), tools, el('div', 'term-task-label', W.terminals), terminals, notice, status, actions);
    taskArea = { place, pick: (toolId) => { pickedTool = toolId; refresh(); }, current: () => ({ ...wiring }) };
    refresh();
  }

  function show(event) {
    hide();
    kind = event.kind;
    const card = event.card || {};
    mask = el('div');
    mask.id = 'term-mask';
    const guided = event.echoGuided === true;
    // 动手题：只有接线题（惊蛰）卡片退到一侧、三维配电箱留在画面里可以直接点；其余动手题就在卡片上做。
    // 无人演示按选项键作答，不走这里。
    const hasTask = !!card.task && event.taskInteractive !== false;
    const inScene = hasTask && card.task.kind === 'wiring';
    if (inScene) mask.classList.add('task-open');
    const box = el('div', `term-card ${event.kind}${guided ? ' echo-choice' : ''}${card.task ? ' has-task' : ''}${hasTask && !inScene ? ' on-card' : ''}`);
    box.id = 'term-card';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', event.title || '');

    const body = el('div', 'term-body');
    if (guided) {
      body.append(el('div', 'echo-step', ECHO_TEXT.phases.choice), el('h2', 'echo-briefing', ECHO_TEXT.briefing));
    } else if (card.folk) {
      const folk = el('div', 'term-folk');
      folk.append(el('span', 'term-label', T.folk), el('span', '', card.folk));
      body.appendChild(folk);
    }
    const who = el('div', 'term-who');
    who.append(el('span', 'term-subject', card.subject || ''), el('span', '', NPCS[event.speaker]?.call || ''));
    const prompt = el('div', 'term-prompt', event.text || '');
    const answerArea = el('div', 'term-answers');
    body.append(who, prompt, answerArea);

    const choose = (key, picked) => {
      const result = onChoice(event.id, key);
      if (!result?.ok) return;
      if (result.quiz) showResult(body, answerArea, result.quiz, picked, guided);
      else { hide(); onClose?.(); }
    };

    if (hasTask) {
      buildTask(event, card, answerArea, body, guided);
    } else if (card.widget) {
      const widget = card.widget;
      const readout = el('div', 'term-readout');
      const slider = el('input', 'term-slider');
      slider.type = 'range';
      slider.min = String(widget.min);
      slider.max = String(widget.max);
      slider.step = String(widget.step);
      slider.value = String(widget.start);
      slider.setAttribute('aria-label', event.title || '');
      const describe = () => { readout.textContent = WIDGET_READOUTS[widget.readout](Number(slider.value)); };
      slider.addEventListener('input', describe);
      describe();
      const confirm = el('button', 'term-next', T.confirm);
      confirm.addEventListener('click', () => {
        const value = Number(slider.value);
        const option = event.options.find((item) => item.range && value >= item.range[0] && value <= item.range[1]);
        if (option) choose(option.key, WIDGET_READOUTS[widget.readout](value));
      });
      answerArea.append(readout, slider, confirm);
    } else {
      for (const option of event.options || []) {
        const button = el('button', 'term-option');
        button.append(el('span', 'term-key', option.key), el('span', '', option.label));
        button.addEventListener('click', () => choose(option.key, ''));
        answerArea.appendChild(button);
      }
    }

    box.append(buildSide(event), body);

    // "稍后选择"：卡片缩成画面右上角的小窗，遮罩不再拦截鼠标，游戏可以继续操作。
    // 只有玩家能自己作答的普通节气卡提供；惊蛰短章的引导卡、寻迹线索卡、动手题和无人演示不提供。
    const canDefer = !guided && event.kind !== 'trail' && !hasTask && event.taskInteractive !== false;
    let chip = null;
    const minimize = () => {
      minimized = true;
      mask.classList.add('minimized');
      box.hidden = true;
      if (chip) chip.hidden = false;
      onDefer?.(event.id);
    };
    const expand = () => {
      minimized = false;
      mask.classList.remove('minimized');
      box.hidden = false;
      if (chip) chip.hidden = true;
      onExpand?.();   // 展开后卡片重新挡住界面，游戏暂停到作答为止
    };
    expandCurrent = expand;
    if (canDefer) {
      const defer = el('button', 'term-defer', T.defer);
      defer.type = 'button';
      defer.addEventListener('click', minimize);
      body.appendChild(defer);
      chip = el('button', 'term-chip');
      chip.type = 'button';
      chip.hidden = true;
      chip.append(el('span', 'term-chip-name', event.title || ''), el('span', 'term-chip-hint', T.deferHint));
      chip.addEventListener('click', expand);
      mask.appendChild(chip);
    }

    mask.appendChild(box);
    root.appendChild(mask);
    if (guided || event.kind === 'trail') { box.tabIndex = -1; box.focus?.(); }
  }

  // 三维配电箱上的点选：主循环把命中的 { kind, id } 交给这里，与点面板按钮等效。
  function pickInScene(hit) {
    if (!taskArea || submitted || !hit) return false;
    if (hit.kind === 'tool') taskArea.pick(hit.id);
    else if (hit.kind === 'terminal' && pickedTool) taskArea.place(hit.id);
    else return false;
    return true;
  }

  return {
    show, hide, pickInScene,
    // 从小窗展开（玩家点开，或主循环在必须拍板的决定排队时调用）
    expand() { expandCurrent?.(); },
    get kind() { return kind; },
    get visible() { return !!mask; },
    // 缩成小窗后不算"挡住界面"：遮罩不再拦截鼠标，游戏可以照常操作。
    get minimized() { return !!mask && minimized; },
    get taskActive() { return !!taskArea; },
  };
}
