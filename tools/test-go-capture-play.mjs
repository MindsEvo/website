import assert from 'node:assert/strict';
import { createGame } from '../go/core.mjs';

class Element {
  constructor() {
    this.children = [];
    this.listeners = {};
    this.style = { setProperty() {} };
    const classes = new Set();
    this.classList = {
      add: (...names) => names.forEach(name => classes.add(name)),
      remove: (...names) => names.forEach(name => classes.delete(name)),
      toggle() {},
      contains: name => classes.has(name)
    };
    this.value = '';
    this.attributes = {};
  }
  addEventListener(type, handler) { this.listeners[type] = handler; }
  dispatch(type) { this.listeners[type]?.({ target: this }); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  querySelector() { return this.icon ||= new Element(); }
}

const elements = new Map();
const element = id => {
  if (!elements.has(id)) elements.set(id, new Element());
  return elements.get(id);
};
globalThis.document = {
  body: new Element(),
  getElementById: element,
  createElement: () => new Element(),
  createElementNS: () => new Element()
};
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.Audio = class { play() { return Promise.resolve(); } };
globalThis.ResizeObserver = class { observe() {} };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
const spoken = [];
const listeners = {};
const parent = { postMessage() {} };
globalThis.window = {
  parent,
  location: { search: '?embed=study&size=9', origin: 'http://localhost' },
  addEventListener(type, handler) { listeners[type] = handler; },
  setTimeout() { return 1; },
  clearTimeout() {},
  confirm: () => true,
  SpeechSynthesisUtterance,
  speechSynthesis: { cancel() {}, speak(utterance) { spoken.push(utterance.text); } }
};
globalThis.Worker = class {
  postMessage(message) {
    if (message.type === 'katago:init') {
      queueMicrotask(() => this.onmessage({ data: { type: 'katago:init_result', ok: true, backend: 'test' } }));
    }
  }
};

await import('../go/play/play.mjs');
const board = Array.from({ length: 9 }, () => Array(9).fill(null));
board[4][4] = 'W';
board[3][4] = board[4][3] = board[4][5] = 'B';
board[0][0] = 'W';
board[0][1] = 'B';
listeners.message({
  origin: window.location.origin,
  source: parent,
  data: { type: 'go-play-position', game: createGame(9, { board }), mode: 'human-ai', komi: 3.5, captureTarget: [4, 4] }
});
const point = (row, col) => element('goBoard').children[1 + row * 9 + col];
assert.equal(point(4, 4).classList.contains('capture-target'), true);
point(1, 0).dispatch('click');
assert.equal(element('captureGoalStatus').hidden, true, 'capturing a different group must not complete the exercise');
element('resetButton').dispatch('click');
assert.equal(point(4, 4).classList.contains('capture-target'), true, 'reset restores the exercise');
point(5, 4).dispatch('click');
assert.equal(element('captureGoalStatus').hidden, false);
assert.match(element('captureGoalStatus').textContent, /完成提子/);
assert.match(spoken.at(-1), /完成提子/);
element('undoButton').dispatch('click');
assert.equal(element('captureGoalStatus').hidden, true);
element('redoButton').dispatch('click');
assert.equal(element('captureGoalStatus').hidden, false);
console.log('Go capture play passed: target highlighting, feedback, voice, reset, undo and redo.');
