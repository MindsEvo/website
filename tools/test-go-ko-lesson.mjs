import assert from 'node:assert/strict';
import metadata from '../go/academy/ko-bank.mjs';
import { createGame, getGroupInfo, playStone } from '../go/core.mjs';
import { libertyPosition } from '../go/academy/liberties-schema.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';
import { pendingDirectoryEntries } from '../go/academy/pending-directory.mjs';

const published = await loadStoredLibertiesBank(metadata, new URL('../go/academy/ko-bank.mjs', import.meta.url), value => value);
const lessonBank = structuredClone(published);
const bankParts = [
  ...lessonBank.demos.flatMap(demo => demo.steps),
  ...lessonBank.practices.flatMap(practice => practice.steps),
  ...lessonBank.quizzes.flatMap(quiz => quiz.steps)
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
  'koContent', 'koControls', 'koQuestion', 'koPracticePrompt', 'koDemos', 'koPractices', 'koQuizzes',
  'koExamplePicker', 'koPracticeExample', 'koPracticeNavigation', 'koPreviousExercise', 'koNextExercise',
  'koQuizPicker', 'koQuizExample'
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
const lesson = createKoLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; },
  lessonBank
});
const control = button => controls.listeners.click({ target: { closest: () => button } });
const help = action => ids.koContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const choosePractice = (group, choice = 0) => {
  const menu = ids.koPractices.children[group];
  menu.children[0].click();
  menu.children[1].children[choice].click();
};
const chooseQuiz = (group, choice = 0) => {
  const menu = ids.koQuizzes.children[group];
  menu.children[0].click();
  menu.children[1].children[choice].click();
};
const advanceTimer = () => {
  assert.equal(timers.size, 1);
  const [id, callback] = [...timers.entries()][0];
  timers.delete(id);
  callback();
};

lesson.enter();
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
assert.deepEqual(ids.koPractices.children.map(button => button.textContent), ids.koDemos.children.map(button => button.textContent));
assert.deepEqual(ids.koQuizzes.children.map(button => button.textContent), ids.koDemos.children.map(button => button.textContent));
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

choosePractice(0, 1);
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
assert.match(spoken.at(-1).text, /白方能立即在圈出的点回提吗.*B8.*选项一，不能.*选项二，可以/);
assert.equal(board.highlights.intersections.has('1,1'), true);
ids.koQuestion.children[2].click();
assert.equal(feedback.state, 'error');
assert.equal(board.incorrect, '1,1');
assert.equal(ids.koQuestion.children[2].classList.contains('answer-incorrect'), true);
ids.koQuestion.children[1].click();
assert.equal(feedback.state, 'success');
assert.equal(ids.koQuestion.children[1].disabled, true);

ids.koQuizzes.children[2].click();
assert.equal(ids.koQuizzes.children[2].children[1].children.length, 2);
ids.koQuestion.children[2].click();
assert.match(feedback.text, /不一定是劫材/);
chooseQuiz(2, 1);
ids.koQuestion.children[2].click();
assert.match(feedback.text, /不一定应劫/);

