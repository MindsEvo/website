import assert from 'node:assert/strict';
import metadata from '../go/academy/suicide-bank.mjs?v=tiger-04-1';
import { createGame, getGroupInfo, playStone } from '../go/core.mjs';
import { libertyPosition } from '../go/academy/liberties-schema.mjs';
import { pendingDirectoryEntries } from '../go/academy/pending-directory.mjs';

for (const part of metadata.practices[0].steps) {
  part.stones.push([2, 2, 'B']);
  for (const size of [9, 13, 19]) part.positions[size].push([2, 2, 'B']);
}
const { createSuicideLesson } = await import('../go/academy/suicide-lesson.mjs');

class Element {
  constructor() {
    this.children = [];
    this.dataset = {};
    this.attributes = {};
    this.listeners = {};
    this.value = '';
    this.textContent = '';
    const classes = new Set();
    this.classList = {
      add: (...names) => names.forEach(name => classes.add(name)),
      remove: (...names) => names.forEach(name => classes.delete(name)),
      contains: name => classes.has(name)
    };
  }
  append(...children) {
    this.children.push(...children);
    if (this.className === 'liberty-topic-menu' && this.children.length >= 2) {
      this.attributes = this.children[0].attributes;
      this.dataset = this.children[0].dataset;
      this.textContent = this.children[0].textContent;
    }
  }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  click() {
    if (this.className === 'liberty-topic-menu') {
      this.children[0].click();
      this.children[1].children[0].click();
    } else this.listeners.click?.();
  }
  focus() {}
  querySelectorAll(selector) { return selector === 'button' ? this.children.filter(child => child.type === 'button') : []; }
}

const ids = Object.fromEntries([
  'suicideContent', 'suicideControls', 'suicideQuestion', 'suicidePracticePrompt',
  'suicideDemos', 'suicidePractices', 'suicideQuizzes', 'suicideExamplePicker',
  'suicideQuizPicker', 'suicideQuizExample',
  'suicidePracticeExample', 'suicidePracticeNavigation', 'suicidePreviousExercise', 'suicideNextExercise',
  'suicideDemoPicker', 'suicideDemoExample'
].map(id => [id, new Element()]));
const controls = ids.suicideControls;
const actions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset'].map(action => [action, new Element()]));
for (const [action, button] of Object.entries(actions)) button.dataset.action = action;
const volume = { value: '80' };
const speed = new Element();
speed.value = '5';
const speedValue = new Element();
controls.querySelector = selector => {
  if (selector === '[data-setting="volume"]') return volume;
  if (selector === '[data-setting="speed"]') return speed;
  if (selector === '[data-speed-value]') return speedValue;
  return actions[selector.match(/data-action="([^"]+)"/)?.[1]];
};
const sizeButtons = [9, 13, 19].map(size => {
  const button = new Element();
  button.dataset.boardSize = String(size);
  return button;
});
controls.querySelectorAll = () => sizeButtons;
ids.suicideContent.querySelectorAll = () => [
  ...ids.suicideDemos.children, ...ids.suicidePractices.children, ...ids.suicideQuizzes.children
];
globalThis.document = { getElementById: id => ids[id], createElement: () => new Element(), addEventListener() {} };
const spoken = [];
globalThis.window = {
  speechSynthesis: { cancel() {}, speak(utterance) { spoken.push(utterance); } },
  setTimeout, clearTimeout
};
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
window.SpeechSynthesisUtterance = globalThis.SpeechSynthesisUtterance;
let board;
let feedback;
const lesson = createSuicideLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const control = button => controls.listeners.click({ target: { closest: () => button } });
const help = action => ids.suicideContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const chooseMenu = (type, group, choice) => {
  const menu = ids[`suicide${type}`].children[group];
  menu.children[0].click();
  menu.children[1].children[choice].click();
};
const chooseExercise = (group, choice) => chooseMenu('Practices', group, choice);
const chooseQuiz = (group, choice) => chooseMenu('Quizzes', group, choice);
const chooseDemo = (group, choice) => chooseMenu('Demos', group, choice);

