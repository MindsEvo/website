import assert from 'node:assert/strict';
import { createLibertiesLesson } from '../go/academy/liberties-lesson.mjs';
import metadata from '../go/academy/liberties-bank.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';
import { getGroupInfo } from '../go/core.mjs';
import { libertyPosition } from '../go/academy/liberties-schema.mjs';
import { quizNarration } from '../go/academy/quiz-narration.mjs';

class Element {
  constructor() {
    this.children = [];
    this.dataset = {};
    this.attributes = {};
    this.listeners = {};
    this.value = '';
    this.hidden = false;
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
      this.textContent = this.children[0].textContent;
    }
  }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  focus() {}
  contains(element) { return this === element || this.children.some(child => child.contains(element)); }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  click() {
    if (this.className === 'liberty-topic-menu') {
      this.children[0].click();
      this.children[1].children[0].click();
    } else this.listeners.click?.();
  }
  querySelectorAll(selector) { return selector === 'button' ? this.children.filter(child => child.type === 'button') : []; }
}

const ids = Object.fromEntries([
  'libertyContent', 'libertyControls', 'libertyQuestion',
  'libertyDemos', 'libertyPractices', 'libertyQuizzes',
  'libertyPracticeNavigation',
  'libertyPreviousExercise', 'libertyNextExercise', 'libertyMaterials', 'libertyExplanation',
  'libertyShowMaterials', 'libertyRecordPrevious', 'libertyRecordNext', 'libertyRecordPlay', 'libertyRecordStatus'
].map(id => [id, new Element()]));
const controls = ids.libertyControls;
const actions = Object.fromEntries(['play', 'voice', 'previous', 'next'].map(action => [action, new Element()]));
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
ids.libertyContent.querySelectorAll = () => [
  ...ids.libertyDemos.children, ...ids.libertyPractices.children, ...ids.libertyQuizzes.children
].map(wrapper => wrapper.children[0]);
const documentListeners = {};
globalThis.document = {
  getElementById: id => ids[id],
  createElement: () => new Element(),
  addEventListener: (type, listener) => { documentListeners[type] = listener; }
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
const lessonBank = await loadStoredLibertiesBank(metadata, new URL('../go/academy/liberties-bank.mjs', import.meta.url));
lessonBank.practices[2].examples[0].explanations = { 9: '练习解说' };
lessonBank.practices[2].examples[0].records = { 9: {
  turn: 'B', komi: 3.5, moves: [{ color: 'B', row: 8, col: 8, pass: false }, { color: 'W', pass: true }],
  explanation: '旧解说'
} };
const lesson = createLibertiesLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; },
  lessonBank
});
function control(button) {
  controls.listeners.click({ target: { closest: () => button } });
}
function choosePractice(group, choice = 0) {
  const [button, menu] = ids.libertyPractices.children[group].children;
  button.click();
  menu.children[choice].click();
}
function chooseQuiz(group, choice = 0) {
  const [button, menu] = ids.libertyQuizzes.children[group].children;
  button.click();
  menu.children[choice].click();
}

lesson.enter();
assert.equal(board.size, 9);
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
assert.equal(feedback.text, '请选择一个动态观察主题，或选择一道练习题。');
assert.equal(ids.libertyDemos.children[0].attributes['aria-pressed'], 'false');
assert.deepEqual(ids.libertyDemos.children.map(button => button.textContent),
  ['01 一颗棋子的气', '02 边与角', '03 连接与共同气', '04 斜着不相连', '05 对方占住气']);