for (const sizeButton of sizeButtons) {
  control(sizeButton);
  const size = Number(sizeButton.dataset.boardSize);
  for (const [group, choice, correct] of [[0, 0, 0], [1, 0, 0], [2, 0, 1], [2, 1, 1]]) {
    chooseQuiz(group, choice);
    assert.equal(ids.koQuizzes.children[group].attributes['aria-pressed'], 'true');
    assert.equal(ids.koQuizzes.children[group].children[1].children.length, group === 2 ? 2 : 1);
    ids.koQuestion.children[(correct === 0 ? 1 : 0) + 1].click();
    assert.equal(feedback.state, 'error');
    ids.koQuestion.children[correct + 1].click();
    assert.equal(feedback.state, 'success');
  }
  const moves = [[2, 1], [1, 1], [size - 3, size - 3], [1, 1]];
  for (const [i, move] of moves.entries()) {
    const [group, choice] = [[0, 0], [0, 1], [1, 0], [1, 1]][i];
    choosePractice(group, choice);
    assert.equal(ids.koPractices.children[group].attributes['aria-pressed'], 'true');
    assert.equal(ids.koPracticeNavigation.hidden, false);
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
      assert.equal(playStone(structuredClone(board.game), 2, 1), false);
      assert.equal(actions.play.disabled, false);
      assert.equal(actions.previous.disabled, true);
      spoken.at(-1).onend();
      advanceTimer();
      assert.equal(board.board[size - 2][size - 3], 'B');
      assert.equal(board.turn, 'W');
      assert.equal(board.selected.has(`${size - 2},${size - 3}`), true);
      assert.match(feedback.text, /没有合适的劫材.*争取别处的利益/);
      spoken.at(-1).onend();
      advanceTimer();
      assert.equal(board.board[2][1], 'W');
      assert.equal(board.turn, 'B');
      assert.equal(board.selected.has('1,1'), true);
      assert.equal(board.selected.has('2,1'), true);
      assert.match(feedback.text, /粘劫.*这次劫争结束/);
      assert.equal(actions.next.disabled, true);
      spoken.at(-1).onend();
      assert.equal(timers.size, 0);
      control(actions.previous);
      assert.equal(board.board[size - 2][size - 3], 'B');
      assert.equal(board.board[2][1], null);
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

}
control(sizeButtons[0]);
choosePractice(1, 1);
help('answer');
assert.match(feedback.text, /参考答案：B8/);
const originalSpeech = spoken.at(-1);
speed.value = '5';
speed.listeners.input();
originalSpeech.onend();
assert.equal(timers.size, 0);
const interrupted = spoken.at(-1);
assert.equal(interrupted.rate, 1);
control(actions.reset);
interrupted.onend();
assert.equal(timers.size, 0);
assert.equal(board.board[2][1], 'B');
lesson.handlePoint(1, 1);
spoken.at(-1).onerror();
assert.match(feedback.text, /语音播放失败/);
assert.equal(timers.size, 1);
control(actions.reset);
assert.equal(timers.size, 0);
control(actions.voice);
lesson.handlePoint(1, 1);
assert.equal(timers.size, 1);
control(actions.next);
assert.equal(timers.size, 0);
assert.equal(board.board[7][6], 'B');
control(actions.play);
assert.equal(timers.size, 1);
choosePractice(0);
assert.equal(timers.size, 0);
control(actions.voice);

const released = lesson.publishedPositions.find(item => item.group === 'demos:2' && item.number === 1);
assert.ok(released);
const workspace = structuredClone(published);
workspace.demos[2].steps[0] = structuredClone(released.position);
assert.equal(pendingDirectoryEntries(published, workspace, 'ko', lesson.publishedPositions).demos.length, 0);
workspace.demos[2].steps[0].turn = 'W';
assert.equal(pendingDirectoryEntries(published, workspace, 'ko', lesson.publishedPositions).demos.length, 1);

ids.koDemos.children[2].click();
assert.equal(board.size, 9);
assert.deepEqual(board.board, libertyPosition(released.position, 9).board);
assert.deepEqual(sizeButtons.map(button => button.disabled), [false, true, true]);
assert.equal(board.highlights.intersections.has('3,4'), true);
assert.match(spoken.at(-1).text, /黑方.*E6/);
control(sizeButtons[2]);
assert.equal(board.size, 9);
const game = createGame(9, { board: board.board, turn: 'B' });
const moves = [[3, 4], [2, 4], [6, 6], [5, 7], [3, 4], [6, 2], [5, 1], [2, 4], [1, 6], [3, 4]];
for (const [moveIndex, move] of moves.entries()) {
  assert.equal(playStone(game, ...move), true);
  control(actions.next);
  assert.deepEqual(board.board, game.board);
  assert.equal(board.turn, game.turn);
  if ([1, 4, 7].includes(moveIndex)) {
    const illegal = moveIndex === 4 ? [2, 4] : [3, 4];
    assert.equal(playStone(structuredClone(board.game), ...illegal), false);
    assert.equal(board.incorrect, illegal.join(','));
    assert.equal(board.incorrectDescription, '禁止立即回提');
  }
  if (moveIndex === 2) {
    assert.deepEqual(getGroupInfo(board.board, 6, 7).liberties, [{ row: 5, col: 7 }]);
    assert.match(spoken.at(-1).text, /G3.*两颗白棋.*H4.*劫材/);
  }
  if (moveIndex === 3) assert.ok(getGroupInfo(board.board, 6, 7).liberties.length >= 2);
  if (moveIndex === 5) {
    assert.deepEqual(getGroupInfo(board.board, 6, 1).liberties, [{ row: 5, col: 1 }]);
    assert.match(spoken.at(-1).text, /C3.*两颗黑棋.*B4.*劫材/);
  }
  if (moveIndex === 6) assert.ok(getGroupInfo(board.board, 6, 1).liberties.length >= 2);
  if (moveIndex === 7) assert.match(spoken.at(-1).text, /E7 回提.*不能立即在 E6 回提/);
  if (moveIndex === 8) {
    assert.equal(board.board[1][6], 'B');
    assert.equal(board.highlights.tigerIntersections.has('1,5'), true);
    assert.equal(board.incorrect, null);
    assert.match(spoken.at(-1).text, /G8.*虎口.*F8/);
  }
  if (moveIndex === 9) {
    assert.equal(board.board[3][4], 'W');
    assert.equal(board.board[2][4], 'W');
    assert.equal(board.selected.has('2,4'), true);
    assert.equal(board.selected.has('3,4'), true);
    assert.equal(playStone(structuredClone(board.game), 3, 4), false);
    assert.match(spoken.at(-1).text, /E6 粘上.*赢得了这次劫争/);
  }
}
assert.equal(actions.next.disabled, true);
control(actions.previous);
assert.deepEqual(board.board, (() => {
  const before = createGame(9, { board: libertyPosition(released.position, 9).board, turn: 'B' });
  for (const move of moves.slice(0, -1)) assert.equal(playStone(before, ...move), true);
  return before.board;
})());
control(actions.reset);
assert.deepEqual(board.board, libertyPosition(released.position, 9).board);
ids.koDemos.children[1].click();
assert.deepEqual(sizeButtons.map(button => button.disabled), [false, false, false]);
control(sizeButtons[1]);
assert.equal(board.size, 13);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
choosePractice(2);
assert.equal(timers.size, 0);
assert.equal(board.size, 9);
assert.deepEqual(sizeButtons.map(button => button.disabled), [false, true, true]);
assert.equal(ids.koPracticeNavigation.hidden, true);
assert.match(ids.koPracticePrompt.textContent, /打吃右下角两颗白棋/);
const threatStart = board.board.map(row => [...row]);
assert.equal(board.turn, 'B');
lesson.handlePoint(8, 8);
assert.equal(feedback.state, 'error');
assert.equal(board.incorrect, '8,8');
assert.deepEqual(board.board, threatStart);
help('hint');
assert.match(feedback.text, /两颗白棋.*一口气/);
lesson.handlePoint(6, 6);
assert.equal(feedback.state, 'success');
assert.equal(board.board[6][6], 'B');
assert.deepEqual(getGroupInfo(board.board, 6, 7).liberties, [{ row: 5, col: 7 }]);
assert.match(feedback.text, /G3.*两颗白棋.*H4.*劫材/);
control(actions.reset);
assert.deepEqual(board.board, threatStart);
help('answer');
assert.match(feedback.text, /参考答案：G3/);
assert.equal(board.board[6][6], 'B');
choosePractice(0, 0);
assert.equal(ids.koPractices.children[0].children[1].children.length, 2);
ids.koNextExercise.click();
assert.equal(ids.koNextExercise.disabled, true);
assert.equal(board.turn, 'W');
ids.koPreviousExercise.click();
assert.equal(ids.koPreviousExercise.disabled, true);
assert.equal(board.turn, 'B');
lesson.leave();
assert.equal(timers.size, 0);
const pendingPractice = { group: 'practices:1', number: 2, displayLabel: '新棋局', changed: false };
const pendingQuiz = { group: 'quizzes:3', number: 1, displayLabel: '修改棋局', changed: true };
let shown;
lesson.menuAdapter.setPreview({
  restore() {},
  show(type, item) { shown = { type, item }; return true; }
});
lesson.menuAdapter.setEntries({ demos: [], practices: [pendingPractice], quizzes: [pendingQuiz] });
assert.equal(ids.koPractices.children[0].children[1].children.length, 3);
assert.equal(ids.koPractices.children[1].children[1].children.length, 2);
choosePractice(0, 2);
assert.deepEqual(shown, { type: 'practices', item: pendingPractice });
ids.koPreviousExercise.click();
assert.equal(board.turn, 'W');
chooseQuiz(2, 2);
assert.deepEqual(shown, { type: 'quizzes', item: pendingQuiz });
console.log('Go ko lesson passed: ko history, demonstrations, feedback, quizzes and board sizes.');
