import assert from 'node:assert/strict';
import { createCaptureLesson } from '../go/academy/capture-lesson.mjs';
import { atariCourse } from '../go/academy/shape-study-lesson.mjs';
import captureBank from './fixtures/go-capture-bank.mjs';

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
  'captureContent', 'captureControls', 'captureQuestion', 'capturePracticePrompt',
  'captureDemos', 'capturePractices', 'captureQuizzes',
  'captureExamplePicker', 'capturePracticeExample', 'capturePracticeNavigation',
  'captureQuizPicker', 'captureQuizExample',
  'capturePreviousExercise', 'captureNextExercise', 'captureMaterials', 'captureExplanation',
  'captureShowMaterials', 'captureRecordPrevious', 'captureRecordNext', 'captureRecordPlay', 'captureRecordStatus'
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
globalThis.document = { getElementById: id => ids[id], createElement: () => new Element(), addEventListener() {} };
const spoken = [];
globalThis.window = {
  speechSynthesis: { cancel() {}, speak(utterance) { spoken.push(utterance); } },
  setTimeout, clearTimeout
};
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
window.SpeechSynthesisUtterance = globalThis.SpeechSynthesisUtterance;
let board;
let feedback;
const lessonBank = structuredClone(captureBank);
const lesson = createCaptureLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; },
  lessonBank
});
function control(button) { controls.listeners.click({ target: { closest: () => button } }); }
function choosePractice(group, choice = 0) {
  const menu = ids.capturePractices.children[group];
  menu.children[0].click();
  menu.children[1].children[choice].click();
}
function chooseQuiz(group, choice = 0) {
  const menu = ids.captureQuizzes.children[group];
  menu.children[0].click();
  menu.children[1].children[choice].click();
}
function help(action) {
  ids.captureContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
}

lesson.enter();
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
assert.deepEqual(ids.capturePractices.children.map(button => button.textContent), ids.captureDemos.children.map(button => button.textContent));
assert.deepEqual(ids.captureQuizzes.children.map(button => button.textContent), ids.captureDemos.children.map(button => button.textContent));
assert.deepEqual(ids.captureDemos.children.map(button => button.textContent),
  [...lessonBank.demos.map((demo, index) => `${String(index + 1).padStart(2, '0')} ${demo.label}`),
    `${String(lessonBank.demos.length + 1).padStart(2, '0')} 一手双打`]);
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
control(actions.next);
assert.match(spoken.at(-1).text, /换一个局面.*两口气/);
assert.equal(board.board[4][4], 'W');
assert.equal(board.liberties.size, 2);
control(actions.next);
assert.match(spoken.at(-1).text, /这叫打吃/);
assert.equal(board.board[4][4], 'W');
assert.equal(board.liberties.size, 1);
control(actions.next);
assert.match(spoken.at(-1).text, /向左长出/);
assert.equal(board.board[4][3], 'W');
assert.equal(board.liberties.size, 3);
control(actions.previous);
assert.equal(board.board[4][3], null);
assert.equal(board.liberties.size, 1);

ids.capturePractices.children[2].click();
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

ids.captureQuizzes.children[2].click();
assert.match(spoken.at(-1).text, /黑棋占住白棋串的最后一口气后.*选项一，只提走一颗.*选项二，整串两颗都提走.*选项三，一颗也不提/);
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

choosePractice(1);
assert.equal(ids.capturePractices.children[1].children[1].children.length, 2);
assert.equal(board.board[0][4], 'W');
ids.captureNextExercise.click();
assert.equal(ids.captureNextExercise.disabled, true);
assert.equal(board.board[0][0], 'W');
ids.capturePreviousExercise.click();
assert.equal(ids.capturePreviousExercise.disabled, true);
assert.equal(board.board[0][4], 'W');
chooseQuiz(1, 0);
assert.match(ids.captureQuestion.children[0].textContent, /边上/);
chooseQuiz(1, 1);
assert.match(ids.captureQuestion.children[0].textContent, /角上/);

