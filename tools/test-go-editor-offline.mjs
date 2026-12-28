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
import { editorDirectoryEntries } from '../go/academy/editor-bank.mjs';
import { createGame, passTurn, playStone } from '../go/core.mjs';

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
let holdRecordReply = false;
const frameWindow = { postMessage: message => {
  frameMessages.push(message);
  if (message.type === 'go-play-position') {
    frameGame = structuredClone(message.game);
    frameKomi = message.komi;
  } else if (message.type === 'go-editor-request-snapshot') {
    listeners.message({ origin: window.location.origin, source: frameWindow,
      data: { type: 'go-editor-snapshot', game: structuredClone(frameGame), komi: frameKomi } });
  } else if (message.type === 'go-editor-request-record' && !holdRecordReply) {
    queueMicrotask(() => listeners.message({ origin: window.location.origin, source: frameWindow,
      data: { type: 'go-editor-record', requestId: message.requestId, initial: structuredClone(frameGame.history[0] || frameGame),
        moves: structuredClone(frameGame.moves), komi: frameKomi, recordSize: frameGame.size } }));
  }
} };
element('playFrame').contentWindow = frameWindow;
let management = null;
element('playFrame').contentDocument = { querySelector: selector => selector === '.game-management' ? management : null };
const ids = ['kind', 'entry', 'addEntry', 'deleteEntry', 'label', 'part', 'addPart',
  'hint', 'exampleLabel', 'narration', 'highlight', 'diagonals', 'editMode', 'clearBoard', 'save',
  'saveRecord', 'recordStatus', 'explanation', 'saveExplanation', 'explanationStatus',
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
let deletionSupported = true;
let putCount = 0;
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
  if (options.method === 'PUT') putCount += 1;
  if (failLoad) return { ok: false, status: 500, json: async () => ({ ok: false, error: '读取失败' }) };
  if ((bankType === 'suicide' || bankType === 'score') && online) {
    try {
      if (options.method === 'PUT' && failSave) throw Object.assign(new Error('题库版本冲突'), { status: 409 });
      const currentService = bankType === 'score' ? scoreService : suicideService;
      const bank = options.method === 'PUT' ? await currentService.save(JSON.parse(options.body)) : await currentService.load();
      return { ok: true, json: async () => ({ ok: true, workspace: true, capabilities: { deletedGames: deletionSupported }, bank }) };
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
      return { ok: true, json: async () => ({ ok: true, workspace: true, capabilities: { deletedGames: deletionSupported }, bank: savedCapture }) };
    }
    return { ok: true, json: async () => ({ ok: true, workspace: true, capabilities: { deletedGames: deletionSupported }, bank: structuredClone(captureBank) }) };
  }
  if (bankType === 'board' && online) {
    if (options.method === 'PUT') {
      savedBoard = JSON.parse(options.body);
      savedBoard.revision += 1;
      const parts = [...savedBoard.demos.flatMap(entry => entry.steps),
        ...savedBoard.practices.flatMap(entry => entry.steps || entry.examples || [entry]),
        ...(savedBoard.quizzes || []).flatMap(entry => entry.steps || [entry])];
      for (const part of parts) if (!part.positionRef) part.positionRef = `p-${randomUUID()}`;
      return { ok: true, json: async () => ({ ok: true, workspace: true, capabilities: { deletedGames: deletionSupported }, bank: savedBoard }) };
    }
    return { ok: true, json: async () => ({ ok: true, workspace: true, capabilities: { deletedGames: deletionSupported }, bank: structuredClone(savedBoard || boardBank) }) };
  }
  if (bankType !== 'liberties' || !online) throw new TypeError('service unavailable');
  if (options.method === 'PUT') {
    if (failSave) return { ok: false, status: 409, json: async () => ({ ok: false, error: '题库版本冲突' }) };
    try {
      saved = await service.save(JSON.parse(options.body));
    } catch (error) {
      return { ok: false, status: error.status || 500, json: async () => ({ ok: false, error: error.message }) };
    }
    return { ok: true, json: async () => ({ ok: true, workspace: true, capabilities: { deletedGames: deletionSupported }, bank: saved }) };
  }
  return { ok: true, json: async () => ({ ok: true, workspace: true, capabilities: { deletedGames: deletionSupported }, bank: await service.load() }) };
};
globalThis.localStorage = { getItem: () => null, setItem() {} };

