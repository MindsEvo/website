import assert from 'node:assert/strict';
import { createPassLesson, passMoveNumbers, passRecordFrames } from '../go/academy/pass-lesson.mjs';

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
      contains: name => classes.has(name),
      toggle: (name, force) => force ? classes.add(name) : classes.delete(name)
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
  'passContent', 'passControls', 'passQuestion', 'passPracticePrompt', 'passPhase', 'passCue',
  'passDemos', 'passPractices', 'passQuizzes', 'passActions'
].map(id => [id, new Element()]));
const controls = ids.passControls;
const actions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset', 'pass', 'resume', 'confirm']
  .map(action => [action, new Element()]));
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
ids.passActions.querySelector = selector => actions[selector.match(/data-action="([^"]+)"/)?.[1]];
ids.passContent.querySelectorAll = () => [...ids.passDemos.children, ...ids.passPractices.children, ...ids.passQuizzes.children];
globalThis.document = { getElementById: id => ids[id], createElement: () => new Element(), addEventListener() {} };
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
const lesson = createPassLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; },
  bank: { demos: [], practices: [], quizzes: [] }
});
const control = button => {
  const listener = ['pass', 'resume', 'confirm'].includes(button.dataset.action)
    ? ids.passActions.listeners.click : controls.listeners.click;
  listener({ target: { closest: () => button } });
};
const help = action => ids.passContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const highlighted = () => ['pass', 'resume', 'confirm']
  .filter(action => actions[action].classList.contains('is-practice-prompt'));

const recordFrames = passRecordFrames(
  { stones: [], turn: 'B' },
  {
    turn: 'B', komi: 3.5, moves: [
      { color: 'B', pass: true }, { color: 'W', row: 2, col: 6, pass: false },
      { color: 'B', row: 2, col: 7, pass: false }, { color: 'W', pass: true },
      { color: 'B', row: 3, col: 6, pass: false }, { color: 'W', pass: true }, { color: 'B', pass: true }
    ]
  },
  9
);
assert.deepEqual(recordFrames.map(frame => frame.moveNumber), [1, 2, 3, 4, 5, 6, 7]);
assert.match(recordFrames[0].text, /黑方停着/);
assert.match(recordFrames[1].text, /白方在 G7 落子.*计数清零/);
assert.match(recordFrames.at(-1).text, /连续第二次停着.*进入数子阶段/);
assert.match(`这是一个 AI 对弈的次序和结局。${recordFrames[0].text}`, /^这是一个 AI 对弈的次序和结局。第 1 手/);
assert.deepEqual([...passMoveNumbers(
  { moves: recordFrames.map(frame => frame.move) },
  recordFrames.at(-1).state,
  6
).values()], [2, 3, 5]);
assert.ok([...passMoveNumbers(
  { moves: recordFrames.map(frame => frame.move) },
  recordFrames.at(-1).state,
  6
).values()].length === 3);

lesson.enter();
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
assert.equal(ids.passDemos.children.length, 1);
ids.passDemos.children[0].click();
assert.equal(board.turn, 'B');
assert.match(ids.passPhase.textContent, /0 次 · 对弈中/);
assert.equal(ids.passCue.hidden, true);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
const next = [...timers.values()][0];
timers.clear();
next();
assert.equal(board.turn, 'W');
assert.match(ids.passPhase.textContent, /1 次 · 对弈中/);
assert.match(spoken.at(-1).text, /没有结束/);
assert.equal(ids.passCue.dataset.color, 'B');
assert.match(ids.passCue.textContent, /黑方停着（Pass）/);
const advance = () => {
  spoken.at(-1).onend();
  assert.equal(timers.size, 1);
  const callback = [...timers.values()][0];
  timers.clear();
  callback();
};
advance();
assert.equal(board.board[4][4], 'W');
assert.equal(board.turn, 'B');
assert.equal(board.highlights.intersections.has('4,4'), true);
assert.match(ids.passPhase.textContent, /0 次 · 对弈中/);
assert.equal(ids.passCue.hidden, true);
advance();
assert.equal(board.turn, 'W');
assert.match(ids.passPhase.textContent, /1 次 · 对弈中/);
assert.equal(ids.passCue.dataset.color, 'B');
control(actions.play);
assert.equal(actions.play.textContent, '▶ 播放');
assert.equal(timers.size, 0);
control(actions.play);
advance();
assert.equal(board.scoring, true);
assert.equal(board.finished, false);
assert.match(ids.passPhase.textContent, /2 次 · 数子阶段/);
assert.equal(ids.passCue.dataset.color, 'W');
assert.match(ids.passCue.textContent, /白方停着（Pass）/);
advance();
assert.equal(board.scoring, true);
assert.equal(board.finished, false);
assert.equal(ids.passCue.hidden, true);
assert.match(feedback.text, /有争议.*恢复对弈/);
advance();
assert.equal(board.scoring, true);
assert.equal(board.finished, false);
assert.match(feedback.text, /确认结束/);
spoken.at(-1).onend();
assert.equal(timers.size, 0);
assert.equal(actions.play.textContent, '▶ 播放');
control(actions.voice);
ids.passDemos.children[0].click();
assert.equal(timers.size, 1);
control(actions.play);
assert.equal(timers.size, 0);
control(actions.play);
assert.equal(timers.size, 1);
const silentNext = [...timers.values()][0];
timers.clear();
silentNext();
assert.match(ids.passPhase.textContent, /1 次 · 对弈中/);
control(actions.voice);

