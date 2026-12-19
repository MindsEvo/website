import assert from 'node:assert/strict';
import { createBoardLesson } from '../go/academy/board-lesson.mjs';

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
  querySelectorAll(selector) {
    return selector === 'button' ? this.children.filter(child => child.type === 'button') : [];
  }
}

const ids = Object.fromEntries([
  'boardLessonContent', 'boardLessonControls', 'boardDemos', 'boardPractices',
  'boardQuizzes', 'boardPracticePrompt', 'boardQuestion'
].map(id => [id, new Element()]));
const controls = ids.boardLessonControls;
const actions = Object.fromEntries(['play', 'voice', 'previous', 'next'].map(action => [action, new Element()]));
for (const [action, button] of Object.entries(actions)) button.dataset.action = action;
const volume = { value: '80' };
const speed = { value: '5' };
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
ids.boardLessonContent.querySelectorAll = () => [
  ...ids.boardDemos.children, ...ids.boardPractices.children, ...ids.boardQuizzes.children
];
globalThis.document = {
  getElementById: id => ids[id],
  createElement: () => new Element()
};
const spoken = [];
globalThis.window = {
  speechSynthesis: {
    cancel() {},
    speak(utterance) { spoken.push(utterance); }
  },
  setTimeout,
  clearTimeout
};
globalThis.SpeechSynthesisUtterance = class {
  constructor(text) { this.text = text; }
};
window.SpeechSynthesisUtterance = globalThis.SpeechSynthesisUtterance;

let board;
let feedback;
const lesson = createBoardLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
function control(button) {
  controls.listeners.click({ target: { closest: () => button } });
}

lesson.enter();
assert.equal(board.size, 9);
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
assert.equal(ids.boardDemos.children[0].attributes['aria-pressed'], 'false');
assert.deepEqual(
  ids.boardDemos.children.slice(0, 3).map(button => button.textContent),
  ['认识棋盘的线和点', '棋盘、边和角', '认识棋盘坐标']
);
ids.boardDemos.children[0].click();
assert.match(spoken.at(-1).text, /叫横线/);
assert.equal(board.highlights.horizontal, 4);
control(actions.next);
assert.equal(board.highlights.vertical, 4);
control(actions.next);
assert.equal(board.highlights.border, true);
control(actions.next);
assert.deepEqual([...board.highlights.intersections], ['4,4']);

ids.boardDemos.children[1].click();
control(actions.next);
assert.match(spoken.at(-1).text, /E5/);
ids.boardDemos.children[2].click();
assert.match(spoken.at(-1).text, /E5/);
assert.equal(board.board[4][4], 'B');
assert.deepEqual([...board.highlights.coordinates], ['4,4']);
control(actions.next);
assert.match(spoken.at(-1).text, /A9.*J1/);
assert.deepEqual([...board.highlights.coordinates], ['0,0', '8,8']);
control(actions.next);
assert.match(spoken.at(-1).text, /E5.*E9/);

ids.boardPractices.children[0].click();
assert.equal(ids.boardPractices.children[0].textContent, 'E5');
assert.equal(ids.boardPracticePrompt.textContent, '请在 E5 落下一颗黑棋。');
lesson.handlePoint(0, 0);
assert.equal(board.incorrect, '0,0');
assert.equal(feedback.state, 'error');
assert.match(feedback.text, /E5/);
lesson.handlePoint(4, 4);
assert.equal(board.board[4][4], 'B');
assert.equal(board.turn, 'W');
assert.equal(board.game.turn, 'W');
assert.equal(board.game.moves.length, 1);
assert.equal(feedback.state, 'success');

ids.boardPractices.children[3].click();
assert.match(ids.boardPracticePrompt.textContent, /E5、E9、J5、A1/);
lesson.handlePoint(4, 4);
assert.equal(board.turn, 'W');
lesson.handlePoint(0, 4);
assert.equal(board.turn, 'B');
lesson.handlePoint(4, 8);
assert.equal(board.turn, 'W');
lesson.handlePoint(8, 0);
assert.equal(board.game.history.length, 4);
assert.match(feedback.text, /完成啦/);

ids.boardQuizzes.children[0].click();
assert.equal(board.board.flat().filter(Boolean).length, 0);
const wrongAnswer = ids.boardQuestion.children[2];
wrongAnswer.click();
assert.equal(feedback.state, 'error');
assert.equal(board.board[4][4], 'B');
assert.equal(wrongAnswer.classList.contains('answer-incorrect'), true);
ids.boardQuestion.children[1].click();
assert.equal(feedback.state, 'success');
assert.equal(ids.boardQuestion.children[1].disabled, true);

control(sizeButtons[1]);
assert.equal(board.size, 13);
ids.boardPractices.children[1].click();
assert.equal(ids.boardPractices.children[1].textContent, 'G13');
assert.equal(ids.boardPracticePrompt.textContent, '请在 G13 落下一颗黑棋。');
lesson.handlePoint(0, 6);
assert.equal(board.board[0][6], 'B');
assert.equal(board.size, 13);
ids.boardQuizzes.children[3].click();
assert.match(ids.boardQuestion.children[0].textContent, /标准围棋棋盘/);
ids.boardQuestion.children[1].click();
assert.equal(feedback.state, 'error');
assert.equal(board.size, 19);
assert.equal(board.board[9][9], 'B');
assert.match(feedback.text, /K10/);
ids.boardQuestion.children[3].click();
assert.equal(feedback.state, 'success');
assert.equal(sizeButtons[2].attributes['aria-pressed'], 'true');
ids.boardPractices.children[0].click();
assert.equal(ids.boardPractices.children[0].textContent, 'K10');
assert.match(ids.boardPracticePrompt.textContent, /K10/);
lesson.handlePoint(9, 9);
assert.equal(board.board[9][9], 'B');
assert.match(feedback.text, /K10/);
lesson.leave();

console.log('Go board lesson passed: demonstrations, placement practice, turn order, quizzes and board sizes.');
