import { quizNarration } from './quiz-narration.mjs';
import { BLACK, WHITE, BOARD_SIZES, createEmptyBoard, createGame, getGroupInfo, passTurn, playStone } from '../core.mjs';
import { defaultKomi, loadGoSettings, saveGoSettings } from '../settings.mjs';

const ring = [];
for (let row = -1; row <= 1; row += 1) {
  for (let col = -1; col <= 1; col += 1) {
    if (row || col) ring.push([row, col, BLACK]);
  }
}
const outerWhite = [];
for (let offset = -1; offset <= 1; offset += 1) {
  outerWhite.push([-2, offset, WHITE], [2, offset, WHITE], [offset, -2, WHITE], [offset, 2, WHITE]);
}
const twoEyeStones = [];
for (let col = -2; col <= 2; col += 1) twoEyeStones.push([-1, col, BLACK], [1, col, BLACK]);
twoEyeStones.push([0, -2, BLACK], [0, 0, BLACK], [0, 2, BLACK]);
const twoEyeTop = Array.from({ length: 5 }, (_, col) => [-2, col - 2, WHITE]);
const twoEyeBottom = Array.from({ length: 5 }, (_, col) => [2, col - 2, WHITE]);
const twoEyeSides = [];
for (let row = -1; row <= 1; row += 1) twoEyeSides.push([row, -3, WHITE], [row, 3, WHITE]);
const edgeStones = [[0, -1, BLACK], [0, 1, BLACK], [1, -1, BLACK], [1, 0, BLACK], [1, 1, BLACK]];
const cornerStones = [[0, 1, BLACK], [1, 0, BLACK], [1, 1, BLACK]];
const cornerTwoEyeStones = [[0, 1, BLACK], [0, 3, BLACK], [1, 0, BLACK], [1, 1, BLACK], [1, 2, BLACK], [1, 3, BLACK]];
const separatedStones = [-2, 2].flatMap(center => ring.map(([row, col]) => [row, col + center, BLACK]));
const separatedWhite = [-3, -2, -1, 1, 2, 3].flatMap(col => [[-2, col, WHITE], [2, col, WHITE]]);
for (let row = -1; row <= 1; row += 1) {
  separatedWhite.push([row, -4, WHITE], [row, 0, WHITE], [row, 4, WHITE]);
}
const separatedEyes = [[0, -2], [0, 2]];

const shapes = {
  center: { stones: ring, eyes: [[0, 0]], seed: [-1, 0] },
  centerSeven: { stones: ring.filter(([row, col]) => row !== -1 || col !== -1), eyes: [[0, 0]], seed: [-1, 0] },
  edge: { origin: 'edge', stones: edgeStones, eyes: [[0, 0]], seed: [1, 0] },
  edgeSurrounded: { origin: 'edge', stones: [...edgeStones, [0, -2, WHITE], [0, 2, WHITE], [1, -2, WHITE], [1, 2, WHITE], [2, -1, WHITE], [2, 0, WHITE], [2, 1, WHITE]], eyes: [[0, 0]], seed: [1, 0] },
  corner: { origin: 'corner', stones: cornerStones, eyes: [[0, 0]], seed: [1, 1] },
  cornerSurrounded: { origin: 'corner', stones: [...cornerStones, [0, 2, WHITE], [1, 2, WHITE], [2, 0, WHITE], [2, 1, WHITE]], eyes: [[0, 0]], seed: [1, 1] },
  cornerTwoEyes: { origin: 'corner', stones: cornerTwoEyeStones, eyes: [[0, 0], [0, 2]], seed: [1, 1] },
  cornerTwoEyesSurrounded: { origin: 'corner', stones: [...cornerTwoEyeStones, [0, 4, WHITE], [1, 4, WHITE], [2, 0, WHITE], [2, 1, WHITE], [2, 2, WHITE], [2, 3, WHITE]], eyes: [[0, 0], [0, 2]], seed: [1, 1] },
  separateLeft: { stones: separatedStones, eyes: separatedEyes, seed: [-1, -2] },
  separateRight: { stones: separatedStones, eyes: separatedEyes, seed: [-1, 2] },
  separateLeftSurrounded: { stones: [...separatedStones, ...separatedWhite], eyes: separatedEyes, seed: [-1, -2] },
  separateRightSurrounded: { stones: [...separatedStones, ...separatedWhite], eyes: separatedEyes, seed: [-1, 2] },
  surrounded: { stones: [...ring, ...outerWhite], eyes: [[0, 0]], seed: [-1, 0] },
  falseEye: {
    stones: [[-1, 0, BLACK], [0, -1, BLACK], [0, 1, BLACK], [1, 0, BLACK],
      [-2, 0, WHITE], [-1, -1, WHITE], [-1, 1, WHITE]],
    eyes: [[0, 0]], seed: [-1, 0]
  },
  falseEdge: {
    origin: 'edge', stones: [[0, -1, BLACK], [0, 1, BLACK], [1, 0, BLACK],
      [1, -1, WHITE], [1, 1, WHITE], [2, 0, WHITE]],
    eyes: [[0, 0]], seed: [1, 0]
  },
  falseCorner: {
    origin: 'corner', stones: [[0, 1, BLACK], [1, 0, BLACK], [0, 2, WHITE], [1, 1, WHITE], [2, 0, WHITE]],
    eyes: [[0, 0]], seed: [0, 1]
  },
  two: { stones: twoEyeStones, eyes: [[0, -1], [0, 1]], seed: [-1, 0] },
  twoTop: { stones: [...twoEyeStones, ...twoEyeTop], eyes: [[0, -1], [0, 1]], seed: [-1, 0] },
  twoTopBottom: { stones: [...twoEyeStones, ...twoEyeTop, ...twoEyeBottom], eyes: [[0, -1], [0, 1]], seed: [-1, 0] },
  twoSurrounded: { stones: [...twoEyeStones, ...twoEyeTop, ...twoEyeBottom, ...twoEyeSides], eyes: [[0, -1], [0, 1]], seed: [-1, 0] }
};

