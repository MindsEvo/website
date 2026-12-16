import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import * as core from '../chinese-chess/core.mjs';
import { buildNotationPlayback } from '../chinese-chess/shared/notation-playback.mjs';
import { formatRecordedNotation, formatSolutionNotation } from '../chinese-chess/shared/recorded-notation.mjs';
import { parsePuzzleName } from '../chinese-chess/rootgene/puzzle-name.mjs';
import { describeLocalServiceError, readServiceResponse } from '../chinese-chess/rootgene/service-response.mjs';
import { getCoursePuzzleLevel } from '../chinese-chess/academy/course-puzzle-levels.mjs';
import { OPENING_THINKING_GROUPS } from '../chinese-chess/academy/opening/opening-catalog.mjs';

const source = await readFile(new URL('../chinese-chess/rootgene/rootgene-page.mjs', import.meta.url), 'utf8');
const functions = ['validateBoard', 'toggleRecording', 'updateRecording', 'openingSectionForPuzzle', 'selectedClassification', 'deletePuzzle', 'savePuzzleWhileBusy', 'saveMaterial', 'manageClassification', 'initializePage', 'reloadForPuzzle', 'renderDirectory', 'directoryBranchKey'];
const implementations = functions.map(name => {
  const start = source.search(new RegExp(`^(?:async )?function ${name}\\(`, 'm'));
  assert.notEqual(start, -1, `${name} exists`);
  const next = source.slice(start + 1).search(/\n(?:async )?function /);
  return next === -1 ? source.slice(start) : source.slice(start, start + next + 1);
}).join('\n');

function createEditor() {
  const game = core.createGame();
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, {
      value: '', textContent: '', disabled: false,
      classList: { add() {}, remove() {} }
    });
    return elements.get(id);
  };
  const writes = [];
  const context = vm.createContext({
    ...core, buildNotationPlayback, formatRecordedNotation, formatSolutionNotation, parsePuzzleName, describeLocalServiceError, readServiceResponse, getCoursePuzzleLevel,
    board: game.board, turn: game.turn, game, gameOriginFen: core.toFen(game),
    materialFen: '', materialPuzzle: null, materialToken: 0,
    draftMaterialFen: '', recordingFen: '', recordingStart: 0, recording: false,
    selectedSavedId: '', selectedPuzzleId: '', replacementTarget: null, resetFen: '',
    bankManifest: { categories: [] },
    document: { getElementById: element },
    window: { confirm: () => true, prompt: (message, value) => value },
    loadedMaterialFiles: { solution: '', explanation: '' },
    savedMaterialContents: { solution: '', explanation: '' },
    audio: { stop() {} },
    panel: { getSide: () => core.RED },
    resetBoardSide: core.RED,
    TYPES: { endgame: { prefix: 'eg' } },
    geneType: { value: 'endgame' }, geneLevel: { value: 'L1' }, geneName: { value: '测试记录' },
    geneGroup: { value: '兵卒' }, geneCategory: { value: '单兵对王' },
    classificationGroups: {}, validClassification: () => true, OPENING_THINKING_GROUPS,
    comprehensivePhase: { value: '' }, comprehensiveSection: { value: '' }, openingSection: { value: 'observation' },
    solutionText: element('solutionText'), explanationText: element('explanationText'),
    solutionStatus: element('solutionStatus'), explanationStatus: element('explanationStatus'),
    statusText: element('rootGeneStatus'), recordButton: element('recordButton'),
    boardRenders: 0,
    flushPendingPlacement() {}, cancelEngine() {}, clearSelection() {}, updateNameFormat() {},
    exitNotationPlayback() {}, updateBoardControls() {},
    renderBoard() { context.boardRenders += 1; },
    stopRecording() { context.recording = false; },
    clearPosition() { context.selectedSavedId = ''; context.selectedPuzzleId = ''; context.materialPuzzle = null; },
    setStatus(message) { context.statusText.textContent = message; },
    setBusy(busy) { context.busy = busy; },
    loadCustomBank: async () => true,
    nextPuzzleId: async () => 'eg_测试记录_L1-001',
    checkPositionDuplicates: async (fen, excludeId, expectedBoardFen) => {
      assert.equal(expectedBoardFen, core.toFen(context.game));
      context.checkedFen = fen;
      return [];
    },
    updateMaterialVersions() {},
    fetch: async (url, options) => {
      const body = JSON.parse(options.body);
      writes.push({ url, body });
      if (url.endsWith('/materials')) {
        return Response.json({ relativePath: 'custom/material-001.txt',
          bankRelativePath: 'endgame/L1/custom/material-001.txt', files: ['endgame/L1/custom/material-001.txt'] });
      }
      return Response.json({ id: body.id, item: { title: body.title, solutions: [], explanations: [] } });
    }
  });
  element('solutionVersion').value = '1';
  element('explanationVersion').value = '1';
  vm.runInContext(implementations, context);
  return { context, writes };
}

