import assert from 'node:assert/strict';
import { createLibertiesLesson } from '../go/academy/liberties-lesson.mjs';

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
  append(child) { this.children.push(child); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  click() { this.listeners.click?.(); }
  querySelectorAll(selector) { return selector === 'button' ? this.children.filter(child => child.type === 'button') : []; }
}

const ids = Object.fromEntries([
  'libertyContent', 'libertyControls', 'libertyQuestion',
  'libertyDemos', 'libertyPractices', 'libertyQuizzes',
  'libertyExamplePicker', 'libertyPracticeExample'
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
const lesson = createLibertiesLesson({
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
assert.equal(feedback.text, '请选择一个动态观察主题，或选择一道练习题。');
assert.equal(ids.libertyDemos.children[0].attributes['aria-pressed'], 'false');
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
assert.match(spoken.at(-1).text, /请点击黑棋串/);
lesson.handlePoint(0, 0);
assert.equal(board.incorrect, '0,0');
assert.equal(feedback.state, 'error');
assert.match(spoken.at(-1).text, /不是/);
lesson.handlePoint(0, 1);
assert.equal(board.incorrect, null);
assert.deepEqual([...board.liberties], ['0,1']);
assert.equal(feedback.state, 'success');
assert.match(spoken.at(-1).text, /找到了/);
lesson.handlePoint(1, 0);
assert.deepEqual([...board.liberties], ['0,1', '1,0']);
assert.match(spoken.at(-1).text, /全部 2 口气/);
ids.libertyPractices.children[2].click();
assert.match(feedback.text, /共有 3 口/);
assert.equal(ids.libertyExamplePicker.hidden, false);
assert.equal(ids.libertyPracticeExample.children.length, 5);
lesson.handlePoint(0, 3);
assert.equal(board.liberties.size, 1);
ids.libertyPracticeExample.value = '1';
ids.libertyPracticeExample.listeners.change();
assert.match(feedback.text, /共有 4 口/);
assert.equal(board.liberties.size, 0);
assert.equal(board.board[0].filter(Boolean).length, 2);
ids.libertyPracticeExample.value = '2';
ids.libertyPracticeExample.listeners.change();
assert.match(feedback.text, /共有 3 口/);
assert.equal(board.board[0][0], 'B');
assert.equal(board.board[1][0], 'B');
ids.libertyPracticeExample.value = '3';
ids.libertyPracticeExample.listeners.change();
assert.match(feedback.text, /共有 3 口/);
lesson.handlePoint(2, 5);
assert.deepEqual([...board.liberties], ['2,5']);
ids.libertyPracticeExample.value = '4';
ids.libertyPracticeExample.listeners.change();
assert.match(feedback.text, /共有 2 口/);
lesson.handlePoint(1, 1);
assert.deepEqual([...board.liberties], ['1,1']);
ids.libertyPractices.children[3].click();
assert.equal(ids.libertyPracticeExample.children.length, 5);
assert.match(feedback.text, /共有 6 口/);
ids.libertyPracticeExample.value = '1';
ids.libertyPracticeExample.listeners.change();
assert.match(feedback.text, /共有 7 口/);
ids.libertyPracticeExample.value = '2';
ids.libertyPracticeExample.listeners.change();
assert.match(feedback.text, /共有 10 口/);
ids.libertyPracticeExample.value = '3';
ids.libertyPracticeExample.listeners.change();
assert.match(feedback.text, /共有 5 口/);
lesson.handlePoint(3, 3);
assert.deepEqual([...board.liberties], ['3,3']);
ids.libertyPracticeExample.value = '4';
ids.libertyPracticeExample.listeners.change();
assert.match(feedback.text, /共有 4 口/);
lesson.handlePoint(4, 3);
assert.deepEqual([...board.liberties], ['4,3']);
ids.libertyDemos.children[4].click();
assert.doesNotThrow(() => ids.libertyDemos.children[4].click());
ids.libertyPractices.children[2].click();
assert.match(feedback.text, /共有 3 口/);
lesson.handlePoint(0, 3);
lesson.handlePoint(0, 5);
lesson.handlePoint(1, 4);
assert.deepEqual([...board.liberties], ['0,3', '0,5', '1,4']);
assert.match(spoken.at(-1).text, /全部 3 口气/);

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
ids.libertyQuizzes.children[1].click();
assert.equal(board.notLiberties.size, 0);
ids.libertyQuestion.children[2].click();
assert.equal(board.notLiberties.size, 3);
assert.equal(board.liberties.size, 0);
ids.libertyQuizzes.children[3].click();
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
lesson.leave();

console.log('Go liberties lesson passed: spoken practice, correct and incorrect marks, mute and board size.');
