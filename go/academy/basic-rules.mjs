import {
  BLACK,
  WHITE,
  calculateAreaScore,
  createEmptyBoard,
  createGame,
  finishScoring,
  getGroupStones,
  passTurn,
  playStone,
  redoMove,
  resumeAfterScoring,
  undoMove
} from '../core.mjs';
import { starLines } from '../board-grid.mjs';
import { createBoardLesson } from './board-lesson.mjs?v=board-exercise-groups-1';
import { createLibertiesLesson } from './liberties-lesson.mjs?v=liberty-exercise-groups-1';
import { createCaptureLesson } from './capture-lesson.mjs?v=capture-atari-prune-1';
import { createSuicideLesson } from './suicide-lesson.mjs?v=suicide-exercise-groups-1';
import { createPendingPreview, loadEditorDirectoryBank } from './pending-directory.mjs?v=capture-atari-1';
import { editorDirectoryEntries } from './editor-bank.mjs?v=score-directory-1';
import { libertyPosition } from './liberties-schema.mjs';
import scoreBank from './score-bank.mjs?v=score-manual-practice-1';
import { createPassLesson } from './pass-lesson.mjs?v=practice-prompt-1';
import { createScoreLesson } from './score-lesson.mjs?v=manual-count-empty-points-1';
import { createPracticeLesson } from './practice-lesson.mjs?v=move-ko-1';
import { defaultKomi, loadGoSettings } from '../settings.mjs';

const boardElement = document.getElementById('lessonBoard');
const turnDot = document.getElementById('lessonTurnDot');
const turnText = document.getElementById('lessonTurnText');
const boardHint = document.getElementById('lessonBoardHint');
const counter = document.getElementById('lessonCounter');
const feedback = document.getElementById('lessonFeedback');
const title = document.getElementById('lessonTitle');
const intro = document.getElementById('lessonIntro');
const focus = document.getElementById('lessonFocus');
const task = document.getElementById('lessonTask');
const options = document.getElementById('lessonOptions');
const explanation = document.getElementById('ruleExplanation');
const progressText = document.getElementById('progressText');
const progressFill = document.getElementById('progressFill');
const passButton = document.getElementById('lessonPassButton');
const undoButton = document.getElementById('lessonUndoButton');
const blackCaptures = document.getElementById('lessonBlackCaptures');
const whiteCaptures = document.getElementById('lessonWhiteCaptures');
const scorePanel = document.getElementById('lessonScorePanel');
const blackScoreText = document.getElementById('lessonBlackScore');
const whiteScoreText = document.getElementById('lessonWhiteScore');
const neutralScoreText = document.getElementById('lessonNeutralScore');
const confirmScoreButton = document.getElementById('lessonConfirmScore');
const resumeButton = document.getElementById('lessonResume');
const resultText = document.getElementById('lessonScoreResult');
const lessonCoordinates = document.getElementById('lessonCoordinates');
const rulesLayout = document.querySelector('.rules-layout');
const mobileCourseBack = document.getElementById('mobileCourseBack');
const mobileLayout = window.matchMedia('(max-width: 680px)');
let mobileCourseView = 'catalog';

const LESSONS = [
  {
    id: 'board', title: '棋盘与落子', focus: '规则理解与空间观察',
    intro: '围棋棋盘用字母和数字标记交叉点，棋子落在交叉点上。黑方先行，双方轮流落一子；落下的棋子不会移动。',
    task: '用坐标描述棋子位置，再观察黑白双方的落子顺序。',
    explanation: '同一个交叉点只能有一颗棋子。落子后，后续变化只会通过提子改变棋盘。',
    setup: () => createGame(9)
  },
  {
    id: 'liberties', title: '气与棋串', focus: '观察局部连接关系',
    intro: '棋子上下左右相邻的空交叉点叫作“气”。同色棋子上下左右连接成棋串后，共享这整块棋串的气。',
    task: '点击黑棋棋串，观察它包含几颗棋子、共有几口气；再点白棋比较。',
    explanation: '斜角相邻不算连接。棋串的气是整组共享的空点，不是每颗棋子各自单独计算。',
    setup: () => {
      const board = createEmptyBoard(9);
      for (const [row, col, color] of [
        [4, 3, BLACK], [4, 4, BLACK], [3, 3, WHITE], [3, 4, WHITE],
        [4, 2, WHITE], [4, 5, WHITE], [6, 4, BLACK], [6, 5, BLACK], [7, 5, WHITE]
      ]) board[row][col] = color;
      return createGame(9, { board, turn: BLACK });
    }
  },
  {
    id: 'capture', title: '打吃与提子', focus: '观察条件变化与结果',
    intro: '当一整块对方棋串的最后一口气被占据，这块棋串就被提走。提的是整块棋串，不只是最后那颗棋子。',
    task: '白棋只剩一口气。找出并占住它的最后一口气，观察白棋被提走。',
    explanation: '先找出棋串，再数它的气。落子前预测结果，落子后检查棋盘是否与预测一致。',
    setup: () => createGame(9, { board: capturePuzzle(), turn: BLACK })
  },
  {
    id: 'suicide', title: '禁入点', focus: '判断落子成立的条件',
    intro: '在本系统采用的规则中，不能下出让自己整块棋串无气、又没有提掉对方棋子的着法。',
    task: '选择一个练习情境，然后尝试目标交叉点。先预测是否合法，再观察规则检查结果。',
    explanation: '若落子同时提掉对方棋串，落子后腾出的空点会成为己方的气，因此那不是自杀着。',
    setup: () => createGame(9)
  },
  {
    id: 'pass', title: '停着与终局', focus: '区分回合结束与对局结束',
    intro: '“停着”表示本方这一回合不落子，并把行棋权交给对方。只有双方连续停着，才进入终局数子；一次停着并不结束棋局。',
    task: '先停着一次，再由另一方落子，观察连续停着计数被清零。之后双方连续停着，进入数子阶段。',
    explanation: '终局数子时还要确认死棋。若双方对死活有争议，可以恢复对弈继续处理。',
    setup: () => createGame(9)
  },
  {
    id: 'score', title: '数子与胜负', focus: '比较地盘并作出判断',
    intro: '本系统采用中国数子法：计算棋盘上的棋子与被一方单独包围的空点。双方都接触到的中立点不计，白方另加所选贴目。',
    task: '观察棋子、围空、中立点和贴目，再练习确认死棋和比较胜负。',
    explanation: '死棋需要从终局局面中移除后再数子。提子数不另加到中国数子法的面积分中。',
    setup: () => createGame(9)
  },
  {
    id: 'practice', title: '综合练习', focus: '观察、预测、验证与说明',
    intro: '把基础规则连起来使用：选择落点前先看棋串和气，落子后检查提子与回合变化，最后用停着进入数子。',
    task: '在空棋盘上完成一段短局。至少下四手，再让双方连续停着，进入终局数子并查看结果。',
    explanation: '每一手都可以问自己：这手是否合法？改变了哪些棋串的气？下一步会发生什么？',
    setup: () => createGame(9)
  }
];