const originalDemoText = [
  '再看盘中、边上和角上的三个空点。黑棋围住了它们，轮到白方，想一想白棋能不能落进去。',
  '盘中空点的四个相邻交叉点都有黑棋。白棋落下没有气，也不能提走黑棋，因此这里是白方的禁入点。',
  '边上空点的三个相邻交叉点都有黑棋，棋盘外没有气。白棋落下无气，也不能提子，因此这里是白方的禁入点。',
  '角上空点的两个相邻交叉点都有黑棋，棋盘外没有气。白棋落下无气，也不能提子，因此这里是白方的禁入点。'
];

lesson.enter();
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
ids.suicideDemos.children[0].click();
assert.equal(board.highlights.intersections.has('4,4'), true);
assert.match(spoken.at(-1).text, /虎口/);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
control(actions.next);
assert.match(feedback.text, /盘中/);

assert.deepEqual(ids.suicideDemos.children.map(button => button.textContent), [
  '01. 虎口', '02. 禁入点', '03. 可吃即可落', '04. 连成棋串与行棋方'
]);
for (const sizeButton of sizeButtons) {
  control(sizeButton);
  const size = Number(sizeButton.dataset.boardSize);
  const middle = Math.floor(size / 2);
  const points = [[middle, middle], [size - 1, middle + 1], [size - 1, 0]];
  ids.suicideDemos.children[0].click();
  assert.equal(board.highlights.intersections.size, 3);
  const initial = board.board.map(row => [...row]);
  for (const point of points) {
    const game = createGame(size, { board: initial, turn: 'W' });
    assert.equal(playStone(game, ...point), true);
    assert.equal(getGroupInfo(game.board, ...point).liberties.length, 1);
  }
  control(actions.next);
  control(actions.next);
  assert.equal(board.board[middle][middle], 'W');
  assert.equal(board.turn, 'B');
  assert.equal(board.liberties.size, 1);
  const game = createGame(size, { board: initial, turn: 'W' });
  assert.equal(playStone(game, middle, middle), true);
  assert.deepEqual(board.board, game.board);
  control(actions.next);
  assert.equal(playStone(game, middle + 1, middle), true);
  assert.deepEqual(board.board, game.board);
  assert.equal(board.board[middle][middle], null);
  control(actions.next);
  assert.deepEqual(board.board, initial);
  assert.equal(board.highlights.intersections.has(points[1].join(',')), true);
  control(actions.next);
  assert.equal(board.highlights.intersections.has(points[2].join(',')), true);
  assert.equal(actions.next.disabled, true);

  ids.suicideDemos.children[1].click();
  assert.equal(feedback.text, `1 / 4：${originalDemoText[0]}`);
  assert.equal(spoken.at(-1).text, originalDemoText[0]);
  assert.deepEqual(board.board, libertyPosition(metadata.demos[1].steps[0], size).board);
  assert.equal(board.highlights.intersections.size, 3);
  const closed = board.board.map(row => [...row]);
  for (const [i, point] of points.entries()) {
    const white = createGame(size, { board: closed, turn: 'W' });
    assert.equal(playStone(white, ...point), false);
    control(actions.next);
    assert.equal(board.incorrect, point.join(','));
    assert.equal(board.highlights.intersections.has(point.join(',')), true);
    assert.deepEqual(board.board, closed);
    assert.equal(feedback.text, `${i + 2} / 4：${originalDemoText[i + 1]}`);
    assert.equal(spoken.at(-1).text, originalDemoText[i + 1]);
    assert.deepEqual(board.board, libertyPosition(metadata.demos[1].steps[i + 1], size).board);
    assert.equal(libertyPosition(metadata.demos[1].steps[i + 1], size).board[point[0]][point[1]], null);
  }
  assert.equal(actions.next.disabled, true);

  chooseDemo(2, 1);
  control(sizeButton);
  const captureCoordinate = `${'ABCDEFGHJKLMNOPQRST'[middle]}${size - middle - 1}`;
  const originalCaptureBoard = libertyPosition(metadata.demos[2].steps[0], size).board;
  assert.deepEqual(board.board, originalCaptureBoard);
  assert.equal(spoken.at(-1).text, `轮到黑方。观察圈出的 ${captureCoordinate}，想一想能不能落在这里。`);
  control(actions.next);
  assert.equal(board.board[middle + 1][middle], 'B');
  assert.equal(board.board[middle][middle], null);
  assert.equal(spoken.at(-1).text, `${captureCoordinate}：黑棋占住白棋最后一口气，先提走白棋；腾出的交叉点成为黑棋的气，所以这手可以落。这是一种特殊的情况，叫打劫，我们将单独讲解。`);
  const afterCapture = createGame(size, { board: originalCaptureBoard, turn: 'B' });
  assert.equal(playStone(afterCapture, middle + 1, middle), true);
  assert.equal(playStone(afterCapture, middle, middle), false);
  assert.equal(playStone(createGame(size, { board: afterCapture.board, turn: 'W' }), middle, middle), true);
  ids.suicideDemos.children[3].click();
  control(actions.next);
  assert.equal(board.board[middle][middle], 'B');
  control(actions.next);
  control(actions.next);
  assert.equal(board.board[middle][middle], 'W');
  assert.match(feedback.text, /同一个空点.*白棋.*可以落子/);
}
control(sizeButtons[1]);
ids.suicideDemos.children[2].click();
assert.deepEqual(ids.suicideDemos.children[2].children[1].children.map(option => option.textContent), [
  '01. 可吃即可落（新棋局，仅 9 路）', '02. 可吃即可落（原有讲解）'
]);
assert.equal(board.size, 9);
assert.deepEqual(sizeButtons.map(button => button.disabled), [false, true, true]);
assert.equal(board.turn, 'B');
assert.equal(board.board.flat().filter(Boolean).length, 15);
assert.equal(board.highlights.intersections.has('5,4'), true);
const newCaptureBoard = board.board.map(row => [...row]);
assert.match(spoken.at(-1).text, /E4.*能在这里落子/);
control(actions.next);
assert.deepEqual(board.board, newCaptureBoard);
assert.deepEqual(board.selected, new Set(['4,4', '4,5', '5,5']));
assert.deepEqual(board.liberties, new Set(['5,4']));
assert.match(spoken.at(-1).text, /三颗白棋.*只剩 E4 一口气/);
control(actions.next);
const captured = createGame(9, { board: newCaptureBoard, turn: 'B' });
assert.equal(playStone(captured, 5, 4), true);
assert.deepEqual(board.board, captured.board);
assert.equal(board.board[4][4], null);
assert.equal(board.board[4][5], null);
assert.equal(board.board[5][5], null);
assert.equal(board.board[5][4], 'B');
assert.equal(board.turn, 'W');
assert.match(spoken.at(-1).text, /提走这三颗白棋.*可吃即可落/);
control(actions.reset);
assert.deepEqual(board.board, newCaptureBoard);
chooseDemo(2, 1);
assert.deepEqual(sizeButtons.map(button => button.disabled), [false, false, false]);
control(sizeButtons[1]);
ids.suicideDemos.children[1].click();
assert.equal(ids.suicideDemos.children[1].children[1].children.length, 2);
assert.deepEqual(ids.suicideDemos.children[1].children[1].children.map(option => option.textContent), [
  '01. 禁入点-01（原有讲解）', '02. 禁入点-02（仅 9 路）'
]);
chooseDemo(1, 1);
assert.equal(board.size, 9);
assert.equal(board.turn, 'W');
assert.equal(board.board.flat().filter(Boolean).length, 16);
assert.equal(board.board[3][4], 'W');
assert.equal(board.board[8][5], 'W');
assert.equal(board.board[8][0], 'W');
assert.deepEqual(sizeButtons.map(button => button.disabled), [false, true, true]);
assert.equal(board.highlights.intersections.size, 3);
assert.match(spoken.at(-1).text, /连入已有白棋/);
const connectedBoard = board.board.map(row => [...row]);
for (const [point, stone] of [[[4, 4], [3, 4]], [[8, 6], [8, 5]], [[8, 1], [8, 0]]]) {
  const game = createGame(9, { board: connectedBoard, turn: 'W' });
  assert.deepEqual(getGroupInfo(game.board, ...stone).liberties.map(({ row, col }) => [row, col]), [point]);
  assert.equal(playStone(game, ...point), false);
  control(actions.next);
  assert.deepEqual(board.board, connectedBoard);
  assert.equal(board.incorrect, point.join(','));
  assert.equal(board.highlights.intersections.has(point.join(',')), true);
  assert.equal(board.selected.has(stone.join(',')), true);
  assert.equal(board.liberties.has(point.join(',')), true);
  assert.match(feedback.text, /禁入点/);
  assert.match(spoken.at(-1).text, /禁入点/);
}
assert.equal(actions.next.disabled, true);
control(actions.reset);
assert.equal(board.highlights.intersections.size, 3);
chooseDemo(1, 0);
assert.deepEqual(sizeButtons.map(button => button.disabled), [false, false, false]);
assert.equal(feedback.text, `1 / 4：${originalDemoText[0]}`);
assert.deepEqual(board.board, libertyPosition(metadata.demos[1].steps[0], 9).board);
control(sizeButtons[2]);
assert.equal(board.size, 19);
ids.suicideDemos.children[0].click();
assert.equal(ids.suicideDemos.children[0].children[1].children.length, 1);
control(sizeButtons[0]);

