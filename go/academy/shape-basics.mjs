import { BLACK, WHITE, createEmptyBoard, createGame, getGroupInfo, playStone, undoMove } from '../core.mjs';
import { createStringsLesson } from './strings-lesson.mjs?v=strings-exercise-groups-1';
import { createConnectionLesson } from './connection-lesson.mjs?v=connection-exercise-groups-1';
import { createCutLesson } from './cut-lesson.mjs?v=cut-exercise-groups-1';
import { createEyeLesson } from './eye-lesson.mjs?v=eye-exercises-1';
import { createShapeStudyLesson } from './shape-study-lesson.mjs?v=life-exercise-groups-2';
import { createKoLesson } from './ko-lesson.mjs?v=ko-exercise-groups-1';
import { createPracticeLesson } from './practice-lesson.mjs?v=move-ko-1';
import lifeMetadata from './life-bank.mjs?v=board-six-1';
import { libertyPosition, validatePosition } from './liberties-schema.mjs';
import { loadStoredLibertiesBank } from './liberties-storage.mjs';
import { createPendingPreview } from './pending-directory.mjs?v=lesson-sidebar-1';

let lifeCornerPosition;
let lifeCornerError = '';
try {
  const metadata = { ...lifeMetadata, demos: lifeMetadata.demos.slice(0, 1), practices: [], quizzes: [] };
  const bank = await loadStoredLibertiesBank(metadata, new URL('./life-bank.mjs', import.meta.url), value => {
    if (value.demos[0]?.label !== '角上的双眼' || !value.demos[0].steps?.[0]) throw new Error('题库缺少角上的双眼棋局。');
    validatePosition(value.demos[0].steps[0], '角上的双眼', false, false);
    return value;
  });
  lifeCornerPosition = libertyPosition(bank.demos[0].steps[0], 9).board;
} catch (error) {
  lifeCornerError = `角上的双眼棋局加载失败：${error.message}`;
}

const boardElement = document.getElementById('shapeBoard');
const turnDot = document.getElementById('shapeTurnDot');
const turnText = document.getElementById('shapeTurnText');
const boardHint = document.getElementById('shapeBoardHint');
const turnLabel = document.getElementById('shapeTurnLabel');
const counter = document.getElementById('shapeCounter');
const feedback = document.getElementById('shapeFeedback');
const title = document.getElementById('shapeTitle');
const intro = document.getElementById('shapeIntro');
const focus = document.getElementById('shapeFocus');
const task = document.getElementById('shapeTask');
const options = document.getElementById('shapeOptions');
const explanation = document.getElementById('shapeExplanation');
const progress = document.getElementById('shapeProgress');
const progressFill = document.getElementById('shapeProgressFill');
const blackCaptures = document.getElementById('shapeBlackCaptures');
const whiteCaptures = document.getElementById('shapeWhiteCaptures');
const undoButton = document.getElementById('shapeUndoButton');