ids.passPractices.children[0].click();
assert.equal(ids.passCue.hidden, true);
assert.deepEqual(highlighted(), ['pass']);
const beforePass = board.board.map(row => [...row]);
lesson.handlePoint(8, 8);
assert.equal(board.incorrect, '8,8');
assert.equal(feedback.state, 'error');
control(actions.pass);
assert.deepEqual(board.board, beforePass);
assert.equal(board.turn, 'W');
assert.match(ids.passPhase.textContent, /1 次 · 对弈中/);
assert.equal(actions.pass.disabled, true);
assert.deepEqual(highlighted(), []);
lesson.handlePoint(4, 3);
assert.equal(board.incorrect, '4,3');
assert.equal(feedback.state, 'error');
lesson.handlePoint(4, 4);
assert.equal(board.board[4][4], 'W');
assert.equal(board.turn, 'B');
assert.match(ids.passPhase.textContent, /0 次 · 对弈中/);
assert.equal(feedback.state, 'success');
assert.match(spoken.at(-1).text, /E5/);
control(actions.reset);
assert.deepEqual(highlighted(), ['pass']);
control(actions.pass);
help('answer');
assert.equal(board.board[4][4], 'W');
assert.match(feedback.text, /参考答案/);
assert.match(ids.passPhase.textContent, /0 次 · 对弈中/);
assert.deepEqual(highlighted(), []);

ids.passQuizzes.children[1].click();
assert.match(spoken.at(-1).text, /连续停着次数怎样变化.*E5.*选项一，清零.*选项二，仍然算一次/);
assert.equal(board.highlights.intersections.has('4,4'), true);
ids.passQuestion.children[2].click();
assert.equal(feedback.state, 'error');
assert.equal(ids.passQuestion.children[2].classList.contains('answer-incorrect'), true);
assert.equal(board.board[4][4], 'W');
ids.passQuestion.children[1].click();
assert.equal(feedback.state, 'success');
assert.equal(ids.passQuestion.children[1].disabled, true);

for (const sizeButton of sizeButtons) {
  control(sizeButton);
  const size = Number(sizeButton.dataset.boardSize);
  const middle = Math.floor(size / 2);
  ids.passDemos.children[0].click();
  control(actions.play);
  control(actions.next);
  assert.match(ids.passPhase.textContent, /1 次 · 对弈中/);
  control(actions.next);
  assert.equal(board.board[middle][middle], 'W');
  assert.equal(board.highlights.intersections.has(`${middle},${middle}`), true);
  assert.match(ids.passPhase.textContent, /0 次 · 对弈中/);
  control(actions.previous);
  assert.match(ids.passPhase.textContent, /1 次 · 对弈中/);
  assert.equal(ids.passCue.dataset.color, 'B');

  ids.passPractices.children[0].click();
  control(actions.pass);
  lesson.handlePoint(middle, middle);
  assert.equal(board.board[middle][middle], 'W');
  assert.match(ids.passPhase.textContent, /0 次 · 对弈中/);

  ids.passPractices.children[1].click();
  assert.deepEqual(highlighted(), ['pass']);
  control(actions.pass);
  assert.deepEqual(highlighted(), ['pass']);
  assert.equal(board.turn, 'W');
  assert.equal(board.scoring, false);
  assert.match(ids.passPhase.textContent, /1 次 · 对弈中/);
  control(actions.pass);
  assert.deepEqual(highlighted(), []);
  assert.equal(board.scoring, true);
  assert.equal(board.finished, false);
  assert.match(ids.passPhase.textContent, /2 次 · 数子阶段/);
  assert.match(feedback.text, /还没有宣布胜负/);

  ids.passPractices.children[2].click();
  assert.deepEqual(highlighted(), ['resume']);
  assert.equal(board.scoring, true);
  control(actions.resume);
  assert.deepEqual(highlighted(), []);
  assert.equal(board.scoring, false);
  assert.equal(board.finished, false);
  assert.match(ids.passPhase.textContent, /0 次 · 对弈中/);

  ids.passPractices.children[3].click();
  assert.deepEqual(highlighted(), ['confirm']);
  assert.equal(board.scoring, true);
  control(actions.confirm);
  assert.deepEqual(highlighted(), []);
  assert.equal(board.scoring, false);
  assert.equal(board.finished, true);
  assert.match(ids.passPhase.textContent, /已确认结束（示意）/);
  assert.match(feedback.text, /不计算胜负/);
  control(actions.reset);
  assert.deepEqual(highlighted(), ['confirm']);
  assert.equal(board.scoring, true);
  assert.equal(board.finished, false);
}
lesson.leave();
assert.deepEqual(highlighted(), []);
ids.passDemos.children[0].click();
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lesson.leave();
assert.equal(timers.size, 0);
assert.equal(ids.passCue.hidden, true);
console.log('Go pass lesson passed: demonstrations, pass counting, scoring, resume, quizzes and board sizes.');