assert.deepEqual(ids.suicidePractices.children.map(button => button.textContent), [
  '01. 虎口', '02. 禁入点', '03. 可吃即可落', '04. 连成棋串与行棋方'
]);
assert.deepEqual(ids.suicideQuizzes.children.map(button => button.textContent),
  ids.suicideDemos.children.map(button => button.textContent));
control(sizeButtons[2]);
chooseExercise(2, 1);
assert.equal(board.size, 9);
assert.deepEqual(sizeButtons.map(button => button.disabled), [false, true, true]);
assert.equal(ids.suicidePractices.children[2].children[1].children.length, 2);
assert.match(ids.suicidePractices.children[2].children[1].children[1].textContent, /可吃即可落-02.*仅 9 路/);
assert.match(ids.suicidePracticePrompt.textContent, /黑方.*提走一串白棋/);
const captureInitial = board.board.map(row => [...row]);
const whiteGroup = getGroupInfo(captureInitial, 3, 3);
assert.equal(whiteGroup.stones.length, 5);
assert.deepEqual(whiteGroup.liberties.map(point => [point.row, point.col]), [[4, 4]]);
lesson.handlePoint(8, 8);
assert.equal(feedback.state, 'error');
assert.equal(board.incorrect, '8,8');
assert.deepEqual(board.board, captureInitial);
help('hint');
assert.match(feedback.text, /最后的一口气/);
lesson.handlePoint(4, 4);
assert.equal(feedback.state, 'success');
assert.match(spoken.at(-1).text, /五颗白棋.*E5.*可以落子.*两颗白棋还有气/);
const expectedCapture = createGame(9, { board: captureInitial, turn: 'B' });
assert.equal(playStone(expectedCapture, 4, 4), true);
assert.deepEqual(board.board, expectedCapture.board);
assert.equal(board.board.flat().filter(stone => stone === 'W').length, 2);
assert.equal(board.turn, 'W');
assert.ok(board.liberties.size > 0);
control(actions.reset);
assert.deepEqual(board.board, captureInitial);
help('answer');
assert.match(feedback.text, /参考答案：E5/);
assert.deepEqual(board.board, expectedCapture.board);
ids.suicidePreviousExercise.click();
assert.equal(ids.suicidePreviousExercise.disabled, true);
assert.deepEqual(sizeButtons.map(button => button.disabled), [false, false, false]);
control(sizeButtons[1]);
assert.equal(board.size, 13);
ids.suicideNextExercise.click();
assert.equal(board.size, 9);
assert.deepEqual(sizeButtons.map(button => button.disabled), [false, true, true]);
control(sizeButtons[0]);
chooseExercise(1, 0);
assert.equal(board.board[6][6], 'B');
lesson.handlePoint(8, 8);
assert.equal(board.incorrect, '8,8');
assert.equal(feedback.state, 'error');
assert.match(spoken.at(-1).text, /再检查/);
lesson.handlePoint(4, 4);
assert.equal(board.board[4][4], null);
assert.equal(board.turn, 'B');
assert.equal(feedback.state, 'success');
help('answer');
assert.match(feedback.text, /参考答案：E5/);
control(actions.reset);
assert.equal(board.incorrect, null);
help('hint');
assert.match(spoken.at(-1).text, /提走白棋/);

