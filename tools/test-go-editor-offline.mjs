import assert from 'node:assert/strict';
import { mkdtemp, readdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import metadata from '../go/academy/liberties-bank.mjs';
import boardMetadata from '../go/academy/board-bank.mjs';
import captureMetadata from './fixtures/go-capture-bank.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';
import { validateBoardBank } from '../go/academy/board-schema.mjs';
import { validateCaptureBank } from '../go/academy/capture-schema.mjs';

const originalBank = await loadStoredLibertiesBank(metadata, new URL('../go/academy/liberties-bank.mjs', import.meta.url));
const boardBank = await loadStoredLibertiesBank(boardMetadata, new URL('../go/academy/board-bank.mjs', import.meta.url), validateBoardBank);
const captureBank = await loadStoredLibertiesBank(captureMetadata, new URL('../go/academy/capture-bank.mjs', import.meta.url), validateCaptureBank);
captureBank.demos[0].steps[0].records = {
  9: { turn: 'B', komi: 3.5, moves: [{ color: 'B', row: 0, col: 0, pass: false }], explanation: '旧棋谱解说。' }
};
const { createService } = createRequire(import.meta.url)('../server/src/goLibertiesBankService.js');
const directory = await mkdtemp(path.join(tmpdir(), 'mindsevo-editor-sections-'));
const bankFile = path.join(directory, 'bank.mjs');
await writeFile(bankFile, `export default ${JSON.stringify(originalBank)};\n`);
const service = createService(bankFile);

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
  'captureRecord', 'deleteRecord', 'saveRecord', 'recordStatus', 'explanation', 'saveExplanation', 'explanationStatus',
  'moveCount', 'moveList', 'moveNumbersButton', 'moveNumbersIndicator'];