const demos = [
  { label: '认识眼点', steps: [
    { shape: 'center', group: true, text: '圈出的黑棋连成一串，中间围出了一个空点，这个空点叫作眼点。' },
    { shape: 'center', focus: true, group: true, illegal: true, text: '红圈是这串黑棋的一只真眼，也是它的一口气。现在白棋下在这里无气，也不能提子，所以不能落入。' },
    { shape: 'center', focus: true, text: '这只是一个眼点。只有一只眼，并不能保证整串黑棋活棋。' },
    { shape: 'center', focus: [[-1, -1]], text: '再看另一种棋形，可以省去绿圈处这颗角上的黑棋。' },
    { shape: 'centerSeven', focus: true, group: true, illegal: true, text: '少用一颗棋，剩下的七颗黑棋仍连成一串，眼点四周仍是黑棋，白棋现在不能落入。这个局部形状更省子，但一只眼不能保证活棋，实战还要看周围局面。' },
    { shape: 'center', focus: true, group: true, illegal: true, text: '再回到刚才八颗黑棋围出的眼点。黑棋还有外面的气，白棋暂时不能直接下入眼点。' },
    { shape: 'surrounded', focus: true, group: true, text: '再看另一个局面：黑棋外面的气都被白棋占住，只剩红圈里的这一口气。轮到白方。' },
    { shape: 'surrounded', move: [0, 0], focus: true, text: '白棋下入最后一口气，同时提掉八颗黑棋。因为提子后白棋有气，这手合法。这个例子说明，一只眼不能保证活棋。' }
  ] },
  { label: '边和角的眼', steps: [
    { shape: 'edge', focus: true, group: true, illegal: true, text: '在棋盘边上，棋子和边线做成了一个眼点，白棋现在不能落入。' },
    { shape: 'corner', focus: true, group: true, illegal: true, text: '在角上，棋子和角落的边线做成了一个眼点，白棋现在不能落入。' },
    { shape: 'edge', focus: true, group: true, illegal: true, text: '再回到边上：黑棋有一只眼，外面还有气，白棋暂时不能下入眼点。' },
    { shape: 'edgeSurrounded', focus: true, group: true, text: '现在白棋占住了黑棋所有的外气，整串黑棋只剩眼里的最后一口气，轮到白方。' },
    { shape: 'edgeSurrounded', move: [0, 0], focus: true, text: '白棋下入眼点，提掉整串五颗黑棋。提子后白棋有气，这手合法。' },
    { shape: 'corner', focus: true, group: true, illegal: true, text: '再看角上：黑棋有一只眼，外面还有气，白棋暂时不能下入眼点。' },
    { shape: 'cornerSurrounded', focus: true, group: true, text: '白棋占住黑棋所有的外气后，整串黑棋也只剩眼里的最后一口气，轮到白方。' },
    { shape: 'cornerSurrounded', move: [0, 0], focus: true, text: '白棋下入角上的眼点，提掉整串三颗黑棋。边上和角上都一样，一只眼不能保证活棋，还要看外气和后续变化。' }
  ] },
  { label: '两只独立的眼', steps: [
    { shape: 'two', group: true, text: '先看圈出的黑棋：它们上下左右连成同一串。' },
    { shape: 'two', group: true, focus: true, illegal: true, text: '同一串黑棋围住两个分开的眼点。这是经典的活棋形状。接下来看看白棋围住外气后会怎样。' },
    { shape: 'twoTop', group: true, focus: true, text: '黑棋上方的外气被白棋占住。' },
    { shape: 'twoTopBottom', group: true, focus: true, text: '下方的外气也被白棋占住。' },
    { shape: 'twoSurrounded', group: true, focus: true, illegal: true, text: '左右也被白棋围住了，黑棋整串只剩两只眼这两口气。白棋无法下入任何一只眼。' },
    { shape: 'twoSurrounded', group: true, focus: true, illegal: true, text: '即使外面被围住，白棋也不能一手同时填掉两只眼。围棋要活棋，必须有两只独立的眼。' }
  ] },
  { label: '角上的两眼', steps: [
    { shape: 'cornerTwoEyes', focus: true, group: true, text: '在角上，六颗相连的黑棋借助棋盘边界，围出两个分开的眼点。' },
    { shape: 'cornerTwoEyesSurrounded', focus: true, group: true, text: '白棋堵住所有外气，黑棋仍有两只独立的眼。' },
    { shape: 'cornerTwoEyesSurrounded', focus: true, group: true, illegal: true, text: '白棋下入任一眼都会无气，也不能提掉黑棋。本例黑棋凭两只真眼活着。' }
  ] },
  { label: '两块棋各有一眼', steps: [
    { shape: 'separateLeft', focus: true, group: true, text: '左边圈出的黑棋是一串，它围住一个空点。右边还有另一串黑棋。' },
    { shape: 'separateRight', focus: true, group: true, text: '右边圈出的黑棋是另一串。两串各有一眼，不等于同一串有两只眼；后续也可能连接，需要继续观察。' },
    { shape: 'separateLeftSurrounded', focus: true, group: true, text: '白棋堵住两串黑棋的外气，现在每串都只剩眼里的最后一口气。' },
    { shape: 'separateRightSurrounded', focus: true, group: true, moves: [[0, -2]], text: '轮到白方，白棋填掉左边黑棋的最后一口气，提走左边八颗黑棋。右边黑棋还剩眼里的一口气。' },
    { shape: 'separateRightSurrounded', focus: true, group: true, moves: [[0, -2], null], text: '这条示例变化中，假设黑方停一手。右边黑棋仍只剩眼里的一口气。' },
    { shape: 'separateRightSurrounded', focus: true, group: true, moves: [[0, -2], null, [0, 2]], text: '白棋再填掉右边最后一口气，也提走右边八颗黑棋。这只是一种示例变化，实际对局还要看双方应对。' }
  ] },
  { label: '认识假眼', steps: [
    { shape: 'falseEye', focus: true, text: '红圈空点的四邻都是黑棋，但它们并非同一串。上面的黑棋只剩这一口气。' },
    { shape: 'falseEye', move: [0, 0], focus: true, text: '白棋下入并提掉上面的一颗黑棋。这是一个假眼，也叫虚眼的例子：看起来像眼，却不能作为安全的真眼。' },
    { shape: 'falseEdge', focus: true, group: true, text: '接下来看边上的假眼：红圈空点挨着三颗黑棋。本例中下方黑棋只剩红圈这一口气。' },
    { shape: 'falseEdge', focus: true, group: true, moves: [[0, 0]], text: '白棋从边上的空点下入，提掉下方黑棋。边上的眼形也要检查棋串和气。' },
    { shape: 'falseEdge', focus: [[0, 2]], group: true, moves: [[0, 2]], text: '回到初始局面，白棋也可以先从右边打吃，九路棋盘上是 G9。左边的 C9 也可以打吃。' },
    { shape: 'falseEdge', focus: [[0, 0]], group: true, moves: [[0, 2], [0, 0]], text: '如果黑棋在假眼处连接，九路棋盘上是 E9，四颗黑棋连成一串，却只剩左边一口气。' },
    { shape: 'falseEdge', focus: [[0, -2]], group: true, moves: [[0, 2], [0, 0], [0, -2]], text: '白棋占住最后一口气，九路棋盘上是 C9，一次提掉四颗黑棋。' },
    { shape: 'falseEdge', focus: [[0, -2]], group: true, moves: [[0, -2]], text: '再回到初始局面，这次白棋从左边打吃，九路棋盘上是 C9。' },
    { shape: 'falseEdge', focus: true, group: true, moves: [[0, -2], null], text: '这里假设黑方停一手，没有解除打吃。实际对局中黑方也可能选择其他应手。' },
    { shape: 'falseEdge', focus: [[0, 0]], group: true, moves: [[0, -2], null, [0, 0]], text: '白棋下入假眼，九路棋盘上是 E9，提掉下方和左边的两颗黑棋；右边黑棋仍在。' },
    { shape: 'falseCorner', focus: true, group: true, text: '再看角上的假眼：红圈空点挨着两颗黑棋。本例这两颗黑棋都只剩角上这一口气。' },
    { shape: 'falseCorner', focus: true, group: true, moves: [[0, 0]], text: '白棋下在角上，同时提掉两颗黑棋。角上的眼形也不能只看相邻棋子颜色。' }
  ] }
];

