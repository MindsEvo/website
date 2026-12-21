import assert from 'node:assert/strict';
import { createCaptureLesson } from '../go/academy/capture-lesson.mjs';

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
  'captureContent', 'captureControls', 'captureQuestion', 'capturePracticePrompt',
  'captureDemos', 'capturePractices', 'captureQuizzes'
].map(id => [id, new Element()]));
const controls = ids.captureControls;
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
ids.captureContent.querySelectorAll = () => [
  ...ids.captureDemos.children, ...ids.capturePractices.children, ...ids.captureQuizzes.children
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
const lesson = createCaptureLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
function control(button) { controls.listeners.click({ target: { closest: () => button } }); }
function help(action) {
  ids.captureContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
}

lesson.enter();
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
ids.captureDemos.children[0].click();
assert.equal(board.board[4][4], 'W');
assert.deepEqual([...board.liberties], ['5,4']);
assert.match(spoken.at(-1).text, /E4/);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
control(actions.next);
assert.equal(board.board[4][4], null);
assert.equal(board.board[5][4], 'B');
assert.equal(board.turn, 'W');
assert.match(spoken.at(-1).text, /提走了 1 颗/);

ids.capturePractices.children[3].click();
assert.equal(board.selected.size, 2);
lesson.handlePoint(8, 8);
assert.equal(board.incorrect, '8,8');
assert.equal(feedback.state, 'error');
assert.match(spoken.at(-1).text, /最后一口气/);
lesson.handlePoint(4, 6);
assert.equal(board.board[4][4], null);
assert.equal(board.board[4][5], null);
assert.equal(board.board[4][6], 'B');
assert.equal(board.turn, 'W');
assert.match(feedback.text, /2 颗/);
help('answer');
assert.match(feedback.text, /参考答案/);
control(actions.reset);
assert.equal(board.board[4][4], 'W');
help('hint');
assert.match(spoken.at(-1).text, /空点/);

ids.captureQuizzes.children[1].click();
assert.match(spoken.at(-1).text, /黑棋占住白棋串的最后一口气后.*选项1：只提走一颗.*选项2：整串两颗都提走.*选项3：一颗也不提/);
assert.equal(feedback.text, '请选择一个答案。');
const quizSpeech = spoken.at(-1);
speed.value = '5';
speed.listeners.input();
quizSpeech.onerror();
assert.equal(feedback.text, '请选择一个答案。');
spoken.at(-1).onerror();
assert.match(feedback.text, /请选择一个答案。.*语音播放失败/);
assert.equal(board.board[4][4], 'W');
assert.equal(board.liberties.size, 0);
ids.captureQuestion.children[1].click();
assert.equal(feedback.state, 'error');
assert.equal(board.board[4][4], null);
assert.equal(ids.captureQuestion.children[1].classList.contains('answer-incorrect'), true);
ids.captureQuestion.children[2].click();
assert.equal(feedback.state, 'success');
assert.equal(ids.captureQuestion.children[2].disabled, true);

for (const sizeButton of sizeButtons) {
  control(sizeButton);
  for (const [i, expectedCount] of [1, 1, 1, 2].entries()) {
    ids.capturePractices.children[i].click();
    const size = Number(sizeButton.dataset.boardSize);
    const middle = Math.floor(size / 2);
    const moves = [[middle + 1, middle], [0, middle - 1], [1, 0], [middle, middle + 2]];
    lesson.handlePoint(...moves[i]);
    assert.equal(feedback.state, 'success');
    assert.match(feedback.text, new RegExp(`${expectedCount} 颗`));
    assert.equal(board.board.flat().filter(stone => stone === 'W').length, 0);
  }
}
lesson.leave();
console.log('Go capture lesson passed: demonstrations, feedback, captures, quizzes and board sizes.');