await import('../go/editor/editor.mjs');
async function switchCourse(course) {
  if (element('editMode').attributes['aria-pressed'] === 'false') element('editMode').dispatch('click');
  element('courseLesson').value = course;
  await element('courseLesson').dispatch('change');
}
async function reopenCourse(course) {
  await switchCourse(course === 'liberties' ? 'board' : 'liberties');
  await switchCourse(course);
}
function startManualPlay() {
  listeners.message({ origin: window.location.origin, source: frameWindow,
    data: { type: 'go-editor-start-play', mode: 'manual' } });
}
async function saveCurrentRecord() {
  element('saveRecord').dispatch('click');
  for (let i = 0; i < 100 && (element('recordStatus').textContent.startsWith('正在')); i += 1) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-moves', size: 9, moves: [], showMoveNumbers: false } });
element('showHelp').dispatch('click');
assert.equal(element('helpDialog').open, true);
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-play-ready' } });
assert.match(element('status').textContent, /棋局管理加载失败/);
management = new Element();
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-play-ready' } });
assert.deepEqual(element('editorManagement').children, [management]);
management = new Element();
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-play-ready' } });
assert.deepEqual(element('editorManagement').children, [management]);
for (let i = 0; i < 50 && !element('entry').options.length; i += 1) {
  await new Promise(resolve => setTimeout(resolve, 10));
}
assert.ok(element('entry').options.length > 0);
assert.equal(element('partField').hidden, true);
assert.equal(element('addPart').hidden, true);
assert.match(element('status').textContent, /尚未连接本地服务/);
assert.equal(element('entry').value, '');
assert.equal(element('label').value, '');
assert.equal(element('save').disabled, false);
assert.equal(element('entry').disabled, false);
assert.equal(frameMessages.at(-1).type, 'go-editor-position');
assert.equal(frameMessages.at(-1).locked, false);
assert.equal(frameMessages.at(-1).game.board.flat().some(Boolean), false);
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-point', row: 0, col: 0 } });
assert.equal(frameMessages.at(-1).game.board[0][0], 'B');
await switchCourse('board');
assert.equal(element('entry').value, '');
assert.equal(frameMessages.at(-1).game.board[0][0], 'B');
await switchCourse('liberties');
assert.equal(element('entry').value, '');
confirmResult = false;
element('entry').value = '0';
element('entry').dispatch('change');
assert.equal(element('entry').value, '');
assert.match(confirmMessage, /丢弃未保存的临时棋局/);
confirmResult = true;
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-size', size: 13 } });
assert.equal(frameMessages.at(-1).game.size, 13);
assert.equal(frameMessages.at(-1).game.board.flat().some(Boolean), false);
white.dispatch('click');
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-point', row: 0, col: 1 } });
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-size', size: 9 } });
assert.equal(frameMessages.at(-1).game.board[0][0], 'B');
element('explanation').value = '临时棋局解说';
element('explanation').dispatch('input');
await element('saveExplanation').dispatch('click');
assert.match(element('explanationStatus').textContent, /请先保存起始棋局/);
startManualPlay();
assert.equal(frameMessages.at(-1).type, 'go-play-position');
assert.equal(frameGame.board[0][0], 'B');
assert.equal(playStone(frameGame, 1, 1), true);
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-moves', size: 9, moves: structuredClone(frameGame.moves) } });
element('editMode').dispatch('click');
assert.equal(frameMessages.at(-1).game.board[1][1], 'B');
startManualPlay();
assert.equal(frameGame.moves.length, 1);
await saveCurrentRecord();
assert.match(element('recordStatus').textContent, /请先保存起始棋局/);
element('save').dispatch('click');
assert.equal(element('copyDialog').open, true);
element('draftCourse').value = 'board';
element('draftCourse').dispatch('change');
assert.ok(element('draftGroup').options.length);
const nextNumber = element('copyNumber').value;
await element('copyForm').dispatch('submit');
assert.match(element('copyError').textContent, /临时棋局仍保留/);
assert.equal(frameGame.moves.length, 1);
online = true;
element('copyNumber').value = '1';
await element('copyForm').dispatch('submit');
assert.match(element('copyError').textContent, /序号已存在/);
element('copyNumber').value = nextNumber;
await element('copyForm').dispatch('submit');
assert.equal(element('copyDialog').open, false);
assert.equal(element('editMode').attributes['aria-pressed'], 'false');
assert.equal(frameGame.moves.length, 1);
const draftSaved = savedBoard.demos.at(-1);
assert.equal(draftSaved.editorGroup, 'demos:0');
assert.equal(libertyPosition(draftSaved.steps[0], 9).board[0][0], 'B');
assert.equal(libertyPosition(draftSaved.steps[0], 13).board[0][1], 'W');
assert.equal(element('explanation').value, '临时棋局解说');
await saveCurrentRecord();
assert.equal(savedBoard.demos.at(-1).steps[0].records[9].moves.length, 1);
await element('saveExplanation').dispatch('click');
assert.equal(savedBoard.demos.at(-1).steps[0].explanations[9], '临时棋局解说');
online = false;
await switchCourse('liberties');
savedBoard = undefined;
assert.equal(element('editMode').attributes['aria-pressed'], 'false');
assert.equal(element('editorManagement').dataset.editing, 'false');
assert.equal(element('boardStatus').textContent, '');
element('editMode').dispatch('click');
assert.equal(element('editorManagement').dataset.editing, 'true');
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
startManualPlay();
assert.equal(element('clearBoard').disabled, true);
assert.equal(element('moveNumbersButton').disabled, false);
assert.equal(element('saveRecord').disabled, true);
assert.equal(playStone(frameGame, 0, 1), true);
assert.equal(passTurn(frameGame), true);
listeners.message({ origin: window.location.origin, source: frameWindow, data: {
  type: 'go-editor-moves', size: 9, showMoveNumbers: false,
  moves: structuredClone(frameGame.moves)
} });
assert.equal(element('moveCount').textContent, '2 手');
assert.equal(element('moveList').children[0].children[2].textContent, 'B 9');
assert.equal(element('recordStatus').textContent, '');
assert.equal(element('moveList').children.length, 2);
assert.equal(element('saveRecord').disabled, false);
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
startManualPlay();
holdRecordReply = true;
const realSetTimeout = window.setTimeout;
let recordTimeout;
window.setTimeout = (callback, delay) => {
  if (delay === 5000) { recordTimeout = callback; return 0; }
  return realSetTimeout(callback, delay);
};
element('saveRecord').dispatch('click');
const pendingRequest = frameMessages.at(-1);
assert.equal(pendingRequest.type, 'go-editor-request-record');
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-record', requestId: pendingRequest.requestId + 1 } });
assert.match(element('recordStatus').textContent, /正在读取/);
recordTimeout();
assert.match(element('recordStatus').textContent, /无法读取当前对弈/);
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-record', requestId: pendingRequest.requestId } });
assert.match(element('recordStatus').textContent, /无法读取当前对弈/);
element('saveRecord').dispatch('click');
const invalidRequest = frameMessages.at(-1);
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-record', requestId: invalidRequest.requestId, initial: createGame(9),
    moves: structuredClone(frameGame.moves), komi: frameKomi, recordSize: 9 } });