function movePawn(context) {
  assert.ok(core.makeMove(context.game, { row: 6, col: 0 }, { row: 5, col: 0 }));
  context.board = context.game.board;
  context.turn = context.game.turn;
}

test('recording status distinguishes an active recording from the stop action', () => {
  const { context } = createEditor();
  context.toggleRecording();
  context.updateRecording();
  assert.equal(context.recordButton.textContent, '结束记录');
  assert.match(context.solutionStatus.textContent, /正在记录 · 已记录 0 着/);
  movePawn(context);
  context.updateRecording();
  assert.equal(context.recording, true);
  assert.equal(context.solutionText.value, '1. 兵九进一');
  assert.match(context.solutionStatus.textContent, /正在记录 · 已记录 1 着/);
});

test('changing the first mover before the first move keeps recording the new starting position', () => {
  const { context } = createEditor();
  const fen = '2c3b2/3k5/9/3P1P3/2R6/9/5r3/4B4/5p3/2B1K4 b - - 0 1';
  context.game = core.createGameFromFen(fen);
  context.board = context.game.board;
  context.turn = context.game.turn;
  context.mode = 'manual';
  context.firstMoverButton = { textContent: '' };
  context.positionCheckToken = 0;
  context.document.getElementById = () => ({ replaceChildren() {} });
  for (const name of ['toggleFirstMover', 'markDirty']) {
    const start = source.indexOf(`function ${name}(`);
    const end = source.indexOf('\nfunction ', start + 1);
    vm.runInContext(source.slice(start, end), context);
  }
  context.toggleRecording();
  context.toggleFirstMover();
  assert.equal(context.recording, true);
  assert.equal(core.parseFen(context.recordingFen).turn, core.RED);
  assert.equal(context.draftMaterialFen, context.recordingFen);
  context.toggleFirstMover();
  assert.equal(core.parseFen(context.recordingFen).turn, core.BLACK);
  context.toggleFirstMover();
  assert.equal(core.parseFen(context.recordingFen).turn, core.RED);
  assert.ok(core.makeMove(context.game, { row: 4, col: 2 }, { row: 1, col: 2 }));
  context.board = context.game.board;
  context.turn = context.game.turn;
  context.updateRecording();
  assert.equal(context.solutionText.value, '1. 车七进三');
  assert.equal(buildNotationPlayback(context.draftMaterialFen, context.solutionText.value).moves.length, 1);
  const fenAfterMove = core.toFen(context.game);
  context.toggleFirstMover();
  assert.equal(context.recording, true);
  assert.equal(core.toFen(context.game), fenAfterMove);
  assert.equal(context.solutionText.value, '1. 车七进三');
  assert.match(context.statusText.textContent, /先结束记录/);
});

test('recording continues after the rear advisor blocks a rook check', () => {
  const { context } = createEditor();
  const board = Array.from({ length: 10 }, () => Array(9).fill(null));
  board[0][4] = 'k';
  board[0][3] = 'a';
  board[2][3] = 'a';
  board[6][0] = 'R';
  board[9][4] = 'K';
  context.game = core.createGame({ board, turn: core.RED });
  context.recordingFen = core.toFen(context.game);
  context.recording = true;
  assert.ok(core.makeMove(context.game, { row: 6, col: 0 }, { row: 6, col: 4 }));
  assert.ok(core.makeMove(context.game, { row: 0, col: 3 }, { row: 1, col: 4 }));
  context.updateRecording();
  assert.equal(context.recording, true);
  assert.equal(context.solutionText.value, '1. 车九平五 后士进五');
  assert.match(context.solutionStatus.textContent, /已记录 2 着/);
});

test('piece panel remains available during play, recording and loading', () => {
  const buttons = [{ disabled: false }, { disabled: false }];
  const square = { disabled: false };
  const context = vm.createContext({
    mode: 'ai-ai', recording: true, loadingPuzzle: true, engineThinking: true,
    boardElement: { querySelectorAll: () => [square] },
    panel: { controls: { play: {}, undo: {}, redo: {} }, setPlaying() {} },
    paletteButtons: buttons, firstMoverButton: { disabled: false },
    document: { querySelectorAll: () => buttons },
    game: { history: [], redoStack: [] }, solutionText: { value: '' },
    playbackSnapshot: null, running: false
  });
  const start = source.indexOf('function updateBoardControls(');
  const end = source.indexOf('\nfunction handleBoardClick(', start);
  vm.runInContext(source.slice(start, end), context);
  context.updateBoardControls(false);
  assert.ok(buttons.every(button => !button.disabled));
  assert.equal(context.firstMoverButton.disabled, false);
  assert.equal(square.disabled, true);
});