const LESSONS = [
  {
    id: 'strings', title: '棋串结构', focus: '识别连接关系',
    intro: '同色棋子通过上下左右相邻连成一块，称为棋串。斜角相邻不是直接连接。',
    task: '点击棋盘上的黑棋或白棋，查看它属于哪一块棋串，以及整块棋串共有几口气。',
    explanation: '一块棋串可以包含多颗棋子；判断气时，要看整块棋串边界上的所有空点。',
    setup: () => createGame(9, { board: boardFrom([[4, 3, BLACK], [4, 4, BLACK], [3, 3, WHITE], [3, 4, WHITE], [4, 2, WHITE], [4, 5, WHITE], [6, 4, BLACK], [6, 5, BLACK], [7, 5, WHITE]]) })
  },
  {
    id: 'connect', title: '连接点', focus: '比较连接前后的棋串',
    intro: '两块棋之间如果留下一个空点，落子连接后可能合成同一块棋串。连接会改变棋串数量，也会合并它们的气。',
    task: '黑棋在 D5 与 F5 分开。试着在中间的 E5 落子，把两颗黑棋连成一块。',
    explanation: '先分别点击两颗黑棋，确认它们各自是一块；再落在 E5，检查连接后的棋串大小和气。',
    setup: () => createGame(9, { board: boardFrom([[4, 3, BLACK], [4, 5, BLACK]]), turn: BLACK })
  },
  {
    id: 'cut', title: '分断与断点', focus: '发现关键连接位置',
    intro: '两块棋之间的空点可能是连接点，也可能成为对手分断它们的关键位置。占住这个点，会阻止双方在此处直接连接。',
    task: '白方在 E5 落子，观察它如何占住黑棋 D5 与 F5 之间的连接点。',
    explanation: '局部是否已经连接，要按上下左右逐点判断；不能只凭棋子看起来靠得近就认为相连。',
    setup: () => createGame(9, { board: boardFrom([[4, 3, BLACK], [4, 5, BLACK]]), turn: WHITE })
  },
  {
    id: 'eye', title: '眼点与眼形', focus: '识别棋子围出的内部空间',
    intro: '一块棋串围住的内部空点可以形成眼点。眼形描述的是棋子与空点形成的局部结构。',
    task: '点击中央 E5 眼点，观察它的四个相邻交叉点。',
    explanation: '眼形是重要的棋形观察对象，但看到一个眼点并不能单独证明整块棋已经活棋；还要结合整块棋及周围条件判断。',
    setup: () => createGame(9)
  },
  {
    id: 'life', title: '双眼与经典眼形', focus: '认识双眼与眼内空间',
    intro: '比较角、边、中的双眼和经典眼形。',
    task: '观察眼点、眼内空间和相连的棋串。',
    explanation: '判断死活要结合先后手、连接、气和真假眼。',
    setup: () => createGame(9)
  },
  {
    id: 'ko', title: '打劫', focus: '理解重复局面的限制',
    intro: '观察提劫、禁止立即回提和隔手后回提。',
    task: '观察单劫，练习判断回提时机。',
    explanation: '单劫不能立即回提，但之后仍需根据局面判断是否合法。',
    setup: () => createGame(9)
  },
  {
    id: 'observe', title: '综合观察', focus: '由形状推断连接与变化',
    intro: '观察棋子分布后，先区分已连接的棋串、尚未连接的棋块和可能被占据的连接点。',
    task: '分别点击两颗黑棋，确认它们属于不同棋串；然后尝试在 E5 连接，并观察棋串变化。',
    explanation: '准确描述“现在是什么形”，再推演“落一手后会变成什么”，是继续学习死活与手筋的基础。',
    setup: () => createGame(9, { board: boardFrom([[4, 3, BLACK], [4, 5, BLACK], [3, 4, WHITE], [6, 2, BLACK], [6, 3, BLACK], [7, 3, WHITE]]), turn: BLACK })
  }
];