assert.match(element('recordStatus').textContent, /起始局面与题目不一致/);
assert.equal(saved.demos[0].steps[0].records?.[9], undefined);
window.setTimeout = realSetTimeout;
holdRecordReply = false;
failSave = true;
await saveCurrentRecord();
assert.match(element('recordStatus').textContent, /版本冲突/);
assert.match(element('recordStatus').textContent, /保留未保存的修改.*刷新网页/);
assert.equal(saved.demos[0].steps[0].records?.[9], undefined);
assert.equal(element('explanation').value, '这是九路棋局的整体解说。');
assert.equal(element('saveRecord').disabled, false);
failSave = false;
await saveCurrentRecord();
assert.match(element('recordStatus').textContent, /棋谱已保存/);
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
assert.equal(element('saveRecord').disabled, false);
assert.equal(element('saveExplanation').disabled, true);
let prevented = false;
listeners.beforeunload({ preventDefault() { prevented = true; }, returnValue: undefined });
assert.equal(prevented, true);
assert.equal(element('editMode').attributes['aria-pressed'], 'false');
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
await reopenCourse('liberties');
assert.deepEqual(frameMessages.at(-1).record, saved.demos[0].steps[0].records[9]);
listeners.message({ origin: window.location.origin, source: frameWindow, data: {
  type: 'go-editor-moves', size: 9, showMoveNumbers: false, moves: [], recordMoves: saved.demos[0].steps[0].records[9].moves
} });
assert.equal(element('moveCount').textContent, '2 手（棋谱）');
assert.equal(element('saveRecord').disabled, true);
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
await switchCourse('board');
assert.equal(element('label').value, '未保存的标题');
assert.match(element('status').textContent, /读取失败/);