let lesson = LESSONS[0];
let game = lesson.setup();
window.addEventListener('go-get-lesson-position', event => {
  event.detail.game = game;
  if (lesson.id === 'capture') {
    const target = captureLesson.playTarget();
    if (target && game.board[target[0]][target[1]] === WHITE) event.detail.captureTarget = target;
  }
});
let variant = 'forbidden';
let selectedGroup = new Set();
let highlightedLiberties = new Set();
let excludedLiberties = new Set();
let libertyArrows = null;
let incorrectPoint = null;
let incorrectDescription = '选择错误';
let highlightedBoardFeatures = { horizontal: null, vertical: null, border: false, intersections: new Set(), coordinates: new Set() };
let deadStones = new Set();
let highlightedTerritory = new Map();
let finalScore = null;
let lessonKomi = defaultKomi(9);
let practiceFreePlay = false;
let practiceFreeSettings = null;
const boardLesson = createBoardLesson({
  setBoard({ size, board, turn = BLACK, game: lessonGame, selected, liberties, notLiberties, incorrect, highlights }) {
    game = lessonGame || createGame(size, { board, turn });
    selectedGroup = selected || new Set();
    highlightedLiberties = liberties || new Set();
    excludedLiberties = notLiberties || new Set();
    incorrectPoint = incorrect;
    highlightedBoardFeatures = highlights || { horizontal: null, vertical: null, border: false, intersections: new Set(), coordinates: new Set() };
    render();
  },
  setFeedback: showFeedback
});
const libertiesLesson = createLibertiesLesson({
  setBoard({ size, board, turn = BLACK, selected, liberties, notLiberties, arrows, incorrect }) {
    game = createGame(size, { board, turn });
    selectedGroup = selected;
    highlightedLiberties = liberties;
    excludedLiberties = notLiberties || new Set();
    libertyArrows = arrows || null;
    incorrectPoint = incorrect;
    highlightedBoardFeatures = { horizontal: null, vertical: null, border: false, intersections: new Set(), coordinates: new Set() };
    render();
  },
  setFeedback: showFeedback
});
const captureLesson = createCaptureLesson({
  setBoard({ size, board, turn = BLACK, game: lessonGame, selected, liberties, focus, incorrect }) {
    game = lessonGame || createGame(size, { board, turn });
    selectedGroup = selected || new Set();
    highlightedLiberties = liberties || new Set();
    excludedLiberties = new Set();
    incorrectPoint = incorrect;
    highlightedBoardFeatures = { horizontal: null, vertical: null, border: false, intersections: focus || new Set(), coordinates: new Set() };
    render();
  },
  setFeedback: showFeedback
});
function setRuleLessonBoard({ size, board, turn = BLACK, game: lessonGame, selected, liberties, incorrect, highlights, markedDead, territory, incorrectDescription: description = '选择错误' }) {
  game = lessonGame || createGame(size, { board, turn });
  selectedGroup = selected || new Set();
  highlightedLiberties = liberties || new Set();
  excludedLiberties = new Set();
  libertyArrows = null;
  incorrectPoint = incorrect;
  incorrectDescription = description;
  deadStones = markedDead || new Set();
  highlightedTerritory = territory || new Map();
  highlightedBoardFeatures = highlights || { horizontal: null, vertical: null, border: false, intersections: new Set(), coordinates: new Set() };
  render();
}
const suicideLesson = createSuicideLesson({ setBoard: setRuleLessonBoard, setFeedback: showFeedback });
const pendingPreviews = Object.fromEntries([
  ['board', 'board', boardLesson, 'boardLessonContent', 'boardLessonControls', 'board'],
  ['liberties', 'liberties', libertiesLesson, 'libertyContent', 'libertyControls', 'liberty'],
  ['capture', 'capture', captureLesson, 'captureContent', 'captureControls', 'capture'],
  ['suicide', 'suicide', suicideLesson, 'suicideContent', 'suicideControls', 'suicide']
].map(([id, course, lessonInstance, contentId, controlsId, prefix]) => {
  const selectors = {};
  if (course === 'suicide') {
    selectors.practices = document.getElementById(`${prefix}PracticeExample`);
  }
  if (course === 'suicide') selectors.demos = document.getElementById('suicideDemoExample');
  return [id, createPendingPreview({
    course, file: `${course}-bank.mjs`, content: document.getElementById(contentId),
    controls: document.getElementById(controlsId),
    containers: Object.fromEntries(['demos', 'practices', 'quizzes'].map(type =>
      [type, document.getElementById(`${prefix}${type[0].toUpperCase()}${type.slice(1)}`)])),
    selectors, practiceGroupSelector: ['board', 'liberties', 'capture'].includes(course) ? document.getElementById(`${prefix}PracticeExample`) : null,
    quizGroupSelector: course === 'suicide' ? document.getElementById(`${prefix}QuizExample`) : null,
    lesson: lessonInstance, setBoard: setRuleLessonBoard, setFeedback: showFeedback,
    released: lessonInstance.publishedPositions || []
  })];
}));
const passLesson = createPassLesson({
  setBoard(state) {
    setRuleLessonBoard(state);
    turnDot.hidden = Boolean(state.scoring || state.finished);
    if (state.scoring) turnText.textContent = '数子阶段';
    else if (state.finished) turnText.textContent = '模拟终局';
  },
  setFeedback: showFeedback
});
const scoreLesson = createScoreLesson({
  async loadManualCountBoard() {
    const workspace = await loadEditorDirectoryBank('score', 'score-bank.mjs');
    const items = editorDirectoryEntries(workspace || scoreBank, 'practices', 'score');
    const item = items.find(entry => entry.group === 'practices:4' && entry.number === 1);
    if (!item) throw new Error('题库中缺少人工手动数子练习棋局。');
    return libertyPosition(item.position, 9).board;
  },
  setBoard(state) {
    setRuleLessonBoard(state);
    turnDot.hidden = true;
    turnText.textContent = '数子示意';
  },
  setFeedback: showFeedback
});
window.addEventListener('focus', () => { void scoreLesson.refreshManualCount(); });
if (typeof window.BroadcastChannel === 'function') {
  const scoreBankChanges = new window.BroadcastChannel('go-editor-bank-changes');
  scoreBankChanges.addEventListener('message', event => {
    if (event.data?.course === 'score') void scoreLesson.refreshManualCount();
  });
}
pendingPreviews.score = createPendingPreview({
  course: 'score', file: 'score-bank.mjs', content: document.getElementById('scoreContent'),
  controls: document.getElementById('scoreControls'),
  containers: Object.fromEntries(['demos', 'practices', 'quizzes'].map(type =>
    [type, document.getElementById(`score${type[0].toUpperCase()}${type.slice(1)}`)])),
  lesson: scoreLesson, released: scoreLesson.publishedPositions,
  setBoard(state) {
    setRuleLessonBoard(state);
    turnDot.hidden = true;
    turnText.textContent = '棋谱预览';
  },
  setFeedback: showFeedback
});
const practiceLesson = createPracticeLesson({
  setBoard(state) {
    setRuleLessonBoard(state);
    turnDot.hidden = Boolean(state.scoring || state.finished);
    if (state.scoring) turnText.textContent = '数子阶段（示意）';
    else if (state.finished) turnText.textContent = '模拟终局';
  },
  setFeedback: showFeedback
});

