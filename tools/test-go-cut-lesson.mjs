import assert from 'node:assert/strict';
import { BLACK, WHITE, createGame, getGroupInfo, playStone } from '../go/core.mjs';
import { findConnectionPoints } from '../go/academy/connection-points.mjs';
import { createCutLesson } from '../go/academy/cut-lesson.mjs';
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
  'cutContent', 'cutControls', 'cutPrompt', 'cutQuestion', 'cutDemos', 'cutPractices', 'cutQuizzes',
  'cutPracticePicker', 'cutPracticeExample', 'cutQuizPicker', 'cutQuizExample'
].map(id => [id, new Element()]));
const controls = ids.cutControls;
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
ids.cutContent.querySelectorAll = () => [...ids.cutDemos.children, ...ids.cutPractices.children, ...ids.cutQuizzes.children].map(element => element.children[0]);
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
const lesson = createCutLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const control = action => controls.listeners.click({ target: { closest: () => actions[action] } });
const changeSize = size => { sizeSelect.value = String(size); sizeSelect.listeners.change(); };
const help = action => ids.cutContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const practice = index => {
  const group = [0, 0, 0, 3, 2, 2, 1, 1, 4][index];
  const [button, menu] = ids.cutPractices.children[group].children;
  button.click();
  menu.children.find(option => option.dataset.topicChoice === String(index)).click();
};
const quiz = index => {
  const group = [0, 2, 3, 4, 4, 1][index];
  const [button, menu] = ids.cutQuizzes.children[group].children;
  button.click();
  menu.children.find(option => option.dataset.topicChoice === String(index)).click();
};
const demo = index => ids.cutDemos.children[index].click();
const point = (size, row, col, edge = false) => [(edge ? 0 : Math.floor(size / 2)) + row, Math.floor(size / 2) + col];
const pointKey = (size, row, col, edge = false) => point(size, row, col, edge).join(',');

lesson.enter();
assert.equal(board.size, 9);
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
assert.deepEqual(ids.cutPractices.children.map(button => button.textContent), ids.cutDemos.children.map(button => button.textContent));
assert.deepEqual(ids.cutQuizzes.children.map(button => button.textContent), ids.cutDemos.children.map(button => button.textContent));
practice(2);
assert.deepEqual(ids.cutPractices.children[0].children[1].children.map(option => option.dataset.topicChoice), ['0', '1', '2']);
assert.equal(ids.cutPractices.children[0].attributes['aria-pressed'], 'true');
quiz(4);
assert.deepEqual(ids.cutQuizzes.children[4].children[1].children.map(option => option.dataset.topicChoice), ['3', '4']);
assert.equal(ids.cutQuizzes.children[4].attributes['aria-pressed'], 'true');
demo(0);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
control('next');
assert.equal(timers.size, 0);
assert.deepEqual([...board.focus], ['4,4']);
control('next');
assert.equal(board.board[4][4], WHITE);
control('play');
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lesson.leave();
assert.equal(timers.size, 0);
ids.cutQuizzes.children[0].click();
assert.ok(spoken.at(-1).text.startsWith(ids.cutQuestion.children[0].textContent));
assert.ok(spoken.at(-1).text.includes(`选项一，${ids.cutQuestion.children[1].textContent}`));
assert.ok(spoken.at(-1).text.includes(`选项二，${ids.cutQuestion.children[2].textContent}`));
control('voice');