failLoad = false;
confirmResult = false;
await switchCourse('board');
assert.match(confirmMessage, /切换课程.*丢弃未保存的修改/);
assert.equal(element('label').value, '未保存的标题');
confirmResult = true;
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
await element('deleteEntry').dispatch('click');
assert.equal(saved.practices[2].examples[0].editorDeleted, true);
assert.deepEqual(editorDirectoryEntries(saved, 'practices', 'liberties')
  .filter(item => item.group === 'practices:2').map(item => item.number), [2, 3, 4, 5, 6]);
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
outdatedCapture = true;
await reopenCourse('capture');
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
await reopenCourse('suicide');
element('editMode').dispatch('click');
element('entry').value = '4';
element('entry').dispatch('change');
assert.equal(element('label').value, '禁入点-02');
element('explanation').value = '新增棋局解说';
element('explanation').dispatch('input');
await element('saveExplanation').dispatch('click');
startManualPlay();
let placed = false;
for (let row = 0; row < frameGame.size && !placed; row += 1) {
  for (let col = 0; col < frameGame.size && !placed; col += 1) placed = playStone(frameGame, row, col);
}
assert.equal(placed, true);
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-moves', size: frameGame.size, moves: structuredClone(frameGame.moves) } });
await saveCurrentRecord();
const addedWithRecord = (await suicideService.load()).demos[4].steps[0];
assert.ok(addedWithRecord.records?.[9]?.moves.length);
assert.equal(addedWithRecord.explanations?.[9], '新增棋局解说');
element('editMode').dispatch('click');
await element('deleteEntry').dispatch('click');
const afterDelete = await suicideService.load();
assert.equal(editorDirectoryEntries(afterDelete, 'demos', 'suicide').length, 4);
assert.equal(afterDelete.demos.some(entry => entry.steps.some(step => step.positionRef === addedWithRecord.positionRef)), false);
element('kind').value = 'practices';
element('kind').dispatch('change');
element('entry').value = '7';
element('entry').dispatch('change');
const originalTiger = structuredClone(suicideMetadata.practices[7]);
assert.equal(element('deleteEntry').disabled, false);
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
await reopenCourse('suicide');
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
await element('deleteEntry').dispatch('click');
assert.equal(editorDirectoryEntries(await suicideService.load(), 'practices', 'suicide').length, 9);
assert.equal(await readFile(suicideFile, 'utf8'), `export default ${JSON.stringify(suicideMetadata)};\n`);

