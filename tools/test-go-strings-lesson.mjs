import assert from 'node:assert/strict';
import { BLACK, WHITE, getGroupInfo } from '../go/core.mjs';
import { createStringsLesson } from '../go/academy/strings-lesson.mjs';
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
  'stringsContent', 'stringsControls', 'stringsPrompt', 'stringsQuestion',
  'stringsDemos', 'stringsPractices', 'stringsQuizzes', 'stringsObserve',
  'stringsPracticePicker', 'stringsPracticeExample', 'stringsQuizPicker', 'stringsQuizExample'
].map(id => [id, new Element()]));
const controls = ids.stringsControls;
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
ids.stringsContent.querySelectorAll = () => [...ids.stringsDemos.children, ...ids.stringsPractices.children, ...ids.stringsQuizzes.children].map(element => element.children[0]).concat(ids.stringsObserve);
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
const lesson = createStringsLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const control = action => controls.listeners.click({ target: { closest: () => actions[action] } });
const changeSize = size => { sizeSelect.value = String(size); sizeSelect.listeners.change(); };
const help = action => ids.stringsContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const practice = index => {
  const [group, choice] = [[1, 0], [1, 1], [2, 2], [2, 3], [0, 4], [3, 5], [4, 6]][index];
  const [button, menu] = ids.stringsPractices.children[group].children;
  button.click();
  menu.children.find(option => option.dataset.topicChoice === String(choice)).click();
};
const demo = index => ids.stringsDemos.children[index].click();
const point = (size, row, col) => [Math.floor(size / 2) + row, Math.floor(size / 2) + col];
const pointKey = (size, row, col) => point(size, row, col).join(',');

lesson.enter();
assert.equal(board.size, 9);
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
assert.deepEqual(ids.stringsPractices.children.map(button => button.textContent), ids.stringsDemos.children.map(button => button.textContent));
assert.deepEqual(ids.stringsQuizzes.children.map(button => button.textContent), ids.stringsDemos.children.map(button => button.textContent));
practice(1);
assert.deepEqual(ids.stringsPractices.children[1].children[1].children.map(option => option.dataset.topicChoice), ['0', '1']);
assert.match(ids.stringsPractices.children[1].children[1].children[1].textContent, /找弯曲棋串/);
assert.equal(ids.stringsPractices.children[1].attributes['aria-pressed'], 'true');
ids.stringsQuizzes.children[1].click();
assert.match(ids.stringsQuestion.children[0].textContent, /拐弯/);
demo(2);
assert.equal(board.selected.size, 1);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
control('next');
assert.equal(timers.size, 0);
assert.equal(board.selected.size, 3);
assert.equal(board.board[4][5], BLACK);
control('previous');
assert.equal(board.selected.size, 1);
control('next');
control('play');
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lesson.leave();
assert.equal(timers.size, 0);
ids.stringsQuizzes.children[0].click();
assert.ok(spoken.at(-1).text.startsWith(ids.stringsQuestion.children[0].textContent));
assert.ok(spoken.at(-1).text.includes(`选项1：${ids.stringsQuestion.children[1].textContent}`));
assert.ok(spoken.at(-1).text.includes(`选项2：${ids.stringsQuestion.children[2].textContent}`));
control('voice');

