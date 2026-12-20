import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

class Element {
  constructor() {
    this.children = [];
    this.listeners = {};
    this.style = { setProperty() {} };
    this.classList = { add() {}, toggle() {} };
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
const html = await readFile(new URL('../go/play/index.html', import.meta.url), 'utf8');
for (const id of ['humanAiEffort', 'blackAiEffort', 'whiteAiEffort']) {
  const options = html.match(new RegExp(`<select id="${id}"[^>]*>(.*?)</select>`))?.[1];
  const selected = options?.match(/<option value="([^"]+)" selected>/)?.[1];
  assert.equal(selected, 'thorough', `${id} should default to the highest search setting`);
  element(id).value = selected;
}
globalThis.document = {
  body: new Element(),
  getElementById: element,
  createElement: () => new Element(),
  createElementNS: () => new Element()
};
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.Audio = class { play() { return Promise.resolve(); } };
const timers = new Map();
const windowListeners = {};
let nextTimer = 0;
globalThis.window = {
  location: { search: '', origin: 'http://localhost' },
  addEventListener(type, handler) { windowListeners[type] = handler; },
  setTimeout(callback) { const id = ++nextTimer; timers.set(id, callback); return id; },
  clearTimeout(id) { timers.delete(id); }
};
window.parent = window;

let worker;
globalThis.Worker = class {
  constructor() { worker = this; this.requests = []; }
  postMessage(message) {
    if (message.type === 'katago:init') {
      queueMicrotask(() => this.onmessage({ data: { type: 'katago:init_result', ok: true, backend: 'test' } }));
    } else if (message.type === 'katago:analyze') {
      this.requests.push(message);
    } else if (message.type === 'katago:cancel') {
      this.requests.find(request => request.id === message.id).canceled = true;
    }
  }
  respond(request, analysis, type = 'katago:analyze_result') {
    this.onmessage({ data: { type, id: request.id, ok: true, analysis } });
  }
};

const flush = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };
const select = (id, value) => { element(id).value = value; element(id).dispatch('change'); };
const result = (x, y, rate = 0.6) => ({
  rootWinRate: rate, rootScoreLead: 1.5, rootVisits: 24,
  moves: [{ x, y, visits: 20, order: 0 }]
});
await import('../go/play/play.mjs');
assert.equal(element('aiPanel').hidden, true);

element('humanAiModeButton').dispatch('click');
await flush();
const firstReview = worker.requests.at(-1);
assert.equal(firstReview.visits, 128);
assert.equal(firstReview.maxTimeMs, 3600);
select('humanAiEffort', 'quick');
await flush();
assert.equal(firstReview.canceled, true);
select('humanColorSelect', 'W');
await flush();
const opening = worker.requests.at(-1);
assert.equal(opening.currentPlayer, 'black');
assert.equal(opening.visits, 32);
worker.respond(opening, result(0, 0));
await flush();
assert.equal(element('moveCount').textContent, '1 手');
assert.equal(element('turnText').textContent, '你（白）行棋');

const review = worker.requests.at(-1);
worker.respond(review, result(1, 0, 0.55), 'katago:analyze_update');
assert.equal(element('analysisWinRate').textContent, '55.0%');
assert.equal(element('analysisCandidates').hidden, true);
element('goBoard').children[2].dispatch('click');
await flush();
assert.equal(review.canceled, true);
assert.equal(element('analysisWinRate').textContent, '—');
worker.respond(review, result(1, 0, 0.99), 'katago:analyze_update');
assert.equal(element('analysisWinRate').textContent, '—');

element('undoButton').dispatch('click');
await flush();
element('undoButton').dispatch('click');
await flush();
assert.equal(element('moveCount').textContent, '0 手');
assert.equal(element('humanAiResume').hidden, false);
element('redoButton').dispatch('click');
await flush();
assert.equal(element('moveCount').textContent, '1 手');
assert.equal(element('turnText').textContent, '你（白）行棋');

select('boardSizeSelect', '13');
await flush();
assert.equal(worker.requests.at(-1).board.length, 13);
assert.equal(worker.requests.at(-1).currentPlayer, 'black');
element('resetButton').dispatch('click');
await flush();
assert.equal(worker.requests.at(-2).canceled, true);
assert.equal(worker.requests.at(-1).currentPlayer, 'black');