for (const button of document.querySelectorAll('[data-lesson]')) {
  button.addEventListener('click', () => selectLesson(button.dataset.lesson));
}
passButton.addEventListener('click', handlePass);
undoButton.addEventListener('click', () => {
  if (!undoMove(game)) return;
  clearScoringMarks();
  render();
  showFeedback('已撤销上一步。');
});
document.getElementById('lessonResetButton').addEventListener('click', resetLesson);
mobileCourseBack.addEventListener('click', () => {
  Object.values(pendingPreviews).forEach(preview => preview.leave());
  boardLesson.leave();
  libertiesLesson.leave();
  captureLesson.leave();
  suicideLesson.leave();
  passLesson.leave();
  scoreLesson.leave();
  practiceLesson.leave();
  mobileCourseView = 'catalog';
  updateMobileCourseView();
  const currentLessonButton = document.querySelector('.lesson-nav-item.is-current');
  if (currentLessonButton) currentLessonButton.focus();
});
document.getElementById('practiceFreeButton').addEventListener('click', () => {
  practiceFreeSettings = practiceLesson.getSettings();
  practiceLesson.leave();
  practiceFreePlay = true;
  resetLesson();
});
document.getElementById('practiceReturnButton').addEventListener('click', () => {
  practiceFreePlay = false;
  resetLesson();
});
if (mobileLayout.addEventListener) mobileLayout.addEventListener('change', updateMobileCourseView);
else mobileLayout.addListener(updateMobileCourseView);
confirmScoreButton.addEventListener('click', () => {
  if (!game.scoring) return;
  finalScore = calculateAreaScore(game.board, game.size, deadStones, lessonKomi);
  finishScoring(game);
  render();
  showFeedback(formatScore(finalScore), 'success');
});
resumeButton.addEventListener('click', () => {
  if (!resumeAfterScoring(game)) return;
  clearScoringMarks();
  render();
  showFeedback('已恢复对弈，可以继续处理棋局。');
});