let lesson = LESSONS[0];
let variant = 'line';
let game = lesson.setup(variant);
window.addEventListener('go-get-lesson-position', event => { event.detail.game = game; });
let selectedGroup = new Set();
let highlightedLiberties = new Set();
let emphasizedLiberties = new Set();
let focusedPoints = new Set();
let tigerPoints = new Set();
let incorrectPoint = null;
let incorrectDescription = '选择错误';
function setInteractiveBoard({ size, board, turn = BLACK, game: lessonGame, selected, liberties, emphasizedLiberties: emphasized, focus: highlighted, highlights, incorrect, incorrectDescription: description = '选择错误' }) {
  game = lessonGame || createGame(size, { board, turn });
  selectedGroup = selected || new Set();
  highlightedLiberties = liberties || new Set();
  emphasizedLiberties = emphasized || new Set();
  focusedPoints = highlighted || highlights?.intersections || new Set();
  tigerPoints = highlights?.tigerIntersections || new Set();
  incorrectPoint = incorrect || null;
  incorrectDescription = description;
  render();
}
const stringsLesson = createStringsLesson({ setBoard: setInteractiveBoard, setFeedback: showFeedback });
const connectionLesson = createConnectionLesson({ setBoard: setInteractiveBoard, setFeedback: showFeedback });
const cutLesson = createCutLesson({ setBoard: setInteractiveBoard, setFeedback: showFeedback });
const eyeLesson = createEyeLesson({ setBoard: setInteractiveBoard, setFeedback: showFeedback });
const patternLesson = createShapeStudyLesson({ kind: 'pattern', setBoard: setInteractiveBoard, setFeedback: showFeedback });
const lifeLesson = createShapeStudyLesson({
  kind: 'life', cornerPosition: lifeCornerPosition, cornerError: lifeCornerError,
  setBoard: setInteractiveBoard, setFeedback: showFeedback
});
const koLesson = createKoLesson({ setBoard: setInteractiveBoard, setFeedback: showFeedback });
const koReviewLesson = createPracticeLesson({ course: 'ko', setBoard: setInteractiveBoard, setFeedback: showFeedback });
const koPendingPreview = createPendingPreview({
  course: 'ko', file: 'ko-bank.mjs', content: document.getElementById('koContent'),
  controls: document.getElementById('koControls'),
  containers: {
    demos: document.getElementById('koDemos'),
    practices: document.getElementById('koPractices'),
    quizzes: document.getElementById('koQuizzes')
  },
  practiceGroupSelector: document.getElementById('koPracticeExample'),
  quizGroupSelector: document.getElementById('koQuizExample'),
  lesson: koLesson, setBoard: setInteractiveBoard, setFeedback: showFeedback,
  released: koLesson.publishedPositions || []
});
const lifePendingPreview = createPendingPreview({
  course: 'life', file: 'life-bank.mjs', content: document.getElementById('lifeContent'),
  controls: document.getElementById('lifeControls'),
  containers: {
    demos: document.getElementById('lifeDemos'),
    practices: document.getElementById('lifePractices'),
    quizzes: document.getElementById('lifeQuizzes')
  },
  practiceGroupSelector: document.getElementById('lifePracticeExample'),
  quizGroupSelector: document.getElementById('lifeQuizExample'),
  lesson: lifeLesson, recordContainer: document.getElementById('shapeSidebar'),
  setBoard: setInteractiveBoard, setFeedback: showFeedback
});
const interactiveIds = ['strings', 'connect', 'cut', 'eye', 'life', 'ko'];
let activeKoPart = 'lesson';
function switchKoPart(next) {
  if (activeKoPart === next) return;
  const size = game.size;
  const previousControls = document.getElementById(next === 'review' ? 'koControls' : 'koReviewControls');
  const currentControls = document.getElementById(next === 'review' ? 'koReviewControls' : 'koControls');
  if (next === 'review') {
    koPendingPreview.leave();
    koLesson.leave();
    document.querySelectorAll('#koContent [data-mode][aria-pressed="true"]').forEach(button => button.setAttribute('aria-pressed', 'false'));
    document.querySelectorAll('#koContent .liberty-example-picker').forEach(picker => { picker.hidden = true; });
    document.getElementById('koPracticeNavigation').hidden = true;
    document.getElementById('koQuestion').replaceChildren();
    document.getElementById('koPracticePrompt').textContent = '选择一道练习，观察提劫和回提。';
    koReviewLesson.enter({ boardSize: size });
  } else {
    koReviewLesson.leave();
    document.querySelectorAll('#koReviewContent [data-mode][aria-pressed="true"]').forEach(button => button.setAttribute('aria-pressed', 'false'));
    document.getElementById('koReviewQuestion').replaceChildren();
    document.getElementById('koReviewPrompt').textContent = '选择一道综合练习，按步骤操作。';
    koLesson.enter();
    document.querySelector(`#koControls [data-board-size="${size}"]`).click();
  }
  for (const setting of ['volume', 'speed']) {
    const source = previousControls.querySelector(`[data-setting="${setting}"]`);
    const target = currentControls.querySelector(`[data-setting="${setting}"]`);
    target.value = source.value;
    if (setting === 'speed') target.dispatchEvent(new Event('input'));
  }
  const previousVoice = previousControls.querySelector('[data-action="voice"]');
  const currentVoice = currentControls.querySelector('[data-action="voice"]');
  if (previousVoice.getAttribute('aria-pressed') !== currentVoice.getAttribute('aria-pressed')) currentVoice.click();
  activeKoPart = next;
  document.getElementById('koControls').hidden = next !== 'lesson';
  document.getElementById('koReviewControls').hidden = next !== 'review';
}
document.getElementById('koReviewContent').addEventListener('click', event => {
  if (event.target.closest('button[data-mode], button[data-action]')) switchKoPart('review');
}, true);
document.getElementById('koContent').addEventListener('click', event => {
  if (event.target.closest('button[data-mode], button[data-action]')) switchKoPart('lesson');
}, true);
document.getElementById('koContent').addEventListener('change', event => {
  if (event.target.closest('select')) switchKoPart('lesson');
}, true);
const connectionParts = {
  connection: { lesson: connectionLesson, content: document.getElementById('connectionContent'), controls: document.getElementById('connectionControls') },
  pattern: { lesson: patternLesson, content: document.getElementById('patternContent'), controls: document.getElementById('patternControls') }
};
let activeConnectionPart = 'connection';