assert.deepEqual(ids.libertyPractices.children.map(button => button.textContent), ids.libertyDemos.children.map(button => button.textContent));
assert.deepEqual(ids.libertyQuizzes.children.map(button => button.textContent), ids.libertyDemos.children.map(button => button.textContent));
const [firstDemoButton, firstDemoMenu] = ids.libertyDemos.children[0].children;
firstDemoButton.click();
assert.equal(firstDemoMenu.hidden, false);
assert.equal(firstDemoButton.attributes['aria-expanded'], 'true');
assert.equal(spoken.length, 0);
const [firstPracticeButton, firstPracticeMenu] = ids.libertyPractices.children[0].children;
firstPracticeButton.click();
assert.equal(firstDemoMenu.hidden, true);
assert.equal(firstPracticeMenu.hidden, false);
documentListeners.keydown({ key: 'Escape' });
assert.equal(firstPracticeMenu.hidden, true);
firstPracticeButton.click();
documentListeners.click({ target: new Element() });
assert.equal(firstPracticeMenu.hidden, true);
let restored = 0;
let previewed;
lesson.menuAdapter.setPreview({
  restore() { restored++; },
  show(type, item) { previewed = { type, item }; return true; }
});
const pendingCorner = { group: 'practices:1', number: 9, displayLabel: '新角上棋局', changed: false };
const pendingEdge = { group: 'practices:2', number: 1, displayLabel: '修改边上棋局', changed: true };
lesson.menuAdapter.setEntries({ demos: [], practices: [pendingCorner, pendingEdge], quizzes: [] });
assert.equal(ids.libertyPractices.children[1].children[1].children.length, 10);
assert.match(ids.libertyPractices.children[1].children[1].children[8].textContent, /待配置/);
assert.match(ids.libertyPractices.children[1].children[1].children[9].textContent, /修改待配置/);
choosePractice(1, 8);
assert.equal(previewed.type, 'practices');
assert.equal(previewed.item, pendingCorner);
ids.libertyNextExercise.click();
assert.equal(previewed.item, pendingEdge);
ids.libertyPreviousExercise.click();
assert.equal(previewed.item, pendingCorner);
choosePractice(1, 0);
assert.ok(restored >= 4);
lesson.menuAdapter.setEntries({ demos: [], practices: [], quizzes: [] });
for (const [sizeIndex, middle] of [[0, 4], [1, 6], [2, 9]]) {
  control(sizeButtons[sizeIndex]);
  ids.libertyDemos.children[0].click();
  assert.equal(board.arrows.liberties.size, 0);
  spoken.at(-1).onend();
  await new Promise(resolve => setTimeout(resolve, 950));
  assert.deepEqual([...board.arrows.liberties].sort(), [
    `${middle - 1},${middle}`, `${middle},${middle - 1}`,
    `${middle},${middle + 1}`, `${middle + 1},${middle}`
  ].sort());
  assert.deepEqual([...board.arrows.diagonals].sort(), [
    `${middle - 1},${middle - 1}`, `${middle - 1},${middle + 1}`,
    `${middle + 1},${middle - 1}`, `${middle + 1},${middle + 1}`
  ].sort());
  for (const point of [...board.arrows.liberties, ...board.arrows.diagonals]) {
    assert.deepEqual(board.arrows.origins.get(point), [middle, middle]);
  }
  const previous = spoken.at(-1);
  speed.value = '10';
  speed.listeners.input();
  previous.onend();
  assert.equal(board.arrows.liberties.size, 4);
  if (sizeIndex === 0) {
    spoken.at(-1).onend();
  } else if (sizeIndex === 1) {
    spoken.at(-1).onerror();
    assert.match(feedback.text, /语音播放失败/);
  } else {
    control(actions.play);
  }
  assert.equal(board.arrows, null);
  speed.value = '5';
  speed.listeners.input();
}
control(sizeButtons[0]);
ids.libertyDemos.children[2].click();
spoken.at(-1).onend();
await new Promise(resolve => setTimeout(resolve, 950));
assert.equal(board.arrows.liberties.size, 6);
assert.match(spoken.at(-1).text, /连在一起的棋也叫棋串/);
for (const point of board.arrows.liberties) {
  const [row, col] = point.split(',').map(Number);
  const [fromRow, fromCol] = board.arrows.origins.get(point);
  assert.equal(board.selected.has(`${fromRow},${fromCol}`), true);
  assert.equal(Math.abs(row - fromRow) + Math.abs(col - fromCol), 1);
}
ids.libertyDemos.children[0].click();
assert.match(spoken.at(-1).text, /先看棋盘中央/);
assert.equal(spoken.at(-1).rate, 1);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
assert.equal(spoken.at(-1).text, spoken.at(-2).text);
assert.equal(speedValue.textContent, '1.60x');
speed.value = '5';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1);
control(actions.next);
assert.deepEqual([...board.notLiberties].sort(), ['3,3', '3,5', '5,3', '5,5']);
ids.libertyPractices.children[1].click();
assert.equal(spoken.at(-1).text, '请点击圈出的黑棋所有的气。');
assert.match(feedback.text, /已找到 0 口，共有 2 口/);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).text, '请点击圈出的黑棋所有的气。');
spoken.at(-1).onerror();
assert.match(feedback.text, /已找到 0 口，共有 2 口.*语音播放失败/);
speed.value = '5';
speed.listeners.input();
lesson.handlePoint(0, 0);
assert.equal(board.incorrect, '0,0');
assert.equal(feedback.state, 'error');
assert.match(spoken.at(-1).text, /不是/);
lesson.handlePoint(0, 1);
assert.equal(board.incorrect, null);
assert.deepEqual([...board.liberties], ['0,1']);
assert.equal(feedback.state, 'success');
assert.equal(spoken.at(-1).text, '找到了！再找找其他的气。');
assert.match(feedback.text, /已找到 1 口，共有 2 口/);
lesson.handlePoint(1, 0);
assert.deepEqual([...board.liberties], ['0,1', '1,0']);
assert.equal(spoken.at(-1).text, '太棒了！你找到了全部的气。');
choosePractice(1, 3);
assert.match(feedback.text, /共有 3 口/);
assert.equal(ids.libertyPractices.children[1].children[1].children.length, 8);
assert.equal(ids.libertyMaterials.hidden, true);
assert.equal(ids.libertyPreviousExercise.disabled, false);
assert.match(ids.libertyPractices.children[1].children[1].children[3].textContent, /^04\. 边上找气$/);
ids.libertyNextExercise.click();
assert.match(feedback.text, /共有 4 口/);
ids.libertyPreviousExercise.click();
assert.match(feedback.text, /共有 3 口/);
ids.libertyContent.listeners.click({ target: { closest: () => ({ dataset: { action: 'answer' } }) } });
assert.equal(ids.libertyMaterials.hidden, false);
assert.equal(ids.libertyExplanation.textContent, '练习解说');
ids.libertyRecordNext.click();
assert.equal(board.board[8][8], 'B');
assert.match(ids.libertyRecordStatus.textContent, /1 \/ 2/);
ids.libertyRecordNext.click();
assert.match(ids.libertyRecordStatus.textContent, /2 \/ 2/);
ids.libertyRecordPrevious.click();
assert.match(ids.libertyRecordStatus.textContent, /1 \/ 2/);
ids.libertyNextExercise.click();
assert.equal(ids.libertyMaterials.hidden, true);
ids.libertyPreviousExercise.click();
lesson.handlePoint(0, 3);
assert.equal(board.liberties.size, 1);
choosePractice(1, 4);
assert.match(feedback.text, /共有 4 口/);
assert.equal(board.liberties.size, 0);
assert.equal(board.board[0].filter(Boolean).length, 2);
choosePractice(1, 5);
assert.match(feedback.text, /共有 3 口/);
assert.equal(board.board[0][0], 'B');
assert.equal(board.board[1][0], 'B');
choosePractice(1, 6);
assert.match(feedback.text, /共有 3 口/);
lesson.handlePoint(2, 5);
assert.deepEqual([...board.liberties], ['2,5']);
choosePractice(1, 7);
assert.match(feedback.text, /共有 2 口/);
lesson.handlePoint(1, 1);
assert.deepEqual([...board.liberties], ['1,1']);
ids.libertyPractices.children[2].click();
assert.equal(ids.libertyPractices.children[2].children[1].children.length, 5);
assert.match(ids.libertyPractices.children[2].children[1].children[0].textContent, /^01\. 相连棋子找气$/);
assert.match(feedback.text, /共有 6 口/);
choosePractice(2, 1);
assert.match(feedback.text, /共有 7 口/);
choosePractice(2, 2);
assert.match(feedback.text, /共有 10 口/);
choosePractice(2, 3);
assert.match(feedback.text, /共有 5 口/);
lesson.handlePoint(3, 3);
assert.deepEqual([...board.liberties], ['3,3']);
choosePractice(2, 4);
assert.match(feedback.text, /共有 4 口/);
lesson.handlePoint(4, 3);
assert.deepEqual([...board.liberties], ['4,3']);
ids.libertyDemos.children[4].click();
assert.doesNotThrow(() => ids.libertyDemos.children[4].click());
choosePractice(1, 3);
assert.match(feedback.text, /共有 3 口/);
lesson.handlePoint(0, 3);
lesson.handlePoint(0, 5);
lesson.handlePoint(1, 4);
assert.deepEqual([...board.liberties], ['0,3', '0,5', '1,4']);
assert.equal(spoken.at(-1).text, '太棒了！你找到了全部的气。');