const practices = [
  { label: '找盘中眼点', shape: 'center', kind: 'mark', hint: '找黑棋围住的内部空点。', success: '这是黑棋围出的眼点，也是这串黑棋的一口气。' },
  { label: '盘中一眼被吃', shape: 'surrounded', kind: 'capture', hint: '黑棋整串只剩眼里的最后一口气，白棋可以填在哪里提子？', success: '白棋填掉最后一口气，提走整串八颗黑棋。' },
  { label: '找边上眼点', shape: 'edge', kind: 'mark', hint: '从棋盘最上边寻找被黑棋围住的空点。', success: '这个边上的空点被同一串黑棋围住。' },
  { label: '找角上眼点', shape: 'corner', kind: 'mark', hint: '看看左上角的交叉点。', success: '这是角上的眼点，它只有两个棋盘内的相邻位置。' },
  { label: '边上一眼被吃', shape: 'edgeSurrounded', kind: 'capture', hint: '边上黑棋只剩眼里的一口气，白棋填哪里可以提子？', success: '白棋填入边上的眼点，提走整串五颗黑棋。' },
  { label: '角上一眼被吃', shape: 'cornerSurrounded', kind: 'capture', hint: '角上黑棋只剩眼里的一口气，白棋填哪里可以提子？', success: '白棋填入角上的眼点，提走整串三颗黑棋。' },
  { label: '找出两只眼', shape: 'two', kind: 'mark', hint: '同一串黑棋围住了两个互不相邻的内部空点，请都点出来。', success: '这两个分开的眼点都属于同一串黑棋。' },
  { label: '找角上的两眼', shape: 'cornerTwoEyesSurrounded', kind: 'mark', hint: '沿棋盘上边，找到同一串黑棋围住的两个空点。', success: '角上的两个眼点属于同一串黑棋，白棋不能下入任何一眼提子。' },
  { label: '两串各有一眼', shape: 'separateLeftSurrounded', kind: 'capture', targets: [[0, -2]],
    prompt: '轮到白方，请提掉左边的一串黑棋。', hint: '两串黑棋没有连在一起，左边一串只剩自己的眼点这一口气。', success: '白棋提掉左边一串黑棋；右边是另一串，仍在棋盘上。' },
  { label: '识别假眼', shape: 'falseEye', kind: 'capture', hint: '看四邻黑棋是否连通，哪颗黑棋只剩中间一口气？白棋试着提掉它。', success: '白棋提掉一颗黑棋，这个看似眼点的位置可以被白棋下入，是假眼的一个例子。' },
  { label: '识别边上假眼', shape: 'falseEdge', kind: 'capture', hint: '边上空点下方的黑棋只剩这一口气，白棋能从哪里提子？', success: '白棋下入边上的假眼，提掉下方一颗黑棋。' },
  { label: '识别角上假眼', shape: 'falseCorner', kind: 'capture', hint: '角上空点旁的两颗黑棋都只剩这一口气。', success: '白棋下入角上的假眼，同时提掉两颗黑棋。' }
];