for (const size of [9, 13, 19]) {
  changeSize(size);
  assert.equal(board.size, size);
  if (size !== 9) assert.deepEqual(JSON.parse(storage.get('mindsevo.go.settings')), { size, komi: defaultKomi(size) });
  const middle = Math.floor(size / 2);

  for (let item = 0; item < 5; item += 1) {
    const edge = item === 2;
    const move = item < 3 ? [0, 0] : [1, 0];
    practice(item);
    const initial = board.board.map(row => [...row]);
    lesson.handlePoint(...point(size, 3, 3));
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, initial);
    help('hint');
    assert.match(feedback.text, /提示/);
    lesson.handlePoint(...point(size, ...move, edge));
    assert.equal(feedback.state, 'success');
    const [row, col] = point(size, ...move, edge);
    assert.equal(board.board[row][col], item === 4 ? BLACK : WHITE);
    assert.match(ids.cutPrompt.textContent, /练习完成/);
    if (item === 4) {
      assert.equal(board.selected.size, 3);
      assert.equal(board.liberties.size, getGroupInfo(board.board, middle, middle).liberties.length);
    } else {
      const anchors = item === 3 ? [[0, 0], [1, 1]] : item === 1 ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]];
      const state = createGame(size, { board: board.board, turn: BLACK });
      assert.deepEqual(findConnectionPoints(state, ...anchors.map(anchor => point(size, ...anchor, edge))), []);
      assert.match(feedback.text, /当前局面下不能一手/);
    }
    help('hint');
    assert.match(feedback.text, /练习已完成/);
    control('reset');
    help('answer');
    assert.deepEqual([...board.focus], [pointKey(size, ...move, edge)]);
    assert.match(feedback.text, /参考答案/);
  }

  for (const [cut, connect] of [[[0, 1], [1, 0]], [[1, 0], [0, 1]]]) {
    practice(5);
    lesson.handlePoint(...point(size, ...cut));
    assert.equal(feedback.state, 'success');
    assert.equal(board.board[middle + cut[0]][middle + cut[1]], WHITE);
    assert.match(ids.cutPrompt.textContent, /轮到黑方/);
    lesson.handlePoint(...point(size, ...cut));
    assert.equal(feedback.state, 'error');
    assert.match(feedback.text, /不能落子/);
    lesson.handlePoint(...point(size, ...connect));
    assert.equal(board.board[middle + connect[0]][middle + connect[1]], BLACK);
    assert.equal(board.selected.size, 3);
    assert.match(ids.cutPrompt.textContent, /练习完成/);
  }
  practice(5);
  help('answer');
  assert.deepEqual([...board.focus].sort(), [pointKey(size, 0, 1), pointKey(size, 1, 0)].sort());
  assert.match(feedback.text, /白 .+，黑 .+；或者白 .+，黑/);
  practice(5);
  lesson.handlePoint(...point(size, 0, 1));
  help('answer');
  assert.deepEqual([...board.focus], [pointKey(size, 1, 0)]);
  assert.match(feedback.text, /黑方/);

  for (let item = 0; item < 6; item += 1) {
    quiz(item);
    const correct = [0, 1, 0, 1, 0, 0][item];
    ids.cutQuestion.children[2 - correct].click();
    assert.equal(feedback.state, 'error');
    ids.cutQuestion.children[1 + correct].click();
    assert.equal(feedback.state, 'success');
    assert.equal(ids.cutQuestion.children[1 + correct].disabled, true);
    if (item === 1) assert.deepEqual([...board.focus], [pointKey(size, 1, 0)]);
    if (item === 3) {
      const state = createGame(size, { board: board.board, turn: WHITE });
      assert.equal(playStone(state, middle, middle), false);
    }
  }

  for (const [item, move] of [[6, [1, 1]], [7, [-1, 0]]]) {
    practice(item);
    assert.equal(board.turn, BLACK);
    const initial = board.board.map(row => [...row]);
    lesson.handlePoint(...point(size, 3, -3));
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, initial);
    lesson.handlePoint(...point(size, ...move));
    assert.equal(feedback.state, 'success');
    assert.match(ids.cutPrompt.textContent, /练习完成/);
    if (item === 6) {
      assert.equal(board.selected.size, 5);
      assert.equal(getGroupInfo(board.board, middle, middle - 1).stones.length, 5);
    } else {
      assert.equal(board.board[middle][middle], null);
      assert.equal(board.game.captures[BLACK], 1);
      assert.match(feedback.text, /重新检查/);
    }
    control('reset');
    help('answer');
    assert.deepEqual([...board.focus], [pointKey(size, ...move)]);
    assert.match(feedback.text, /黑方可以/);
  }
  practice(8);
  const initial = board.board.map(row => [...row]);
  lesson.handlePoint(...point(size, 3, 3));
  assert.equal(feedback.state, 'error');
  lesson.handlePoint(middle, middle);
  assert.equal(feedback.state, 'success');
  assert.deepEqual(board.board, initial);
  assert.equal(board.turn, WHITE);
  assert.match(feedback.text, /不能落子/);
  control('reset');
  help('answer');
  assert.deepEqual([...board.focus], [pointKey(size, 0, 0)]);
  assert.match(feedback.text, /白方不能/);

  demo(1);
  for (let step = 0; step < 5; step += 1) control('next');
  assert.equal(board.selected.size, 5);
  assert.equal(getGroupInfo(board.board, middle, middle - 1).stones.length, 5);
  assert.equal(board.board[middle + 1][middle + 1], BLACK);
  control('next');
  assert.equal(board.board[middle + 1][middle + 1], null);
  assert.equal(board.turn, BLACK);
  assert.equal(board.game.moves.length, 5);
  assert.deepEqual(getGroupInfo(board.board, middle, middle).liberties, [{ row: middle - 1, col: middle }]);
  assert.deepEqual([...board.focus].sort(), [pointKey(size, 1, 1), pointKey(size, -1, 0)].sort());
  assert.match(feedback.text, /回到黑棋连接之前/);
  control('next');
  assert.equal(board.board[middle - 1][middle], BLACK);
  assert.equal(board.board[middle + 1][middle + 1], null);
  assert.equal(board.board[middle][middle], null);
  assert.equal(board.game.captures.B, 1);
  assert.equal(board.game.moves.length, 6);
  assert.match(feedback.text, /提走中央白棋/);
  control('next');
  assert.equal(getGroupInfo(board.board, middle, middle - 1).stones.length, 3);
  assert.equal(getGroupInfo(board.board, middle - 1, middle).stones.length, 1);
  assert.equal(getGroupInfo(board.board, middle, middle + 1).stones.length, 1);
  assert.deepEqual([...board.focus].sort(), [
    pointKey(size, 0, -1), pointKey(size, 0, 1), pointKey(size, -1, 0)
  ].sort());
  assert.match(feedback.text, /黑棋变成了三串/);
  control('next');
  assert.deepEqual([...board.focus], [pointKey(size, 0, 0)]);
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    assert.equal(board.board[middle + dr][middle + dc], BLACK);
  }
  assert.match(feedback.text, /介绍基本概念/);
  assert.equal(actions.next.disabled, true);
  demo(2);
  assert.equal(board.focus.size, 2);
  control('next');
  assert.equal(board.board[middle][middle + 1], WHITE);
  assert.deepEqual([...board.focus], [pointKey(size, 1, 0)]);
  control('next');
  assert.equal(board.selected.size, 3);
  demo(3);
  control('next');
  assert.equal(board.board[middle + 1][middle], WHITE);
  demo(4);
  control('next');
  assert.match(feedback.text, /禁入点/);
}
control('voice');
demo(1);
for (let step = 0; step < 7; step += 1) control('next');
assert.match(spoken.at(-1).text, /提走中央白棋/);
control('next');
assert.match(spoken.at(-1).text, /黑棋变成了三串/);
control('next');
assert.match(spoken.at(-1).text, /介绍基本概念/);
lesson.enter();
assert.equal(board.size, 19);
lesson.leave();
console.log('Go cut lesson passed: cutting, connection responses, legal moves, demonstrations and all board sizes.');