for (const size of [9, 13, 19]) {
  changeSize(size);
  assert.equal(board.size, size);
  if (size !== 9) assert.deepEqual(JSON.parse(storage.get('mindsevo.go.settings')), { size, komi: defaultKomi(size) });
  const middle = Math.floor(size / 2);

  const groups = [
    [[0, -1], [0, 0], [0, 1]],
    [[-1, 0], [0, 0], [0, 1], [1, 1], [1, 2]],
    [[-1, 0], [0, 0]]
  ];
  for (let item = 0; item < groups.length; item += 1) {
    practice(item);
    const expected = getGroupInfo(board.board, middle, middle);
    assert.equal(expected.stones.length, groups[item].length);
    assert.equal(board.focus.has(pointKey(size, 0, 0)), true);
    lesson.handlePoint(...point(size, 3, 3));
    assert.equal(feedback.state, 'error');
    assert.equal(board.incorrect, pointKey(size, 3, 3));
    help('hint');
    assert.match(feedback.text, /提示/);
    for (const [row, col] of groups[item]) lesson.handlePoint(...point(size, row, col));
    assert.equal(board.selected.size, expected.stones.length);
    assert.equal(board.liberties.size, expected.liberties.length);
    assert.match(ids.stringsPrompt.textContent, /练习完成/);
    help('hint');
    assert.match(feedback.text, /练习已完成/);
    control('reset');
    assert.equal(board.selected.size, 0);
    help('answer');
    assert.equal(board.selected.size, expected.stones.length);
    assert.equal(board.liberties.size, expected.liberties.length);
    assert.match(feedback.text, /参考答案/);
  }

  for (const move of [[0, 1], [1, 0]]) {
    practice(3);
    lesson.handlePoint(...point(size, 2, 2));
    assert.equal(feedback.state, 'error');
    assert.equal(board.board[middle + 2][middle + 2], null);
    lesson.handlePoint(...point(size, ...move));
    assert.equal(feedback.state, 'success');
    assert.equal(board.board[middle + move[0]][middle + move[1]], BLACK);
    assert.equal(board.selected.size, 3);
    assert.equal(getGroupInfo(board.board, middle, middle).stones.length, 3);
  }
  practice(3);
  help('answer');
  assert.deepEqual([...board.focus].sort(), [pointKey(size, 0, 1), pointKey(size, 1, 0)].sort());
  assert.match(feedback.text, /或/);

  ids.stringsObserve.click();
  lesson.handlePoint(...point(size, 1, 0));
  assert.equal(board.board[middle + 1][middle], WHITE);
  assert.equal(board.selected.size, 1);
  assert.equal(board.liberties.size, getGroupInfo(board.board, middle + 1, middle).liberties.length);
  lesson.handlePoint(...point(size, 0, 0));
  assert.equal(board.selected.size, 5);
  lesson.handlePoint(...point(size, 3, 3));
  assert.equal(feedback.state, 'error');

  for (let quiz = 0; quiz < 4; quiz += 1) {
    ids.stringsQuizzes.children[[0, 2, 3, 4][quiz]].click();
    const correct = [0, 1, 0, 1][quiz];
    ids.stringsQuestion.children[2 - correct].click();
    assert.equal(feedback.state, 'error');
    ids.stringsQuestion.children[1 + correct].click();
    assert.equal(feedback.state, 'success');
    assert.equal(ids.stringsQuestion.children[1 + correct].disabled, true);
    if (quiz === 1) assert.equal(board.selected.size, 3);
    if (quiz === 3) assert.equal(board.liberties.size, getGroupInfo(board.board, middle, middle).liberties.length);
  }

  practice(4);
  lesson.handlePoint(...point(size, 0, 0));
  assert.match(ids.stringsPrompt.textContent, /练习完成/);
  practice(5);
  lesson.handlePoint(...point(size, 0, 1));
  assert.equal(feedback.state, 'error');
  lesson.handlePoint(...point(size, 0, 0));
  lesson.handlePoint(...point(size, 1, 0));
  assert.match(ids.stringsPrompt.textContent, /练习完成/);
  practice(6);
  const liberties = getGroupInfo(board.board, middle, middle).liberties;
  assert.equal(board.selected.size, 4);
  lesson.handlePoint(middle, middle);
  assert.equal(feedback.state, 'error');
  const [first, ...rest] = liberties;
  lesson.handlePoint(first.row, first.col);
  lesson.handlePoint(first.row, first.col);
  assert.equal(board.liberties.size, 1);
  assert.match(feedback.text, /只算一次/);
  for (const liberty of rest) lesson.handlePoint(liberty.row, liberty.col);
  assert.equal(board.liberties.size, liberties.length);
  assert.match(ids.stringsPrompt.textContent, /练习完成/);
  control('reset');
  assert.equal(board.liberties.size, 0);
  help('answer');
  assert.equal(board.liberties.size, liberties.length);
  assert.match(feedback.text, /参考答案/);
}

lesson.enter();
assert.equal(board.size, 19);
lesson.leave();
console.log('Go strings lesson passed: demonstrations, group identification, alternate connections, quizzes and all board sizes.');