element('courseLesson').value = 'liberties';
await element('courseLesson').dispatch('change');
element('entry').value = '0';
element('entry').dispatch('change');
element('editMode').dispatch('click');
listeners.message({ origin: window.location.origin, source: frameWindow, data: { type: 'go-editor-size', size: 9 } });
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-start-play', mode: 'manual' } });
assert.equal(element('editMode').attributes['aria-pressed'], 'false');
const originalBoard = structuredClone(frameGame.board);
assert.equal(playStone(frameGame, 0, 0), true);
assert.equal(playStone(frameGame, 0, 1), true);
element('editMode').dispatch('click');
assert.equal(frameMessages.at(-1).type, 'go-editor-position');
assert.equal(frameMessages.at(-1).game.board[0][0], 'B');
assert.equal(frameMessages.at(-1).game.board[0][1], 'W');
assert.match(element('boardStatus').textContent, /暂时保留/);
assert.equal(element('saveRecord').disabled, false);
await saveCurrentRecord();
assert.match(element('recordStatus').textContent, /棋谱已保存/);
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
assert.match(element('status').textContent, /请先保存原对局棋谱/);
confirmResult = false;
await saveCurrentRecord();
assert.match(confirmMessage, /替换已有的 9 路棋谱/);
assert.equal((await service.load()).demos[0].steps[0].records[9].moves.length, 2);
confirmResult = true;
await saveCurrentRecord();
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
const copiedBank = await service.load();
assert.deepEqual(copiedBank.demos[0].steps[0].records[9], savedOriginal.records[9]);
assert.deepEqual(libertyPosition(copiedBank.demos[0].steps[0], 9).board, originalBoard);
assert.deepEqual(libertyPosition(copiedBank.demos.at(-1).steps[0], 9).board, originalBoard);
assert.deepEqual(frameMessages.at(-1).game.board, originalBoard);
prevented = false;
listeners.beforeunload({ preventDefault() { prevented = true; }, returnValue: undefined });
assert.equal(prevented, true);

element('courseLesson').value = 'score';
await element('courseLesson').dispatch('change');
assert.equal(element('editMode').attributes['aria-pressed'], 'false');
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
assert.equal(libertyPosition(savedScore.demos[1].steps[0], 9).board[0][0], null);
assert.equal(libertyPosition(savedScore.demos[1].steps[0], 9).board[0][1], null);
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
assert.equal(frameMessages.at(-1).game.board[0][0], null);
assert.equal(frameMessages.at(-1).game.board[0][1], null);

element('entry').value = '0';
element('entry').dispatch('change');
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-point', row: 1, col: 1 } });
startManualPlay();
assert.equal(playStone(frameGame, 0, 0), true);
element('editMode').dispatch('click');
element('addEntry').dispatch('click');
element('copyNumber').value = '3';
await element('copyForm').dispatch('submit');
assert.match(element('status').textContent, /棋局已保存/);
savedScore = await scoreService.load();
assert.equal(savedScore.demos.length, 3);
assert.equal(libertyPosition(savedScore.demos[2].steps[0], 9).board[1][1], 'B');
assert.equal(libertyPosition(savedScore.demos[2].steps[0], 9).board[0][0], null);
assert.deepEqual(libertyPosition(savedScore.demos[0].steps[0], 9).board,
  libertyPosition(scoreMetadata.demos[0].steps[0], 9).board);
assert.equal(savedScore.demos[0].steps[0].positionRef, scoreMetadata.demos[0].steps[0].positionRef);
await reopenCourse('score');
assert.equal(element('entry').options.length, 3);
element('editMode').dispatch('click');
element('entry').value = '2';
element('entry').dispatch('change');
assert.equal(frameMessages.at(-1).game.board[1][1], 'B');
assert.equal(frameMessages.at(-1).game.board[0][0], null);