test('selecting a piece stops play and recording, cancels pending load and preserves the draft', () => {
  const { context } = createEditor();
  Object.assign(context, {
    mode: 'ai-ai', recording: true, loadingPuzzle: true,
    puzzleLoadToken: 3, materialToken: 5,
    selectedBoardSquare: { row: 1, col: 1 }, selectedPalettePiece: null,
    turnName: () => '红方', getPieceLabel: () => '车',
    renderPalette() {}, cancelPendingPlacement() {},
    switchMode(value) { context.mode = value; }
  });
  context.solutionText.value = '保留的棋谱';
  const start = source.indexOf('function prepareBoardEditing(');
  const end = source.indexOf('\nfunction clearPosition(', start);
  vm.runInContext(source.slice(start, end), context);
  context.selectPalettePiece({ dataset: { pieceCode: 'R' } });
  assert.equal(context.mode, 'manual');
  assert.equal(context.recording, false);
  assert.equal(context.loadingPuzzle, false);
  assert.equal(context.puzzleLoadToken, 4);
  assert.equal(context.materialToken, 6);
  assert.equal(context.selectedPalettePiece, 'R');
  assert.equal(context.solutionText.value, '保留的棋谱');
  assert.match(context.statusText.textContent, /已结束记录/);
  assert.match(context.solutionStatus.textContent, /棋谱内容已保留/);
});

test('delete requires a loaded puzzle and confirmation, and clears the editor after success', async () => {
  const { context, writes } = createEditor();
  await context.deletePuzzle();
  assert.match(context.statusText.textContent, /请先从题库目录载入/);
  const id = 'eg_测试记录_L1-001';
  context.materialPuzzle = { id, title: '测试记录' };
  context.selectedPuzzleId = id;
  context.selectedSavedId = id;
  context.materialFen = core.toFen(context.game);
  context.window.confirm = () => false;
  await context.deletePuzzle();
  assert.equal(writes.length, 0);
  context.window.confirm = () => true;
  context.fetch = async (url, options) => {
    writes.push({ url, method: options.method, body: JSON.parse(options.body) });
    return Response.json({ id, deleted: true, deletedFiles: 3, sharedFiles: 1 });
  };
  await context.deletePuzzle();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].method, 'DELETE');
  assert.deepEqual(writes[0].body, { expectedTitle: '测试记录', expectedFen: core.toFen(context.game) });
  assert.equal(context.selectedPuzzleId, '');
  assert.equal(context.geneName.value, '');
  assert.match(context.statusText.textContent, /已删除.*共用文件已保留/);
});

test('directory refresh preserves manually opened branches and selected puzzle through searches', () => {
  const { context } = createEditor();
  const tree = {
    branches: [],
    querySelectorAll: () => tree.branches,
    replaceChildren() { this.branches = []; },
    contains: branch => tree.branches.includes(branch),
    closest: () => null
  };
  const addBranch = (label, parent) => {
    const branch = { firstElementChild: { textContent: label }, parentElement: parent, open: false, closest() { return this; } };
    tree.branches.push(branch);
    return branch;
  };
  context.bankTree = tree;
  context.bankBranchState = new Map();
  context.bankSearch = { value: '' };
  context.selectedPuzzleId = 'selected';
  context.loadSavedPuzzle = () => {};
  context.renderPuzzleBank = (container, manifest, query, selectedId) => {
    context.renderedSelection = selectedId;
    const family = addBranch('战术', tree);
    addBranch(`得子 (${query ? 1 : 2})`, family);
    if (!query) addBranch('位控', family);
  };
  context.renderDirectory();
  assert.ok(tree.branches.every(branch => !branch.open));
  tree.branches[0].open = true;
  tree.branches[1].open = true;
  tree.branches[2].open = true;
  context.bankSearch.value = '得子';
  context.renderDirectory();
  assert.ok(tree.branches.every(branch => branch.open));
  assert.equal(context.renderedSelection, 'selected');
  tree.branches[1].open = false;
  context.bankSearch.value = '';
  context.renderDirectory();
  assert.deepEqual(tree.branches.map(branch => branch.open), [true, false, true]);
});

