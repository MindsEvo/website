import assert from 'node:assert/strict';
import originalBank from '../go/academy/liberties-bank.mjs';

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
  'hint', 'exampleLabel', 'narration', 'highlight', 'diagonals', 'editMode', 'playMode', 'save', 'reload'];
globalThis.document = {
  getElementById: element,
  createElement: () => new Element(),
  querySelectorAll: selector => selector === '[data-color]' ? [black, white] : [...ids.map(element), black, white]
};
const listeners = {};
globalThis.window = {
  location: { origin: 'http://localhost:5500' },
  addEventListener(type, handler) { listeners[type] = handler; },
  setTimeout,
  clearTimeout,
  confirm: () => true
};
let online = false;
let failLoad = false;
let saved;
globalThis.fetch = async (url, options = {}) => {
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
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-play-ready' } });
for (let i = 0; i < 50 && !element('entry').options.length; i += 1) {
  await new Promise(resolve => setTimeout(resolve, 10));
}
assert.ok(element('entry').options.length > 0);
assert.equal(element('connectionStatus').hidden, false);
assert.match(element('connectionStatus').textContent, /草稿/);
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
assert.equal(element('connectionStatus').hidden, true);
assert.match(element('status').textContent, /已保存版本/);
element('label').value = '未保存的标题';
element('label').dispatch('input');
failLoad = true;
await element('reload').dispatch('click');
assert.equal(element('label').value, '未保存的标题');
assert.match(element('status').textContent, /读取失败/);
console.log('Go editor offline passed: static loading, editable draft, failed save and reconnect.');
