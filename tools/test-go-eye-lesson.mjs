import assert from 'node:assert/strict';
import { BLACK, WHITE, createGame, getGroupInfo, passTurn, playStone } from '../go/core.mjs';
import { defaultKomi } from '../go/settings.mjs';
import { createEyeLesson } from '../go/academy/eye-lesson.mjs';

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
  click() { if (!this.disabled) this.listeners.click?.(); }
  querySelectorAll(selector) { return selector === 'button' ? this.children.filter(child => child.type === 'button') : []; }
}

const ids = Object.fromEntries([
  'eyeContent', 'eyeControls', 'eyePrompt', 'eyeQuestion', 'eyeDemos', 'eyePractices', 'eyeQuizzes'
].map(id => [id, new Element()]));
const controls = ids.eyeControls;
const actions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset'].map(action => [action, new Element()]));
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
ids.eyeContent.querySelectorAll = () => [...ids.eyeDemos.children, ...ids.eyePractices.children, ...ids.eyeQuizzes.children];
globalThis.document = { getElementById: id => ids[id], createElement: () => new Element() };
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
const lesson = createEyeLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const control = action => controls.listeners.click({ target: { closest: () => actions[action] } });
const changeSize = size => { sizeSelect.value = String(size); sizeSelect.listeners.change(); };
const help = action => ids.eyeContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const practice = index => ids.eyePractices.children[index].click();
const demo = index => ids.eyeDemos.children[index].click();
const whiteGame = () => createGame(board.size, { board: board.board, turn: WHITE });

lesson.enter();
assert.equal(board.size, 9);
assert.equal(board.board.flat().filter(Boolean).length, 0);
demo(0);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
control('next');
assert.equal(timers.size, 0);
spoken.at(-1).onerror();
assert.match(feedback.text, /语音播放失败/);
lesson.leave();
assert.equal(timers.size, 0);
ids.eyeQuizzes.children[0].click();
assert.ok(spoken.at(-1).text.startsWith(ids.eyeQuestion.children[0].textContent));
assert.ok(spoken.at(-1).text.includes(`选项1：${ids.eyeQuestion.children[1].textContent}`));
assert.ok(spoken.at(-1).text.includes(`选项2：${ids.eyeQuestion.children[2].textContent}`));
control('voice');