test('puzzle selection reloads once and restores its directory state and selection', async () => {
  const { context } = createEditor();
  const category = { family: 'endgame', key: 'rook', items: [{ id: 'puzzle', title: '棋局' }] };
  const branch = { open: true };
  const storage = new Map();
  context.PUZZLE_RELOAD_KEY = 'reload';
  context.sessionStorage = {
    setItem(key, value) { storage.set(key, value); },
    getItem(key) { return storage.get(key) || null; },
    removeItem(key) { storage.delete(key); }
  };
  context.window.location = { reload() { context.reloadCount = (context.reloadCount || 0) + 1; } };
  context.bankTree = { querySelectorAll: () => [branch], scrollTop: 125 };
  context.directoryBranchKey = () => 'branch';
  context.bankBranchState = new Map();
  context.bankSearch = { value: '棋局' };
  context.resetFen = core.toFen(context.game);
  context.reloadForPuzzle(category, category.items[0]);
  assert.equal(context.reloadCount, 1);
  assert.ok(storage.has('reload'));

  context.bankSearch.value = '';
  context.bankTree.scrollTop = 0;
  context.bankBranchState.clear();
  context.bankManifest = { categories: [category] };
  context.refreshClassificationGroups = async () => {};
  context.loadSavedPuzzle = async (restoredCategory, item) => { context.restored = [restoredCategory, item]; };
  await context.initializePage();
  assert.equal(context.restored[1].id, 'puzzle');
  assert.equal(context.bankSearch.value, '棋局');
  assert.equal(context.bankBranchState.get('branch'), true);
  assert.equal(context.bankTree.scrollTop, 125);
  assert.equal(context.busy, false);
  assert.equal(storage.has('reload'), false);
  context.restored = null;
  await context.initializePage();
  assert.equal(context.restored, null);
});

test('unsaved material requires confirmation before reload and storage failures are visible', () => {
  const { context } = createEditor();
  const category = { family: 'endgame', key: 'rook' };
  const item = { id: 'puzzle', title: '棋局' };
  context.resetFen = core.toFen(context.game);
  context.solutionText.value = '未保存的棋谱';
  context.window.confirm = () => false;
  context.reloadForPuzzle(category, item);
  assert.equal(context.statusText.textContent, '');
  context.window.confirm = () => true;
  context.bankTree = { querySelectorAll: () => [], scrollTop: 0 };
  context.bankSearch = { value: '' };
  context.bankBranchState = new Map();
  context.PUZZLE_RELOAD_KEY = 'reload';
  context.sessionStorage = { setItem() { throw new Error('存储不可用'); } };
  context.reloadForPuzzle(category, item);
  assert.match(context.statusText.textContent, /无法刷新页面并载入棋局：存储不可用/);
  assert.equal(context.solutionText.value, '未保存的棋谱');
});

test('unsaved position records without a name or classification and persists its starting FEN', async () => {
  const { context, writes } = createEditor();
  context.geneName.value = '';
  const startFen = core.toFen(context.game);
  context.toggleRecording();
  assert.equal(context.recording, true);
  assert.equal(writes.length, 0);
  movePawn(context);
  const game = context.game;
  const endFen = core.toFen(game);
  const boardRenders = context.boardRenders;
  context.geneName.value = '测试记录';
  await context.saveMaterial('solution');
  assert.equal(writes.length, 2);
  assert.equal(writes[0].body.fen, startFen);
  assert.notEqual(writes[0].body.fen, endFen);
  assert.equal(writes[1].body.text, '1. 兵九进一');
  assert.equal(context.game, game);
  assert.equal(core.toFen(context.game), endFen);
  assert.equal(game.history.length, 1);
  assert.equal(context.materialFen, startFen);
  assert.equal(context.boardRenders, boardRenders);
  assert.equal(context.busy, false);
  assert.match(context.solutionStatus.textContent, /已保存棋谱/);
});

test('explanation can save an unsaved arrangement without resetting the board', async () => {
  const { context, writes } = createEditor();
  context.explanationText.value = '记录前即可编写的解说';
  const game = context.game;
  await context.saveMaterial('explanation');
  assert.equal(writes.length, 2);
  assert.equal(writes[0].body.fen, core.toFen(game));
  assert.equal(writes[1].body.kind, 'explanation');
  assert.equal(context.explanationText.value, writes[1].body.text);
  assert.equal(context.game, game);
  assert.equal(context.boardRenders, 0);
});

test('saving a manual puzzle keeps the game, selection, history and redo stack intact', async () => {
  const { context, writes } = createEditor();
  movePawn(context);
  assert.ok(core.makeMove(context.game, { row: 3, col: 0 }, { row: 4, col: 0 }));
  core.undoMove(context.game);
  const game = context.game;
  const history = game.history;
  const redo = game.redoStack;
  const fen = core.toFen(game);
  context.selectedBoardSquare = { row: 5, col: 0 };
  const selection = context.selectedBoardSquare;
  await context.savePuzzleWhileBusy();
  assert.equal(writes.length, 1);
  assert.equal(context.game, game);
  assert.equal(game.history, history);
  assert.equal(game.history.length, 1);
  assert.equal(game.redoStack, redo);
  assert.equal(game.redoStack.length, 1);
  assert.equal(core.toFen(game), fen);
  assert.equal(context.selectedBoardSquare, selection);
  assert.equal(context.boardRenders, 0);
});