document.getElementById('connectionCourse').addEventListener('click', event => {
  const button = event.target.closest('button[data-mode], button[data-action]');
  if (!button) return;
  const next = button.closest('#patternContent') ? 'pattern' : 'connection';
  if (next === activeConnectionPart) return;

  const previous = connectionParts[activeConnectionPart];
  const current = connectionParts[next];
  previous.lesson.leave();
  for (const selected of previous.content.querySelectorAll('[data-mode][aria-pressed="true"]')) {
    selected.setAttribute('aria-pressed', 'false');
  }
  for (const picker of previous.content.querySelectorAll('.liberty-example-picker')) picker.hidden = true;
  previous.content.querySelector('.liberty-question').replaceChildren();
  previous.content.querySelector('.board-lesson-prompt').textContent = next === 'pattern'
    ? '选择一道练习，寻找合法的连接点。' : '选择一道练习。';

  current.lesson.enter();
  for (const setting of ['volume', 'speed']) {
    const source = previous.controls.querySelector(`[data-setting="${setting}"]`);
    const target = current.controls.querySelector(`[data-setting="${setting}"]`);
    target.value = source.value;
    if (setting === 'speed') target.dispatchEvent(new Event('input'));
  }
  const sourceVoice = previous.controls.querySelector('[data-action="voice"]');
  const targetVoice = current.controls.querySelector('[data-action="voice"]');
  if (sourceVoice.getAttribute('aria-pressed') !== targetVoice.getAttribute('aria-pressed')) targetVoice.click();
  const sourceSize = previous.controls.querySelector('[data-setting="board-size"]');
  const targetSize = current.controls.querySelector('[data-setting="board-size"]');
  if (sourceSize.value !== targetSize.value) {
    targetSize.value = sourceSize.value;
    targetSize.dispatchEvent(new Event('change'));
  }
  activeConnectionPart = next;
  previous.controls.hidden = true;
  current.controls.hidden = false;
}, true);
window.addEventListener('pagehide', () => {
  stringsLesson.leave();
  connectionLesson.leave();
  cutLesson.leave();
  eyeLesson.leave();
  patternLesson.leave();
  lifeLesson.leave();
  koLesson.leave();
  koReviewLesson.leave();
});

for (const button of document.querySelectorAll('[data-shape-lesson]')) {
  button.addEventListener('click', () => selectLesson(button.dataset.shapeLesson));
}
options.addEventListener('click', event => {
  const button = event.target.closest('[data-variant]');
  if (!button) return;
  variant = button.dataset.variant;
  resetLesson();
});
undoButton.addEventListener('click', () => {
  if (!undoMove(game)) return;
  clearHighlights();
  render();
  showFeedback('已撤销上一步。');
});
document.getElementById('shapeResetButton').addEventListener('click', resetLesson);

function selectLesson(id) {
  const next = LESSONS.find(item => item.id === id);
  if (!next) return;
  lifePendingPreview.leave();
  koPendingPreview.leave();
  stringsLesson.leave();
  connectionLesson.leave();
  cutLesson.leave();
  eyeLesson.leave();
  patternLesson.leave();
  lifeLesson.leave();
  koLesson.leave();
  koReviewLesson.leave();
  lesson = next;
  variant = next.options?.[0]?.id || '';
  resetLesson();
}