const quizzes = [
  { label: '眼与气', shape: 'center', question: '红圈的眼点，算不算围住它的这串黑棋的一口气？',
    answers: ['算，它是相邻的空交叉点', '不算，只有外面的空点才是气'], correct: 0,
    explanation: '眼点是与棋串相邻的空点，因此也是这串棋的气。' },
  { label: '一眼活了吗', shape: 'surrounded', question: '图中黑棋只有红圈这一口气。能仅凭有一只眼就认为它已经活了吗？',
    answers: ['不能，白棋可以填入提掉黑棋', '能，有一只眼就一定活'], correct: 0,
    explanation: '本例白棋填入最后一口气会同时提子，因此落子合法。' },
  { label: '边角眼点', shape: 'corner', question: '角上的空点有几个棋盘内上下左右相邻的位置？',
    answers: ['四个', '两个'], correct: 1, explanation: '角上只有两个棋盘内的相邻位置。' },
  { label: '边上一只眼', shape: 'edgeSurrounded', question: '边上黑棋只剩红圈这一口气，白棋可以下入提子吗？',
    answers: ['不可以，眼点永远不能下', '可以，落子会提掉整串黑棋'], correct: 1,
    explanation: '白棋填掉最后一口气，同时提掉黑棋，因此这手合法。' },
  { label: '两只独立的眼', shape: 'twoSurrounded', question: '本例两只分开的眼属于同一串黑棋。白棋能一手填满两只眼提掉它吗？',
    answers: ['不能，一手只能落在一个交叉点', '能，一颗白棋可以同时占两个点'], correct: 0,
    explanation: '本例两个眼点彼此分开，白棋下入一处时黑棋还有另一口气。' },
  { label: '角上的两眼', shape: 'cornerTwoEyesSurrounded', question: '图中角上的两只眼属于同一串黑棋，白棋能下入一眼提掉它吗？',
    answers: ['能，角上的眼都可以下入', '不能，黑棋还有另一只眼的气'], correct: 1,
    explanation: '白棋下入任一眼都不能提掉黑棋，自己也无气，所以不能落子。' },
  { label: '各有一眼', shape: 'separateLeftSurrounded', question: '图中两串没有连在一起的黑棋各有一眼，等于一串棋有两只眼吗？',
    answers: ['不等于，每串各自只有一眼', '等于，它们都是黑棋'], correct: 0,
    explanation: '两串的气要分别计算。本例两串各只剩一口气，白棋可以先提掉其中一串。' },
  { label: '四邻都是黑棋', shape: 'falseEye', question: '红圈四邻都是黑棋，就一定是安全的眼点吗？',
    answers: ['一定是', '不一定，还要检查连接与气'], correct: 1,
    explanation: '本例上方黑棋只剩红圈一口气，白棋可下入提子。' },
  { label: '边上假眼', shape: 'falseEdge', question: '图中白棋能下入边上的红圈吗？',
    answers: ['能，可以提掉下方黑棋', '不能，红圈挨着黑棋就是安全的眼'], correct: 0,
    explanation: '下方黑棋只剩红圈这一口气，白棋下入时会提掉它。' },
  { label: '角上假眼', shape: 'falseCorner', question: '图中白棋下在角上的红圈，会怎样？',
    answers: ['不能落子', '同时提掉旁边两颗黑棋'], correct: 1,
    explanation: '两颗黑棋都只剩角上这一口气，白棋下入时可同时提子。' }
];