for (const size of [9, 13, 19]) {
  changeSize(size);
  if (size !== 9) assert.deepEqual(JSON.parse(storage.get('mindsevo.go.settings')), { size, komi: defaultKomi(size) });
  const m = Math.floor(size / 2);

  for (const [item, row, col] of [[0, m, m], [1, 0, m], [2, 0, 0]]) {
    practice(item);
    const before = board.board.map(line => [...line]);
    lesson.handlePoint(size - 1, size - 1);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('hint');
    assert.match(feedback.text, /提示/);
    const state = whiteGame();
    assert.equal(playStone(state, row, col), false);
    lesson.handlePoint(row, col);
    assert.equal(feedback.state, 'success');
    assert.deepEqual([...board.focus], [`${row},${col}`]);
    assert.deepEqual(board.board, before);
    assert.match(ids.eyePrompt.textContent, /练习完成/);
    control('reset');
    help('answer');
    assert.deepEqual([...board.focus], [`${row},${col}`]);
    assert.match(feedback.text, /参考答案/);
  }

  practice(3);
  const group = getGroupInfo(board.board, m - 1, m);
  assert.equal(group.stones.length, 13);
  for (const col of [m - 1, m + 1]) {
    assert.equal(group.liberties.some(point => point.row === m && point.col === col), true);
    assert.equal(playStone(whiteGame(), m, col), false);
  }
  lesson.handlePoint(m, m + 1);
  assert.match(feedback.text, /再找另一个/);
  lesson.handlePoint(m, m + 1);
  assert.match(feedback.text, /已经找到/);
  lesson.handlePoint(m, m - 1);
  assert.equal(board.focus.size, 2);
  assert.match(ids.eyePrompt.textContent, /练习完成/);
  control('reset');
  lesson.handlePoint(m, m - 1);
  help('answer');
  assert.deepEqual([...board.focus].sort(), [`${m},${m - 1}`, `${m},${m + 1}`].sort());

  for (const [item, count] of [[4, 1], [5, 8]]) {
    practice(item);
    const state = whiteGame();
    if (item === 5) assert.deepEqual(getGroupInfo(state.board, m - 1, m).liberties, [{ row: m, col: m }]);
    if (item === 4) assert.deepEqual(getGroupInfo(state.board, m - 1, m).liberties, [{ row: m, col: m }]);
    assert.equal(playStone(state, m, m), true);
    assert.equal(state.captures[WHITE], count);
    lesson.handlePoint(m, m);
    assert.deepEqual(board.board, state.board);
    assert.equal(board.board[m][m], WHITE);
    assert.match(ids.eyePrompt.textContent, /练习完成/);
    control('reset');
    help('answer');
    assert.match(feedback.text, /白方下在/);
  }

  for (let quiz = 0; quiz < 5; quiz += 1) {
    ids.eyeQuizzes.children[quiz].click();
    const correct = [0, 1, 0, 1, 0][quiz];
    ids.eyeQuestion.children[2 - correct].click();
    assert.equal(feedback.state, 'error');
    ids.eyeQuestion.children[1 + correct].click();
    assert.equal(feedback.state, 'success');
    assert.equal(ids.eyeQuestion.children[1 + correct].disabled, true);
  }

  demo(0);
  control('next');
  assert.equal(board.selected.size, 8);
  assert.equal(playStone(whiteGame(), m, m), false);
  control('next');
  control('next');
  const fullRing = board.board.map(row => [...row]);
  assert.equal(fullRing[m - 1][m - 1], BLACK);
  assert.deepEqual([...board.focus], [`${m - 1},${m - 1}`]);
  assert.match(feedback.text, /另一种棋形/);
  control('next');
  const reducedRing = fullRing.map(row => [...row]);
  reducedRing[m - 1][m - 1] = null;
  assert.deepEqual(board.board, reducedRing);
  assert.equal(board.selected.size, 7);
  assert.equal(getGroupInfo(board.board, m - 1, m).stones.length, 7);
  assert.equal(playStone(whiteGame(), m, m), false);
  assert.deepEqual([...board.focus], [`${m},${m}`]);
  assert.match(feedback.text, /一只眼不能保证活棋/);
  control('previous');
  assert.deepEqual(board.board, fullRing);
  demo(1);
  assert.equal(playStone(whiteGame(), 0, m), false);
  control('next');
  assert.equal(playStone(whiteGame(), 0, 0), false);
  demo(2);
  control('next');
  assert.deepEqual(getGroupInfo(board.board, m - 1, m).liberties, [{ row: m, col: m }]);
  control('next');
  assert.equal(board.board.flat().filter(stone => stone === BLACK).length, 0);
  assert.equal(board.board[m][m], WHITE);
  demo(3);
  control('next');
  assert.equal(board.board[m - 1][m], null);
  assert.equal(board.board[m][m], WHITE);
  demo(4);
  control('next');
  assert.equal(board.selected.size, 13);
  assert.equal(board.focus.size, 2);
  const replay = whiteGame();
  for (const count of [5, 10, 16]) {
    control('next');
    let added = 0;
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (board.board[row][col] === WHITE && replay.board[row][col] === null) {
          assert.equal(playStone(replay, row, col), true);
          assert.equal(replay.captures[WHITE], 0);
          assert.equal(passTurn(replay), true);
          added += 1;
        }
      }
    }
    assert.ok(added > 0);
    assert.equal(board.board.flat().filter(stone => stone === WHITE).length, count);
    assert.deepEqual(board.board, replay.board);
  }
  const surroundedGroup = getGroupInfo(board.board, m - 1, m);
  assert.equal(surroundedGroup.stones.length, 13);
  assert.deepEqual(surroundedGroup.liberties.map(({ row, col }) => `${row},${col}`).sort(),
    [`${m},${m - 1}`, `${m},${m + 1}`].sort());
  for (const col of [m - 1, m + 1]) assert.equal(playStone(whiteGame(), m, col), false);
  control('next');
  assert.match(feedback.text, /两只独立的真眼活着/);
}
control('voice');
demo(0);
for (let step = 0; step < 3; step += 1) control('next');
assert.match(spoken.at(-1).text, /另一种棋形/);
control('next');
assert.match(spoken.at(-1).text, /七颗黑棋仍连成一串/);
lesson.enter();
assert.equal(board.size, 19);
lesson.leave();
console.log('Go eye lesson passed: eye positions, captures, two eyes, quizzes and all board sizes.');