globalThis.document = {
  getElementById: element,
  createElement: () => new Element(),
  querySelectorAll: selector => selector === '[data-color]' ? [black, white] : [...ids.map(element), black, white]
};
const listeners = {};
let confirmResult = true;
globalThis.DOMParser = class {
  parseFromString(content) {
    const titles = content === 'shape' ? ['棋串结构', '双眼与经典眼形'] : ['棋盘与落子', '提子'];
    return { querySelectorAll: () => titles.map(title => ({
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
let failSave = false;
let saved;
let savedBoard;
let savedCapture;
let outdatedCapture = false;
globalThis.fetch = async (url, options = {}) => {
  if (String(url).endsWith('/academy/basic-rules.html')) return { ok: true, text: async () => '' };
  if (String(url).endsWith('/academy/shape-basics.html')) return { ok: true, text: async () => 'shape' };
  const bankType = new URL(String(url)).searchParams.get('course');
  if (bankType === 'capture' && online) {
    if (outdatedCapture) return { ok: false, status: 404 };
    if (options.method === 'PUT') {
      savedCapture = JSON.parse(options.body);
      savedCapture.revision += 1;
      const parts = [...savedCapture.demos.flatMap(entry => entry.steps),
        ...savedCapture.practices.flatMap(entry => entry.examples || [entry]),
        ...(savedCapture.quizzes || []).flatMap(entry => entry.steps || [entry])];
      for (const part of parts) if (!part.positionRef) part.positionRef = `p-${randomUUID()}`;
      return { ok: true, json: async () => ({ ok: true, bank: savedCapture }) };
    }
    return { ok: true, json: async () => ({ ok: true, bank: structuredClone(captureBank) }) };
  }
  if (bankType === 'board' && online) {
    if (options.method === 'PUT') {
      savedBoard = JSON.parse(options.body);
      savedBoard.revision += 1;
      return { ok: true, json: async () => ({ ok: true, bank: savedBoard }) };
    }
    return { ok: true, json: async () => ({ ok: true, bank: structuredClone(boardBank) }) };
  }
  if (bankType !== 'liberties' || !online) throw new TypeError('service unavailable');
  if (failLoad) return { ok: false, status: 500, json: async () => ({ ok: false, error: '读取失败' }) };
  if (options.method === 'PUT') {
    if (failSave) return { ok: false, status: 409, json: async () => ({ ok: false, error: '题库版本冲突' }) };
    try {
      saved = await service.save(JSON.parse(options.body));
    } catch (error) {
      return { ok: false, status: error.status || 500, json: async () => ({ ok: false, error: error.message }) };
    }
    return { ok: true, json: async () => ({ ok: true, bank: saved }) };
  }
  return { ok: true, json: async () => ({ ok: true, bank: await service.load() }) };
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
assert.equal(frameMessages.at(-1).type, 'go-play-position');
assert.equal(element('playMode').attributes['aria-pressed'], 'true');
element('editMode').dispatch('click');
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
assert.match(element('status').textContent, /棋局已保存/);
element('label').value = '尚未保存的题目名称';
element('label').dispatch('input');
element('playMode').dispatch('click');
assert.equal(element('clearBoard').disabled, true);
assert.equal(element('moveNumbersButton').disabled, false);
const initial = frameMessages.at(-1).game;
element('captureRecord').dispatch('click');
assert.equal(frameMessages.at(-1).type, 'go-editor-request-record');
const statusBeforeRecord = element('status').textContent;
listeners.message({ origin: window.location.origin, source: frameWindow, data: {
  type: 'go-editor-record', initial, recordSize: 9, komi: 3.5, moves: []
} });
assert.match(element('recordStatus').textContent, /尚无落子记录/);
assert.equal(element('status').textContent, statusBeforeRecord);
listeners.message({ origin: window.location.origin, source: frameWindow, data: {
  type: 'go-editor-moves', size: 9, showMoveNumbers: false,
  moves: [{ color: 'B', row: 0, col: 1, pass: false }, { color: 'W', pass: true }]
} });
assert.equal(element('moveCount').textContent, '2 手');
assert.equal(element('moveList').children[0].children[2].textContent, 'B 9');
assert.match(element('recordStatus').textContent, /当前对弈已有 2 手/);
element('captureRecord').dispatch('click');
assert.equal(frameMessages.at(-1).type, 'go-editor-request-record');
listeners.message({ origin: window.location.origin, source: frameWindow, data: {
  type: 'go-editor-record', initial, recordSize: 9, komi: 3.5, moves: []
} });
assert.match(element('recordStatus').textContent, /棋谱已记录/);
assert.equal(element('moveList').children.length, 2);
assert.equal(element('saveRecord').disabled, false);
assert.equal(frameMessages.at(-1).type, 'go-editor-set-record');
element('explanation').value = '这是九路棋局的整体解说。';
element('explanation').dispatch('input');
assert.equal(element('saveExplanation').disabled, false);
await element('save').dispatch('click');
assert.equal(saved.demos[0].label, '尚未保存的题目名称');
assert.equal(saved.demos[0].steps[0].records?.[9], undefined);
assert.equal(saved.demos[0].steps[0].explanations?.[9], undefined);
assert.equal(element('saveRecord').disabled, false);
assert.equal(element('saveExplanation').disabled, false);
element('editMode').dispatch('click');
element('label').value = '另一处未保存的题目名称';
element('label').dispatch('input');
element('playMode').dispatch('click');
failSave = true;
await element('saveRecord').dispatch('click');
assert.match(element('recordStatus').textContent, /版本冲突/);
assert.equal(element('explanation').value, '这是九路棋局的整体解说。');
assert.equal(element('saveRecord').disabled, false);
failSave = false;
await element('saveRecord').dispatch('click');
assert.equal(saved.demos[0].label, '尚未保存的题目名称');
assert.equal(saved.demos[0].steps[0].records[9].explanation, '');
assert.equal(saved.demos[0].steps[0].explanations?.[9], undefined);
assert.equal(saved.demos[0].steps[0].records[9].moves.length, 2);
assert.equal(element('saveExplanation').disabled, false);
assert.equal(element('save').disabled, false);
await element('saveExplanation').dispatch('click');
assert.equal(saved.demos[0].label, '尚未保存的题目名称');
assert.equal(saved.demos[0].steps[0].explanations[9], '这是九路棋局的整体解说。');
await element('save').dispatch('click');
assert.equal(saved.demos[0].label, '另一处未保存的题目名称');
assert.deepEqual(await service.load(), saved);
assert.equal(element('save').disabled, true);
assert.equal(element('saveRecord').disabled, true);
assert.equal(element('saveExplanation').disabled, true);
let prevented = false;
listeners.beforeunload({ preventDefault() { prevented = true; }, returnValue: undefined });
assert.equal(prevented, false);
assert.equal(element('playMode').attributes['aria-pressed'], 'true');
element('editMode').dispatch('click');
assert.equal(element('clearBoard').disabled, false);
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-size', size: 13 } });
assert.equal(element('explanation').value, '');
assert.equal(element('saveExplanation').disabled, true);
element('explanation').value = '十三路的解说。';
element('explanation').dispatch('input');
await element('saveExplanation').dispatch('click');
assert.equal(saved.demos[0].steps[0].explanations[9], '这是九路棋局的整体解说。');
assert.equal(saved.demos[0].steps[0].explanations[13], '十三路的解说。');
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-size', size: 9 } });
assert.equal(element('explanation').value, '这是九路棋局的整体解说。');
assert.equal(element('saveExplanation').disabled, true);
element('playMode').dispatch('click');
assert.deepEqual(frameMessages.at(-1).record, saved.demos[0].steps[0].records[9]);
listeners.message({ origin: window.location.origin, source: frameWindow, data: {
  type: 'go-editor-moves', size: 9, showMoveNumbers: false, moves: [], recordMoves: saved.demos[0].steps[0].records[9].moves
} });
assert.equal(element('moveCount').textContent, '2 手（棋谱）');
element('captureRecord').dispatch('click');
listeners.message({ origin: window.location.origin, source: frameWindow, data: {
  type: 'go-editor-record', initial: frameMessages.at(-2).game, recordSize: 9, komi: 3.5, moves: []
} });
assert.match(element('recordStatus').textContent, /尚无落子记录/);
element('editMode').dispatch('click');
confirmResult = false;
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-point', row: 1, col: 1 } });
element('clearBoard').dispatch('click');
assert.ok(frameMessages.at(-1).game.board.flat().some(Boolean));
confirmResult = true;
element('clearBoard').dispatch('click');
assert.equal(frameMessages.at(-1).game.board.flat().some(Boolean), false);
assert.match(element('recordStatus').textContent, /尚无棋谱/);
element('explanation').value = '修改局面后的解说。';
element('explanation').dispatch('input');
await element('saveExplanation').dispatch('click');
assert.match(element('explanationStatus').textContent, /请先点击“保存到题库”/);
black.dispatch('click');
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-point', row: 4, col: 4 } });
await element('save').dispatch('click');
assert.match(element('status').textContent, /棋局已保存/);
assert.deepEqual(saved.demos[0].steps[0].positions[9], [[0, 0, 'B']]);
assert.equal(saved.demos[0].steps[0].records, undefined);
assert.equal(saved.demos[0].steps[0].explanations[9], '这是九路棋局的整体解说。');
assert.equal(element('explanation').value, '修改局面后的解说。');
await element('saveExplanation').dispatch('click');
assert.equal((await service.load()).demos[0].steps[0].explanations[9], '修改局面后的解说。');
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
element('explanation').value = '新棋局解说。';
element('explanation').dispatch('input');
await element('saveExplanation').dispatch('click');
assert.match(element('explanationStatus').textContent, /请先点击“保存到题库”/);
element('clearBoard').dispatch('click');
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-point', row: 8, col: 0 } });
await element('save').dispatch('click');
assert.equal(saved.practices[2].examples.at(-1).anchor, 'top');
assert.deepEqual(saved.practices[2].examples.at(-1).positions[9], [[8, -4, 'B']]);
assert.deepEqual(saved.practices[2].examples.at(-1).pendingTargets, [9, 13, 19]);
assert.match(element('status').textContent, /棋局已保存/);
assert.equal(saved.practices[2].examples.at(-1).number, 6);
assert.equal(saved.practices[2].examples.at(-1).explanations, undefined);
await element('saveExplanation').dispatch('click');
assert.equal((await service.load()).practices[2].examples.at(-1).explanations[9], '新棋局解说。');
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
element('explanation').value = '棋盘课程解说。';
element('explanation').dispatch('input');
await element('saveExplanation').dispatch('click');
assert.equal(savedBoard.practices[0].explanations[9], '棋盘课程解说。');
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
assert.equal(frameMessages.at(-1).type, 'go-play-position');
element('editMode').dispatch('click');
assert.equal(element('label').value, '最后一口气');
assert.equal(frameMessages.at(-1).game.board[4][4], 'W');
assert.equal(element('save').disabled, false);
await element('save').dispatch('click');
assert.equal(savedCapture.demos[0].steps[0].records[9].explanation, '旧棋谱解说。');
element('explanation').value = '提子课程解说。';
element('explanation').dispatch('input');
await element('saveExplanation').dispatch('click');
assert.match(element('explanationStatus').textContent, /解说已保存/);
assert.equal(savedCapture.demos[0].steps[0].explanations[9], '提子课程解说。');
element('kind').value = 'practices';
element('kind').dispatch('change');
assert.equal(element('part').options[0].textContent, '中央提一子-01-L2');
element('addPart').dispatch('click');
assert.equal(element('part').options[1].textContent, '中央提一子-02-L2');
element('clearBoard').dispatch('click');
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-point', row: 0, col: 0 } });
await element('save').dispatch('click');
assert.deepEqual(savedCapture.practices[0].examples[1].pendingTargets, [9, 13, 19]);
assert.equal(savedCapture.practices[0].examples[1].positions[9][0][2], 'B');
let captureDemos;
for (let i = 0; i < 50 && !captureDemos?.children.length; i += 1) {
  captureDemos = element('bankTree').children[0]?.children[2]?.children[1]?.children[1];
  if (!captureDemos?.children.length) await new Promise(resolve => setTimeout(resolve, 10));
}
assert.equal(captureDemos.children.length, savedCapture.demos.length);
await captureDemos.children[1].dispatch('click');
assert.equal(frameMessages.at(-1).game.board[0][4], 'W');
assert.equal(element('deletePart').hidden, true);
outdatedCapture = true;
await element('reload').dispatch('click');
assert.match(element('status').textContent, /统一围棋题库接口.*重启/);
assert.equal(element('courseLesson').value, 'capture');
element('editMode').dispatch('click');
element('courseGroup').value = 'shape-basics.html';
await element('courseGroup').dispatch('change');
assert.equal(element('courseGroup').value, 'shape-basics.html');
assert.equal(element('courseLesson').value, 'life');
assert.equal(element('entry').options.length, 9);
assert.match(element('status').textContent, /从网页载入双眼与经典眼形题库/);
assert.equal(frameMessages.at(-1).game.board[0][1], 'B');
element('editMode').dispatch('click');
assert.match(element('boardStatus').textContent, /不会改变教学内容/);
element('courseGroup').value = 'basic-rules.html';
await element('courseGroup').dispatch('change');
assert.equal(element('courseLesson').value, 'liberties');
for (const name of await readdir(directory)) await unlink(path.join(directory, name));
await rmdir(directory);
console.log('Go editor offline passed: static loading, editable draft, failed save and reconnect.');
