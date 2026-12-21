import assert from 'node:assert/strict';
import metadata from '../go/academy/ko-bank.mjs';
import { createGame, getGroupInfo, playStone } from '../go/core.mjs';

const bankParts = [
  ...metadata.demos.flatMap(demo => demo.steps),
  ...metadata.practices.flatMap(practice => practice.steps),
  ...metadata.quizzes.flatMap(quiz => quiz.steps)
];
for (const part of bankParts) {
  for (const size of [9, 13, 19]) {
    part.positions = {
      ...part.positions,
      [size]: [...(part.positions?.[size] ?? part.stones), [0, size - 1, 'B']]
    };
  }
}
const { createKoLesson } = await import('../go/academy/ko-lesson.mjs');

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
  'koContent', 'koControls', 'koQuestion', 'koPracticePrompt', 'koDemos', 'koPractices', 'koQuizzes'
].map(id => [id, new Element()]));
const controls = ids.koControls;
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
ids.koContent.querySelectorAll = () => [...ids.koDemos.children, ...ids.koPractices.children, ...ids.koQuizzes.children];
globalThis.document = { getElementById: id => ids[id], createElement: () => new Element() };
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
const lesson = createKoLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const control = button => controls.listeners.click({ target: { closest: () => button } });
const help = action => ids.koContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });

lesson.enter();
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
ids.koDemos.children[0].click();
assert.equal(board.board[1][1], 'W');
assert.equal(board.highlights.intersections.has('2,1'), true);
assert.match(spoken.at(-1).text, /B7/);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
const next = [...timers.values()][0];
timers.clear();
next();
assert.equal(board.board[1][1], null);
assert.equal(board.board[2][1], 'B');
assert.equal(board.turn, 'W');
assert.equal(board.game.turn, 'W');
assert.equal(board.game.history.length, 1);
assert.equal(playStone(structuredClone(board.game), 1, 1), false);
const captured = board.board.map(row => [...row]);
control(actions.next);
assert.deepEqual(board.board, captured);
assert.equal(board.incorrect, '1,1');
assert.equal(board.incorrectDescription, '禁止立即回提');
assert.equal(board.liberties.has('1,1'), false);
assert.match(spoken.at(-1).text, /还原.*棋盘局面/);

// Without the ko history, this same recapture would be legal, so the rejection is not suicide.
const withoutHistory = createGame(9, { board: captured, turn: 'W' });
assert.equal(playStone(withoutHistory, 1, 1), true);
assert.equal(withoutHistory.captures.W, 1);

ids.koPractices.children[1].click();
lesson.handlePoint(8, 8);
assert.equal(feedback.state, 'error');
assert.equal(board.incorrect, '8,8');
lesson.handlePoint(1, 1);
assert.equal(feedback.state, 'success');
assert.deepEqual(board.board, captured);
assert.equal(board.turn, 'W');
help('answer');
assert.match(feedback.text, /参考答案：B8/);
control(actions.reset);
assert.equal(board.incorrect, null);
help('hint');
assert.match(spoken.at(-1).text, /立即回提/);

ids.koQuizzes.children[0].click();
assert.match(spoken.at(-1).text, /白方能立即在圈出的点回提吗.*B8.*选项1：不能.*选项2：可以/);
assert.equal(board.highlights.intersections.has('1,1'), true);
ids.koQuestion.children[2].click();
assert.equal(feedback.state, 'error');
assert.equal(board.incorrect, '1,1');
assert.equal(ids.koQuestion.children[2].classList.contains('answer-incorrect'), true);
ids.koQuestion.children[1].click();
assert.equal(feedback.state, 'success');
assert.equal(ids.koQuestion.children[1].disabled, true);

ids.koQuizzes.children[2].click();
ids.koQuestion.children[2].click();
assert.match(feedback.text, /不一定是劫材/);
ids.koQuizzes.children[3].click();
ids.koQuestion.children[2].click();
assert.match(feedback.text, /不一定应劫/);