for (const sizeButton of sizeButtons) {
  control(sizeButton);
  for (const [i, expectedCount] of [1, 1, 1, 2].entries()) {
    const [group, choice] = [[0, 0], [1, 0], [1, 1], [2, 0]][i];
    choosePractice(group, choice);
    assert.equal(ids.capturePractices.children[group].attributes['aria-pressed'], 'true');
    assert.equal(ids.capturePracticeNavigation.hidden, group === 2);
    const size = Number(sizeButton.dataset.boardSize);
    const middle = Math.floor(size / 2);
    const moves = [[middle + 1, middle], [0, middle - 1], [1, 0], [middle, middle + 2]];
    lesson.handlePoint(...moves[i]);
    assert.equal(feedback.state, 'success');
    assert.match(feedback.text, new RegExp(`${expectedCount} 颗`));
    assert.equal(board.board.flat().filter(stone => stone === 'W').length, 0);
  }
  for (const [group, choice, correct] of [[0, 0, 0], [0, 1, 0], [1, 0, 0], [1, 1, 0], [2, 0, 1]]) {
    chooseQuiz(group, choice);
    assert.equal(ids.captureQuizzes.children[group].attributes['aria-pressed'], 'true');
    assert.equal(ids.captureQuizzes.children[group].children[1].children.length, group === 2 ? 1 : group === 0 ? 5 : 2);
    const wrong = correct === 0 ? 1 : 0;
    ids.captureQuestion.children[wrong + 1].click();
    assert.equal(feedback.state, 'error');
    ids.captureQuestion.children[correct + 1].click();
    assert.equal(feedback.state, 'success');
  }
}
for (const sizeButton of sizeButtons) {
  control(sizeButton);
  const size = Number(sizeButton.dataset.boardSize);
  const middle = Math.floor(size / 2);
  ids.captureDemos.children[3].click();
  const steps = atariCourse.demos[4].steps;
  for (let step = 0; step < steps.length; step += 1) {
    assert.match(feedback.text, new RegExp(steps[step].text));
    if (step < steps.length - 1) control(actions.next);
  }
  assert.equal(actions.next.disabled, true);
  const cases = [
    [0, 1, [middle + 1, middle], /只剩一口气/],
    [0, 2, [middle, middle - 1], /向外长出/],
    [3, 0, [middle, middle], /两串白棋/]
  ];
  for (const [group, choice, move, result] of cases) {
    choosePractice(group, choice);
    lesson.handlePoint(size - 1, size - 1);
    assert.equal(feedback.state, 'error');
    help('hint');
    assert.match(feedback.text, /提示/);
    help('answer');
    assert.match(feedback.text, /参考答案/);
    assert.equal(board.focus.has(move.join(',')), true);
    lesson.handlePoint(...move);
    assert.equal(feedback.state, 'success');
    assert.match(feedback.text, result);
    help('answer');
    assert.match(feedback.text, /练习已完成/);
  }
  for (const [group, choice, correct] of [[0, 2, 0], [0, 3, 1], [0, 4, 0], [3, 0, 1]]) {
    chooseQuiz(group, choice);
    ids.captureQuestion.children[correct + 1].click();
    assert.equal(feedback.state, 'success');
    assert.equal(ids.captureQuestion.children[correct + 1].disabled, true);
  }
}
control(sizeButtons[0]);
const original = lessonBank.practices[0].examples[0];
original.explanations = { 9: '提子例题解说。' };
original.records = { 9: {
  turn: 'B', komi: 3.5, explanation: '',
  moves: [{ color: 'B', row: 5, col: 4, pass: false }, { color: 'W', pass: true }]
} };
lessonBank.practices[0].examples.push({
  label: '例子二', number: 2, stones: [[0, 0, 'W']],
  pendingTargets: [9, 13, 19], explanations: { 9: '待配置例题。' }
});
lessonBank.practices[0].examples.push({
  label: '例子三', number: 3, stones: [[0, 0, 'W']],
  pendingTargets: [13, 19], solutions: { 9: { mode: 'play', target: [4, 4] } },
  explanations: { 9: '注意白棋可能逃跑。' }
});
lessonBank.practices[0].examples.push({
  ...structuredClone(original), label: '例子四', number: 4,
  solutions: { 9: { mode: 'play', target: [4, 4] } }, pendingTargets: [13, 19]
});
ids.capturePractices.children[0].click();
assert.deepEqual(ids.capturePractices.children[0].children[1].children.map(option => option.textContent),
  ['中央提一子-01-L2', '中央提一子-02-L2', '中央提一子-03-L2', '中央提一子-04-L2', '盘中打吃', '白棋向外长']);