ids.suicideQuizzes.children[3].click();
assert.match(spoken.at(-1).text, /轮到黑方.*E5.*选项一，可以.*选项二，不能/);
assert.equal(board.highlights.intersections.has('4,4'), true);
ids.suicideQuestion.children[2].click();
assert.equal(feedback.state, 'error');
assert.equal(ids.suicideQuestion.children[2].classList.contains('answer-incorrect'), true);
ids.suicideQuestion.children[1].click();
assert.equal(feedback.state, 'success');
assert.equal(ids.suicideQuestion.children[1].disabled, true);
assert.equal(board.board[4][4], 'B');
assert.ok(board.liberties.size > 0);

chooseQuiz(3, 1);
assert.equal(board.turn, 'W');
ids.suicideQuestion.children[2].click();
assert.equal(board.board[4][4], 'W');
assert.match(feedback.text, /同一个空点.*白棋.*可以落子/);

for (const sizeButton of sizeButtons) {
  control(sizeButton);
  const size = Number(sizeButton.dataset.boardSize);
  const middle = Math.floor(size / 2);
  chooseQuiz(0, 0);
  assert.equal(ids.suicideQuizzes.children[0].children[1].children.length, 1);
  assert.equal(board.turn, 'W');
  assert.equal(board.highlights.intersections.has(`${middle},${middle}`), true);
  ids.suicideQuestion.children[2].click();
  assert.equal(feedback.state, 'error');
  ids.suicideQuestion.children[1].click();
  assert.equal(feedback.state, 'success');
  assert.equal(board.board[middle][middle], 'W');
  assert.equal(board.liberties.size, 1);
  assert.match(feedback.text, /不是禁入点/);
  for (const [group, choice, correct] of [[1, 0, 0], [1, 1, 1], [2, 0, 1], [3, 0, 0], [3, 1, 1]]) {
    chooseQuiz(group, choice);
    assert.equal(ids.suicideQuizzes.children[group].attributes['aria-pressed'], 'true');
    assert.equal(ids.suicideQuizzes.children[group].children[1].children.length, group === 2 ? 1 : 2);
    ids.suicideQuestion.children[(correct === 0 ? 1 : 0) + 1].click();
    assert.equal(feedback.state, 'error');
    ids.suicideQuestion.children[correct + 1].click();
    assert.equal(feedback.state, 'success');
  }
  const tigerPoints = [[middle, middle], [0, middle], [0, 0]];
  for (const [choice, point] of tigerPoints.entries()) {
    chooseExercise(0, choice);
    assert.equal(ids.suicidePracticeNavigation.hidden, false);
    assert.equal(ids.suicidePractices.children[0].children[1].children.length, 4);
    assert.equal(ids.suicidePractices.children[0].attributes['aria-pressed'], 'true');
    const before = board.board.map(row => [...row]);
    const white = createGame(size, { board: before, turn: 'W' });
    assert.equal(playStone(white, ...point), true);
    const liberties = getGroupInfo(white.board, ...point).liberties;
    assert.equal(liberties.length, 1);
    assert.equal(playStone(white, liberties[0].row, liberties[0].col), true);
    assert.equal(white.board[point[0]][point[1]], null);
    lesson.handlePoint(size - 1, size - 1);
    assert.equal(feedback.state, 'error');
    assert.match(feedback.text, /不是虎口/);
    help('hint');
    assert.equal(feedback.text, metadata.practices[5 + choice].hint);
    lesson.handlePoint(...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, before);
    assert.equal(board.highlights.intersections.has(point.join(',')), true);
    assert.equal(board.incorrect, null);
    assert.match(feedback.text, /不是禁入点/);
    control(actions.reset);
    assert.deepEqual(board.board, before);
    help('answer');
    assert.deepEqual(board.board, before);
    assert.equal(board.highlights.intersections.has(point.join(',')), true);
  }
  assert.equal(ids.suicideNextExercise.disabled, false);
  ids.suicideNextExercise.click();
  assert.equal(ids.suicideNextExercise.disabled, true);
  const before = board.board.map(row => [...row]);
  assert.equal(before[0][1], 'B');
  assert.equal(before[1][2], 'B');
  assert.equal(before[2][1], 'B');
  const answers = [[1, 1], [0, 0], [0, 2]];
  assert.match(ids.suicidePracticePrompt.textContent, /全部 3 个虎口/);
  for (const point of answers) {
    const white = createGame(size, { board: before, turn: 'W' });
    assert.equal(playStone(white, ...point), true);
    assert.equal(getGroupInfo(white.board, ...point).liberties.length, 1);
  }
  lesson.handlePoint(...answers[0]);
  assert.match(feedback.text, /1 \/ 3/);
  assert.equal(spoken.at(-1).text, '已找到第 1 个虎口。');
  assert.deepEqual([...board.highlights.intersections], ['1,1']);
  lesson.handlePoint(...answers[0]);
  assert.match(feedback.text, /已经找到.*1 \/ 3/);
  assert.equal(spoken.at(-1).text, '这个虎口已经找到，请继续寻找其他虎口。');
  lesson.handlePoint(size - 1, size - 1);
  assert.equal(feedback.state, 'error');
  assert.equal(board.highlights.intersections.has('1,1'), true);
  lesson.handlePoint(...answers[1]);
  assert.match(feedback.text, /2 \/ 3/);
  assert.equal(board.highlights.intersections.has('0,0'), true);
  assert.equal(board.highlights.intersections.has('0,2'), false);
  lesson.handlePoint(...answers[2]);
  assert.match(feedback.text, /全部找对/);
  for (const point of answers) assert.equal(board.highlights.intersections.has(point.join(',')), true);
  control(actions.reset);
  assert.equal(board.highlights.intersections.size, 0);
  help('answer');
  assert.match(feedback.text, new RegExp(`B${size - 1}、A${size}、C${size}`));
  for (const point of answers) assert.equal(board.highlights.intersections.has(point.join(',')), true);
  ids.suicidePreviousExercise.click();
  ids.suicideNextExercise.click();
  const moves = [[middle, middle], [0, middle], [0, 0], [middle + 1, middle], [middle, middle]];
  for (const [i, move] of moves.entries()) {
    chooseExercise(i < 3 ? 1 : i - 1, i < 3 ? i : 0);
    const before = board.board.map(row => [...row]);
    if (i === 0) assert.equal(board.board[middle + 2][middle + 2], 'B');
    lesson.handlePoint(...move);
    assert.equal(feedback.state, 'success');
    if (i < 3) {
      assert.deepEqual(board.board, before);
      assert.equal(board.incorrect, move.join(','));
    } else {
      assert.equal(board.board[move[0]][move[1]], 'B');
      assert.ok(board.liberties.size > 0);
      if (i === 3) assert.equal(board.board[middle][middle], null);
    }
  }
  control(actions.reset);
  assert.equal(board.board[middle][middle], null);
  assert.equal(board.turn, 'B');
  chooseExercise(3, 1);
  assert.equal(ids.suicidePracticeNavigation.hidden, false);
  assert.match(ids.suicidePracticePrompt.textContent, /白方/);
  assert.equal(board.turn, 'W');
  help('hint');
  assert.match(feedback.text, /轮到哪一方/);
  lesson.handlePoint(middle, middle);
  assert.equal(feedback.state, 'success');
  assert.equal(board.board[middle][middle], 'W');
  assert.ok(board.liberties.size > 0);
  control(actions.reset);
  help('answer');
  assert.equal(board.board[middle][middle], 'W');
  assert.match(feedback.text, /参考答案/);
  ids.suicidePreviousExercise.click();
  assert.equal(board.turn, 'B');
}