test('changing a custom puzzle level updates its identity while preserving board and editors', async () => {
  const { context, writes } = createEditor();
  const oldId = 'eg_测试记录_L1-001';
  const newId = 'eg_测试记录_L2-001';
  const oldSolution = `endgame/L1/custom/${oldId}/${oldId}-001.txt`;
  const oldExplanation = `endgame/L1/custom/${oldId}/${oldId}_exp-001.txt`;
  context.materialPuzzle = { id: oldId, title: '测试记录', solutions: [oldSolution], explanations: [oldExplanation] };
  context.selectedSavedId = oldId;
  context.selectedPuzzleId = oldId;
  context.materialFen = core.toFen(context.game);
  context.loadedMaterialFiles.solution = oldSolution;
  context.loadedMaterialFiles.explanation = oldExplanation;
  context.geneLevel.value = 'L2';
  context.nextPuzzleId = async () => newId;
  context.solutionText.value = '保留棋谱';
  context.explanationText.value = '保留解说';
  context.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    writes.push({ url, body });
    return Response.json({ id: newId, item: { title: body.title,
      solutions: [`custom/${newId}/${newId}-001.txt`],
      explanations: [`custom/${newId}/${newId}_exp-001.txt`] } });
  };
  const game = context.game;
  await context.savePuzzleWhileBusy();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].body.updateCustomId, oldId);
  assert.equal(writes[0].body.id, newId);
  assert.equal(writes[0].body.expectedFen, core.toFen(game));
  assert.equal(context.selectedSavedId, newId);
  assert.equal(context.selectedPuzzleId, newId);
  assert.equal(context.loadedMaterialFiles.solution, `endgame/L1/custom/${newId}/${newId}-001.txt`);
  assert.equal(context.loadedMaterialFiles.explanation, `endgame/L1/custom/${newId}/${newId}_exp-001.txt`);
  assert.equal(context.game, game);
  assert.equal(context.boardRenders, 0);
  assert.equal(context.solutionText.value, '保留棋谱');
  assert.equal(context.explanationText.value, '保留解说');
  assert.match(context.statusText.textContent, /已更新/);
});

test('cancelling a custom puzzle identity update leaves the original selection unchanged', async () => {
  const { context, writes } = createEditor();
  context.materialPuzzle = { id: 'eg_测试记录_L1-001', title: '测试记录' };
  context.selectedSavedId = context.materialPuzzle.id;
  context.selectedPuzzleId = context.materialPuzzle.id;
  context.materialFen = core.toFen(context.game);
  context.geneLevel.value = 'L2';
  context.nextPuzzleId = async () => 'eg_测试记录_L2-001';
  context.window.confirm = () => false;
  await context.savePuzzleWhileBusy();
  assert.equal(writes.length, 0);
  assert.equal(context.selectedSavedId, 'eg_测试记录_L1-001');
  assert.equal(context.selectedPuzzleId, 'eg_测试记录_L1-001');
});

for (const action of ['add-group', 'add-category', 'rename-group', 'rename-category', 'delete-group', 'delete-category']) {
  test(`${action} preserves the current board, game history and editor contents`, async () => {
    const { context } = createEditor();
    movePawn(context);
    const game = context.game;
    const board = context.board;
    const fen = core.toFen(game);
    context.solutionText.value = '保留棋谱';
    context.explanationText.value = '保留解说';
    context.geneGroup = { value: '兵卒' };
    context.geneCategory = { value: '单兵对王' };
    context.window.prompt = () => '新分类';
    context.mutateClassificationCatalog = async () => ({ endgame: { 兵卒: ['单兵对王', '新分类'], 新分类: ['单兵对王'] } });
    context.populateGroups = () => {};
    context.populateCategories = () => {};
    await context.manageClassification(action);
    assert.match(context.statusText.textContent, /分类目录已更新/);
    assert.equal(context.game, game);
    assert.equal(context.board, board);
    assert.equal(core.toFen(game), fen);
    assert.equal(game.history.length, 1);
    assert.equal(context.boardRenders, 0);
    assert.equal(context.solutionText.value, '保留棋谱');
    assert.equal(context.explanationText.value, '保留解说');
  });
}