const exerciseGroups = [
  { practices: [0, 1], quizzes: [0, 1] },
  { practices: [2, 3, 4, 5], quizzes: [2, 3] },
  { practices: [6], quizzes: [4] },
  { practices: [7], quizzes: [5] },
  { practices: [8], quizzes: [6] },
  { practices: [9, 10, 11], quizzes: [7, 8, 9] }
];

const key = (row, col) => `${row},${col}`;

export function createEyeLesson({ setBoard, setFeedback: reportFeedback }) {
  const content = document.getElementById('eyeContent');
  const controls = document.getElementById('eyeControls');
  const prompt = document.getElementById('eyePrompt');
  const questionElement = document.getElementById('eyeQuestion');
  const practicePicker = document.getElementById('eyePracticePicker');
  const practiceExample = document.getElementById('eyePracticeExample');
  const quizPicker = document.getElementById('eyeQuizPicker');
  const quizExample = document.getElementById('eyeQuizExample');
  const playButton = controls.querySelector('[data-action="play"]');
  controls.addEventListener('go-pause-lesson', stop);
  const voiceButton = controls.querySelector('[data-action="voice"]');
  const volume = controls.querySelector('[data-setting="volume"]');
  const speed = controls.querySelector('[data-setting="speed"]');
  const speedValue = controls.querySelector('[data-speed-value]');
  const sizeSelect = controls.querySelector('[data-setting="board-size"]');
  let size = 9;
  let mode = 'none';
  let index = 0;
  let step = 0;
  let game;
  let found = new Set();
  let complete = false;
  let playing = false;
  let voice = true;
  let timer = null;
  let sequence = 0;
  let activeSpeech = null;
  let storageWarning = false;

  function setFeedback(text, state = '') {
    reportFeedback(`${text}${storageWarning ? '（棋盘设置未能保存到其他页面。）' : ''}`, state);
  }

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function absolute(shape, [row, col]) {
    return [(shape.origin === 'edge' || shape.origin === 'corner' ? 0 : Math.floor(size / 2)) + row,
      (shape.origin === 'corner' ? 0 : Math.floor(size / 2)) + col];
  }

  function coordinate(shape, point) {
    const [row, col] = absolute(shape, point);
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function makeGame(shape, move, moves = move ? [move] : []) {
    const board = createEmptyBoard(size);
    for (const [row, col, color] of shape.stones) {
      const [r, c] = absolute(shape, [row, col]);
      board[r][c] = color;
    }
    const state = createGame(size, { board, turn: WHITE });
    for (const point of moves) {
      if (!(point === null ? passTurn(state) : playStone(state, ...absolute(shape, point)))) {
        throw new Error('眼形课程中的着法不合法。');
      }
    }
    return state;
  }

  function draw(shape, state, { focus = [], group = false, wrong = null } = {}) {
    const info = group ? getGroupInfo(state.board, ...absolute(shape, shape.seed)) : null;
    setBoard({
      size, board: state.board, turn: state.turn, game: state,
      selected: new Set(info ? info.stones.map(({ row, col }) => key(row, col)) : []),
      liberties: new Set(),
      focus: new Set(focus.map(point => key(...absolute(shape, point)))),
      incorrect: wrong
    });
  }

  function updateButtons() {
    const selectedGroup = mode === 'practice' || mode === 'quiz'
      ? exerciseGroups.findIndex(group => group[mode === 'practice' ? 'practices' : 'quizzes'].includes(index))
      : index;
    for (const button of content.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode && Number(button.dataset.index) === selectedGroup));
    }
    sizeSelect.value = String(size);
    playButton.disabled = mode !== 'demo';
    controls.querySelector('[data-action="previous"]').disabled = mode !== 'demo' || step === 0;
    controls.querySelector('[data-action="next"]').disabled = mode !== 'demo' || step === demos[index].steps.length - 1;
  }

  function showDemo() {
    const item = demos[index].steps[step];
    const shape = shapes[item.shape];
    const state = makeGame(shape, item.move, item.moves);
    if (item.illegal) {
      for (const point of shape.eyes) {
        if (playStone(makeGame(shape), ...absolute(shape, point))) throw new Error('眼形课程中的禁入点应当不合法。');
      }
    }
    const focus = Array.isArray(item.focus) ? item.focus : item.focus ? shape.eyes : [];
    draw(shape, state, { focus, group: item.group });
    setFeedback(`${step + 1} / ${demos[index].steps.length}：${item.text}`);
    updateButtons();
  }

  function stop() {
    playing = false;
    sequence += 1;
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    activeSpeech = null;
    playButton.textContent = '▶ 播放';
  }

  function speak(text, kind, token, onEnd, onError) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.volume = Number(volume.value) / 100;
    utterance.rate = rate();
    activeSpeech = { text, kind, onError };
    utterance.onend = () => {
      if (token !== sequence) return;
      activeSpeech = null;
      onEnd?.();
    };
    utterance.onerror = () => {
      if (token !== sequence) return;
      activeSpeech = null;
      onError?.();
    };
    window.speechSynthesis.speak(utterance);
  }

  function say(text, state = '', spokenText = text) {
    setFeedback(text, state);
    if (!voice) return;
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`, state);
      return;
    }
    const token = ++sequence;
    window.speechSynthesis.cancel();
    speak(spokenText, 'feedback', token, null, () => setFeedback(`${text}（语音播放失败，可继续阅读文字。）`, state));
  }

  function scheduleNext(token) {
    if (!playing || token !== sequence) return;
    if (step === demos[index].steps.length - 1) {
      stop();
      return;
    }
    timer = window.setTimeout(() => {
      timer = null;
      if (!playing || token !== sequence) return;
      step += 1;
      showDemo();
      narrate();
    }, 900 / rate());
  }

  function narrate() {
    const token = sequence;
    const text = demos[index].steps[step].text;
    if (!voice) {
      scheduleNext(token);
      return;
    }
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`);
      scheduleNext(token);
      return;
    }
    speak(text, 'demo', token, () => scheduleNext(token), () => {
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      scheduleNext(token);
    });
  }

  function start() {
    if (mode !== 'demo') return;
    stop();
    if (step === demos[index].steps.length - 1) step = 0;
    playing = true;
    playButton.textContent = 'Ⅱ 暂停';
    showDemo();
    narrate();
  }

  function showPractice() {
    const item = practices[index];
    const shape = shapes[item.shape];
    const targets = item.targets || shape.eyes;
    game = makeGame(shape);
    draw(shape, game);
    prompt.textContent = item.prompt || (item.kind === 'capture'
      ? '轮到白方，请找到能提掉黑棋的空点并落子。'
      : `请点击${targets.length === 2 ? '两个' : '一个'}被黑棋围住的眼点，不需要落子。`);
    say(prompt.textContent);
    updateButtons();
  }

  function showQuiz() {
    const quiz = quizzes[index];
    const shape = shapes[quiz.shape];
    const state = makeGame(shape);
    draw(shape, state, { focus: shape.eyes });
    questionElement.replaceChildren();
    const question = document.createElement('p');
    question.textContent = quiz.question;
    questionElement.append(question);
    quiz.answers.forEach((answer, answerIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = answer;
      button.addEventListener('click', () => {
        const correct = answerIndex === quiz.correct;
        for (const option of questionElement.querySelectorAll('button')) option.classList.remove('answer-correct', 'answer-incorrect');
        button.classList.add(correct ? 'answer-correct' : 'answer-incorrect');
        say(`${correct ? '答对了！' : '再想一想。'}${quiz.explanation}`, correct ? 'success' : 'error');
        if (correct) for (const option of questionElement.querySelectorAll('button')) option.disabled = true;
      });
      questionElement.append(button);
    });
    say('请选择一个答案。', '', quizNarration(question.textContent, quiz.answers));
    updateButtons();
  }

  function select(nextMode, nextIndex = 0) {
    stop();
    mode = nextMode;
    index = nextIndex;
    step = 0;
    found = new Set();
    complete = false;
    questionElement.replaceChildren();
    for (const [itemMode, picker, example, items, groupKey] of [
      ['practice', practicePicker, practiceExample, practices, 'practices'],
      ['quiz', quizPicker, quizExample, quizzes, 'quizzes']
    ]) {
      picker.hidden = true;
      example.replaceChildren();
      if (mode !== itemMode) continue;
      const group = exerciseGroups.find(entry => entry[groupKey].includes(index));
      picker.hidden = group[groupKey].length < 2;
      group[groupKey].forEach((itemIndex, choiceIndex) => {
        const option = document.createElement('option');
        option.value = String(itemIndex);
        option.textContent = `${String(choiceIndex + 1).padStart(2, '0')}. ${items[itemIndex].label}`;
        example.append(option);
      });
      example.value = String(index);
    }
    if (mode === 'demo') start();
    else if (mode === 'practice') showPractice();
    else if (mode === 'quiz') showQuiz();
    else {
      setBoard({ size, board: createEmptyBoard(size), selected: new Set(), liberties: new Set(), focus: new Set() });
      prompt.textContent = '选择一道练习，观察眼点。';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  for (const [id, itemMode] of [
    ['eyeDemos', 'demo'], ['eyePractices', 'practice'], ['eyeQuizzes', 'quiz']
  ]) {
    demos.forEach((item, itemIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item.label;
      button.dataset.mode = itemMode;
      button.dataset.index = itemIndex;
      button.addEventListener('click', () => select(itemMode, itemMode === 'demo'
        ? itemIndex : exerciseGroups[itemIndex][itemMode === 'practice' ? 'practices' : 'quizzes'][0]));
      document.getElementById(id).append(button);
    });
  }

  practiceExample.addEventListener('change', () => {
    if (mode === 'practice') select('practice', Number(practiceExample.value));
  });
  quizExample.addEventListener('change', () => {
    if (mode === 'quiz') select('quiz', Number(quizExample.value));
  });

  controls.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'reset') select(mode, index);
    else if (action === 'play') {
      if (playing) stop();
      else start();
    } else if ((action === 'previous' || action === 'next') && mode === 'demo') {
      const next = step + (action === 'next' ? 1 : -1);
      if (next < 0 || next >= demos[index].steps.length) return;
      stop();
      step = next;
      showDemo();
      narrate();
    } else if (action === 'voice') {
      const wasPlaying = playing;
      stop();
      voice = !voice;
      voiceButton.setAttribute('aria-pressed', String(voice));
      voiceButton.textContent = voice ? '语音开' : '语音关';
      if (wasPlaying) {
        playing = true;
        playButton.textContent = 'Ⅱ 暂停';
        showDemo();
        narrate();
      }
    }
  });

  sizeSelect.addEventListener('change', () => {
    const nextSize = Number(sizeSelect.value);
    if (!BOARD_SIZES.includes(nextSize)) throw new Error('不支持的棋盘尺寸。');
    if (nextSize === size) return;
    size = nextSize;
    storageWarning = !saveGoSettings(size, defaultKomi(size));
    select(mode, index);
  });

  speed.addEventListener('input', () => {
    speedValue.textContent = `${rate().toFixed(2)}x`;
    if (!activeSpeech) return;
    const { text, kind, onError } = activeSpeech;
    const token = ++sequence;
    window.speechSynthesis.cancel();
    activeSpeech = null;
    speak(text, kind, token, kind === 'demo' && playing ? () => scheduleNext(token) : null, () => {
      if (kind === 'feedback') { onError?.(); return; }
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      if (kind === 'demo' && playing) scheduleNext(token);
    });
  });

  content.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    if (mode !== 'practice') {
      say('请先选择一道操作练习。');
      return;
    }
    if (complete) {
      say('练习已完成。点击重置可以再试一次。');
      return;
    }
    const item = practices[index];
    const shape = shapes[item.shape];
    const targets = item.targets || shape.eyes;
    if (action === 'hint') say(`提示：${item.hint}`);
    else if (action === 'answer') {
      draw(shape, game, { focus: targets });
      complete = true;
      prompt.textContent = '已显示参考答案。点击重置可以再试一次。';
      const points = targets.map(point => coordinate(shape, point)).join('、');
      say(`参考答案：${item.kind === 'capture' ? '白方下在' : '眼点在'} ${points}。${item.success}`);
    }
  });

  speedValue.textContent = `${rate().toFixed(2)}x`;
  return {
    enter() {
      ({ size } = loadGoSettings());
      storageWarning = false;
      select('none');
    },
    leave: stop,
    handlePoint(row, col) {
      if (mode !== 'practice' || complete) return;
      const item = practices[index];
      const shape = shapes[item.shape];
      const targetPoints = item.targets || shape.eyes;
      const point = key(row, col);
      const targets = targetPoints.map(eye => key(...absolute(shape, eye)));
      if (!targets.includes(point)) {
        draw(shape, game, { focus: targetPoints.filter(eye => found.has(key(...absolute(shape, eye)))), wrong: point });
        say('这个位置不是本题要找的点，请结合题目再观察。', 'error');
        return;
      }
      if (found.has(point)) {
        say('这个眼点已经找到了，请继续找另一个。');
        return;
      }
      if (item.kind === 'capture') {
        if (!playStone(game, row, col) || game.captures[WHITE] === 0) throw new Error('眼形练习的正确着法应当合法提子。');
        draw(shape, game, { focus: targetPoints });
      } else {
        found.add(point);
        draw(shape, game, { focus: targetPoints.filter(eye => found.has(key(...absolute(shape, eye)))) });
        if (found.size < targets.length) {
          say('找对了一个眼点，再找另一个。', 'success');
          return;
        }
      }
      complete = true;
      prompt.textContent = '练习完成。点击重置可以再试一次。';
      say(`答对了！${item.success}`, 'success');
    }
  };
}
