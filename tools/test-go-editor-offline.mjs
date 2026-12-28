import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import metadata from '../go/academy/liberties-bank.mjs';
import boardMetadata from '../go/academy/board-bank.mjs';
import captureMetadata from './fixtures/go-capture-bank.mjs';
import suicideMetadata from '../go/academy/suicide-bank.mjs';
import scoreMetadata from '../go/academy/score-bank.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';
import { validateBoardBank } from '../go/academy/board-schema.mjs';
import { validateCaptureBank } from '../go/academy/capture-schema.mjs';
import { libertyPosition } from '../go/academy/liberties-schema.mjs';
import { passTurn, playStone } from '../go/core.mjs';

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
const service = createService(bankFile, 'liberties', true);
const suicideFile = path.join(directory, 'suicide.mjs');
await writeFile(suicideFile, `export default ${JSON.stringify(suicideMetadata)};\n`);
const suicideService = createService(suicideFile, 'suicide', true);
const scoreFile = path.join(directory, 'score.mjs');
await writeFile(scoreFile, `export default ${JSON.stringify(scoreMetadata)};\n`);
const scoreService = createService(scoreFile, 'score', true);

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
  dispatch(type) { return this.listeners[type]?.({ target: this, preventDefault() {} }); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  showModal() { this.open = true; }
  close() { this.open = false; }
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
let frameGame;
let frameKomi;
const frameWindow = { postMessage: message => {
  frameMessages.push(message);
  if (message.type === 'go-play-position') {
    frameGame = structuredClone(message.game);
    frameKomi = message.komi;
  } else if (message.type === 'go-editor-request-snapshot') {
    listeners.message({ origin: window.location.origin, source: frameWindow,
      data: { type: 'go-editor-snapshot', game: structuredClone(frameGame), komi: frameKomi } });
  }
} };
element('playFrame').contentWindow = frameWindow;
const ids = ['kind', 'entry', 'addEntry', 'deleteEntry', 'label', 'part', 'addPart', 'deletePart',
  'hint', 'exampleLabel', 'narration', 'highlight', 'diagonals', 'editMode', 'playMode', 'clearBoard', 'save', 'saveCurrentPosition', 'reload',
  'captureRecord', 'deleteRecord', 'saveRecord', 'recordStatus', 'explanation', 'saveExplanation', 'explanationStatus',
  'moveCount', 'moveList', 'moveNumbersButton', 'moveNumbersIndicator'];
globalThis.document = {
  getElementById: element,
  createElement: () => new Element(),
  querySelectorAll: selector => selector === '[data-color]' ? [black, white] : [...ids.map(element), black, white]
};
const listeners = {};
let confirmResult = true;
let confirmMessage = '';
globalThis.DOMParser = class {
  parseFromString(content) {
    const titles = content === 'shape' ? ['棋串结构', '双眼与经典眼形'] : ['棋盘与落子', '打吃与提子', '禁入点', '数子与胜负'];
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
  confirm: message => { confirmMessage = message; return confirmResult; }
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
  const endpoint = new URL(String(url));
  if (/\/academy\/editor-.*-bank\.mjs$/.test(endpoint.pathname)) return { status: 404, ok: false };
  assert.equal(endpoint.pathname, '/api/v1/go/bank/workspace');
  const bankType = endpoint.searchParams.get('course');
  if ((bankType === 'suicide' || bankType === 'score') && online) {
    try {
      if (options.method === 'PUT' && failSave) throw Object.assign(new Error('题库版本冲突'), { status: 409 });
      const currentService = bankType === 'score' ? scoreService : suicideService;
      const bank = options.method === 'PUT' ? await currentService.save(JSON.parse(options.body)) : await currentService.load();
      return { ok: true, json: async () => ({ ok: true, workspace: true, bank }) };
    } catch (error) {
      return { ok: false, status: error.status || 500, json: async () => ({ ok: false, error: error.message }) };
    }
  }
  if (bankType === 'capture' && online) {
    if (outdatedCapture) return { ok: false, status: 404 };
    if (options.method === 'PUT') {
      savedCapture = JSON.parse(options.body);
      savedCapture.revision += 1;
      const parts = [...savedCapture.demos.flatMap(entry => entry.steps),
        ...savedCapture.practices.flatMap(entry => entry.examples || [entry]),
        ...(savedCapture.quizzes || []).flatMap(entry => entry.steps || [entry])];
      for (const part of parts) if (!part.positionRef) part.positionRef = `p-${randomUUID()}`;
      return { ok: true, json: async () => ({ ok: true, workspace: true, bank: savedCapture }) };
    }
    return { ok: true, json: async () => ({ ok: true, workspace: true, bank: structuredClone(captureBank) }) };
  }
  if (bankType === 'board' && online) {
    if (options.method === 'PUT') {
      savedBoard = JSON.parse(options.body);
      savedBoard.revision += 1;
      return { ok: true, json: async () => ({ ok: true, workspace: true, bank: savedBoard }) };
    }
    return { ok: true, json: async () => ({ ok: true, workspace: true, bank: structuredClone(boardBank) }) };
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
    return { ok: true, json: async () => ({ ok: true, workspace: true, bank: saved }) };
  }
  return { ok: true, json: async () => ({ ok: true, workspace: true, bank: await service.load() }) };
};
globalThis.localStorage = { getItem: () => null, setItem() {} };

await import('../go/editor/editor.mjs');
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-moves', size: 9, moves: [], showMoveNumbers: false } });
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
assert.equal(saved.practices[2].examples.at(-1).pendingTargets, undefined);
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
element('explanation').value = '棋盘课程解说。';
element('explanation').dispatch('input');
await element('saveExplanation').dispatch('click');
assert.equal(savedBoard.practices[0].explanations[9], '棋盘课程解说。');
assert.deepEqual(savedBoard.practices[0].moves, boardBank.practices[0].moves);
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
assert.equal(savedCapture.practices[0].examples[1].pendingTargets, undefined);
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
assert.equal(element('entry').options.length, 10);
assert.match(element('entry').options[9].textContent, /板六：边与角/);
assert.match(element('status').textContent, /从网页载入双眼与经典眼形题库/);
assert.equal(frameMessages.at(-1).game.board[0][1], 'B');
element('editMode').dispatch('click');
assert.match(element('boardStatus').textContent, /教学内容需另行同步/);
element('courseGroup').value = 'basic-rules.html';
await element('courseGroup').dispatch('change');
assert.equal(element('courseLesson').value, 'liberties');
element('courseLesson').value = 'suicide';
await element('courseLesson').dispatch('change');
element('editMode').dispatch('click');
element('entry').value = '1';
element('entry').dispatch('change');
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-point', row: 1, col: 1 } });
element('addEntry').dispatch('click');
element('copyNumber').value = '2';
await element('copyForm').dispatch('submit');
assert.equal(element('label').value, '禁入点-02');
assert.match(element('status').textContent, /棋局已保存/);
let savedDemo = await suicideService.load();
assert.equal(savedDemo.demos[4].editorGroup, 'demos:1');
assert.equal(savedDemo.demos[4].editorNumber, 2);
assert.equal(libertyPosition(savedDemo.demos[4].steps[0], 9).board[1][1], 'B');
await element('reload').dispatch('click');
element('editMode').dispatch('click');
element('entry').value = '4';
element('entry').dispatch('change');
assert.equal(element('label').value, '禁入点-02');
element('deleteEntry').dispatch('click');
await element('save').dispatch('click');
assert.equal((await suicideService.load()).demos.length, 4);
element('kind').value = 'practices';
element('kind').dispatch('change');
element('entry').value = '7';
element('entry').dispatch('change');
const originalTiger = structuredClone(suicideMetadata.practices[7]);
assert.equal(element('deleteEntry').hidden, true);
element('clearBoard').dispatch('click');
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-point', row: 0, col: 0 } });
element('addEntry').dispatch('click');
assert.equal(element('copyDialog').open, true);
for (const input of ['3', '4', '0', '-1', '1.5', 'abc']) {
  element('copyNumber').value = input;
  element('copyForm').dispatch('submit');
  assert.match(element('copyError').textContent, /未使用的正整数/);
  assert.equal(element('entry').options.length, 9);
}
element('cancelCopy').dispatch('click');
assert.equal(element('copyDialog').open, false);
assert.equal(element('entry').options.length, 9);
element('addEntry').dispatch('click');
element('copyNumber').value = '5';
await element('copyForm').dispatch('submit');
assert.equal(element('label').value, '虎口-05');
assert.equal(element('deleteEntry').hidden, false);
assert.equal(frameMessages.at(-1).game.board[0][0], 'B');
assert.match(element('status').textContent, /棋局已保存/);
let savedSuicide = await suicideService.load();
for (const boardSize of [9, 13, 19]) {
  assert.deepEqual(libertyPosition(savedSuicide.practices[7].steps[0], boardSize).board, libertyPosition(originalTiger.steps[0], boardSize).board);
}
assert.equal(savedSuicide.practices[9].editorGroup, 'practices:0');
assert.equal(savedSuicide.practices[9].editorNumber, 5);
assert.equal(savedSuicide.practices[9].steps[0].records, undefined);
assert.equal(savedSuicide.practices[9].steps[0].explanations, undefined);
assert.equal(frameMessages.at(-1).game.board[0][0], 'B');
for (const boardSize of [13, 19]) {
  listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-size', size: boardSize } });
  assert.deepEqual(libertyPosition(savedSuicide.practices[9].steps[0], boardSize).board, libertyPosition(originalTiger.steps[0], boardSize).board);
}
await element('reload').dispatch('click');
element('editMode').dispatch('click');
element('kind').value = 'practices';
element('kind').dispatch('change');
element('entry').value = '9';
element('entry').dispatch('change');
assert.equal(element('label').value, '虎口-05');
element('clearBoard').dispatch('click');
await element('save').dispatch('click');
savedSuicide = await suicideService.load();
assert.deepEqual(savedSuicide.practices[9].steps[0].positions[19], []);
for (const boardSize of [9, 13, 19]) {
  assert.deepEqual(libertyPosition(savedSuicide.practices[7].steps[0], boardSize).board, libertyPosition(originalTiger.steps[0], boardSize).board);
}
element('deleteEntry').dispatch('click');
await element('save').dispatch('click');
assert.equal((await suicideService.load()).practices.length, 9);
assert.equal(await readFile(suicideFile, 'utf8'), `export default ${JSON.stringify(suicideMetadata)};\n`);

element('courseLesson').value = 'liberties';
await element('courseLesson').dispatch('change');
element('editMode').dispatch('click');
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-size', size: 9 } });
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-start-play', mode: 'manual' } });
assert.equal(element('playMode').attributes['aria-pressed'], 'true');
const originalBoard = structuredClone(frameGame.board);
assert.equal(playStone(frameGame, 0, 0), true);
assert.equal(playStone(frameGame, 0, 1), true);
element('editMode').dispatch('click');
assert.equal(frameMessages.at(-1).type, 'go-editor-position');
assert.equal(frameMessages.at(-1).game.board[0][0], 'B');
assert.equal(frameMessages.at(-1).game.board[0][1], 'W');
assert.match(element('boardStatus').textContent, /另存为新棋局/);
assert.equal(element('captureRecord').disabled, false);
element('captureRecord').dispatch('click');
assert.match(element('recordStatus').textContent, /棋谱已记录/);
await element('saveRecord').dispatch('click');
let savedOriginal = (await service.load()).demos[0].steps[0];
assert.deepEqual(savedOriginal.records[9].moves, [
  { color: 'B', row: 0, col: 0, pass: false }, { color: 'W', row: 0, col: 1, pass: false }
]);
assert.deepEqual(libertyPosition(savedOriginal, 9).board, originalBoard);
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-start-play', mode: 'manual' } });
assert.equal(frameMessages.at(-1).game.moves.length, 2);
assert.equal(passTurn(frameGame), true);
assert.equal(passTurn(frameGame), true);
element('editMode').dispatch('click');
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-start-play', mode: 'manual' } });
assert.match(element('status').textContent, /请先记录原对局棋谱/);
element('captureRecord').dispatch('click');
await element('saveRecord').dispatch('click');
savedOriginal = (await service.load()).demos[0].steps[0];
assert.equal(savedOriginal.records[9].moves.length, 4);
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-start-play', mode: 'manual' } });
assert.equal(frameMessages.at(-1).game.moves.length, 0);
assert.equal(frameMessages.at(-1).game.board[0][0], 'B');
element('editMode').dispatch('click');
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-remove', row: 0, col: 1 } });
assert.equal(frameMessages.at(-1).game.board[0][0], 'B');
assert.equal(frameMessages.at(-1).game.board[0][1], null);
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-start-play', mode: 'human-ai' } });
assert.equal(frameMessages.at(-1).mode, 'human-ai');
assert.equal(frameMessages.at(-1).game.board[0][1], null);
assert.equal(frameMessages.at(-1).game.moves.length, 0);
element('editMode').dispatch('click');
element('addEntry').dispatch('click');
element('copyNumber').value = '2';
await element('copyForm').dispatch('submit');
assert.equal(frameMessages.at(-1).game.board[0][0], 'B');
assert.equal(frameMessages.at(-1).game.board[0][1], null);
const copiedBank = await service.load();
assert.deepEqual(copiedBank.demos[0].steps[0].records[9], savedOriginal.records[9]);
assert.deepEqual(libertyPosition(copiedBank.demos[0].steps[0], 9).board, originalBoard);
assert.equal(libertyPosition(copiedBank.demos.at(-1).steps[0], 9).board[0][0], 'B');
assert.equal(libertyPosition(copiedBank.demos.at(-1).steps[0], 9).board[0][1], null);
prevented = false;
listeners.beforeunload({ preventDefault() { prevented = true; }, returnValue: undefined });
assert.equal(prevented, false);

element('courseLesson').value = 'score';
await element('courseLesson').dispatch('change');
assert.equal(element('playMode').attributes['aria-pressed'], 'true');
assert.equal(playStone(frameGame, 0, 0), true);
assert.equal(playStone(frameGame, 0, 1), true);
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-moves', size: 9, moves: structuredClone(frameGame.moves) } });
prevented = false;
listeners.beforeunload({ preventDefault() { prevented = true; }, returnValue: undefined });
assert.equal(prevented, true);
assert.equal(element('addEntry').disabled, false);
element('addEntry').dispatch('click');
assert.equal(element('copyDialog').open, true);
failSave = true;
element('copyNumber').value = '2';
await element('copyForm').dispatch('submit');
assert.match(element('status').textContent, /版本冲突/);
assert.equal(element('save').disabled, false);
assert.equal((await scoreService.load()).demos.length, 1);
failSave = false;
await element('save').dispatch('click');
assert.match(element('status').textContent, /棋局已保存/);
let savedScore = await scoreService.load();
assert.equal(savedScore.demos.length, 2);
assert.equal(libertyPosition(savedScore.demos[1].steps[0], 9).board[0][0], 'B');
assert.equal(libertyPosition(savedScore.demos[1].steps[0], 9).board[0][1], 'W');
assert.deepEqual(libertyPosition(savedScore.demos[0].steps[0], 9).board,
  libertyPosition(scoreMetadata.demos[0].steps[0], 9).board);
assert.equal(savedScore.demos[0].steps[0].positionRef, scoreMetadata.demos[0].steps[0].positionRef);
element('courseLesson').value = 'liberties';
await element('courseLesson').dispatch('change');
element('courseLesson').value = 'score';
await element('courseLesson').dispatch('change');
assert.equal(element('entry').options.length, 2);
element('editMode').dispatch('click');
element('entry').value = '1';
element('entry').dispatch('change');
assert.equal(frameMessages.at(-1).game.board[0][0], 'B');
assert.equal(frameMessages.at(-1).game.board[0][1], 'W');

element('entry').value = '0';
element('entry').dispatch('change');
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-point', row: 1, col: 1 } });
element('playMode').dispatch('click');
assert.equal(playStone(frameGame, 0, 0), true);
element('editMode').dispatch('click');
element('addEntry').dispatch('click');
element('copyNumber').value = '3';
await element('copyForm').dispatch('submit');
assert.match(element('status').textContent, /棋局已保存/);
savedScore = await scoreService.load();
assert.equal(savedScore.demos.length, 3);
assert.equal(libertyPosition(savedScore.demos[2].steps[0], 9).board[1][1], 'B');
assert.equal(libertyPosition(savedScore.demos[2].steps[0], 9).board[0][0], 'B');
assert.deepEqual(libertyPosition(savedScore.demos[0].steps[0], 9).board,
  libertyPosition(scoreMetadata.demos[0].steps[0], 9).board);
assert.equal(savedScore.demos[0].steps[0].positionRef, scoreMetadata.demos[0].steps[0].positionRef);
await element('reload').dispatch('click');
assert.equal(element('entry').options.length, 3);
element('editMode').dispatch('click');
element('entry').value = '2';
element('entry').dispatch('change');
assert.equal(frameMessages.at(-1).game.board[1][1], 'B');
assert.equal(frameMessages.at(-1).game.board[0][0], 'B');

element('entry').value = '0';
element('entry').dispatch('change');
element('playMode').dispatch('click');
assert.equal(playStone(frameGame, 3, 3), true);
assert.equal(playStone(frameGame, 3, 4), true);
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-moves', size: 9, moves: structuredClone(frameGame.moves) } });
assert.equal(element('saveCurrentPosition').disabled, false);
confirmResult = false;
element('saveCurrentPosition').dispatch('click');
assert.match(confirmMessage, /保存到“人工手动数子”/);
assert.equal((await scoreService.load()).demos[0].steps[0].positions[9].length, 0);
assert.equal(frameMessages.at(-1).game.board[3][3], 'B');
confirmResult = true;
failSave = true;
element('saveCurrentPosition').dispatch('click');
for (let i = 0; i < 50 && !element('status').textContent.includes('版本冲突'); i += 1) {
  await new Promise(resolve => setTimeout(resolve, 10));
}
assert.match(element('status').textContent, /版本冲突/);
assert.equal((await scoreService.load()).demos[0].steps[0].positions[9].length, 0);
assert.equal(frameMessages.at(-1).game.board[3][3], 'B');
failSave = false;
element('saveCurrentPosition').dispatch('click');
for (let i = 0; i < 50 && !element('status').textContent.includes('棋局已保存'); i += 1) {
  await new Promise(resolve => setTimeout(resolve, 10));
}
savedScore = await scoreService.load();
assert.equal(savedScore.demos.length, 3);
assert.equal(savedScore.demos[0].label, '人工手动数子');
assert.equal(savedScore.demos[0].steps[0].positionRef, scoreMetadata.demos[0].steps[0].positionRef);
assert.equal(libertyPosition(savedScore.demos[0].steps[0], 9).board[3][3], 'B');
assert.equal(libertyPosition(savedScore.demos[0].steps[0], 9).board[3][4], 'W');
assert.equal(libertyPosition(savedScore.demos[1].steps[0], 9).board[0][0], 'B');
prevented = false;
listeners.beforeunload({ preventDefault() { prevented = true; }, returnValue: undefined });
assert.equal(prevented, false);
await element('reload').dispatch('click');
assert.equal(element('entry').options[0].textContent, '人工手动数子');
assert.equal(frameMessages.at(-1).game.board[3][3], 'B');

savedScore.demos[0].steps[0].records = { 9: { turn: 'B', komi: 3.5, explanation: '',
  moves: [{ color: 'B', row: 0, col: 2, pass: false }] } };
await scoreService.save(savedScore);
await element('reload').dispatch('click');
assert.equal(playStone(frameGame, 0, 0), true);
assert.equal(playStone(frameGame, 0, 1), true);
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-moves', size: 9, moves: structuredClone(frameGame.moves) } });
confirmResult = false;
element('saveCurrentPosition').dispatch('click');
assert.match(confirmMessage, /棋谱.*移除/);
assert.equal((await scoreService.load()).demos[0].steps[0].records[9].moves.length, 1);
confirmResult = true;
failSave = true;
element('saveCurrentPosition').dispatch('click');
for (let i = 0; i < 50 && !element('status').textContent.includes('版本冲突'); i += 1) {
  await new Promise(resolve => setTimeout(resolve, 10));
}
assert.match(element('status').textContent, /版本冲突/);
assert.match(element('recordStatus').textContent, /1 手/);
assert.equal(element('deleteRecord').disabled, false);
assert.equal((await scoreService.load()).demos[0].steps[0].records[9].moves.length, 1);
failSave = false;
element('saveCurrentPosition').dispatch('click');
for (let i = 0; i < 50 && !element('status').textContent.includes('棋局已保存'); i += 1) {
  await new Promise(resolve => setTimeout(resolve, 10));
}
assert.equal((await scoreService.load()).demos[0].steps[0].records, undefined);
savedScore = await scoreService.load();
savedScore.demos[0].steps[0].positions[13] = [[0, 0, 'B']];
await scoreService.save(savedScore);
await element('reload').dispatch('click');
assert.equal(playStone(frameGame, 1, 0), true);
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-moves', size: 9, moves: structuredClone(frameGame.moves) } });
element('saveCurrentPosition').dispatch('click');
assert.match(element('status').textContent, /其他棋盘尺寸已有棋局/);
assert.equal(libertyPosition((await scoreService.load()).demos[0].steps[0], 9).board[1][0], null);
await element('reload').dispatch('click');
element('editMode').dispatch('click');
element('kind').value = 'practices';
element('kind').dispatch('change');
assert.match(element('entry').options[0].textContent, /人工手动数子/);
assert.equal(frameMessages.at(-1).game.board[0][1], 'B');
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-point', row: 0, col: 0 } });
await element('save').dispatch('click');
savedScore = await scoreService.load();
assert.equal(libertyPosition(savedScore.practices[0].steps[0], 9).board[0][0], 'B');
assert.equal(libertyPosition(savedScore.demos[0].steps[0], 9).board[0][0], 'B');
await element('reload').dispatch('click');
assert.equal(frameMessages.at(-1).game.board[0][0], 'B');
for (const name of await readdir(directory)) await unlink(path.join(directory, name));
await rmdir(directory);
console.log('Go editor offline passed: static loading, editable draft, failed save and reconnect.');