function resetLesson() {
  const isStrings = lesson.id === 'strings';
  const isConnect = lesson.id === 'connect';
  const isCut = lesson.id === 'cut';
  const isEye = lesson.id === 'eye';
  const isLife = lesson.id === 'life';
  const isKo = lesson.id === 'ko';
  const isInteractive = interactiveIds.includes(lesson.id);
  document.getElementById('shapeLegacyContent').hidden = isInteractive;
  document.getElementById('stringsContent').hidden = !isStrings;
  document.getElementById('connectionCourse').hidden = !isConnect;
  document.getElementById('cutContent').hidden = !isCut;
  document.getElementById('eyeContent').hidden = !isEye;
  document.getElementById('lifeContent').hidden = !isLife;
  document.getElementById('koContent').hidden = !isKo;
  document.getElementById('koReviewContent').hidden = !isKo;
  document.getElementById('shapeGameControls').hidden = isInteractive;
  document.getElementById('stringsControls').hidden = !isStrings;
  document.getElementById('connectionControls').hidden = !isConnect || activeConnectionPart !== 'connection';
  document.getElementById('cutControls').hidden = !isCut;
  document.getElementById('eyeControls').hidden = !isEye;
  document.getElementById('patternControls').hidden = !isConnect || activeConnectionPart !== 'pattern';
  document.getElementById('lifeControls').hidden = !isLife;
  activeKoPart = 'lesson';
  document.getElementById('koControls').hidden = !isKo;
  document.getElementById('koReviewControls').hidden = true;
  boardElement.parentElement.classList.toggle('has-liberty-coordinates', isInteractive);
  game = lesson.setup(variant);
  clearHighlights();
  renderContent();
  render();
  if (isStrings) stringsLesson.enter();
  else if (isConnect) connectionParts[activeConnectionPart].lesson.enter();
  else if (isCut) cutLesson.enter();
  else if (isEye) eyeLesson.enter();
  else if (isLife) lifeLesson.enter();
  else if (isKo) koLesson.enter();
  else showFeedback(initialFeedback());
}

function clearHighlights() {
  selectedGroup = new Set();
  highlightedLiberties = new Set();
  emphasizedLiberties = new Set();
  focusedPoints = new Set();
  tigerPoints = new Set();
  incorrectPoint = null;
  incorrectDescription = '选择错误';
}

function renderContent() {
  const lessonIndex = LESSONS.indexOf(lesson);
  title.textContent = lesson.title;
  intro.textContent = lesson.intro;
  focus.textContent = lesson.focus;
  task.textContent = lesson.task;
  explanation.innerHTML = `<strong>棋形要点</strong><br>${lesson.explanation}`;
  counter.textContent = `${String(lessonIndex + 1).padStart(2, '0')} / ${String(LESSONS.length).padStart(2, '0')}`;
  progress.textContent = `第 ${lessonIndex + 1} 节 / 共 ${LESSONS.length} 节`;
  progressFill.style.width = `${((lessonIndex + 1) / LESSONS.length) * 100}%`;
  options.replaceChildren();
  for (const option of lesson.options || []) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.variant = option.id;
    button.textContent = option.label;
    button.setAttribute('aria-pressed', String(option.id === variant));
    options.append(button);
  }
  document.querySelectorAll('[data-shape-lesson]').forEach(button => {
    button.classList.toggle('is-current', button.dataset.shapeLesson === lesson.id);
    button.setAttribute('aria-current', button.dataset.shapeLesson === lesson.id ? 'step' : 'false');
  });
}

function initialFeedback() {
  if (lesson.id === 'strings') return '点击任一棋子，查看它所在棋串的共同气。';
  return '分别点击两颗黑棋，先判断它们是否相连。';
}