function selectLesson(id) {
  const next = LESSONS.find(item => item.id === id);
  if (!next) return;
  if (next === lesson && mobileLayout.matches) {
    mobileCourseView = 'lesson';
    updateMobileCourseView();
    mobileCourseBack.focus();
    return;
  }
  Object.values(pendingPreviews).forEach(preview => preview.leave());
  boardLesson.leave();
  libertiesLesson.leave();
  captureLesson.leave();
  suicideLesson.leave();
  passLesson.leave();
  scoreLesson.leave();
  practiceLesson.leave();
  lesson = next;
  practiceFreePlay = false;
  variant = next.options?.[0]?.id || '';
  mobileCourseView = 'lesson';
  updateMobileCourseView();
  resetLesson();
  if (mobileLayout.matches) mobileCourseBack.focus();
}

function updateMobileCourseView() {
  rulesLayout.classList.remove('is-mobile-catalog', 'is-mobile-lesson');
  if (!mobileLayout.matches) return;
  rulesLayout.classList.add(mobileCourseView === 'lesson' ? 'is-mobile-lesson' : 'is-mobile-catalog');
}

function resetLesson() {
  const isBoard = lesson.id === 'board';
  const isLiberties = lesson.id === 'liberties';
  const isCapture = lesson.id === 'capture';
  const isSuicide = lesson.id === 'suicide';
  const isPass = lesson.id === 'pass';
  const isScore = lesson.id === 'score';
  const isPractice = lesson.id === 'practice';
  const isPracticeInteractive = isPractice && !practiceFreePlay;
  const isInteractive = isBoard || isLiberties || isCapture || isSuicide || isPass || isScore || isPracticeInteractive;
  document.getElementById('legacyLessonContent').hidden = isInteractive;
  document.getElementById('boardLessonContent').hidden = !isBoard;
  document.getElementById('libertyContent').hidden = !isLiberties;
  document.getElementById('captureContent').hidden = !isCapture;
  document.getElementById('suicideContent').hidden = !isSuicide;
  document.getElementById('passContent').hidden = !isPass;
  document.getElementById('scoreContent').hidden = !isScore;
  document.getElementById('practiceContent').hidden = !isPracticeInteractive;
  document.getElementById('practiceFreeBack').hidden = !isPractice || !practiceFreePlay;
  document.getElementById('scoreSummary').hidden = true;
  document.getElementById('practiceSummary').hidden = true;
  document.getElementById('lessonGameControls').hidden = isInteractive;
  document.getElementById('boardLessonControls').hidden = !isBoard;
  document.getElementById('libertyControls').hidden = !isLiberties;
  document.getElementById('captureControls').hidden = !isCapture;
  document.getElementById('suicideControls').hidden = !isSuicide;
  document.getElementById('passControls').hidden = !isPass;
  document.getElementById('scoreControls').hidden = !isScore;
  document.getElementById('practiceControls').hidden = !isPracticeInteractive;
  lessonCoordinates.hidden = !isInteractive && !isPractice;
  boardElement.parentElement.classList.toggle('has-liberty-coordinates', isInteractive || isPractice);
  game = lesson.setup(variant);
  if (isPractice) {
    const settings = practiceFreePlay ? practiceFreeSettings : loadGoSettings();
    if (practiceFreePlay) game = createGame(settings.size);
    lessonKomi = settings.komi;
  }
  selectedGroup = new Set();
  highlightedLiberties = new Set();
  excludedLiberties = new Set();
  libertyArrows = null;
  incorrectPoint = null;
  incorrectDescription = '选择错误';
  turnDot.hidden = false;
  highlightedBoardFeatures = { horizontal: null, vertical: null, border: false, intersections: new Set(), coordinates: new Set() };
  deadStones = new Set();
  highlightedTerritory = new Map();
  finalScore = null;
  renderContent();
  render();
  if (isBoard) boardLesson.enter();
  else if (isLiberties) libertiesLesson.enter();
  else if (isCapture) captureLesson.enter();
  else if (isSuicide) suicideLesson.enter();
  else if (isPass) passLesson.enter();
  else if (isScore) scoreLesson.enter();
  else if (isPracticeInteractive) practiceLesson.enter();
  else showFeedback(initialFeedback());
}

