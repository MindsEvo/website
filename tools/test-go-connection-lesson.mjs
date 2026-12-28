import assert from 'node:assert/strict';
import { BLACK, WHITE, createEmptyBoard, createGame, getGroupInfo, getPositionKey, playStone } from '../go/core.mjs';
import { findConnectionPoints } from '../go/academy/connection-points.mjs';
import { createConnectionLesson } from '../go/academy/connection-lesson.mjs';
import { defaultKomi } from '../go/settings.mjs';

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
    if (this.disabled) return;
    if (this.className === 'liberty-topic-menu') {
      this.children[0].click();
      this.children[1].children[0].click();
    } else this.listeners.click?.();
  }
  focus() {}
  querySelectorAll(selector) { return selector === 'button' ? this.children.filter(child => child.type === 'button') : []; }
}

const ids = Object.fromEntries([
  'connectionContent', 'connectionControls', 'connectionPrompt', 'connectionQuestion',
  'connectionDemos', 'connectionPractices', 'connectionQuizzes',
  'connectionPracticePicker', 'connectionPracticeExample', 'connectionQuizPicker', 'connectionQuizExample'
].map(id => [id, new Element()]));
const controls = ids.connectionControls;
const actions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset']
  .map(action => [action, new Element()]));
for (const [action, button] of Object.entries(actions)) button.dataset.action = action;
const volume = { value: '80' };
const speed = new Element();
speed.value = '5';
const speedValue = new Element();
const sizeSelect = new Element();
controls.querySelector = selector => {
  if (selector === '[data-setting="volume"]') return volume;
  if (selector === '[data-setting="speed"]') return speed;
  if (selector === '[data-speed-value]') return speedValue;
  if (selector === '[data-setting="board-size"]') return sizeSelect;
  return actions[selector.match(/data-action="([^"]+)"/)?.[1]];
};
ids.connectionContent.querySelectorAll = () => [...ids.connectionDemos.children, ...ids.connectionPractices.children, ...ids.connectionQuizzes.children].map(element => element.children[0]);
globalThis.document = { getElementById: id => ids[id], createElement: () => new Element(), addEventListener() {} };
const storage = new Map();
globalThis.localStorage = {
  getItem: key => storage.has(key) ? storage.get(key) : null,
  setItem: (key, value) => storage.set(key, value)
};
const spoken = [];
const timers = new Map();
let nextTimer = 0;
globalThis.window = {
  speechSynthesis: { cancel() {}, speak(utterance) { spoken.push(utterance); } },
  setTimeout(callback) { const id = ++nextTimer; timers.set(id, callback); return id; },
  clearTimeout(id) { timers.delete(id); }
};
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
window.SpeechSynthesisUtterance = globalThis.SpeechSynthesisUtterance;
let board;
let feedback;
const lesson = createConnectionLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const control = action => controls.listeners.click({ target: { closest: () => actions[action] } });
const changeSize = size => { sizeSelect.value = String(size); sizeSelect.listeners.change(); };
const help = action => ids.connectionContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const practice = index => {
  const [group, choice] = [[0, 0], [0, 1], [1, 2], [2, 3], [3, 4], [4, 5]][index];
  const [button, menu] = ids.connectionPractices.children[group].children;
  button.click();
  menu.children.find(option => option.dataset.topicChoice === String(choice)).click();
};
const demo = index => ids.connectionDemos.children[index].click();
const point = (size, row, col) => [Math.floor(size / 2) + row, Math.floor(size / 2) + col];
const pointKey = (size, row, col) => point(size, row, col).join(',');

const illegalBoard = createEmptyBoard(9);
illegalBoard[4][3] = BLACK;
illegalBoard[4][5] = BLACK;
for (const [row, col] of [[3, 3], [3, 4], [3, 5], [5, 3], [5, 4], [5, 5], [4, 2], [4, 6]]) illegalBoard[row][col] = WHITE;
const suicide = createGame(9, { board: illegalBoard });
assert.deepEqual(findConnectionPoints(suicide, [4, 3], [4, 5]), []);
assert.equal(playStone(suicide, 4, 4), false);
const koBoard = createEmptyBoard(9);
koBoard[4][3] = BLACK;
koBoard[4][5] = BLACK;
const ko = createGame(9, { board: koBoard });
const koTrial = createGame(9, { board: koBoard });
assert.equal(playStone(koTrial, 4, 4), true);
ko.previousPositionKey = getPositionKey(koTrial.board);
assert.deepEqual(findConnectionPoints(ko, [4, 3], [4, 5]), []);
assert.equal(ko.history.length, 0);

lesson.enter();
assert.equal(board.size, 9);
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
assert.deepEqual(ids.connectionPractices.children.map(button => button.textContent), ids.connectionDemos.children.map(button => button.textContent));
assert.deepEqual(ids.connectionQuizzes.children.map(button => button.textContent), ids.connectionDemos.children.map(button => button.textContent));
practice(1);
assert.deepEqual(ids.connectionPractices.children[0].children[1].children.map(option => option.dataset.topicChoice), ['0', '1']);
assert.equal(ids.connectionPractices.children[0].attributes['aria-pressed'], 'true');
assert.equal(board.focus.has(pointKey(9, -1, 0)), true);
ids.connectionQuizzes.children[0].click();
demo(0);
assert.match(spoken.at(-1).text, /绿圈黑棋.*两串/);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
control('next');
assert.equal(timers.size, 0);
assert.deepEqual([...board.focus], ['4,4']);
control('next');
assert.equal(board.selected.size, 3);
assert.equal(board.board[4][4], BLACK);
control('play');
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lesson.leave();
assert.equal(timers.size, 0);
ids.connectionQuizzes.children[0].click();
assert.ok(spoken.at(-1).text.startsWith(ids.connectionQuestion.children[0].textContent));
assert.ok(spoken.at(-1).text.includes(`选项1：${ids.connectionQuestion.children[1].textContent}`));
assert.ok(spoken.at(-1).text.includes(`选项2：${ids.connectionQuestion.children[2].textContent}`));
control('voice');