function handlePoint(row, col) {
  if (lesson.id === 'life' && lifePendingPreview.active) return;
  if (lesson.id === 'ko' && koPendingPreview.active) return;
  if (game.finished) return;

  if (lesson.id === 'strings') {
    stringsLesson.handlePoint(row, col);
    return;
  }
  if (lesson.id === 'connect') {
    connectionParts[activeConnectionPart].lesson.handlePoint(row, col);
    return;
  }
  if (lesson.id === 'cut') {
    cutLesson.handlePoint(row, col);
    return;
  }
  if (lesson.id === 'eye') {
    eyeLesson.handlePoint(row, col);
    return;
  }
  if (lesson.id === 'life') {
    lifeLesson.handlePoint(row, col);
    return;
  }
  if (lesson.id === 'ko') {
    (activeKoPart === 'lesson' ? koLesson : koReviewLesson).handlePoint(row, col);
    return;
  }
  if (lesson.id === 'observe' && game.board[row][col]) {
    const info = getGroupInfo(game.board, row, col);
    if (!info.stones.length) {
      showFeedback('这个点没有棋子。请点击棋盘上的一颗棋子观察棋串。');
      return;
    }
    selectedGroup = new Set(info.stones.map(pointKey));
    highlightedLiberties = new Set(info.liberties.map(pointKey));
    render();
    showFeedback(`这是${colorName(game.board[row][col])}方一块棋串，含 ${info.stones.length} 颗棋子、共有 ${info.liberties.length} 口气。`);
    return;
  }

  const targetRow = 4;
  const targetCol = 4;
  if (lesson.id === 'observe' && (row !== targetRow || col !== targetCol)) {
    showFeedback('本例的关键位置是两块棋之间的 E5。');
    return;
  }

  const movingColor = game.turn;
  if (!playStone(game, row, col)) {
    showFeedback('这手不合法。检查目标点是否已占用，以及落子后整块棋是否还有气。');
    return;
  }
  const leftGroup = lesson.id === 'observe' ? getGroupInfo(game.board, 4, 3) : null;
  render();

  if (lesson.id === 'observe') {
    showFeedback(`连接完成：原来分开的黑棋现在成为一块 ${leftGroup.stones.length} 子棋串，共有 ${leftGroup.liberties.length} 口气。`, 'success');
  } else {
    showFeedback(`落子完成。现在轮到${colorName(game.turn)}方；观察直三或曲三周围的气。`);
  }
}

function render() {
  renderBoard();
  const isInteractive = interactiveIds.includes(lesson.id);
  turnDot.hidden = isInteractive;
  turnDot.className = `turn-dot ${game.turn === BLACK ? 'black-turn' : 'white-turn'}`;
  turnText.textContent = isInteractive ? '观察与练习' : `${colorName(game.turn)}方行棋`;
  boardHint.textContent = `${game.size} 路棋形观察`;
  turnLabel.textContent = `${colorName(game.turn)}方行棋`;
  blackCaptures.textContent = game.captures[BLACK];
  whiteCaptures.textContent = game.captures[WHITE];
  undoButton.disabled = game.history.length === 0;
}

