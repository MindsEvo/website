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
  append(child) { this.children.push(child); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  click() { this.listeners.click?.(); }
  querySelectorAll(selector) { return selector === 'button' ? this.children.filter(child => child.type === 'button') : []; }
}

const ids = Object.fromEntries([
  'suicideContent', 'suicideControls', 'suicideQuestion', 'suicidePracticePrompt',
  'suicideDemos', 'suicidePractices', 'suicideQuizzes', 'suicideExamplePicker',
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
globalThis.document = { getElementById: id => ids[id], createElement: () => new Element() };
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
const chooseExercise = (group, choice) => {
  ids.suicidePractices.children[group].click();
  ids.suicidePracticeExample.value = String(choice);
  ids.suicidePracticeExample.listeners.change();
};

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
  '01. 虎口', '02. 禁入点', '03. 提子后可以落', '04. 连成棋串与行棋方'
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
  assert.equal(ids.suicideDemoExample.value, '0');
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

  ids.suicideDemos.children[2].click();
  control(actions.next);
  assert.equal(board.board[middle + 1][middle], 'B');
  assert.equal(board.board[middle][middle], null);
  assert.match(feedback.text, /提走白棋/);
  ids.suicideDemos.children[3].click();
  control(actions.next);
  assert.equal(board.board[middle][middle], 'B');
  control(actions.next);
  control(actions.next);
  assert.equal(board.board[middle][middle], 'W');
  assert.match(feedback.text, /行棋方和当前局面/);
}
control(sizeButtons[1]);
ids.suicideDemos.children[1].click();
assert.equal(ids.suicideDemoPicker.hidden, false);
assert.equal(ids.suicideDemoExample.children.length, 2);
assert.deepEqual(ids.suicideDemoExample.children.map(option => option.textContent), [
  '01. 禁入点-01（原有讲解）', '02. 禁入点-02（仅 9 路）'
]);
ids.suicideDemoExample.value = '1';
ids.suicideDemoExample.listeners.change();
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
assert.equal(ids.suicideDemoExample.value, '1');
assert.equal(board.highlights.intersections.size, 3);
ids.suicideDemoExample.value = '0';
ids.suicideDemoExample.listeners.change();
assert.deepEqual(sizeButtons.map(button => button.disabled), [false, false, false]);
assert.equal(feedback.text, `1 / 4：${originalDemoText[0]}`);
assert.deepEqual(board.board, libertyPosition(metadata.demos[1].steps[0], 9).board);
control(sizeButtons[2]);
assert.equal(board.size, 19);
ids.suicideDemos.children[0].click();
assert.equal(ids.suicideDemoPicker.hidden, true);
control(sizeButtons[0]);

assert.deepEqual(ids.suicidePractices.children.map(button => button.textContent), [
  '01. 虎口', '02. 禁入点', '03. 提子后可以落', '04. 连入有气的棋串'
]);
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
assert.match(spoken.at(-1).text, /轮到黑方.*E5.*选项1：可以.*选项2：不能/);
assert.equal(board.highlights.intersections.has('4,4'), true);
ids.suicideQuestion.children[2].click();
assert.equal(feedback.state, 'error');
assert.equal(ids.suicideQuestion.children[2].classList.contains('answer-incorrect'), true);
ids.suicideQuestion.children[1].click();
assert.equal(feedback.state, 'success');
assert.equal(ids.suicideQuestion.children[1].disabled, true);
assert.equal(board.board[4][4], 'B');
assert.ok(board.liberties.size > 0);

ids.suicideQuizzes.children[4].click();
assert.equal(board.turn, 'W');
ids.suicideQuestion.children[2].click();
assert.equal(board.board[4][4], 'W');
assert.match(feedback.text, /行棋方和当前局面/);

for (const sizeButton of sizeButtons) {
  control(sizeButton);
  const size = Number(sizeButton.dataset.boardSize);
  const middle = Math.floor(size / 2);
  const tigerPoints = [[middle, middle], [0, middle], [0, 0]];
  for (const [choice, point] of tigerPoints.entries()) {
    chooseExercise(0, choice);
    assert.equal(ids.suicideExamplePicker.hidden, false);
    assert.equal(ids.suicidePracticeExample.children.length, 4);
    assert.equal(ids.suicidePracticeExample.value, String(choice));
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
    assert.equal(ids.suicidePracticeExample.value, String(choice));
    assert.deepEqual(board.board, before);
    help('answer');
    assert.deepEqual(board.board, before);
    assert.equal(board.highlights.intersections.has(point.join(',')), true);
  }
  assert.equal(ids.suicideNextExercise.disabled, false);
  ids.suicideNextExercise.click();
  assert.equal(ids.suicidePracticeExample.value, '3');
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
  assert.equal(ids.suicidePracticeExample.value, '2');
  ids.suicideNextExercise.click();
  assert.equal(ids.suicidePracticeExample.value, '3');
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
}

const released = lesson.publishedPositions.find(item => item.group === 'practices:1' && item.number === 4);
assert.ok(released);
const workspace = structuredClone(metadata);
workspace.practices.push({
  label: '禁入点-04', editorGroup: 'practices:1', editorGroupLabel: '禁入点', editorNumber: 4,
  steps: [structuredClone(released.position)]
});
assert.equal(pendingDirectoryEntries(metadata, workspace, 'suicide', lesson.publishedPositions).practices.length, 0);

let nineBoard;
for (const sizeButton of sizeButtons) {
  control(sizeButton);
  const size = Number(sizeButton.dataset.boardSize);
  chooseExercise(1, 3);
  assert.equal(ids.suicidePracticeExample.children.length, 4);
  assert.match(ids.suicidePracticeExample.children[3].textContent, /禁入点-04/);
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
console.log('Go suicide lesson passed: demonstrations, feedback, legal exceptions, quizzes and board sizes.');