help('answer');
assert.equal(ids.captureExplanation.textContent, '提子例题解说。');
assert.equal(ids.captureMaterials.hidden, false);
assert.match(ids.captureRecordStatus.textContent, /0 \/ 2/);
ids.captureRecordNext.click();
assert.equal(board.board[4][4], null);
assert.match(ids.captureRecordStatus.textContent, /1 \/ 2/);
ids.captureRecordPrevious.click();
assert.equal(board.board[4][4], 'W');
lesson.leave();
assert.equal(ids.captureMaterials.hidden, true);
ids.captureNextExercise.click();
assert.match(feedback.text, /尚未配置/);
assert.equal(board.board[4][4], 'W');
lesson.handlePoint(5, 4);
assert.match(feedback.text, /尚未配置/);
help('answer');
assert.equal(ids.captureExplanation.textContent, '待配置例题。');
assert.match(ids.captureRecordStatus.textContent, /暂无棋谱/);
ids.captureNextExercise.click();
assert.match(feedback.text, /人机模式.*执黑/);
assert.match(spoken.at(-1).text, /人机模式.*执黑/);
assert.deepEqual(lesson.playTarget(), [4, 4]);
lesson.handlePoint(3, 4);
assert.equal(board.board[3][4], null);
assert.equal(board.turn, 'B');
assert.match(feedback.text, /先选择人机模式/);
help('answer');
assert.match(feedback.text, /没有固定答案/);
assert.equal(ids.captureExplanation.textContent, '注意白棋可能逃跑。');
ids.captureNextExercise.click();
assert.deepEqual(lesson.playTarget(), [4, 4]);
lesson.handlePoint(5, 4);
assert.equal(board.board[4][4], 'W');
assert.match(feedback.text, /先选择人机模式/);
ids.capturePreviousExercise.click();
ids.capturePreviousExercise.click();
ids.capturePreviousExercise.click();
assert.equal(lesson.playTarget(), null);
assert.equal(ids.capturePreviousExercise.disabled, true);
original.positions = { 9: [[-4, -4, 'W'], [-4, -3, 'B']] };
original.solutions[9] = { target: [0, 0], move: [1, 0], count: 1 };
ids.capturePractices.children[0].click();
assert.equal(board.board[0][0], 'W');
lesson.handlePoint(1, 0);
assert.match(feedback.text, /答对了.*A8/);
control(sizeButtons[1]);
assert.equal(board.board[6][6], 'W');
control(sizeButtons[0]);
lessonBank.demos[0].steps[0].pendingTargets = [9];
ids.captureDemos.children[0].click();
assert.match(feedback.text, /尚未配置/);
assert.equal(actions.play.textContent, '▶ 播放');
lesson.leave();
const pendingCapture = { group: 'practices:2', number: 2, displayLabel: '新棋局', changed: false };
let capturePreview;
lesson.menuAdapter.setPreview({ restore() {}, show(type, item) { capturePreview = { type, item }; return true; } });
lesson.menuAdapter.setEntries({ demos: [], practices: [pendingCapture], quizzes: [] });
assert.match(ids.capturePractices.children[1].children[1].children.at(-1).textContent, /新棋局/);
assert.doesNotMatch(ids.capturePractices.children[0].children[1].children.at(-1).textContent, /新棋局/);
const captureMenu = ids.capturePractices.children[1];
captureMenu.children[0].click();
captureMenu.children[1].children.at(-1).click();
assert.deepEqual(capturePreview, { type: 'practices', item: pendingCapture });
console.log('Go capture lesson passed: demonstrations, feedback, captures, quizzes and board sizes.');
