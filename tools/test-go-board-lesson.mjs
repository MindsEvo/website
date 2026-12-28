import assert from 'node:assert/strict';
import { createBoardLesson } from '../go/academy/board-lesson.mjs';
import metadata from '../go/academy/board-bank.mjs?v=free-placement-1';
import { validateBoardBank } from '../go/academy/board-schema.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';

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
      toggle: (name, force) => force ? classes.add(name) : classes.delete(name),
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
  querySelectorAll(selector) {
    return selector === 'button' ? this.children.filter(child => child.type === 'button') : [];
  }
}

const ids = Object.fromEntries([
  'boardLessonContent', 'boardLessonControls', 'boardDemos', 'boardPractices',
  'boardQuizzes', 'boardPracticePrompt', 'boardQuestion', 'boardPracticePicker',
  'boardPracticeExample', 'boardQuizPicker', 'boardQuizExample'
].map(id => [id, new Element()]));
const controls = ids.boardLessonControls;
const actions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset'].map(action => [action, new Element()]));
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
  createElement: () => new Element(),
  addEventListener() {}
};
const spoken = [];
let now = 0;
let nextTimer = 0;
const timers = new Map();
function advance(milliseconds) {
  const end = now + milliseconds;
  while (true) {
    const next = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
    if (!next) break;
    timers.delete(next[0]);
    now = next[1].at;
    next[1].callback();
  }
  now = end;
}
globalThis.window = {
  speechSynthesis: {
    cancel() {},
    speak(utterance) { spoken.push(utterance); }
  },
  setTimeout(callback, delay) {
    const id = ++nextTimer;
    timers.set(id, { callback, at: now + delay });
    return id;
  },
  clearTimeout(id) { timers.delete(id); }
};
globalThis.SpeechSynthesisUtterance = class {
  constructor(text) { this.text = text; }
};
window.SpeechSynthesisUtterance = globalThis.SpeechSynthesisUtterance;