for (const sizeButton of sizeButtons) {
  control(sizeButton);
  const size = Number(sizeButton.dataset.boardSize);
  const moves = [[2, 1], [1, 1], [size - 3, size - 3], [1, 1]];
  for (const [i, move] of moves.entries()) {
    ids.koPractices.children[i].click();
    const before = board.board.map(row => [...row]);
    assert.equal(board.board[0][size - 1], 'B');
    if (i === 0) {
      const sequence = createGame(size, { board: before, turn: 'B' });
      assert.equal(playStone(sequence, 2, 1), true);
      assert.equal(playStone(sequence, 1, 1), false);
      assert.equal(playStone(sequence, size - 3, size - 3), true);
      assert.equal(playStone(sequence, size - 3, size - 4), true);
      assert.equal(playStone(sequence, 1, 1), true);
      assert.equal(playStone(sequence, 2, 1), false);
    }
    lesson.handlePoint(...move);
    assert.equal(feedback.state, 'success');
    if (i === 0) {
      assert.equal(board.board[2][1], 'B');
      assert.equal(board.board[1][1], null);
    } else if (i === 1) {
      assert.deepEqual(board.board, before);
      assert.equal(board.turn, 'W');
    } else if (i === 2) {
      assert.equal(board.board[size - 3][size - 3], 'W');
      assert.equal(board.turn, 'B');
    } else {
      assert.equal(board.board[1][1], 'W');
      assert.equal(board.board[2][1], null);
      assert.equal(board.board[size - 3][size - 3], 'W');
      assert.equal(board.board[size - 3][size - 4], 'B');
      assert.equal(board.turn, 'B');
      assert.match(feedback.text, /黑方也不能立即回提/);
    }
  }
  control(actions.reset);
  assert.equal(board.board[1][1], null);
  assert.equal(board.board[2][1], 'B');
  assert.equal(board.turn, 'W');

  ids.koDemos.children[1].click();
  for (let i = 0; i < 4; i += 1) control(actions.next);
  assert.equal(board.board[1][1], 'W');
  assert.equal(board.turn, 'B');
  const whiteRecapture = board.board.map(row => [...row]);
  control(actions.next);
  assert.deepEqual(board.board, whiteRecapture);
  assert.equal(board.incorrect, '2,1');
  assert.equal(board.incorrectDescription, '禁止立即回提');
  assert.equal(board.liberties.has('2,1'), false);
  assert.match(spoken.at(-1).text, /黑方不能立即/);
  control(actions.next);
  assert.equal(board.board[size - 5][size - 3], 'B');
  assert.equal(board.turn, 'W');
  control(actions.next);
  assert.equal(board.board[size - 5][size - 4], 'W');
  assert.equal(board.turn, 'B');
  control(actions.next);
  assert.equal(board.board[1][1], null);
  assert.equal(board.board[2][1], 'B');
  assert.equal(board.turn, 'W');
  assert.match(spoken.at(-1).text, /白方又不能立即回提/);
  assert.equal(actions.next.disabled, true);
  control(actions.previous);
  assert.equal(board.board[1][1], 'W');
  assert.equal(board.board[2][1], null);

  ids.koDemos.children[2].click();
  const groupPoint = [size - 2, size - 3];
  const threat = [size - 1, size - 3];
  const save = [size - 3, size - 2];
  assert.equal(getGroupInfo(board.board, ...groupPoint).liberties.length, 2);
  assert.equal(board.selected.size, 3);
  const responseLine = createGame(size, { board: board.board, turn: board.turn });
  for (const move of [threat, save, [1, 1], [size - 1, 2], [size - 2, 3], [2, 1], [size - 4, size - 2]]) {
    assert.equal(playStone(responseLine, ...move), true);
  }
  assert.deepEqual(getGroupInfo(responseLine.board, ...groupPoint).liberties, [{ row: size - 3, col: size - 1 }]);
  control(actions.next);
  assert.equal(board.board[threat[0]][threat[1]], 'W');
  assert.deepEqual(getGroupInfo(board.board, ...groupPoint).liberties, [{ row: save[0], col: save[1] }]);
  control(actions.next);
  assert.equal(board.board[save[0]][save[1]], 'B');
  assert.ok(getGroupInfo(board.board, ...groupPoint).liberties.length >= 2);
  control(actions.next);
  assert.equal(board.board[1][1], 'W');
  assert.equal(board.board[2][1], null);
  control(actions.next);
  assert.equal(board.board[size - 1][2], 'B');
  assert.deepEqual(getGroupInfo(board.board, size - 2, 1).liberties, [{ row: size - 2, col: 3 }]);
  control(actions.next);
  assert.equal(board.board[size - 2][3], 'W');
  assert.ok(getGroupInfo(board.board, size - 2, 1).liberties.length >= 2);
  control(actions.next);
  assert.equal(board.board[1][1], null);
  assert.equal(board.board[2][1], 'B');
  control(actions.next);
  assert.equal(board.board[size - 4][size - 2], 'W');
  assert.deepEqual(getGroupInfo(board.board, ...groupPoint).liberties, [{ row: size - 3, col: size - 1 }]);
  control(actions.next);
  assert.equal(board.board[1][1], 'B');
  assert.equal(board.board[2][1], 'B');
  assert.equal(getGroupInfo(board.board, ...groupPoint).liberties.length, 1);
  assert.equal(board.board[size - 2][size - 4], 'B');
  assert.equal(board.game.captures.W, 1);
  assert.match(spoken.at(-1).text, /白方不必马上提子/);
  assert.equal(actions.next.disabled, true);
}
ids.koDemos.children[1].click();
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lesson.leave();
assert.equal(timers.size, 0);
console.log('Go ko lesson passed: ko history, demonstrations, feedback, quizzes and board sizes.');
