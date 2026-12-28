import assert from 'node:assert/strict';
import { BLACK } from '../go/core.mjs';
import { createStringsLesson } from '../go/academy/strings-lesson.mjs';

class Element {
  constructor() {
    this.children = [];
    this.dataset = {};
    this.listeners = {};
    this.value = '';
    this.classList = { add() {} };
  }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute() {}
  addEventListener(type, listener) { this.listeners[type] = listener; }
  click() {
    if (this.className === 'liberty-topic-menu') {
      this.children[0].click();
      this.children[1].children[0].click();
    } else this.listeners.click?.();
  }
  focus() {}
}

const ids = Object.fromEntries([
  'stringsContent', 'stringsControls', 'stringsPrompt', 'stringsQuestion',
  'stringsDemos', 'stringsPractices', 'stringsQuizzes', 'stringsObserve',
  'stringsPracticePicker', 'stringsPracticeExample', 'stringsQuizPicker', 'stringsQuizExample'
].map(id => [id, new Element()]));
const actions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset']
  .map(action => [action, Object.assign(new Element(), { dataset: { action } })]));
const settings = {
  '[data-setting="volume"]': { value: '80' },
  '[data-setting="speed"]': Object.assign(new Element(), { value: '5' }),
  '[data-speed-value]': new Element(),
  '[data-setting="board-size"]': new Element()
};
ids.stringsControls.querySelector = selector =>
  settings[selector] || actions[selector.match(/data-action="([^"]+)"/)?.[1]];
ids.stringsContent.querySelectorAll = () => [];
globalThis.document = { getElementById: id => ids[id], createElement: () => new Element(), addEventListener() {} };
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = {
  speechSynthesis: { cancel() {}, speak() {} },
  setTimeout() { return 1; },
  clearTimeout() {}
};
globalThis.SpeechSynthesisUtterance = class {};
window.SpeechSynthesisUtterance = globalThis.SpeechSynthesisUtterance;

let board;
let feedback;
const lesson = createStringsLesson({
  setBoard: state => { board = state; },
  setFeedback: text => { feedback = text; }
});
const control = action => ids.stringsControls.listeners.click({ target: { closest: () => actions[action] } });

lesson.enter();
for (const size of [9, 13, 19]) {
  settings['[data-setting="board-size"]'].value = String(size);
  settings['[data-setting="board-size"]'].listeners.change();
  ids.stringsDemos.children[4].click();
  assert.equal(board.emphasizedLiberties.size, 0);
  control('next');
  const middle = Math.floor(size / 2);
  assert.deepEqual(board.emphasizedLiberties, new Set([`${middle + 1},${middle}`, `${middle},${middle + 2}`]));
  for (const point of board.emphasizedLiberties) {
    assert.ok(board.liberties.has(point));
    const [row, col] = point.split(',').map(Number);
    const neighbors = [[row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]];
    assert.equal(neighbors.filter(([r, c]) => board.board[r][c] === BLACK).length, 2);
  }
  assert.ok(board.liberties.size > board.emphasizedLiberties.size);
  assert.match(feedback, /红色闪烁/);
  control('previous');
  assert.equal(board.emphasizedLiberties.size, 0);
}
lesson.leave();
console.log('Go shared liberties passed: highlighted points, narration, step changes and all board sizes.');