function renderContent() {
  const index = LESSONS.indexOf(lesson);
  title.textContent = lesson.title;
  intro.textContent = lesson.intro;
  focus.textContent = lesson.focus;
  task.textContent = lesson.task;
  explanation.innerHTML = `<strong>规则要点</strong><br>${lesson.explanation}`;
  counter.textContent = `${String(index + 1).padStart(2, '0')} / ${String(LESSONS.length).padStart(2, '0')}`;
  progressText.textContent = `第 ${index + 1} 节 / 共 ${LESSONS.length} 节`;
  progressFill.style.width = `${((index + 1) / LESSONS.length) * 100}%`;
  boardHint.textContent = lesson.id === 'board' || lesson.id === 'practice' ? '9 路自由练习' : '9 路示例局面';
  passButton.hidden = !['pass', 'score', 'practice'].includes(lesson.id);
  options.replaceChildren();
  for (const option of lesson.options || []) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = option.label;
    button.setAttribute('aria-pressed', String(option.id === variant));
    button.addEventListener('click', () => {
      variant = option.id;
      resetLesson();
      updateMobileCourseView();
    });
    options.append(button);
  }
  document.querySelectorAll('[data-lesson]').forEach(button => {
    button.classList.toggle('is-current', button.dataset.lesson === lesson.id);
    button.setAttribute('aria-current', button.dataset.lesson === lesson.id ? 'step' : 'false');
  });
}

function initialFeedback() {
  if (lesson.id === 'score') return '双方已停着。观察当前分区，再试着标记白棋为死棋。';
  if (lesson.id === 'liberties') return '点击任一棋子，查看它所在棋串的共同气。';
  if (lesson.id === 'capture') return '轮到黑方；白棋仅剩 E4 一口气。';
  return '选择棋盘交叉点开始练习。';
}

function handlePass() {
  if (game.finished || game.scoring || !passTurn(game)) return;
  selectedGroup.clear();
  highlightedLiberties.clear();
  render();
  showFeedback(game.scoring
    ? '双方连续停着，已进入终局数子。死棋确认后再计算胜负。'
    : `${colorName(game.moves.at(-1).color)}方停着；现在轮到${colorName(game.turn)}方。`);
}

function handlePoint(row, col) {
  if (pendingPreviews[lesson.id]?.active) return;
  if (game.scoring) {
    toggleDeadGroup(row, col);
    render();
    showFeedback('死棋标记已更新，确认结果前可以继续调整。');
    return;
  }
  if (game.finished) return;

  if (lesson.id === 'board') {
    boardLesson.handlePoint(row, col);
    return;
  }

  if (lesson.id === 'liberties') {
    libertiesLesson.handlePoint(row, col);
    return;
  }

  if (lesson.id === 'capture') {
    captureLesson.handlePoint(row, col);
    return;
  }
  if (lesson.id === 'suicide') {
    suicideLesson.handlePoint(row, col);
    return;
  }
  if (lesson.id === 'pass') {
    passLesson.handlePoint(row, col);
    return;
  }
  if (lesson.id === 'score') {
    scoreLesson.handlePoint(row, col);
    return;
  }
  if (lesson.id === 'practice' && !practiceFreePlay) {
    practiceLesson.handlePoint(row, col);
    return;
  }
  const capturedBefore = game.captures[game.turn];
  const movingColor = game.turn;
  if (!playStone(game, row, col)) {
    showFeedback('这手不合法。先检查交叉点是否已占用，以及棋串落子后是否还有气。');
    return;
  }

  const captured = game.captures[movingColor] - capturedBefore;
  render();
  if (lesson.id === 'board') {
    showFeedback(`落子完成。现在轮到${colorName(game.turn)}方；棋子留在刚才的交叉点。`);
  } else if (lesson.id === 'capture' && captured > 0) {
    showFeedback(`正确，白方整串被提走，共 ${captured} 子。` , 'success');
  } else if (lesson.id === 'capture') {
    showFeedback('这手合法，但还没有提子。可以重置本节，再找白棋的最后一口气。');
  } else if (lesson.id === 'practice' && game.moves.filter(move => !move.pass).length >= 4) {
    showFeedback('已完成四手合法落子。还可以继续练习，或双方停着后进入数子。', 'success');
  } else {
    showFeedback('落子合法。观察这手棋怎样改变相邻棋串的气。');
  }
}

function toggleDeadGroup(row, col) {
  const group = getGroupStones(game.board, row, col);
  if (!group.length) return;
  const keys = group.map(({ row: groupRow, col: groupCol }) => `${groupRow},${groupCol}`);
  const remove = keys.every(key => deadStones.has(key));
  for (const key of keys) {
    if (remove) deadStones.delete(key);
    else deadStones.add(key);
  }
}

function clearScoringMarks() {
  deadStones.clear();
  finalScore = null;
  selectedGroup.clear();
  highlightedLiberties.clear();
  incorrectPoint = null;
}