const released = lesson.publishedPositions.find(item => item.group === 'practices:1' && item.number === 4);
assert.ok(released);
const workspace = structuredClone(metadata);
const releasedCapture = lesson.publishedPositions.find(item => item.group === 'demos:2' && item.number === 2);
assert.ok(releasedCapture);
workspace.demos.push({
  label: '提子后可以落-02', editorGroup: 'demos:2', editorGroupLabel: '提子后可以落', editorNumber: 2,
  steps: [structuredClone(releasedCapture.position)]
});
assert.equal(pendingDirectoryEntries(metadata, workspace, 'suicide', lesson.publishedPositions).demos.length, 0);
workspace.practices.push({
  label: '禁入点-04', editorGroup: 'practices:1', editorGroupLabel: '禁入点', editorNumber: 4,
  steps: [structuredClone(released.position)]
});
assert.equal(pendingDirectoryEntries(metadata, workspace, 'suicide', lesson.publishedPositions).practices.length, 0);
const releasedCapturePractice = lesson.publishedPositions.find(item => item.group === 'practices:2' && item.number === 2);
assert.ok(releasedCapturePractice);
workspace.practices.push({
  label: '可吃即可落-02', editorGroup: 'practices:2', editorGroupLabel: '可吃即可落', editorNumber: 2,
  steps: [structuredClone(releasedCapturePractice.position)]
});
assert.equal(pendingDirectoryEntries(metadata, workspace, 'suicide', lesson.publishedPositions).practices.length, 0);
workspace.practices.at(-1).steps[0].turn = 'W';
assert.equal(pendingDirectoryEntries(metadata, workspace, 'suicide', lesson.publishedPositions).practices.length, 1);
const releasedWhite = lesson.publishedPositions.find(item => item.group === 'practices:3' && item.number === 2);
assert.equal(releasedWhite.position.turn, 'W');
const whiteWorkspace = structuredClone(metadata);
whiteWorkspace.practices.push({
  label: releasedWhite.label, editorGroup: 'practices:3', editorGroupLabel: '连入有气的棋串', editorNumber: 2,
  steps: [structuredClone(releasedWhite.position)]
});
assert.equal(pendingDirectoryEntries(metadata, whiteWorkspace, 'suicide', lesson.publishedPositions).practices.length, 0);
whiteWorkspace.practices.at(-1).steps[0].turn = 'B';
assert.equal(pendingDirectoryEntries(metadata, whiteWorkspace, 'suicide', lesson.publishedPositions).practices.length, 1);