function renderBoard() {
  boardElement.replaceChildren();
  boardElement.style.setProperty('--size', game.size);
  boardElement.setAttribute('aria-label', `${game.size} 路棋形基础练习棋盘`);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('go-grid');
  svg.setAttribute('viewBox', '0 0 1000 1000');
  svg.setAttribute('aria-hidden', 'true');
  const margin = 40;
  const step = (1000 - margin * 2) / (game.size - 1);
  for (let index = 0; index < game.size; index += 1) {
    const offset = margin + index * step;
    addLine(svg, margin, offset, 1000 - margin, offset);
    addLine(svg, offset, margin, offset, 1000 - margin);
  }
  const starPoints = game.size === 9 ? [2, 4, 6] : game.size === 13 ? [3, 6, 9] : [3, 9, 15];
  const stars = interactiveIds.includes(lesson.id) ? starPoints.flatMap(row => starPoints.map(col => [row, col])) : starPoints.map(point => [point, point]);
  for (const [row, col] of stars) {
    const star = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    star.setAttribute('cx', margin + col * step);
    star.setAttribute('cy', margin + row * step);
    star.setAttribute('r', '8');
    star.setAttribute('fill', '#3d3324');
    svg.append(star);
  }
  boardElement.append(svg);
  for (let index = 0; index < game.size; index += 1) {
    const position = `${4 + (92 * index / (game.size - 1))}%`;
    if (interactiveIds.includes(lesson.id)) {
      addCoordinate(coordinateName(index), position, '-10px', '');
      addCoordinate(coordinateName(index), position, 'calc(100% + 10px)', '');
      addCoordinate(String(game.size - index), '-10px', position, '');
      addCoordinate(String(game.size - index), 'calc(100% + 10px)', position, '');
    } else {
      addCoordinate(coordinateName(index), position, '1.2%', 'file-coordinate');
      addCoordinate(String(game.size - index), '1.2%', position, 'rank-coordinate');
    }
  }

  const numberedLiberties = new Map([...highlightedLiberties].map((point, index) => [point, index + 1]));
  for (let row = 0; row < game.size; row += 1) {
    for (let col = 0; col < game.size; col += 1) {
      const key = `${row},${col}`;
      const stone = game.board[row][col];
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'intersection lesson-intersection';
      button.style.left = `${4 + (92 * col / (game.size - 1))}%`;
      button.style.top = `${4 + (92 * row / (game.size - 1))}%`;
      button.setAttribute('aria-label', `${coordinateName(col)} ${game.size - row}${stone ? `，${colorName(stone)}棋` : '，空位'}${focusedPoints.has(key) ? tigerPoints.has(key) ? '，虎口' : '，重点位置' : ''}${selectedGroup.has(key) ? '，已圈出' : ''}${highlightedLiberties.has(key) ? lesson.id === 'ko' ? `，第 ${numberedLiberties.get(key)} 口气` : emphasizedLiberties.has(key) ? '，重点气' : '，气' : ''}${incorrectPoint === key ? `，${incorrectDescription}` : ''}`);
      if (selectedGroup.has(key)) button.classList.add('group-selected');
      if (focusedPoints.has(key)) button.classList.add('shape-focus-point');
      if (tigerPoints.has(key)) button.classList.add('shape-tiger-point');
      button.disabled = false;
      button.addEventListener('click', () => handlePoint(row, col));
      if (stone) {
        const stoneElement = document.createElement('span');
        stoneElement.className = `stone ${stone === BLACK ? 'black-stone' : 'white-stone'}`;
        button.append(stoneElement);
      }
      if (lesson.id === 'ko' && game.lastMove?.row === row && game.lastMove?.col === col) {
        const marker = document.createElement('span');
        marker.className = `last-mark${stone === BLACK ? ' on-black' : ''}`;
        button.append(marker);
      }
      if (highlightedLiberties.has(key) && !stone) {
        const marker = document.createElement('span');
        marker.className = 'liberty-mark';
        if (emphasizedLiberties.has(key)) marker.classList.add('liberty-mark-emphasized');
        if (lesson.id === 'ko') marker.textContent = numberedLiberties.get(key);
        marker.setAttribute('aria-hidden', 'true');
        button.append(marker);
      }
      if (incorrectPoint === key) {
        const marker = document.createElement('span');
        marker.className = 'liberty-wrong-mark';
        marker.textContent = '×';
        marker.setAttribute('aria-hidden', 'true');
        button.append(marker);
      }
      boardElement.append(button);
    }
  }
}

function addCoordinate(text, left, top, className) {
  const label = document.createElement('span');
  label.className = `board-coordinate ${className}`;
  label.textContent = text;
  label.style.left = left;
  label.style.top = top;
  label.setAttribute('aria-hidden', 'true');
  boardElement.append(label);
}

function addLine(svg, x1, y1, x2, y2) {
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  line.setAttribute('x1', x1);
  line.setAttribute('y1', y1);
  line.setAttribute('x2', x2);
  line.setAttribute('y2', y2);
  line.setAttribute('stroke', '#59492f');
  line.setAttribute('stroke-width', '2.2');
  svg.append(line);
}

function showFeedback(text, state = '') {
  feedback.textContent = text;
  feedback.className = `rule-note${state ? ` ${state}` : ''}`;
}

function pointKey(point) {
  return `${point.row},${point.col}`;
}

function coordinateName(col) {
  return String.fromCharCode(65 + col + (col >= 8 ? 1 : 0));
}

function colorName(color) {
  return color === BLACK ? '黑' : '白';
}

function boardFrom(stones) {
  const board = createEmptyBoard(9);
  for (const [row, col, color] of stones) board[row][col] = color;
  return board;
}

resetLesson();