const solutions = [[[0, 0]], [[0, 0]], [[0, 1], [1, 0]], [[1, 0]], [[0, 0]]];
const anchors = [
  [[0, -1], [0, 1]], [[-1, 0], [1, 0]], [[0, 0], [1, 1]],
  [[0, 0], [1, 1]], [[0, -1], [0, 1]]
];
for (const size of [9, 13, 19]) {
  changeSize(size);
  assert.equal(board.size, size);
  if (size !== 9) assert.deepEqual(JSON.parse(storage.get('mindsevo.go.settings')), { size, komi: defaultKomi(size) });
  for (let item = 0; item < solutions.length; item += 1) {
    for (const move of solutions[item]) {
      practice(item);
      const original = board.board.map(row => [...row]);
      lesson.handlePoint(...point(size, 3, 3));
      assert.equal(feedback.state, 'error');
      assert.deepEqual(board.board, original);
      assert.equal(board.incorrect, pointKey(size, 3, 3));
      help('hint');
      assert.match(feedback.text, /提示/);
      lesson.handlePoint(...point(size, ...move));
      assert.equal(feedback.state, 'success');
      assert.equal(board.board[point(size, ...move)[0]][point(size, ...move)[1]], BLACK);
      const [first, second] = anchors[item].map(anchor => point(size, ...anchor));
      const group = getGroupInfo(board.board, ...first);
      assert.equal(group.stones.some(stone => stone.row === second[0] && stone.col === second[1]), true);
      assert.equal(board.selected.size, group.stones.length);
      assert.equal(board.liberties.size, group.liberties.length);
      assert.match(ids.connectionPrompt.textContent, /练习完成/);
      help('hint');
      assert.match(feedback.text, /练习已完成/);
    }
    control('reset');
    help('answer');
    assert.deepEqual([...board.focus].sort(), solutions[item].map(move => pointKey(size, ...move)).sort());
    assert.match(feedback.text, /参考答案/);
    if (item === 2) assert.match(feedback.text, /或/);
  }

  practice(3);
  lesson.handlePoint(...point(size, 0, 1));
  assert.equal(feedback.state, 'error');
  assert.match(feedback.text, /不能落子/);

  practice(5);
  assert.equal(board.turn, WHITE);
  assert.match(ids.connectionPrompt.textContent, /白方/);
  const original = board.board.map(row => [...row]);
  lesson.handlePoint(...point(size, 3, 3));
  assert.equal(feedback.state, 'error');
  assert.deepEqual(board.board, original);
  lesson.handlePoint(...point(size, 0, -1));
  assert.equal(feedback.state, 'error');
  assert.match(feedback.text, /不能落子/);
  lesson.handlePoint(...point(size, 0, 0));
  assert.equal(feedback.state, 'success');
  assert.equal(board.board[point(size, 0, 0)[0]][point(size, 0, 0)[1]], WHITE);
  assert.match(feedback.text, /后续局面/);
  assert.match(ids.connectionPrompt.textContent, /练习完成/);
  control('reset');
  help('answer');
  assert.deepEqual([...board.focus], [pointKey(size, 0, 0)]);
  assert.match(feedback.text, /白方/);
  assert.equal(board.board[point(size, 0, 0)[0]][point(size, 0, 0)[1]], null);

  for (let quiz = 0; quiz < 5; quiz += 1) {
    ids.connectionQuizzes.children[quiz].click();
    if (quiz === 4) assert.equal(board.board[point(size, 0, 0)[0]][point(size, 0, 0)[1]], WHITE);
    const correct = [0, 1, 0, 1, 0][quiz];
    ids.connectionQuestion.children[2 - correct].click();
    assert.equal(feedback.state, 'error');
    ids.connectionQuestion.children[1 + correct].click();
    assert.equal(feedback.state, 'success');
    assert.equal(ids.connectionQuestion.children[1 + correct].disabled, true);
    if (quiz === 1) assert.equal(board.focus.size, 2);
    if (quiz === 2) assert.deepEqual([...board.focus], [pointKey(size, 1, 0)]);
  }

  demo(2);
  control('next');
  assert.equal(board.board[point(size, 0, 1)[0]][point(size, 0, 1)[1]], WHITE);
  assert.deepEqual([...board.focus], [pointKey(size, 1, 0)]);
  control('next');
  assert.equal(board.selected.size, 3);
  assert.equal(board.board[point(size, 1, 0)[0]][point(size, 1, 0)[1]], BLACK);
  demo(1);
  control('next');
  assert.deepEqual([...board.focus].sort(), [pointKey(size, 0, 1), pointKey(size, 1, 0)].sort());
  control('next');
  assert.equal(board.selected.size, 3);
  demo(3);
  control('next');
  assert.deepEqual([...board.focus], [pointKey(size, 0, 0)]);
  control('next');
  assert.equal(board.selected.size, 5);
  demo(4);
  control('next');
  assert.equal(board.board[point(size, 0, 0)[0]][point(size, 0, 0)[1]], WHITE);
  assert.match(feedback.text, /不能再在这个点直接连接/);
}
lesson.enter();
assert.equal(board.size, 19);
lesson.leave();
console.log('Go connection lesson passed: legal connection points, ko and suicide, demonstrations, answers and all board sizes.');
