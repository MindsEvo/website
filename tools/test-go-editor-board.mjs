import assert from 'node:assert/strict';
import { createGame } from '../go/core.mjs';

class Element {
  constructor() {
    this.children = [];
    this.listeners = {};
    this.style = { setProperty() {} };
    this.classList = { add() {}, remove() {}, toggle() {} };
    this.value = '';
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this.textContent = '';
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
let worker;
globalThis.Worker = class {
  constructor() { worker = this; this.requests = []; }
  postMessage(message) {
    if (message.type === 'katago:init') {
      queueMicrotask(() => this.onmessage({ data: { type: 'katago:init_result', ok: true, backend: 'test' } }));
    } else if (message.type === 'katago:analyze') {
      this.requests.push(message);
    }
  }
};
const listeners = {};
const messages = [];
const parent = { postMessage: message => messages.push(message) };
const timers = new Map();
let nextTimer = 0;
globalThis.window = {
  location: { search: '?embed=editor&size=9', origin: 'http://localhost' },
  parent,
  addEventListener(type, handler) { listeners[type] = handler; },
  setTimeout(callback) { const id = ++nextTimer; timers.set(id, callback); return id; },
  clearTimeout(id) { timers.delete(id); },
  confirm: () => true
};

await import('../go/play/play.mjs');
assert.equal(element('moveSection').hidden, true);
const send = data => listeners.message({ origin: window.location.origin, source: parent, data: structuredClone(data) });
const board = element('goBoard');
const point = (row, col) => board.children[1 + row * 9 + col];

const position = createGame(9);
position.board[4][4] = 'B';
send({ type: 'go-editor-position', game: position, target: { row: 4, col: 4 }, locked: false });
assert.equal(point(4, 4).disabled, false);
assert.match(point(4, 4).attributes['aria-label'], /目标棋子/);
point(0, 0).dispatch('click');
assert.deepEqual(messages.at(-1), { type: 'go-editor-point', row: 0, col: 0 });
const clickedPoint = point(0, 0);
const editedPosition = structuredClone(position);
editedPosition.board[0][0] = 'B';
send({ type: 'go-editor-position', game: editedPosition, target: { row: 4, col: 4 }, locked: false });
assert.equal(point(0, 0), clickedPoint);
clickedPoint.dispatch('dblclick');
assert.deepEqual(messages.at(-1), { type: 'go-editor-remove', row: 0, col: 0 });
element('boardSizeSelect').value = '13';
element('boardSizeSelect').dispatch('change');
assert.deepEqual(messages.at(-1), { type: 'go-editor-size', size: 13 });

send({ type: 'go-play-position', game: position, komi: 3.5, mode: 'manual' });
assert.equal(element('boardSizeSelect').disabled, true);
assert.equal(point(4, 4).disabled, true);
point(0, 0).dispatch('click');
assert.match(point(0, 0).attributes['aria-label'], /黑棋/);
assert.deepEqual(messages.filter(message => message.type === 'go-editor-moves').at(-1), {
  type: 'go-editor-moves', size: 9, moves: [{ color: 'B', row: 0, col: 0, pass: false }], showMoveNumbers: false
});
send({ type: 'go-editor-toggle-move-numbers', show: true });
assert.equal(element('moveNumbersButton').attributes['aria-pressed'], 'true');
send({ type: 'go-editor-request-record' });
assert.equal(messages.at(-1).type, 'go-editor-record');
assert.equal(messages.at(-1).recordSize, 9);
assert.equal(messages.at(-1).komi, 3.5);
assert.deepEqual(messages.at(-1).moves, [{ color: 'B', row: 0, col: 0, pass: false }]);
assert.equal(messages.at(-1).initial.board[0][0], null);
send({ type: 'go-editor-request-record', requestId: 7 });
assert.equal(messages.at(-1).requestId, 7);
element('resetButton').dispatch('click');
assert.match(point(4, 4).attributes['aria-label'], /黑棋/);
assert.match(point(0, 0).attributes['aria-label'], /空位/);
point(0, 0).dispatch('click');
element('humanAiModeButton').dispatch('click');
for (let i = 0; i < 12; i += 1) await Promise.resolve();
assert.equal(worker.requests.length, 1);
send({ type: 'go-editor-position', game: position, target: { row: 4, col: 4 }, locked: false });
assert.match(point(0, 0).attributes['aria-label'], /空位/);
assert.equal(element('humanAiModeButton').disabled, false);
assert.equal(element('manualModeButton').attributes['aria-pressed'], 'true');
for (const [button, mode] of [['manualModeButton', 'manual'], ['humanAiModeButton', 'human-ai'], ['aiAiModeButton', 'ai-ai']]) {
  element(button).dispatch('click');
  assert.deepEqual(messages.at(-1), { type: 'go-editor-start-play', mode });
}
send({ type: 'go-editor-position', game: position, target: { row: 4, col: 4 }, locked: true });
assert.equal(point(0, 0).disabled, true);
assert.equal(element('humanAiModeButton').disabled, true);

const record = {
  turn: 'B', komi: 3.5, explanation: '',
  moves: [{ color: 'B', row: 0, col: 0, pass: false }, { color: 'W', row: 0, col: 1, pass: false }]
};
send({ type: 'go-play-position', game: position, komi: 3.5, mode: 'manual', record });
assert.equal(element('aiRunButton').hidden, false);
assert.equal(element('aiRunButton').disabled, false);
assert.match(point(0, 0).attributes['aria-label'], /空位/);
assert.deepEqual(messages.filter(message => message.type === 'go-editor-moves').at(-1).recordMoves, record.moves);
send({ type: 'go-editor-request-record' });
assert.deepEqual(messages.at(-1).moves, []);
element('aiRunButton').dispatch('click');
assert.match(point(0, 0).attributes['aria-label'], /黑棋/);
assert.equal(element('aiRunButton').title, '暂停棋谱自动播放');
assert.equal(element('resetButton').disabled, true);
element('aiRunButton').dispatch('click');
assert.equal(element('aiRunButton').title, '继续播放棋谱');
assert.equal(timers.size, 0);
element('aiRunButton').dispatch('click');
assert.match(point(0, 1).attributes['aria-label'], /白棋/);
assert.equal(element('moveCount').textContent, '2 手');
assert.equal(element('resetButton').disabled, false);
element('aiRunButton').dispatch('click');
assert.match(point(0, 0).attributes['aria-label'], /黑棋/);
send({ type: 'go-editor-request-snapshot' });
assert.equal(messages.at(-1).type, 'go-editor-snapshot');
assert.equal(messages.at(-1).game.board[0][0], 'B');
assert.equal(messages.at(-1).game.moves.length, 1);
assert.equal(timers.size, 0);
send({ type: 'go-editor-position', game: position, target: null, locked: false });
assert.equal(timers.size, 0);
assert.equal(element('aiRunButton').disabled, true);
console.log('Go editor board passed: editing, size selection, validation isolation and locking.');