actions.voice.dataset.action = 'voice';
control(actions.voice);
const spokenCount = spoken.length;
control(sizeButtons[2]);
assert.equal(board.size, 19);
lesson.handlePoint(0, 0);
assert.equal(board.incorrect, '0,0');
assert.equal(spoken.length, spokenCount);
control(actions.voice);
ids.libertyPractices.children[0].click();
const previousSpeech = spoken.at(-1);
lesson.handlePoint(0, 0);
previousSpeech.onerror();
assert.equal(feedback.state, 'error');
assert.doesNotMatch(feedback.text, /语音播放失败/);
spoken.at(-1).onerror();
assert.match(feedback.text, /语音播放失败/);
ids.libertyQuizzes.children[0].click();
assert.equal(spoken.at(-1).text, '哪一种点是棋子的气？ 选项一，上下左右紧挨着的空交叉点。选项二，斜着相邻的所有点。选项三，任何空交叉点。');
assert.equal(feedback.text, '请选择一个答案。');
const quizQuestionSpeech = spoken.at(-1);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).text, quizQuestionSpeech.text);
assert.equal(spoken.at(-1).rate, 1.6);
quizQuestionSpeech.onerror();
assert.equal(feedback.text, '请选择一个答案。');
spoken.at(-1).onerror();
assert.match(feedback.text, /请选择一个答案。.*语音播放失败/);
speed.value = '5';
speed.listeners.input();
ids.libertyQuizzes.children[0].click();
assert.equal(board.liberties.size, 0);
const wrongAnswer = ids.libertyQuestion.children[2];
wrongAnswer.click();
assert.equal(feedback.state, 'error');
assert.equal(board.liberties.size, 4);
assert.match(feedback.text, /再想一想/);
assert.match(spoken.at(-1).text, /上下左右紧挨着/);
assert.equal(wrongAnswer.classList.contains('answer-incorrect'), true);
ids.libertyQuestion.children[1].click();
assert.equal(feedback.state, 'success');
assert.match(feedback.text, /答对了/);
assert.match(spoken.at(-1).text, /答对了/);
assert.equal(ids.libertyQuestion.children[1].disabled, true);
ids.libertyQuizzes.children[3].click();
assert.equal(board.notLiberties.size, 0);
ids.libertyQuestion.children[2].click();
assert.equal(board.notLiberties.size, 3);
assert.equal(board.liberties.size, 0);
ids.libertyQuizzes.children[1].click();
assert.match(ids.libertyQuestion.children[0].textContent, /边上/);
assert.equal(board.board[0][9], 'B');
assert.equal(board.liberties.size, 0);
const wrongEdgeAnswer = ids.libertyQuestion.children[3];
wrongEdgeAnswer.click();
assert.equal(feedback.state, 'error');
assert.equal(board.liberties.size, 3);
assert.match(spoken.at(-1).text, /边上的棋子没有棋盘外侧/);
assert.equal(wrongEdgeAnswer.classList.contains('answer-incorrect'), true);
ids.libertyQuestion.children[2].click();
assert.equal(feedback.state, 'success');
assert.match(spoken.at(-1).text, /有三口气/);
assert.equal(ids.libertyQuestion.children[2].disabled, true);
for (const quiz of ids.libertyQuizzes.children) {
  quiz.click();
  const [question, ...answers] = ids.libertyQuestion.children;
  assert.equal(spoken.at(-1).text, quizNarration(question.textContent, answers.map(answer => answer.textContent)));
}
control(actions.voice);
const mutedQuizSpeechCount = spoken.length;
ids.libertyQuizzes.children[0].click();
ids.libertyQuestion.children[1].click();
assert.equal(spoken.length, mutedQuizSpeechCount);
control(actions.voice);
for (const [sizeIndex, size] of [[0, 9], [1, 13], [2, 19]]) {
  control(sizeButtons[sizeIndex]);
  for (const [group, choice, demo, stones, liberties] of [
    [3, 0, 3, 1, 4], [3, 1, 3, 3, 7], [0, 0, 4, 1, 4], [0, 1, 4, 1, 3]
  ]) {
    choosePractice(group, choice);
    assert.equal(ids.libertyPractices.children[group].attributes['aria-pressed'], 'true');
    assert.deepEqual(board.board, libertyPosition(lessonBank.demos[demo].steps[choice], size).board);
    assert.equal(board.selected.size, stones);
    const [row, col] = [...board.selected][0].split(',').map(Number);
    const info = getGroupInfo(board.board, row, col);
    assert.equal(info.liberties.length, liberties);
    for (const point of info.liberties) lesson.handlePoint(point.row, point.col);
    assert.equal(board.liberties.size, liberties);
    assert.match(feedback.text, /全部/);
    ids.libertyContent.listeners.click({ target: { closest: () => ({ dataset: { action: 'answer' } }) } });
    assert.equal(board.liberties.size, liberties);
  }
  for (const [choice, example] of lessonBank.practices[0].examples.entries()) {
    choosePractice(4, choice);
    assert.equal(ids.libertyPractices.children[4].children[1].children.length, lessonBank.practices[0].examples.length);
    assert.deepEqual(board.board, libertyPosition(example, size).board);
    ids.libertyContent.listeners.click({ target: { closest: () => ({ dataset: { action: 'hint' } }) } });
    assert.equal(feedback.text, lessonBank.practices[0].hint);
    ids.libertyContent.listeners.click({ target: { closest: () => ({ dataset: { action: 'answer' } }) } });
    const [row, col] = [...board.selected][0].split(',').map(Number);
    assert.equal(board.liberties.size, getGroupInfo(board.board, row, col).liberties.length);
  }
}
for (const [group, choice, correct] of [
  [0, 0, 0], [0, 1, 2], [1, 0, 1], [1, 1, 0], [2, 0, 0], [3, 0, 1], [4, 0, 0]
]) {
  chooseQuiz(group, choice);
  assert.equal(ids.libertyQuizzes.children[group].attributes['aria-pressed'], 'true');
  const wrong = correct === 0 ? 1 : 0;
  ids.libertyQuestion.children[wrong + 1].click();
  assert.equal(feedback.state, 'error');
  ids.libertyQuestion.children[correct + 1].click();
  assert.equal(feedback.state, 'success');
}
control(sizeButtons[0]);
const cornerPractice = lessonBank.practices[1].examples?.[0] || lessonBank.practices[1];
cornerPractice.positions[9] = [[8, 0, 'B'], [8, 1, 'B']];
ids.libertyPractices.children[1].click();
assert.equal(board.board[8][0], 'B');
assert.match(feedback.text, /尚未配置可用的教学目标/);
assert.equal(feedback.state, 'error');
lesson.handlePoint(7, 0);
assert.match(feedback.text, /尚未配置可用的教学目标/);
ids.libertyContent.listeners.click({ target: { closest: () => ({ dataset: { action: 'answer' } }) } });
assert.match(feedback.text, /尚未配置可用的教学目标/);
assert.equal(board.liberties.size, 0);
cornerPractice.positions[9] = [[0, 0, 'B'], [0, 1, 'W'], [1, 0, 'W']];
ids.libertyPractices.children[1].click();
assert.match(feedback.text, /尚未配置可用的教学目标/);
cornerPractice.positions[9] = [[0, 0, 'B']];
cornerPractice.pendingTargets = [9];
ids.libertyPractices.children[1].click();
assert.match(feedback.text, /尚未配置可用的教学目标/);
control(sizeButtons[1]);
assert.match(feedback.text, /请点击圈出的黑棋所有的气/);
control(sizeButtons[0]);
cornerPractice.positions[9] = [[8, 0, 'B'], [8, 1, 'B']];
cornerPractice.targets = { 9: [8, 0] };
cornerPractice.pendingTargets = [13, 19];
ids.libertyPractices.children[1].click();
assert.deepEqual([...board.selected].sort(), ['8,0', '8,1']);
lesson.handlePoint(7, 0);
lesson.handlePoint(7, 1);
lesson.handlePoint(8, 2);
assert.match(feedback.text, /全部 3 口气/);
cornerPractice.positions[9] = [[7, 8, 'B'], [8, 7, 'B'], [8, 8, 'B']];
cornerPractice.targets[9] = [8, 8];
ids.libertyPractices.children[1].click();
assert.deepEqual([...board.selected].sort(), ['7,8', '8,7', '8,8']);
ids.libertyContent.listeners.click({ target: { closest: () => ({ dataset: { action: 'answer' } }) } });
assert.deepEqual([...board.liberties].sort(), ['6,8', '7,7', '8,6']);
lessonBank.demos[0].steps[0].positions[9] = [];
ids.libertyDemos.children[0].click();
assert.match(feedback.text, /尚未配置可用的教学目标/);
assert.equal(feedback.state, 'error');
assert.equal(board.selected.size, 0);
lesson.leave();

console.log('Go liberties lesson passed: spoken practice, correct and incorrect marks, mute and board size.');