test('saving an existing puzzle preserves its related classifications without duplicating the new primary', async () => {
  const { context, writes } = createEditor();
  const primary = { family: 'endgame', group: '兵卒', category: '单兵对王' };
  const related = { family: 'tactics', group: '得子', category: '捉双' };
  const other = { family: 'tactics', group: '得子', category: '串打' };
  const id = 'eg_测试记录_L1-001';
  context.materialPuzzle = { id, title: '测试记录', classifications: [primary, related, other] };
  context.selectedSavedId = id;
  context.selectedPuzzleId = id;
  context.materialFen = core.toFen(context.game);
  context.geneType.value = 'tactics';
  context.geneGroup.value = related.group;
  context.geneCategory.value = related.category;
  context.TYPES.tactics = { prefix: 'tac' };
  context.nextPuzzleId = async () => 'tac_测试记录_L1-001';
  await context.savePuzzleWhileBusy();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].body.classifications, [related, other]);
});

test('opening section requires matching classification and preserves thinking tags', () => {
  const { context } = createEditor();
  const thinking = { family: 'opening', group: '主动权与先手意识', category: '基础思维' };
  const knowledge = { family: 'opening', group: '炮类', category: '中炮对屏风马' };
  context.geneType.value = 'opening';
  context.geneGroup.value = thinking.group;
  context.geneCategory.value = thinking.category;
  context.openingSection.value = 'practice';
  assert.deepEqual(Array.from(context.selectedClassification().lessonSections), ['practice']);
  context.geneGroup.value = knowledge.group;
  context.geneCategory.value = knowledge.category;
  assert.throws(() => context.selectedClassification(), /需要关联六大思维/);
  context.openingSection.value = 'both';
  const result = context.selectedClassification({ classifications: [thinking], lessonSections: ['practice'] });
  assert.deepEqual(Array.from(result.lessonSections), ['observation', 'practice']);
  assert.deepEqual(JSON.parse(JSON.stringify(result.classifications)), [knowledge, thinking]);
  assert.equal(context.openingSectionForPuzzle({ classifications: [thinking] }, thinking), 'practice');
});

test('a new puzzle does not inherit classifications from an unrelated loaded puzzle', async () => {
  const { context, writes } = createEditor();
  context.materialPuzzle = { title: '旧棋局', classifications: [
    { family: 'endgame', group: '兵卒', category: '单兵对王' },
    { family: 'tactics', group: '得子', category: '捉双' }
  ] };
  await context.savePuzzleWhileBusy();
  assert.deepEqual(writes[0].body.classifications, [
    { family: 'endgame', group: '兵卒', category: '单兵对王' }
  ]);
});

test('source puzzle can be renamed and re-leveled in place without replacing the board or materials', async () => {
  const { context, writes } = createEditor();
  const previous = { id: 'eg_旧名称_L1-001', title: '旧名称',
    solutions: ['source/answer.txt'], explanations: ['source/explanation.txt'] };
  context.materialPuzzle = previous;
  context.selectedPuzzleId = previous.id;
  context.materialFen = context.gameOriginFen;
  context.geneName.value = '新名称';
  context.geneLevel.value = 'L2';
  context.nextPuzzleId = async () => 'eg_新名称_L2-002';
  context.solutionText.value = '原棋谱';
  context.explanationText.value = '原解说';
  context.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    writes.push({ url, body });
    return Response.json({ id: body.id, source: true,
      item: { ...previous, id: body.id, title: body.title } });
  };
  const game = context.game;
  await context.savePuzzleWhileBusy();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].body.updateSourceId, previous.id);
  assert.equal(writes[0].body.expectedFen, context.gameOriginFen);
  assert.equal(writes[0].body.id, 'eg_新名称_L2-002');
  assert.equal(context.selectedPuzzleId, 'eg_新名称_L2-002');
  assert.equal(context.selectedSavedId, '');
  assert.equal(context.game, game);
  assert.equal(context.boardRenders, 0);
  assert.equal(context.solutionText.value, '原棋谱');
  assert.equal(context.explanationText.value, '原解说');
  assert.deepEqual(context.materialPuzzle.solutions, previous.solutions);
  assert.match(context.statusText.textContent, /已修改/);
});

test('source position changes can be cancelled or retried after save failure without losing edits', async () => {
  const { context, writes } = createEditor();
  context.materialPuzzle = { id: 'eg_测试记录_L1-001', title: '测试记录' };
  context.selectedPuzzleId = context.materialPuzzle.id;
  context.materialFen = context.gameOriginFen;
  movePawn(context);
  const fen = core.toFen(context.game);
  context.window.confirm = () => false;
  await context.savePuzzleWhileBusy();
  assert.equal(writes.length, 0);
  context.window.confirm = () => true;
  context.fetch = async () => Response.json({ error: '写入失败' }, { status: 500 });
  await context.savePuzzleWhileBusy();
  assert.match(context.statusText.textContent, /未保存/);
  assert.notEqual(context.materialFen, fen);
  assert.equal(core.toFen(context.game), fen);
  assert.equal(context.boardRenders, 0);
});