function renderBoard() {
  boardElement.replaceChildren();
  lessonCoordinates.replaceChildren();
  boardElement.style.setProperty('--size', game.size);
  boardElement.setAttribute('aria-label', `${game.size} 路基础规则练习棋盘`);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('go-grid');
  svg.setAttribute('viewBox', '0 0 1000 1000');
  svg.setAttribute('aria-hidden', 'true');
  const margin = 40;
  const step = (1000 - margin * 2) / (game.size - 1);
  for (let index = 0; index < game.size; index += 1) {
    const offset = margin + index * step;
    appendLine(svg, margin, offset, 1000 - margin, offset);
    appendLine(svg, offset, margin, offset, 1000 - margin);
  }
  if (highlightedBoardFeatures.grid) {
    for (let index = 0; index < game.size; index += 1) {
      const offset = margin + index * step;
      appendFeatureLine(svg, margin, offset, 1000 - margin, offset);
      appendFeatureLine(svg, offset, margin, offset, 1000 - margin);
    }
  }
  if (highlightedBoardFeatures.horizontal !== null) {
    const offset = margin + highlightedBoardFeatures.horizontal * step;
    appendFeatureLine(svg, margin, offset, 1000 - margin, offset);
  }
  if (highlightedBoardFeatures.vertical !== null) {
    const offset = margin + highlightedBoardFeatures.vertical * step;
    appendFeatureLine(svg, offset, margin, offset, 1000 - margin);
  }
  if (highlightedBoardFeatures.border) {
    const border = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    border.setAttribute('x', margin);
    border.setAttribute('y', margin);
    border.setAttribute('width', 1000 - margin * 2);
    border.setAttribute('height', 1000 - margin * 2);
    border.setAttribute('fill', 'none');
    border.setAttribute('stroke', '#e45745');
    border.setAttribute('stroke-width', '14');
    border.setAttribute('stroke-dasharray', '24 15');
    border.setAttribute('opacity', '.78');
    svg.append(border);
  }
  const starPoints = starLines(game.size);
  const stars = ['board', 'liberties', 'capture', 'suicide', 'pass', 'score', 'practice'].includes(lesson.id)
    ? starPoints.flatMap(row => starPoints.map(col => [row, col]))
    : starPoints.map(point => [point, point]);
  for (const [row, col] of stars) {
    const star = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    star.setAttribute('cx', margin + col * step);
    star.setAttribute('cy', margin + row * step);
    star.setAttribute('r', '8');
    star.setAttribute('fill', '#3d3324');
    svg.append(star);
  }
  const highlightedCoordinateColumns = new Set();
  const highlightedCoordinateRows = new Set();
  for (const point of highlightedBoardFeatures.coordinates || []) {
    const [row, col] = point.split(',').map(Number);
    highlightedCoordinateColumns.add(col);
    highlightedCoordinateRows.add(row);
  }
  const coordinateColumns = highlightedBoardFeatures.coordinateColumns || highlightedCoordinateColumns;
  const coordinateRows = highlightedBoardFeatures.coordinateRows || highlightedCoordinateRows;
  for (let index = 0; index < game.size; index += 1) {
    const position = `${4 + (92 * index / (game.size - 1))}%`;
    if (['board', 'liberties', 'capture', 'suicide', 'pass', 'score', 'practice'].includes(lesson.id)) {
      const columnClass = coordinateColumns.has(index) ? 'is-highlighted' : '';
      const rowClass = coordinateRows.has(index) ? 'is-highlighted' : '';
      addBoardCoordinate(coordinateName(index), position, '-10px', columnClass);
      addBoardCoordinate(coordinateName(index), position, 'calc(100% + 10px)', columnClass);
      addBoardCoordinate(String(game.size - index), '-10px', position, rowClass);
      addBoardCoordinate(String(game.size - index), 'calc(100% + 10px)', position, rowClass);
    } else {
      addBoardCoordinate(coordinateName(index), position, '1.2%', 'file-coordinate');
      addBoardCoordinate(String(game.size - index), '1.2%', position, 'rank-coordinate');
    }
  }
  boardElement.append(svg);

  const liberties = new Map([...highlightedLiberties].map((point, index) => [point, index + 1]));
  for (let row = 0; row < game.size; row += 1) {
    for (let col = 0; col < game.size; col += 1) {
      const key = `${row},${col}`;
      const stone = game.board[row][col];
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'intersection lesson-intersection';
      button.style.left = `${4 + (92 * col / (game.size - 1))}%`;
      button.style.top = `${4 + (92 * row / (game.size - 1))}%`;
      const featurePoint = highlightedBoardFeatures.intersections?.has(key);
      const tigerPoint = highlightedBoardFeatures.tigerIntersections?.has(key);
      const countedPoint = highlightedBoardFeatures.countedIntersections?.has(key);
      const forbiddenPoint = highlightedBoardFeatures.forbiddenIntersections?.has(key);
      const owner = highlightedTerritory.get(key);
      const ownerLabel = owner === BLACK ? '黑方空点' : owner === WHITE ? '白方空点' : owner === 'neutral' ? '中立点' : '';
      button.setAttribute('aria-label', `${coordinateName(col)} ${game.size - row}${stone ? `，${colorName(stone)}棋${deadStones.has(key) ? '，标记死棋' : ''}` : ', 空位'}${ownerLabel ? `，${ownerLabel}` : ''}${selectedGroup.has(key) ? '，目标棋串' : ''}${liberties.has(key) ? `，第 ${liberties.get(key)} 口气` : ''}${featurePoint ? `，${countedPoint ? '已计数' : tigerPoint ? '虎口' : forbiddenPoint ? '白方禁入点' : '重点交叉点'}` : ''}${key === incorrectPoint ? `，${incorrectDescription}` : ''}`);
      if (featurePoint) button.classList.add('lesson-feature-point');
      if (tigerPoint) button.classList.add('lesson-tiger-point');
      if (countedPoint) button.classList.add('lesson-counted-point');
      if (excludedLiberties.has(key)) button.setAttribute('aria-description', '斜向相邻，不算气');
      if (selectedGroup.has(key)) button.classList.add('group-selected');
      if (deadStones.has(key)) button.classList.add('dead-selected');
      button.disabled = game.finished || (game.scoring ? !stone : false);
      button.addEventListener('click', () => handlePoint(row, col));

      if (stone) {
        const stoneElement = document.createElement('span');
        stoneElement.className = `stone ${stone === BLACK ? 'black-stone' : 'white-stone'}`;
        button.append(stoneElement);
      }
      if (owner && !stone) {
        const areaMark = document.createElement('span');
        areaMark.className = `score-area-mark ${owner === BLACK ? 'score-area-black' : owner === WHITE ? 'score-area-white' : 'score-area-neutral'}`;
        areaMark.setAttribute('aria-hidden', 'true');
        button.append(areaMark);
      }
      if (game.lastMove?.row === row && game.lastMove?.col === col) {
        const lastMark = document.createElement('span');
        lastMark.className = `last-mark${stone === BLACK ? ' on-black' : ''}`;
        button.append(lastMark);
      }
      if (liberties.has(key) && !stone) {
        const liberty = document.createElement('span');
        liberty.className = 'liberty-mark';
        liberty.textContent = liberties.get(key);
        liberty.setAttribute('aria-hidden', 'true');
        button.append(liberty);
      }
      if (key === incorrectPoint) {
        const wrongMark = document.createElement('span');
        wrongMark.className = 'liberty-wrong-mark';
        wrongMark.textContent = '×';
        wrongMark.setAttribute('aria-hidden', 'true');
        button.append(wrongMark);
      }
      if (excludedLiberties.has(key)) {
        const excludedMark = document.createElement('span');
        excludedMark.className = 'liberty-not-mark';
        excludedMark.textContent = '×';
        excludedMark.setAttribute('aria-hidden', 'true');
        button.append(excludedMark);
      }
      if (deadStones.has(key)) {
        const deadMark = document.createElement('span');
        deadMark.className = 'dead-mark';
        deadMark.textContent = '×';
        button.append(deadMark);
      }
      boardElement.append(button);
    }
  }
  if (lesson.id === 'liberties' && libertyArrows) renderLibertyArrows(margin, step);
}