await reopenCourse('score');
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
assert.equal(libertyPosition(savedScore.demos[0].steps[0], 9).board[0][0], null);
await reopenCourse('score');
assert.equal(frameMessages.at(-1).game.board[0][0], null);

await switchCourse('liberties');
element('editMode').dispatch('click');
element('entry').value = '0';
element('entry').dispatch('change');
const beforeOriginalDelete = await service.load();
const originalRef = beforeOriginalDelete.demos[0].steps[0].positionRef;
assert.ok(beforeOriginalDelete.demos[0].steps[0].records?.[9]);
assert.ok(beforeOriginalDelete.demos[0].steps[0].explanations?.[9]);
const remainingBefore = editorDirectoryEntries(beforeOriginalDelete, 'demos', 'liberties')
  .filter(item => item.position.positionRef !== originalRef).map(item => [item.group, item.number, item.position.positionRef]);
confirmResult = false;
await element('deleteEntry').dispatch('click');
assert.deepEqual(await service.load(), beforeOriginalDelete);
confirmResult = true;
deletionSupported = false;
const putsBeforeOldService = putCount;
await element('deleteEntry').dispatch('click');
assert.match(element('status').textContent, /重启本地服务/);
assert.equal(putCount, putsBeforeOldService);
assert.deepEqual(await service.load(), beforeOriginalDelete);
deletionSupported = true;
failSave = true;
await element('deleteEntry').dispatch('click');
assert.match(element('status').textContent, /版本冲突/);
assert.deepEqual(await service.load(), beforeOriginalDelete);
assert.equal(element('entry').value, '0');
failSave = false;
startManualPlay();
assert.equal(playStone(frameGame, 8, 8), true);
listeners.message({ origin: window.location.origin, source: frameWindow,
  data: { type: 'go-editor-moves', size: 9, moves: structuredClone(frameGame.moves) } });
element('status').textContent = '';
element('deleteEntry').dispatch('click');
for (let i = 0; i < 100 && !element('status').textContent.includes('棋局已保存'); i += 1) {
  await new Promise(resolve => setTimeout(resolve, 10));
}
assert.match(element('status').textContent, /棋局已保存/);
const afterOriginalDelete = await service.load();
assert.equal(afterOriginalDelete.demos[0].steps[0].editorDeleted, true);
assert.equal(afterOriginalDelete.demos[0].steps[0].records, undefined);
assert.equal(afterOriginalDelete.demos[0].steps[0].explanations, undefined);
assert.equal(afterOriginalDelete.demos[0].steps[0].positionRef, undefined);
assert.deepEqual(editorDirectoryEntries(afterOriginalDelete, 'demos', 'liberties')
  .map(item => [item.group, item.number, item.position.positionRef]), remainingBefore);
assert.equal(frameMessages.at(-1).game.board.flat().some(Boolean), false);
assert.equal(element('deleteEntry').disabled, true);
for (let attempt = 0; attempt < 2; attempt += 1) {
  element('save').dispatch('click');
  element('draftKind').value = 'demos';
  element('draftKind').dispatch('change');
  element('draftGroup').value = 'demos:0';
  element('draftGroup').dispatch('change');
  element('copyNumber').value = '1';
  await element('copyForm').dispatch('submit');
  assert.equal(element('copyDialog').open, false);
  assert.equal(element('label').value, `${beforeOriginalDelete.demos[0].label}-01`);
  assert.equal(element('deleteEntry').disabled, false);
  if (!attempt) await element('deleteEntry').dispatch('click');
}
await element('deleteEntry').dispatch('click');
await switchCourse('board');
await switchCourse('liberties');
element('entry').value = '1';
element('entry').dispatch('change');
assert.notEqual(element('entry').value, '0');
assert.ok(!element('entry').options.some(option => option.value === '0'));
for (const name of await readdir(directory)) await unlink(path.join(directory, name));
await rmdir(directory);
console.log('Go editor offline passed: static loading, editable draft, failed save and reconnect.');
