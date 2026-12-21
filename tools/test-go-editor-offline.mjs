import assert from 'node:assert/strict';
import metadata from '../go/academy/liberties-bank.mjs';
import boardMetadata from '../go/academy/board-bank.mjs';
import captureMetadata from './fixtures/go-capture-bank.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';
import { validateBoardBank } from '../go/academy/board-schema.mjs';
import { validateCaptureBank } from '../go/academy/capture-schema.mjs';

const originalBank = await loadStoredLibertiesBank(metadata, new URL('../go/academy/liberties-bank.mjs', import.meta.url));
const boardBank = await loadStoredLibertiesBank(boardMetadata, new URL('../go/academy/board-bank.mjs', import.meta.url), validateBoardBank);
const captureBank = await loadStoredLibertiesBank(captureMetadata, new URL('../go/academy/capture-bank.mjs', import.meta.url), validateCaptureBank);

class Element {
  constructor() {
    this.children = [];
    this.listeners = {};
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.firstChild = { textContent: '' };
    this.value = '';
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this.textContent = '';
  }
  get options() { return this.children; }
  addEventListener(type, handler) { this.listeners[type] = handler; }
  dispatch(type) { return this.listeners[type]?.({ target: this }); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  showModal() { this.open = true; }
}

const elements = new Map();
const element = id => {
  if (!elements.has(id)) elements.set(id, new Element());
  return elements.get(id);
};
const black = new Element();
const white = new Element();
black.dataset.color = 'B';
white.dataset.color = 'W';
const frameMessages = [];
const frameWindow = { postMessage: message => frameMessages.push(message) };
element('playFrame').contentWindow = frameWindow;
const ids = ['kind', 'entry', 'addEntry', 'deleteEntry', 'label', 'part', 'addPart', 'deletePart',
  'hint', 'exampleLabel', 'narration', 'highlight', 'diagonals', 'editMode', 'playMode', 'clearBoard', 'save', 'reload',
  'captureRecord', 'deleteRecord', 'recordMoves', 'recordExplanation'];
globalThis.document = {
  getElementById: element,
  createElement: () => new Element(),
  querySelectorAll: selector => selector === '[data-color]' ? [black, white] : [...ids.map(element), black, white]
};
const listeners = {};
let confirmResult = true;
globalThis.DOMParser = class {
  parseFromString() {
    return { querySelectorAll: () => ['棋盘与落子', '提子'].map(title => ({
      cloneNode: () => ({ textContent: title, querySelector: () => null })
    })) };
  }
};
globalThis.window = {
  location: { origin: 'http://localhost:5500' },
  addEventListener(type, handler) { listeners[type] = handler; },
  setTimeout,
  clearTimeout,
  confirm: () => confirmResult
};
let online = false;
let failLoad = false;
let saved;
let savedBoard;
let savedCapture;
let outdatedCapture = false;
globalThis.fetch = async (url, options = {}) => {
  if (String(url).endsWith('/academy/basic-rules.html')) return { ok: true, text: async () => '' };
  if (String(url).includes('/api/v1/go/capture-bank') && online) {
    if (outdatedCapture) return { ok: false, status: 404 };
    if (options.method === 'PUT') {
      savedCapture = JSON.parse(options.body);
      savedCapture.revision += 1;
      return { ok: true, json: async () => ({ ok: true, bank: savedCapture }) };
    }
    return { ok: true, json: async () => ({ ok: true, bank: structuredClone(captureBank) }) };
  }
  if (String(url).includes('/api/v1/go/board-bank') && online) {
    if (options.method === 'PUT') {
      savedBoard = JSON.parse(options.body);
      savedBoard.revision += 1;
      return { ok: true, json: async () => ({ ok: true, bank: savedBoard }) };
    }
    return { ok: true, json: async () => ({ ok: true, bank: structuredClone(boardBank) }) };
  }
  if (!String(url).includes('/api/v1/go/liberties-bank') || !online) throw new TypeError('service unavailable');
  if (failLoad) return { ok: false, status: 500, json: async () => ({ ok: false, error: '读取失败' }) };
  if (options.method === 'PUT') {
    saved = JSON.parse(options.body);
    saved.revision += 1;
    return { ok: true, json: async () => ({ ok: true, bank: saved }) };
  }
  return { ok: true, json: async () => ({ ok: true, bank: structuredClone(originalBank) }) };
};
globalThis.localStorage = { getItem: () => null, setItem() {} };

await import('../go/editor/editor.mjs');
element('showHelp').dispatch('click');
assert.equal(element('helpDialog').open, true);
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-play-ready' } });
for (let i = 0; i < 50 && !element('entry').options.length; i += 1) {
  await new Promise(resolve => setTimeout(resolve, 10));
}
assert.ok(element('entry').options.length > 0);
assert.equal(element('partField').hidden, true);
assert.equal(element('addPart').hidden, true);
assert.equal(element('deletePart').hidden, true);
assert.match(element('status').textContent, /尚未连接本地服务/);
white.dispatch('click');
listeners.message({
  origin: window.location.origin,
  source: frameWindow,
  data: { type: 'go-editor-point', row: 0, col: 0 }
});
assert.equal(frameMessages.at(-1).game.board[0][0], 'W');
await element('save').dispatch('click');
assert.match(element('status').textContent, /未能确认保存/);
assert.equal(frameMessages.at(-1).game.board[0][0], 'W');
online = true;
await element('save').dispatch('click');
assert.equal(saved.demos[0].steps[0].positions[9].some(stone => stone[0] === -4 && stone[1] === -4 && stone[2] === 'W'), true);
assert.match(element('status').textContent, /已保存版本/);
element('recordExplanation').value = '没有棋谱的静态解说。';
element('recordExplanation').dispatch('input');
await element('save').dispatch('click');
assert.equal(saved.demos[0].steps[0].explanations[9], '没有棋谱的静态解说。');
assert.equal(saved.demos[0].steps[0].records, undefined);
element('playMode').dispatch('click');
assert.equal(element('clearBoard').disabled, true);
const initial = frameMessages.at(-1).game;
element('captureRecord').dispatch('click');
assert.equal(frameMessages.at(-1).type, 'go-editor-request-record');
listeners.message({ origin: window.location.origin, source: frameWindow, data: {
  type: 'go-editor-record', initial, recordSize: 9, komi: 3.5,
  moves: [{ color: 'B', row: 0, col: 1, pass: false }, { color: 'W', pass: true }]
} });
assert.match(element('status').textContent, /棋谱已记录/);
assert.match(element('recordMoves').value, /黑 B9.*白 停着/);
element('editMode').dispatch('click');
assert.equal(element('clearBoard').disabled, false);
element('recordExplanation').value = '这是验证解说。';
element('recordExplanation').dispatch('input');
await element('save').dispatch('click');
assert.equal(saved.demos[0].steps[0].records[9].explanation, '这是验证解说。');
assert.equal(saved.demos[0].steps[0].records[9].moves.length, 2);
confirmResult = false;
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-point', row: 1, col: 1 } });
assert.match(element('recordMoves').value, /黑 B9/);
element('clearBoard').dispatch('click');
assert.match(element('recordMoves').value, /黑 B9/);
assert.ok(frameMessages.at(-1).game.board.flat().some(Boolean));
confirmResult = true;
element('clearBoard').dispatch('click');
assert.equal(frameMessages.at(-1).game.board.flat().some(Boolean), false);
assert.match(element('recordStatus').textContent, /尚无棋谱/);
assert.equal(element('recordExplanation').value, '这是验证解说。');
black.dispatch('click');
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-point', row: 4, col: 4 } });
await element('save').dispatch('click');
assert.match(element('status').textContent, /已保存版本/);
assert.deepEqual(saved.demos[0].steps[0].positions[9], [[0, 0, 'B']]);
assert.equal(saved.demos[0].steps[0].records, undefined);
assert.deepEqual(saved.demos[0].steps[0].positions[13], originalBank.demos[0].steps[0].positions[13]);
element('label').value = '未保存的标题';
element('label').dispatch('input');
failLoad = true;
await element('reload').dispatch('click');
assert.equal(element('label').value, '未保存的标题');
assert.match(element('status').textContent, /读取失败/);

failLoad = false;
element('kind').value = 'practices';
element('kind').dispatch('change');
element('entry').value = '2';
element('entry').dispatch('change');
assert.equal(element('hintField').hidden, true);
assert.equal(element('partField').hidden, false);
assert.equal(element('addPart').hidden, false);
element('addPart').dispatch('click');
assert.equal(frameMessages.at(-1).target, null);
assert.match(element('part').options.at(-1).textContent, /边上找气-06-L2$/);
element('clearBoard').dispatch('click');
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-point', row: 8, col: 0 } });
element('recordExplanation').value = '新增题目的解说。';
element('recordExplanation').dispatch('input');
await element('save').dispatch('click');
assert.equal(saved.practices[2].examples.at(-1).anchor, 'top');
assert.deepEqual(saved.practices[2].examples.at(-1).positions[9], [[8, -4, 'B']]);
assert.deepEqual(saved.practices[2].examples.at(-1).pendingTargets, [9, 13, 19]);
assert.match(element('status').textContent, /已保存版本/);
assert.equal(saved.practices[2].examples.at(-1).explanations[9], '新增题目的解说。');
assert.equal(saved.practices[2].examples.at(-1).number, 6);
element('part').value = '0';
element('part').dispatch('change');
element('deletePart').dispatch('click');
assert.match(element('part').options[0].textContent, /边上找气-02-L2$/);
await element('save').dispatch('click');
assert.deepEqual(saved.practices[2].examples.map(example => example.number), [2, 3, 4, 5, 6]);
let boardPracticeList;
for (let i = 0; i < 50 && !boardPracticeList?.children.length; i += 1) {
  boardPracticeList = element('bankTree').children[0]?.children[1]?.children[1]?.children[3];
  if (!boardPracticeList?.children.length) await new Promise(resolve => setTimeout(resolve, 10));
}
assert.ok(boardPracticeList?.children.length);
await boardPracticeList.children[0].dispatch('click');
assert.equal(element('hintField').hidden, false);
assert.match(element('answers').value, /角部星位\*4/);
element('answers').value = '角部星位×4、左右星位×2、上下星位×2、中央星位、四个角×4、左右边×2、上下边×2';
element('answers').dispatch('input');
element('kind').value = 'demos';
element('kind').dispatch('change');
element('kind').value = 'practices';
element('kind').dispatch('change');
assert.match(element('answers').value, /中央星位\*1/);
await element('save').dispatch('click');
assert.deepEqual(savedBoard.practices[0].moves, boardBank.practices[0].moves);
element('answers').value = '角部星位*5';
element('answers').dispatch('input');
await element('save').dispatch('click');
assert.match(element('status').textContent, /无法保存.*区域或数量无效/);
element('answers').value = 'centerUp、A1';
element('answers').dispatch('input');
await element('save').dispatch('click');
assert.deepEqual(savedBoard.practices[0].moves, [{ point: 'centerUp' }, { point: 'A1' }]);
element('courseLesson').value = 'capture';
await element('courseLesson').dispatch('change');
assert.equal(element('label').value, '最后一口气');
assert.equal(frameMessages.at(-1).game.board[4][4], 'W');
element('kind').value = 'practices';
element('kind').dispatch('change');
assert.equal(element('part').options[0].textContent, '中央提一子-01-L2');
element('addPart').dispatch('click');
assert.equal(element('part').options[1].textContent, '中央提一子-02-L2');
element('clearBoard').dispatch('click');
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-point', row: 0, col: 0 } });
element('recordExplanation').value = '新题解说';
element('recordExplanation').dispatch('input');
await element('save').dispatch('click');
assert.deepEqual(savedCapture.practices[0].examples[1].pendingTargets, [9, 13, 19]);
assert.equal(savedCapture.practices[0].examples[1].explanations[9], '新题解说');
assert.equal(savedCapture.practices[0].examples[1].positions[9][0][2], 'B');
let captureDemos;
for (let i = 0; i < 50 && !captureDemos?.children.length; i += 1) {
  captureDemos = element('bankTree').children[0]?.children[2]?.children[1]?.children[1];
  if (!captureDemos?.children.length) await new Promise(resolve => setTimeout(resolve, 10));
}
assert.equal(captureDemos.children.length, 4);
await captureDemos.children[2].dispatch('click');
assert.equal(frameMessages.at(-1).game.board[0][0], 'W');
assert.equal(element('deletePart').hidden, false);
element('deletePart').dispatch('click');
await element('save').dispatch('click');
assert.equal(savedCapture.demos[1].steps.length, 1);
assert.equal(savedCapture.demos[1].steps[0].anchor, 'top');
outdatedCapture = true;
await element('reload').dispatch('click');
assert.match(element('status').textContent, /尚未加载提子题库.*重启/);
assert.equal(element('courseLesson').value, 'capture');
console.log('Go editor offline passed: static loading, editable draft, failed save and reconnect.');