function renderLibertyArrows(margin, step) {
  const namespace = 'http://www.w3.org/2000/svg';
  const overlay = document.createElementNS(namespace, 'svg');
  overlay.classList.add('liberty-arrow-layer');
  overlay.setAttribute('viewBox', '0 0 1000 1000');
  overlay.setAttribute('aria-hidden', 'true');
  const defs = document.createElementNS(namespace, 'defs');
  for (const [name, color] of [['green', '#087c62'], ['red', '#c83d3d']]) {
    const marker = document.createElementNS(namespace, 'marker');
    for (const [attribute, value] of Object.entries({
      id: `liberty-arrow-head-${name}`, viewBox: '0 0 10 10', refX: '9', refY: '5',
      markerWidth: '3.5', markerHeight: '3.5', orient: 'auto'
    })) marker.setAttribute(attribute, value);
    const head = document.createElementNS(namespace, 'path');
    head.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
    head.setAttribute('fill', color);
    marker.append(head);
    defs.append(marker);
  }
  overlay.append(defs);
  for (const [points, name, color] of [
    [libertyArrows.liberties, 'green', '#087c62'],
    [libertyArrows.diagonals, 'red', '#c83d3d']
  ]) {
    for (const point of points) {
      const [row, col] = point.split(',').map(Number);
      const [fromRow, fromCol] = libertyArrows.origins.get(point);
      const dx = col - fromCol;
      const dy = row - fromRow;
      const length = Math.hypot(dx, dy);
      const start = 0.43 / length;
      const end = 1 - 0.24 / length;
      const arrow = document.createElementNS(namespace, 'line');
      for (const [attribute, value] of Object.entries({
        x1: margin + (fromCol + dx * start) * step,
        y1: margin + (fromRow + dy * start) * step,
        x2: margin + (fromCol + dx * end) * step,
        y2: margin + (fromRow + dy * end) * step,
        stroke: color, 'stroke-width': step * 0.065, 'stroke-linecap': 'round',
        'marker-end': `url(#liberty-arrow-head-${name})`
      })) arrow.setAttribute(attribute, value);
      arrow.classList.add('liberty-arrow', `liberty-arrow-${name}`);
      overlay.append(arrow);
    }
  }
  boardElement.append(overlay);
}