test('recorded notation saves one round per line with a space between both moves', async () => {
  const { context, writes } = createEditor();
  context.toggleRecording();
  movePawn(context);
  assert.ok(core.makeMove(context.game, { row: 3, col: 0 }, { row: 4, col: 0 }));
  assert.ok(core.makeMove(context.game, { row: 9, col: 1 }, { row: 7, col: 2 }));
  context.board = context.game.board;
  context.turn = context.game.turn;
  const endFen = core.toFen(context.game);
  const boardRenders = context.boardRenders;
  await context.saveMaterial('solution');
  const expected = '1. 兵九进一 卒一进一\n2. 马八进七';
  assert.equal(context.solutionText.value, expected);
  assert.equal(writes[1].body.text, expected);
  assert.equal(core.toFen(context.game), endFen);
  assert.equal(context.game.history.length, 3);
  assert.equal(context.boardRenders, boardRenders);
});

test('saving an existing per-move solution reformats the file and editor without updating the board', async () => {
  const { context, writes } = createEditor();
  context.solutionText.value = '1. 兵九进一\n2. 卒一进一\n3. 马八进七\n# END';
  const fen = core.toFen(context.game);
  await context.saveMaterial('solution');
  const expected = '1. 兵九进一 卒一进一\n2. 马八进七\n# END';
  assert.equal(writes[1].body.text, expected);
  assert.equal(context.solutionText.value, expected);
  assert.equal(core.toFen(context.game), fen);
  assert.equal(context.boardRenders, 0);
});

test('black-first draft records and saves after recording is stopped', async () => {
  const { context, writes } = createEditor();
  context.turn = core.BLACK;
  context.game = core.createGame({ board: context.board, turn: context.turn });
  context.gameOriginFen = core.toFen(context.game);
  const startFen = context.gameOriginFen;
  context.toggleRecording();
  assert.ok(core.makeMove(context.game, { row: 3, col: 0 }, { row: 4, col: 0 }));
  context.board = context.game.board;
  context.turn = context.game.turn;
  context.updateRecording();
  context.toggleRecording();
  await context.saveMaterial('solution');
  assert.equal(writes[0].body.fen, startFen);
  assert.equal(writes[1].body.text, '1. ... 卒一进一');
});

test('saving materials persists a changed orientation without changing the starting turn', async () => {
  const { context, writes } = createEditor();
  context.panel.getSide = () => core.BLACK;
  context.materialFen = context.gameOriginFen;
  context.materialPuzzle = { id: 'eg_测试记录_L1-001', title: '测试记录', solutions: [], explanations: [], boardSide: core.RED };
  context.selectedSavedId = context.materialPuzzle.id;
  context.selectedPuzzleId = context.materialPuzzle.id;
  context.solutionText.value = '1. 兵九进一';
  await context.saveMaterial('solution');
  assert.equal(writes[0].body.boardSide, core.BLACK);
  assert.equal(core.createGameFromFen(writes[0].body.fen).turn, core.RED);
  assert.equal(writes[1].body.text, '1. 兵九进一');
});

test('saving a changed starting position uses the material list returned by its save', async () => {
  const { context, writes } = createEditor();
  context.gameOriginFen = core.toFen(core.createGame({ turn: core.BLACK }));
  context.materialFen = core.toFen(core.createGame());
  context.materialPuzzle = { id: 'eg_测试记录_L1-001', solutions: ['old.txt'], explanations: [] };
  context.solutionText.value = '1. ... 卒一进一';
  context.savePuzzleWhileBusy = async fen => {
    context.materialFen = fen;
    context.materialPuzzle.solutions = ['retained.txt'];
    return true;
  };
  await context.saveMaterial('solution');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].body.expectedCount, 1);
  assert.equal(writes[0].body.expectedPath, 'retained.txt');
});

test('missing name preserves recording and explanation without writing either file', async () => {
  const { context, writes } = createEditor();
  context.toggleRecording();
  movePawn(context);
  context.geneName.value = '';
  context.explanationText.value = '保留解说';
  const endFen = core.toFen(context.game);
  await context.saveMaterial('solution');
  assert.equal(writes.length, 0);
  assert.equal(context.solutionText.value, '1. 兵九进一');
  assert.equal(context.explanationText.value, '保留解说');
  assert.equal(core.toFen(context.game), endFen);
  assert.match(context.solutionStatus.textContent, /材料未保存.*请输入棋局名称/);
  assert.equal(context.busy, false);
});

