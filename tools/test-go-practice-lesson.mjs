import assert from 'node:assert/strict';
import { BLACK, WHITE, calculateAreaScore } from '../go/core.mjs';
import { createPracticeLesson } from '../go/academy/practice-lesson.mjs';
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
  append(child) { this.children.push(child); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  click() { if (!this.disabled) this.listeners.click?.(); }
  querySelectorAll(selector) { return selector === 'button' ? this.children.filter(child => child.type === 'button') : []; }
}

const ids = Object.fromEntries([
  'practiceContent', 'practiceControls', 'practiceQuestion', 'practicePrompt',
  'practiceSummary', 'practiceDemos', 'practiceExercises', 'practiceQuizzes'
].map(id => [id, new Element()]));
const controls = ids.practiceControls;
const actions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset', 'pass', 'confirm']
  .map(action => [action, new Element()]));
for (const [action, button] of Object.entries(actions)) button.dataset.action = action;
const volume = { value: '80' };
const speed = new Element();
speed.value = '5';
const speedValue = new Element();
const sizeSelect = new Element();
const komiSelect = new Element();
controls.querySelector = selector => {
  if (selector === '[data-setting="volume"]') return volume;
  if (selector === '[data-setting="speed"]') return speed;
  if (selector === '[data-speed-value]') return speedValue;
  if (selector === '[data-setting="board-size"]') return sizeSelect;
  if (selector === '[data-setting="komi"]') return komiSelect;
  return actions[selector.match(/data-action="([^"]+)"/)?.[1]];
};
ids.practiceContent.querySelectorAll = () => [...ids.practiceDemos.children, ...ids.practiceExercises.children, ...ids.practiceQuizzes.children];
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
const lesson = createPracticeLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const control = action => controls.listeners.click({ target: { closest: () => actions[action] } });
const changeSize = size => { sizeSelect.value = String(size); sizeSelect.listeners.change(); };
const changeKomi = komi => { komiSelect.value = String(komi); komiSelect.listeners.change(); };
const help = action => ids.practiceContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const exercise = index => ids.practiceExercises.children[index].click();
const demo = index => ids.practiceDemos.children[index].click();

lesson.enter();
assert.equal(board.size, 9);
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);