element('aiAiModeButton').dispatch('click');
await flush();
select('blackAiEffort', 'quick');
select('whiteAiEffort', 'thorough');
await flush();
element('aiRunButton').dispatch('click');
await flush();
const black = worker.requests.at(-1);
assert.equal(black.currentPlayer, 'black');
assert.equal(black.visits, 32);
worker.respond(black, result(0, 0));
await flush();
const continueGame = [...timers.values()].at(-1);
assert.ok(continueGame);
continueGame();
await flush();
const white = worker.requests.at(-1);
assert.equal(white.currentPlayer, 'white');
assert.equal(white.visits, 128);
element('aiRunButton').dispatch('click');
await flush();
assert.equal(white.canceled, true);
assert.equal(element('gameStatus').textContent, 'AI 对弈已暂停');
const pausedReview = worker.requests.at(-1);
worker.respond(pausedReview, result(1, 0, 0.7), 'katago:analyze_update');
assert.equal(element('analysisWinRate').textContent, '70.0%');
element('aiRunButton').dispatch('click');
await flush();
assert.equal(pausedReview.canceled, true);
assert.equal(element('analysisWinRate').textContent, '—');
const runningBeforeBank = worker.requests.at(-1);
const movesBeforeBank = element('moveCount').textContent;
windowListeners['go-bank-visibility']({ detail: { open: true } });
await flush();
assert.equal(runningBeforeBank.canceled, true);
assert.equal(element('gameStatus').textContent, 'AI 对弈已暂停');
const requestsWhileBankOpen = worker.requests.length;
windowListeners['go-bank-visibility']({ detail: { open: false } });
await flush();
assert.equal(element('moveCount').textContent, movesBeforeBank);
assert.equal(worker.requests.length, requestsWhileBankOpen + 1);
assert.equal(element('gameStatus').textContent, 'AI 对弈已暂停');

element('manualModeButton').dispatch('click');
select('boardSizeSelect', '9');
element('resetButton').dispatch('click');
const point = (row, col) => element('goBoard').children[1 + row * 9 + col];
const displayedNumber = (row, col) => point(row, col).children
  .find(child => child.className?.startsWith('stone-move-number'))?.textContent;
point(0, 1).dispatch('click');
point(0, 0).dispatch('click');
assert.equal(displayedNumber(0, 1), undefined);
element('moveNumbersButton').dispatch('click');
assert.equal(element('moveNumbersButton').attributes['aria-pressed'], 'true');
assert.equal(displayedNumber(0, 1), '1');
assert.equal(displayedNumber(0, 0), '2');
point(1, 0).dispatch('click');
assert.equal(displayedNumber(0, 0), undefined);
assert.equal(displayedNumber(1, 0), '3');
element('passButton').dispatch('click');
point(0, 0).dispatch('click');
assert.equal(displayedNumber(0, 0), '5');
assert.match(point(0, 0).attributes['aria-label'], /第 5 手/);
element('undoButton').dispatch('click');
assert.equal(displayedNumber(0, 0), undefined);
element('redoButton').dispatch('click');
assert.equal(displayedNumber(0, 0), '5');
element('passButton').dispatch('click');
element('passButton').dispatch('click');
point(0, 0).dispatch('click');
assert.equal(displayedNumber(0, 0), '5');
assert.ok(point(0, 0).children.some(child => child.className === 'dead-mark'));
element('moveNumbersButton').dispatch('click');
assert.equal(element('moveNumbersButton').attributes['aria-pressed'], 'false');
assert.equal(displayedNumber(0, 0), undefined);
element('moveNumbersButton').dispatch('click');
assert.equal(displayedNumber(0, 0), '5');
element('resetButton').dispatch('click');
assert.equal(displayedNumber(0, 0), undefined);

element('humanAiModeButton').dispatch('click');
await flush();
const humanMoveBeforeBank = worker.requests.at(-1);
windowListeners['go-bank-visibility']({ detail: { open: true } });
await flush();
assert.equal(humanMoveBeforeBank.canceled, true);
const humanRequestsWhileBankOpen = worker.requests.length;
windowListeners['go-bank-visibility']({ detail: { open: false } });
await flush();
assert.equal(worker.requests.length, humanRequestsWhileBankOpen);
assert.equal(element('humanAiResume').hidden, false);
element('humanAiResume').dispatch('click');
await flush();
assert.equal(worker.requests.length, humanRequestsWhileBankOpen + 1);

console.log('Go AI panel passed: search settings, white opening, undo, cancellation, stale analysis and AI-AI.');
console.log('Go move numbers passed: toggle, captures, replayed points, passes, undo, redo and scoring.');
console.log('Go lesson bank passed: opening pauses AI and preserves the original game.');