test('material failure retains the saved starting position and retries only material', async () => {
  const { context, writes } = createEditor();
  context.toggleRecording();
  movePawn(context);
  const fetch = context.fetch;
  context.fetch = async (url, options) => {
    if (url.endsWith('/materials')) throw new TypeError('Failed to fetch');
    return fetch(url, options);
  };
  await context.saveMaterial('solution');
  assert.equal(writes.length, 1);
  assert.match(context.solutionStatus.textContent, /保存失败.*Start MindsEvo local engine server.*编辑内容已保留/);
  context.fetch = fetch;
  await context.saveMaterial('solution');
  assert.equal(writes.length, 2);
  assert.ok(writes[1].url.endsWith('/materials'));
  assert.equal(context.game.history.length, 1);
});

test('cancelled duplicate confirmation leaves all draft materials unsaved', async () => {
  const { context, writes } = createEditor();
  context.toggleRecording();
  movePawn(context);
  context.window.confirm = () => false;
  context.checkPositionDuplicates = async () => [{ exact: true, item: { id: 'existing' } }];
  await context.saveMaterial('solution');
  assert.equal(writes.length, 0);
  assert.equal(context.solutionText.value, '1. 兵九进一');
  assert.equal(context.game.history.length, 1);
  assert.match(context.solutionStatus.textContent, /材料未保存/);
});

test('an edited source position is saved as a new manual draft, without changing its source', async () => {
  const { context, writes } = createEditor();
  context.materialPuzzle = { id: 'original', title: '原题', rootGene: 'source' };
  context.selectedPuzzleId = 'original';
  context.materialFen = context.gameOriginFen;
  context.board[6][0] = null;
  context.board[5][0] = 'P';
  context.game = core.createGame({ board: context.board, turn: context.turn });
  context.gameOriginFen = core.toFen(context.game);
  context.explanationText.value = '调整后的新局面';
  await context.saveMaterial('explanation');
  assert.equal(writes.length, 2);
  assert.equal(writes[0].body.updateExisting, false);
  assert.equal(writes[0].body.fen, context.gameOriginFen);
  assert.notEqual(writes[0].body.id, 'original');
});

test('invalid notation is rejected and source materials can be overwritten directly', async () => {
  const { context, writes } = createEditor();
  context.solutionText.value = 'invalid notation';
  await context.saveMaterial('solution');
  assert.equal(writes.length, 0);
  assert.match(context.solutionStatus.textContent, /棋谱校验失败/);
  context.materialPuzzle = { id: 'original', rootGene: 'source' };
  context.materialFen = context.gameOriginFen;
  context.explanationText.value = '解说';
  await context.saveMaterial('explanation');
  assert.equal(writes.length, 1);
  assert.match(writes[0].url, /original\/materials$/);
  assert.match(context.explanationStatus.textContent, /已保存解说/);
});

test('save prompt defaults to the loaded name and permits manual numbering', async () => {
  const { context, writes } = createEditor();
  context.materialPuzzle = { id: 'original', rootGene: 'source', explanations: ['source/解说_02.txt'] };
  context.materialFen = context.gameOriginFen;
  context.loadedMaterialFiles.explanation = 'source/解说_02.txt';
  context.explanationText.value = '修订解说';
  context.window.prompt = (message, value) => {
    assert.equal(value, '解说_02.txt');
    return '解说_03.txt';
  };
  await context.saveMaterial('explanation');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].body.filename, '解说_03.txt');
});

test('selected sequence controls overwrite and new names do not collide after renumbering', async () => {
  const { context, writes } = createEditor();
  context.materialPuzzle = { id: 'eg_测试记录_L1-001', explanations: ['custom/eg_测试记录_L1-001_exp-002.txt'] };
  context.materialFen = context.gameOriginFen;
  context.explanationText.value = '新解说';
  context.document.getElementById('explanationVersion').value = '2';
  context.window.prompt = (message, value) => {
    assert.equal(value, 'eg_测试记录_L1-001_exp-003.txt');
    return value;
  };
  await context.saveMaterial('explanation');
  assert.equal(writes[0].body.version, 2);
  assert.equal(writes[0].body.expectedCount, 1);
  assert.equal(writes[0].body.expectedPath, '');
  assert.equal(writes[0].body.filename, 'eg_测试记录_L1-001_exp-003.txt');
});

test('cancelling the filename prompt does not save and preserves editor contents', async () => {
  const { context, writes } = createEditor();
  context.explanationText.value = '保留草稿';
  context.window.prompt = () => null;
  await context.saveMaterial('explanation');
  assert.equal(writes.length, 0);
  assert.equal(context.explanationText.value, '保留草稿');
});