let nineBoard;
for (const sizeButton of sizeButtons) {
  control(sizeButton);
  const size = Number(sizeButton.dataset.boardSize);
  chooseExercise(1, 3);
  assert.equal(ids.suicidePractices.children[1].children[1].children.length, 4);
  assert.match(ids.suicidePractices.children[1].children[1].children[3].textContent, /禁入点-04/);
  assert.match(ids.suicidePracticePrompt.textContent, /第一步.*4 个虎口/);
  assert.equal(board.turn, 'W');
  const initial = board.board.map(row => [...row]);
  if (size === 9) nineBoard = initial;
  else {
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) assert.equal(initial[row + size - 9][col], nineBoard[row][col]);
    }
  }
  const tigers = [[size - 3, 4], [size - 2, 5], [size - 4, 5], [size - 4, 0]];
  const forbidden = [[size - 2, 0], [size - 3, 1], [size - 5, 4]];
  for (const point of tigers) {
    const game = createGame(size, { board: initial, turn: 'W' });
    assert.equal(playStone(game, ...point), true);
    assert.equal(getGroupInfo(game.board, ...point).liberties.length, 1);
  }
  for (const point of forbidden) {
    const game = createGame(size, { board: initial, turn: 'W' });
    assert.equal(playStone(game, ...point), false);
  }
  lesson.handlePoint(...forbidden[1]);
  assert.equal(feedback.state, 'error');
  lesson.handlePoint(...tigers[0]);
  assert.match(feedback.text, /1 \/ 4/);
  assert.equal(spoken.at(-1).text, '已找到第 1 个虎口。');
  lesson.handlePoint(...tigers[0]);
  assert.match(feedback.text, /已经找到.*1 \/ 4/);
  assert.equal(spoken.at(-1).text, '这个虎口已经找到，请继续寻找。');
  for (const point of tigers.slice(1)) lesson.handlePoint(...point);
  assert.match(ids.suicidePracticePrompt.textContent, /第二步.*3 个白棋/);
  assert.deepEqual(board.highlights.intersections, new Set(tigers.map(point => point.join(','))));
  assert.deepEqual(board.highlights.tigerIntersections, new Set(tigers.map(point => point.join(','))));
  assert.equal(board.highlights.forbiddenIntersections.size, 0);
  lesson.handlePoint(...tigers[0]);
  assert.equal(feedback.state, 'error');
  assert.deepEqual(board.highlights.intersections, new Set(tigers.map(point => point.join(','))));
  lesson.handlePoint(...forbidden[0]);
  assert.equal(spoken.at(-1).text, '已找到第 1 个白方禁入点。');
  assert.equal(board.highlights.intersections.size, 5);
  assert.deepEqual(board.highlights.forbiddenIntersections, new Set([forbidden[0].join(',')]));
  for (const point of forbidden.slice(1)) lesson.handlePoint(...point);
  assert.match(feedback.text, /全部找对.*A2、B3、E5/);
  assert.deepEqual(board.board, initial);
  assert.deepEqual(board.highlights.intersections, new Set([...tigers, ...forbidden].map(point => point.join(','))));
  assert.deepEqual(board.highlights.tigerIntersections, new Set(tigers.map(point => point.join(','))));
  assert.deepEqual(board.highlights.forbiddenIntersections, new Set(forbidden.map(point => point.join(','))));
  control(actions.reset);
  assert.equal(board.highlights.intersections.size, 0);
  help('answer');
  assert.match(feedback.text, /虎口是 E3、F2、F4、A4.*禁入点是 A2、B3、E5/);
  assert.equal(board.highlights.intersections.size, 7);
  assert.equal(board.highlights.tigerIntersections.size, 4);
  assert.equal(board.highlights.forbiddenIntersections.size, 3);
}
lesson.leave();
const pendingSuicide = { group: 'quizzes:2', number: 2, displayLabel: '新棋局', changed: false };
let suicidePreview;
lesson.menuAdapter.setPreview({ restore() {}, show(type, item) { suicidePreview = { type, item }; return true; } });
lesson.menuAdapter.setEntries({ demos: [], practices: [], quizzes: [pendingSuicide] });
assert.match(ids.suicideQuizzes.children[1].children[1].children.at(-1).textContent, /新棋局/);
assert.doesNotMatch(ids.suicideQuizzes.children[2].children[1].children.at(-1).textContent, /新棋局/);
chooseQuiz(1, 2);
assert.deepEqual(suicidePreview, { type: 'quizzes', item: pendingSuicide });
console.log('Go suicide lesson passed: demonstrations, feedback, legal exceptions, quizzes and board sizes.');