function renderScore() {
  scorePanel.hidden = !game.scoring && !game.finished;
  if (scorePanel.hidden) return;
  const score = calculateAreaScore(game.board, game.size, deadStones, lessonKomi);
  document.getElementById('lessonKomi').textContent = `白贴 ${score.komi} 目`;
  blackScoreText.textContent = `${score.blackArea} 目`;
  whiteScoreText.textContent = `${score.whiteArea} + ${score.komi.toFixed(1)} = ${score.whiteScore.toFixed(1)} 目`;
  neutralScoreText.textContent = `${score.neutralPoints} 目`;
  resultText.hidden = !finalScore;
  resultText.textContent = finalScore ? formatScore(finalScore) : '';
  confirmScoreButton.hidden = !game.scoring;
  resumeButton.hidden = !game.scoring;
}

function appendLine(svg, x1, y1, x2, y2) {
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  line.setAttribute('x1', x1);
  line.setAttribute('y1', y1);
  line.setAttribute('x2', x2);
  line.setAttribute('y2', y2);
  line.setAttribute('stroke', '#59492f');
  line.setAttribute('stroke-width', '2.2');
  svg.append(line);
}

function appendFeatureLine(svg, x1, y1, x2, y2) {
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  line.setAttribute('x1', x1);
  line.setAttribute('y1', y1);
  line.setAttribute('x2', x2);
  line.setAttribute('y2', y2);
  line.setAttribute('stroke', '#e45745');
  line.setAttribute('stroke-width', '14');
  line.setAttribute('stroke-linecap', 'round');
  line.setAttribute('opacity', '.72');
  svg.append(line);
}

function addBoardCoordinate(text, left, top, className) {
  const label = document.createElement('span');
  label.className = `board-coordinate ${className}`;
  label.textContent = text;
  label.style.left = left;
  label.style.top = top;
  label.setAttribute('aria-hidden', 'true');
  (lesson.id === 'liberties' ? lessonCoordinates : boardElement).append(label);
}

function showFeedback(text, state = '') {
  feedback.textContent = text;
  feedback.className = `rule-note${state ? ` ${state}` : ''}`;
}

function coordinateName(col) {
  return String.fromCharCode(65 + col + (col >= 8 ? 1 : 0));
}

function colorName(color) {
  return color === BLACK ? '黑' : '白';
}

function formatScore(score) {
  if (!score.winner) return `和棋：黑 ${score.blackScore.toFixed(1)} 目，白 ${score.whiteScore.toFixed(1)} 目。`;
  return `${colorName(score.winner)}方胜 ${score.difference.toFixed(1)} 目（黑 ${score.blackScore.toFixed(1)}，白 ${score.whiteScore.toFixed(1)}，含 ${score.komi.toFixed(1)} 贴目）。`;
}

function capturePuzzle() {
  const board = createEmptyBoard(9);
  board[4][4] = WHITE;
  board[3][4] = BLACK;
  board[4][3] = BLACK;
  board[4][5] = BLACK;
  return board;
}

function scoringPuzzle() {
  const board = createEmptyBoard(9);
  for (const [row, col] of [[0, 1], [1, 0], [1, 2], [2, 1]]) board[row][col] = BLACK;
  board[8][8] = WHITE;
  const position = createGame(9, { board });
  passTurn(position);
  passTurn(position);
  return position;
}

function render() {
  const index = LESSONS.indexOf(lesson);
  renderBoard();
  renderScore();
  turnDot.className = `turn-dot ${game.turn === BLACK ? 'black-turn' : 'white-turn'}`;
  turnText.textContent = lesson.id === 'liberties' ? '观察与练习' : game.scoring ? '终局数子' : game.finished ? '本节完成' : `${colorName(game.turn)}方行棋`;
  boardHint.textContent = `${game.size} 路练习棋盘`;
  counter.textContent = `${String(index + 1).padStart(2, '0')} / ${String(LESSONS.length).padStart(2, '0')}`;
  progressText.textContent = `第 ${index + 1} 节 / 共 ${LESSONS.length} 节`;
  progressFill.style.width = `${((index + 1) / LESSONS.length) * 100}%`;
  blackCaptures.textContent = game.captures[BLACK];
  whiteCaptures.textContent = game.captures[WHITE];
  undoButton.disabled = !game.history.length || game.finished;
  passButton.disabled = !['pass', 'score', 'practice'].includes(lesson.id) || game.scoring || game.finished;
  scorePanel.hidden = !game.scoring && !game.finished;
  document.querySelectorAll('[data-lesson]').forEach(button => {
    button.classList.toggle('is-current', button.dataset.lesson === lesson.id);
    button.setAttribute('aria-current', button.dataset.lesson === lesson.id ? 'step' : 'false');
  });
}

resetLesson();