for (const size of [9, 13, 19]) {
  changeSize(size);
  assert.equal(Number(komiSelect.value), defaultKomi(size));
  const middle = Math.floor(size / 2);

  exercise(0);
  lesson.handlePoint(0, 0);
  assert.equal(feedback.state, 'error');
  assert.equal(board.turn, BLACK);
  help('hint');
  assert.match(feedback.text, /提示/);
  lesson.handlePoint(middle + 1, middle);
  assert.equal(feedback.state, 'success');
  assert.equal(board.board[middle][middle], null);
  assert.equal(board.board[middle + 1][middle], BLACK);
  assert.equal(board.turn, WHITE);
  lesson.handlePoint(0, 0);
  assert.equal(board.board[0][0], WHITE);
  assert.equal(board.turn, BLACK);
  assert.match(ids.practicePrompt.textContent, /练习完成/);
  control('reset');
  assert.equal(board.board[middle][middle], WHITE);

  exercise(1);
  lesson.handlePoint(0, 0);
  assert.equal(feedback.state, 'error');
  lesson.handlePoint(middle, middle);
  assert.equal(feedback.state, 'success');
  assert.equal(board.incorrect, `${middle},${middle}`);
  assert.equal(board.board[middle][middle], null);
  assert.equal(board.turn, BLACK);
  lesson.handlePoint(middle, middle);
  assert.equal(feedback.state, 'error');
  lesson.handlePoint(size - 1, size - 1);
  assert.equal(board.board[size - 1][size - 1], BLACK);
  assert.equal(board.turn, WHITE);

  exercise(2);
  assert.equal(board.board[1][1], null);
  assert.equal(board.board[2][1], BLACK);
  assert.equal(board.turn, WHITE);
  lesson.handlePoint(1, 1);
  assert.equal(board.incorrect, '1,1');
  assert.equal(board.turn, WHITE);
  lesson.handlePoint(size - 3, size - 3);
  assert.equal(board.board[size - 3][size - 3], WHITE);
  lesson.handlePoint(size - 3, size - 4);
  assert.equal(board.board[size - 3][size - 4], BLACK);
  lesson.handlePoint(1, 1);
  assert.equal(board.board[1][1], WHITE);
  assert.equal(board.board[2][1], null);
  assert.equal(board.turn, BLACK);

  exercise(3);
  assert.equal(actions.pass.disabled, false);
  assert.equal(actions.confirm.disabled, true);
  control('confirm');
  assert.equal(board.scoring, false);
  control('pass');
  assert.equal(board.turn, WHITE);
  assert.equal(board.scoring, false);
  control('pass');
  assert.equal(board.scoring, true);
  assert.equal(actions.pass.disabled, true);
  assert.equal(actions.confirm.disabled, false);
  const score = calculateAreaScore(board.board, size, new Set(), defaultKomi(size));
  assert.equal(score.winner, WHITE);
  assert.equal(score.difference, defaultKomi(size));
  assert.match(ids.practiceSummary.textContent, new RegExp(`白方胜 ${defaultKomi(size)} 目`));
  assert.equal(board.territory.size, size * (size - 2));
  control('confirm');
  assert.equal(board.finished, true);
  assert.equal(actions.confirm.disabled, true);
  assert.match(ids.practiceSummary.textContent, /模拟结果已确认/);

  for (let item = 0; item < 4; item += 1) {
    exercise(item);
    help('answer');
    assert.match(feedback.text, /参考答案/);
    assert.match(ids.practicePrompt.textContent, /练习完成/);
    help('hint');
    assert.match(feedback.text, /练习已完成/);
    if (item === 2) {
      assert.equal(board.board[1][1], WHITE);
      assert.equal(board.board[2][1], null);
    }
    if (item === 3) assert.equal(board.finished, true);
  }

  for (let quiz = 0; quiz < 5; quiz += 1) {
    ids.practiceQuizzes.children[quiz].click();
    assert.ok(spoken.at(-1).text.startsWith(ids.practiceQuestion.children[0].textContent));
    assert.ok(spoken.at(-1).text.includes(`选项1：${ids.practiceQuestion.children[1].textContent}`));
    assert.ok(spoken.at(-1).text.includes(`选项2：${ids.practiceQuestion.children[2].textContent}`));
    const correct = [0, 1, 0, 1, 0][quiz];
    ids.practiceQuestion.children[2 - correct].click();
    assert.equal(feedback.state, 'error');
    ids.practiceQuestion.children[1 + correct].click();
    assert.equal(feedback.state, 'success');
    assert.equal(ids.practiceQuestion.children[1 + correct].disabled, true);
  }
}

changeSize(9);
changeKomi(0);
exercise(3);
help('answer');
assert.match(ids.practiceSummary.textContent, /和棋/);
changeKomi(5.5);
help('answer');
assert.match(ids.practiceSummary.textContent, /白方胜 5\.5 目/);
lesson.enter();
assert.equal(Number(komiSelect.value), 5.5);

demo(2);
assert.match(spoken.at(-1).text, /轮到黑方/);
assert.equal(board.board[1][1], WHITE);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
control('next');
assert.equal(timers.size, 0);
assert.equal(board.board[1][1], null);
assert.equal(board.board[2][1], BLACK);
control('next');
assert.equal(board.incorrect, '1,1');
control('next');
control('next');
control('next');
assert.equal(board.board[1][1], WHITE);
assert.equal(board.board[2][1], null);
control('previous');
assert.equal(board.board[1][1], null);
control('play');
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lesson.leave();
assert.equal(timers.size, 0);
console.log('Go practice lesson passed: rules, demonstrations, scoring, answers, quizzes and all board sizes.');