let board;
let feedback;
const drawings = [];
const lesson = createBoardLesson({
  setBoard: state => { board = state; drawings.push(state); },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
function control(button) {
  controls.listeners.click({ target: { closest: () => button } });
}
function choosePractice(group, choice = 0) {
  const menu = ids.boardPractices.children[group];
  menu.children[0].click();
  menu.children[1].children[choice].click();
  assert.equal(ids.boardPractices.children[group].attributes['aria-pressed'], 'true');
}
function chooseQuiz(group, choice = 0) {
  const menu = ids.boardQuizzes.children[group];
  menu.children[0].click();
  menu.children[1].children[choice].click();
  assert.equal(ids.boardQuizzes.children[group].attributes['aria-pressed'], 'true');
}

lesson.enter();
assert.equal(ids.boardPracticePrompt.textContent, '');
assert.equal(board.size, 9);
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
assert.equal(ids.boardDemos.children[0].attributes['aria-pressed'], 'false');
assert.deepEqual(
  ids.boardDemos.children.map(button => button.textContent),
  ['01 认识棋盘', '02 认识坐标', '03 棋盘种类', '04 走棋规则']
);
assert.deepEqual(ids.boardPractices.children.map(button => button.textContent), ids.boardDemos.children.map(button => button.textContent));
assert.deepEqual(ids.boardQuizzes.children.map(button => button.textContent), ids.boardDemos.children.map(button => button.textContent));
ids.boardDemos.children[0].click();
assert.match(spoken.at(-1).text, /叫横线/);
assert.equal(board.highlights.horizontal, 0);
drawings.length = 0;
advance(4201);
assert.deepEqual(drawings.map(state => state.highlights.horizontal), [1, 2, 3, 4, 5, 6, 7, 8]);
control(actions.next);
assert.equal(board.highlights.vertical, 0);
drawings.length = 0;
advance(4201);
assert.deepEqual(drawings.map(state => state.highlights.vertical).filter(line => line !== null), [1, 2, 3, 4, 5, 6, 7, 8]);
assert.equal(board.highlights.grid, true);
drawings.length = 0;
advance(2800);
assert.deepEqual(drawings.map(state => state.highlights.grid), [false, true, false, true, false, true, false, true]);
control(actions.next);
assert.equal(board.highlights.border, true);
assert.doesNotMatch(feedback.text, /交叉点/);
drawings.length = 0;
advance(2800);
assert.deepEqual(drawings.map(state => state.highlights.border), [false, true, false, true, false, true, false, true]);
control(actions.next);
assert.equal(board.highlights.intersections.size, 81);
assert.match(feedback.text, /相交的位置叫交叉点/);
drawings.length = 0;
advance(2800);
assert.deepEqual(drawings.map(state => state.highlights.intersections.size), [0, 81, 0, 81, 0, 81, 0, 81]);
control(actions.next);
assert.match(feedback.text, /边框上的交叉点也可以落子/);
assert.equal(board.highlights.intersections.size, 32);
assert.equal(board.highlights.intersections.has('0,0'), true);
assert.equal(board.highlights.intersections.has('4,4'), false);
assert.equal(board.highlights.border, true);
drawings.length = 0;
advance(2800);
assert.deepEqual(drawings.map(state => state.highlights.intersections.size), [0, 32, 0, 32, 0, 32, 0, 32]);

ids.boardDemos.children[1].click();
assert.match(spoken.at(-1).text, /E5/);
assert.equal(board.board[4][4], 'B');
assert.deepEqual([...board.highlights.coordinateColumns], [4]);
assert.deepEqual([...board.highlights.coordinateRows], []);
advance(250);
assert.equal(board.highlights.coordinateColumns.size, 0);
advance(1250);
assert.deepEqual([...board.highlights.coordinateRows], [4]);
assert.equal(board.highlights.coordinateColumns.size, 0);
advance(1500);
assert.deepEqual([...board.highlights.coordinates], ['4,4']);
control(actions.next);
assert.match(spoken.at(-1).text, /A9.*J1/);
assert.deepEqual([...board.highlights.coordinateColumns], [0]);
assert.deepEqual([...board.highlights.intersections], ['0,0']);
advance(3000);
assert.deepEqual([...board.highlights.coordinateColumns], [8]);
assert.deepEqual([...board.highlights.intersections], ['8,8']);
advance(3000);
assert.deepEqual([...board.highlights.coordinates], ['0,0', '8,8']);
control(actions.next);
assert.match(spoken.at(-1).text, /边上的交叉点.*E9/);
assert.deepEqual([...board.highlights.coordinateColumns], [4]);
advance(1500);
assert.deepEqual([...board.highlights.coordinateRows], [0]);
for (const [sizeIndex, lines] of [[0, [2, 4, 6]], [1, [3, 6, 9]], [2, [3, 9, 15]]]) {
  if (sizeIndex > 0) {
    control(sizeButtons[sizeIndex]);
    ids.boardDemos.children[1].click();
    assert.deepEqual([...board.highlights.coordinateColumns], [lines[1]]);
    advance(1500);
    assert.deepEqual([...board.highlights.coordinateRows], [lines[1]]);
    control(actions.next);
    assert.deepEqual([...board.highlights.coordinateColumns], [0]);
    advance(3000);
    assert.deepEqual([...board.highlights.coordinateColumns], [sizeButtons[sizeIndex].dataset.boardSize - 1]);
    control(actions.next);
  }
  control(actions.next);
  assert.match(spoken.at(-1).text, /星是棋盘上的标记点/);
  assert.deepEqual(board.highlights.intersections, new Set(lines.flatMap(row => lines.map(col => `${row},${col}`))));
  assert.equal(board.board.flat().filter(Boolean).length, 0);
  drawings.length = 0;
  advance(2800);
  assert.deepEqual(drawings.map(state => state.highlights.intersections.size), [0, 9, 0, 9, 0, 9, 0, 9]);
}
assert.equal(actions.next.disabled, true);

control(sizeButtons[0]);
ids.boardDemos.children[1].click();
spoken.at(-1).onend();
advance(2999);
assert.match(feedback.text, /^1 \/ 4/);
advance(901);
assert.match(feedback.text, /^2 \/ 4/);
control(actions.play);
const pausedCoordinateBoard = board;
advance(6000);
assert.equal(board, pausedCoordinateBoard);

ids.boardDemos.children[2].click();
assert.equal(board.size, 9);
assert.match(spoken.at(-1).text, /九路棋盘/);
assert.equal(controls.classList.contains('is-highlighting-size'), true);
spoken.at(-1).onend();
advance(1999);
assert.equal(board.size, 9);
advance(901);
assert.equal(board.size, 13);
assert.match(spoken.at(-1).text, /十三路棋盘/);
assert.equal(sizeButtons[1].attributes['aria-pressed'], 'true');
spoken.at(-1).onend();
advance(2900);
assert.equal(board.size, 19);
assert.match(spoken.at(-1).text, /十九路棋盘/);
assert.equal(sizeButtons[2].attributes['aria-pressed'], 'true');
const speechCount = spoken.length;
control(sizeButtons[0]);
assert.equal(board.size, 9);
assert.match(feedback.text, /^3 \/ 3/);
assert.equal(spoken.length, speechCount);
assert.equal(controls.classList.contains('is-highlighting-size'), false);
advance(5000);
assert.equal(board.size, 9);

for (const [sizeIndex, size, low] of [[0, 9, 2], [1, 13, 3], [2, 19, 3]]) {
  control(sizeButtons[sizeIndex]);
  const high = size - 1 - low;
  ids.boardDemos.children[3].click();
  assert.match(spoken.at(-1).text, /黑方先下/);
  control(actions.next);
  assert.equal(board.board[high][high], 'B');
  assert.deepEqual(board.selected, new Set([`${high},${high}`]));
  assert.match(spoken.at(-1).text, /右下角的星/);
  control(actions.next);
  assert.equal(board.board[low][low], 'W');
  assert.deepEqual(board.selected, new Set([`${low},${low}`]));
  assert.match(spoken.at(-1).text, /左上角的星.*右下角的星/);
  control(actions.next);
  assert.equal(board.board[low][high], 'B');
  assert.deepEqual(board.selected, new Set([`${low},${high}`]));
  assert.match(spoken.at(-1).text, /右上角的星.*不会移动/);
  assert.equal(actions.next.disabled, true);
}

choosePractice(1);
assert.match(ids.boardPracticePrompt.textContent, /第 1\/19 手/);
assert.doesNotMatch(spoken.at(-1).text, /第 \d+\/19 手/);
assert.equal(spoken.at(-1).text, '请黑方在角上的星落子。');
const practiceSpeechCount = spoken.length;
control(sizeButtons[1]);
assert.equal(board.size, 13);
assert.match(ids.boardPracticePrompt.textContent, /第 1\/19 手.*角上的星/);
assert.equal(spoken.length, practiceSpeechCount);
for (const [sizeIndex, size, low] of [[0, 9, 2], [1, 13, 3], [2, 19, 3]]) {
  control(sizeButtons[sizeIndex]);
  const middle = Math.floor(size / 2);
  const high = size - 1 - low;
  const last = size - 1;
  const moves = [
    [high, high, '角上的星'], [low, high, '角上的星'], [high, low, '角上的星'], [low, low, '角上的星'],
    [middle, high, '左右的星'], [middle, low, '左右的星'],
    [high, middle, '上下的星'], [low, middle, '上下的星'], [middle, middle, '中间的星'],
    [last, last, '角上'], [0, last, '角上'], [last, 0, '角上'], [0, 0, '角上'],
    [middle, last, '左右边'], [middle, 0, '左右边'], [last, middle, '上下边'], [0, middle, '上下边'],
    [1, 1, '棋盘上任意空交叉点'], [0, 1, '棋盘上任意空交叉点']
  ];
  lesson.handlePoint(middle, middle);
  assert.equal(feedback.state, 'error');
  assert.equal(board.game.moves.length, 0);
  assert.doesNotMatch(spoken.at(-1).text, /第 \d+\/19 手/);
  for (const [index, [row, col, label]] of moves.entries()) {
    assert.match(ids.boardPracticePrompt.textContent, new RegExp(`第 ${index + 1}/19 手.*${label}`));
    assert.doesNotMatch(ids.boardPracticePrompt.textContent, /每个位置只落一次|本组还需/);
    if (index === 1 || index === 14 || index === 18) {
      const wrong = index === 1 ? moves[0] : index === 14 ? [middle + 1, last] : moves[17];
      lesson.handlePoint(wrong[0], wrong[1]);
      assert.equal(feedback.state, 'error');
      assert.equal(board.game.moves.length, index);
      assert.match(spoken.at(-1).text, index === 14 ? /请换另一边落子/ : /这里已经有棋子/);
    }
    const color = index % 2 ? 'W' : 'B';
    lesson.handlePoint(row, col);
    assert.equal(board.board[row][col], color);
    assert.equal(board.game.moves.length, index + 1);
    assert.equal(board.turn, color === 'B' ? 'W' : 'B');
    assert.deepEqual(board.selected, new Set([`${row},${col}`]));
    assert.equal(feedback.state, 'success');
    assert.match(feedback.text, new RegExp(`${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`));
    const expected = index === moves.length - 1 ? '练习完成。'
      : `请${index % 2 ? '黑' : '白'}方在${moves[index + 1][2]}落子。`;
    assert.equal(spoken.at(-1).text, expected);
  }
  assert.match(feedback.text, /练习完成/);
  lesson.handlePoint(middle, middle);
  assert.equal(board.game.moves.length, 19);
  assert.match(feedback.text, /已完成/);
  control(actions.reset);
  assert.equal(board.game.moves.length, 0);
  assert.match(ids.boardPracticePrompt.textContent, /第 1\/19 手/);
}

control(sizeButtons[0]);
chooseQuiz(0);
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.match(spoken.at(-1).text, /围棋棋子应该落在哪里.*E5/);
assert.match(spoken.at(-1).text, /选项1：横线与竖线的交叉点.*选项2：方格的中间.*选项3：棋盘边框外面/);
const wrongAnswer = ids.boardQuestion.children[2];
wrongAnswer.click();
assert.equal(feedback.state, 'error');
assert.match(spoken.at(-1).text, /再想一想/);
assert.equal(board.board[4][4], 'B');
assert.equal(wrongAnswer.classList.contains('answer-incorrect'), true);
ids.boardQuestion.children[1].click();
assert.equal(feedback.state, 'success');
assert.match(spoken.at(-1).text, /答对了/);
assert.equal(ids.boardQuestion.children[1].disabled, true);

const quizSpeechCount = spoken.length;
control(sizeButtons[1]);
assert.equal(board.size, 13);
assert.equal(spoken.length, quizSpeechCount);
control(actions.voice);
chooseQuiz(3);
assert.equal(spoken.length, quizSpeechCount);
ids.boardQuestion.children[2].click();
assert.equal(spoken.length, quizSpeechCount);
control(actions.voice);
chooseQuiz(2);
assert.match(ids.boardQuestion.children[0].textContent, /标准围棋棋盘/);
assert.match(spoken.at(-1).text, /正式比赛的标准围棋棋盘是几路.*选项1：9路.*选项3：19路/);
ids.boardQuestion.children[1].click();
assert.equal(feedback.state, 'error');
assert.equal(board.size, 19);
assert.equal(board.board[9][9], 'B');
assert.match(feedback.text, /K10/);
ids.boardQuestion.children[3].click();
assert.equal(feedback.state, 'success');
assert.equal(sizeButtons[2].attributes['aria-pressed'], 'true');
choosePractice(1);
assert.match(ids.boardPracticePrompt.textContent, /角上的星/);
lesson.handlePoint(3, 3);
assert.equal(board.board[3][3], 'B');
assert.match(feedback.text, /D16/);

for (const [sizeIndex, size] of [[0, 9], [1, 13], [2, 19]]) {
  control(sizeButtons[sizeIndex]);
  const middle = Math.floor(size / 2);
  choosePractice(0);
  assert.equal(ids.boardPractices.children[0].children[1].children.length, 1);
  lesson.handlePoint(middle, middle);
  lesson.handlePoint(0, middle);
  assert.equal(board.board[middle][middle], 'B');
  assert.equal(board.board[0][middle], 'W');
  assert.match(feedback.text, /完成啦/);

  choosePractice(1, 1);
  assert.match(ids.boardPracticePrompt.textContent, new RegExp(`A${size}`));
  for (const [row, col] of [[0, 0], [size - 1, size - 1], [middle, middle]]) lesson.handlePoint(row, col);
  assert.equal(board.game.moves.length, 3);
  assert.match(feedback.text, /完成啦/);

  choosePractice(3);
  const low = size === 9 ? 2 : 3;
  const high = size - 1 - low;
  assert.match(ids.boardPracticePrompt.textContent, /请在棋盘上的任何位置按黑先白后的次序走三回合/);
  assert.equal(spoken.at(-1).text, '请在棋盘上的任何位置按黑先白后的次序走三回合。');
  const freeMoves = [[middle, middle], [0, 0], [1, 2], [size - 1, size - 1], [1, 3], [size - 1, middle]];
  for (const [moveIndex, [row, col]] of freeMoves.entries()) {
    assert.match(ids.boardPracticePrompt.textContent, new RegExp(`第 ${moveIndex + 1}/6 手`));
    if (moveIndex === 1) {
      lesson.handlePoint(middle, middle);
      assert.equal(feedback.state, 'error');
      assert.equal(board.game.moves.length, 1);
      assert.match(feedback.text, /这里已经有棋子/);
    }
    lesson.handlePoint(row, col);
    assert.equal(board.board[row][col], moveIndex % 2 ? 'W' : 'B');
    assert.equal(board.game.moves.length, moveIndex + 1);
  }
  assert.deepEqual(board.game.moves.map(move => move.color), ['B', 'W', 'B', 'W', 'B', 'W']);
  assert.match(feedback.text, /练习完成/);
  lesson.handlePoint(1, 1);
  assert.equal(board.game.moves.length, 6);
  assert.match(feedback.text, /已完成/);
  control(actions.reset);
  assert.equal(board.game.moves.length, 0);
  assert.equal(board.turn, 'B');

  chooseQuiz(3, 1);
  assert.match(ids.boardQuestion.children[0].textContent, /右下角的星.*左上角的星/);
  assert.equal(board.board[high][high], 'B');
  ids.boardQuestion.children[2].click();
  assert.equal(board.board[low][low], 'W');
  assert.match(feedback.text, /右下角的星.*左上角的星/);
  assert.doesNotMatch(feedback.text, /[A-HJ-T]\d/);
}

choosePractice(2);
assert.match(ids.boardPracticePrompt.textContent, /9 路.*13 路.*19 路/);
assert.equal(board.size, 9);
control(sizeButtons[2]);
assert.equal(feedback.state, 'error');
assert.equal(board.size, 9);
for (const [index, size] of [[1, 13], [2, 19]]) {
  control(sizeButtons[index]);
  assert.equal(board.size, size);
  assert.equal(feedback.state, 'success');
}
assert.match(feedback.text, /练习完成/);
control(sizeButtons[0]);
assert.equal(board.size, 9);
assert.match(feedback.text, /已完成/);
control(actions.reset);
assert.match(ids.boardPracticePrompt.textContent, /9 路.*13 路.*19 路/);
assert.equal(board.size, 9);

for (const [group, choice, correct] of [[1, 0, 0], [1, 1, 0], [3, 1, 1]]) {
  chooseQuiz(group, choice);
  const wrong = correct === 0 ? 1 : 0;
  ids.boardQuestion.children[wrong + 1].click();
  assert.equal(feedback.state, 'error');
  ids.boardQuestion.children[correct + 1].click();
  assert.equal(feedback.state, 'success');
}
lesson.leave();

lesson.enter();
ids.boardDemos.children[0].click();
spoken.at(-1).onend();
advance(4199);
assert.match(feedback.text, /^1 \/ 5/);
advance(911);
assert.match(feedback.text, /^2 \/ 5/);
control(actions.play);
const pausedBoard = board;
advance(5000);
assert.equal(board, pausedBoard);
for (const [sizeIndex, expectedSize] of [[1, 13], [2, 19]]) {
  control(sizeButtons[sizeIndex]);
  assert.equal(board.size, expectedSize);
  ids.boardDemos.children[0].click();
  drawings.length = 0;
  advance(4201);
  assert.deepEqual(drawings.map(state => state.highlights.horizontal),
    Array.from({ length: expectedSize - 1 }, (_, index) => index + 1));
  control(actions.next);
  drawings.length = 0;
  advance(4201);
  assert.deepEqual(drawings.map(state => state.highlights.vertical).filter(line => line !== null),
    Array.from({ length: expectedSize - 1 }, (_, index) => index + 1));
  assert.equal(board.highlights.grid, true);
  drawings.length = 0;
  advance(2800);
  assert.deepEqual(drawings.map(state => state.highlights.grid), [false, true, false, true, false, true, false, true]);
  control(actions.next);
  control(actions.next);
  assert.deepEqual(board.highlights.intersections, new Set(
    Array.from({ length: expectedSize }, (_, row) =>
      Array.from({ length: expectedSize }, (_, col) => `${row},${col}`)).flat()));
  drawings.length = 0;
  advance(2800);
  assert.deepEqual(drawings.map(state => state.highlights.intersections.size),
    [0, expectedSize ** 2, 0, expectedSize ** 2, 0, expectedSize ** 2, 0, expectedSize ** 2]);
  control(actions.next);
  const expectedBorder = Array.from({ length: expectedSize }, (_, row) =>
    Array.from({ length: expectedSize }, (_, col) => [row, col])).flat()
    .filter(([row, col]) => row === 0 || col === 0 || row === expectedSize - 1 || col === expectedSize - 1)
    .map(([row, col]) => `${row},${col}`);
  assert.deepEqual(board.highlights.intersections, new Set(expectedBorder));
  assert.equal(board.highlights.intersections.size, 4 * (expectedSize - 1));
}
control(actions.voice);
ids.boardDemos.children[0].click();
advance(5099);
assert.match(feedback.text, /^1 \/ 5/);
advance(10);
assert.match(feedback.text, /^2 \/ 5/);
advance(7880);
assert.match(feedback.text, /^2 \/ 5/);
advance(20);
assert.match(feedback.text, /^3 \/ 5/);
choosePractice(1);
const mutedSpeechCount = spoken.length;
lesson.handlePoint(3, 3);
assert.equal(spoken.length, mutedSpeechCount);
const practiceBoard = board;
advance(6000);
assert.equal(board, practiceBoard);
lesson.leave();

lesson.enter();
assert.equal(ids.boardPracticePrompt.textContent, '');
control(actions.voice);
ids.boardDemos.children[0].click();
advance(6000);
assert.match(feedback.text, /^1 \/ 5/);
spoken.at(-1).onend();
advance(900);
assert.match(feedback.text, /^2 \/ 5/);
lesson.leave();

const changed = await loadStoredLibertiesBank(metadata, new URL('../go/academy/board-bank.mjs', import.meta.url), validateBoardBank);
changed.demos[0].steps[0].positions[9] = [[-4, -4, 'W']];
changed.demos[0].steps[0].text = '修改后的示范。';
changed.practices[0].positions[9] = [[-4, -4, 'W']];
changed.practices[0].prompt = '请在 {A1} 落子。';
changed.practices[0].moves = [{ point: 'A1' }];
const trapped = structuredClone(changed.practices[0]);
trapped.label = '无合法落点';
trapped.prompt = '请在中央星位落子。';
trapped.moves = [{ region: 'center-star', count: 1 }];
trapped.positions[9] = [[-1, 0, 'W'], [1, 0, 'W'], [0, -1, 'W'], [0, 1, 'W']];
changed.practices.push(trapped);
Object.keys(metadata).forEach(key => delete metadata[key]);
Object.assign(metadata, changed);
for (const id of ['boardDemos', 'boardPractices', 'boardQuizzes']) ids[id].replaceChildren();
const { createBoardLesson: createModifiedLesson } = await import('../go/academy/board-lesson.mjs?modified-bank');
const modified = createModifiedLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
modified.enter();
ids.boardDemos.children[0].click();
assert.equal(board.board[0][0], 'W');
assert.match(feedback.text, /修改后的示范/);
choosePractice(1);
assert.equal(board.board[0][0], 'W');
assert.match(ids.boardPracticePrompt.textContent, /A1/);
modified.handlePoint(8, 0);
assert.equal(board.board[8][0], 'B');
assert.match(feedback.text, /完成啦/);
choosePractice(1, 1);
assert.match(ids.boardPracticePrompt.textContent, /没有符合要求的合法落点/);
modified.handlePoint(4, 4);
assert.equal(board.game.moves.length, 0);
assert.equal(feedback.state, 'error');
assert.match(feedback.text, /不能落子/);
modified.leave();

const pendingBoard = { group: 'practices:0', number: 2, displayLabel: '新棋局', changed: false };
let boardPreview;
modified.menuAdapter.setPreview({ restore() {}, show(type, item) { boardPreview = { type, item }; return true; } });
modified.menuAdapter.setEntries({ demos: [], practices: [pendingBoard], quizzes: [] });
assert.equal(ids.boardPractices.children[0].children[1].children.length, 1);
const boardMenu = ids.boardPractices.children[1];
assert.match(boardMenu.children[1].children.at(-1).textContent, /新棋局/);
boardMenu.children[0].click();
boardMenu.children[1].children.at(-1).click();
assert.deepEqual(boardPreview, { type: 'practices', item: pendingBoard });

console.log('Go board lesson passed: demonstrations, placement practice, turn order, quizzes and board sizes.');
