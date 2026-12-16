import { BLACK, RED, createGame, createInitialBoard, getEngineHistory, getGameStatus, isTerminalGameStatus, getLegalMoves, getPieceLabel, makeMove, undoMove, redoMove, parseFen, toFen } from '../core.mjs';
import { PUZZLE_BANK_BASE, loadPuzzleBank, renderPuzzleBank } from '../shared/puzzle-bank.mjs';
import { mountBoardControlPanel } from '../shared/board-control-panel.mjs';
import { createBoardAudio } from '../shared/board-audio.mjs';
import { getLessonMoveFeedback } from '../shared/lesson-move-feedback.mjs';
import { buildNotationPlayback } from '../shared/notation-playback.mjs';
import { formatRecordedNotation, formatSolutionNotation } from '../shared/recorded-notation.mjs';
import {
  appendStandardPositionMark,
  createStandardBoardArtwork,
  createStandardPieceElement,
  isCannonStartPosition,
  isPawnStartPosition,
  placeStandardIntersection
} from '../board-standard.mjs';
import { applyBoardStyle, onBoardStyleChange } from '../board-style.mjs';
import { getCoursePuzzleLevel } from '../academy/course-puzzle-levels.mjs';
import { findPositionDuplicates } from '../shared/position-duplicates.mjs';
import { CLASSIFICATION_GROUPS, validClassification } from '../academy/classification.mjs';
import { fetchClassificationGroups, mutateClassificationCatalog } from '../shared/classification-catalog.mjs';
import { selectAttackingPuzzles } from '../academy/attacking/attacking-catalog.mjs';
import { selectTacticsPuzzles } from '../academy/tactics/tactics-catalog.mjs';
import { selectOpeningPuzzles } from '../academy/opening/opening-catalog.mjs';
import { OPENING_KNOWLEDGE_CATEGORIES, OPENING_THINKING_GROUPS } from '../academy/opening/opening-catalog.mjs';
import { parsePuzzleName } from './puzzle-name.mjs';
import { describeLocalServiceError, readServiceResponse } from './service-response.mjs';
import { formatPuzzleClassification } from './classification-label.mjs';
import { loadEngineSettings } from '../shared/engine-settings.mjs';

applyBoardStyle();
onBoardStyleChange(() => {});

const boardElement = document.getElementById('geneBoard');
const statusText = document.getElementById('rootGeneStatus');
const geneName = document.getElementById('geneName');
const paletteButtons = [...document.querySelectorAll('.piece-palette-item')];
const firstMoverButton = document.getElementById('firstMoverButton');
const rootSaveButton = document.getElementById('rootGeneFooterSave');
const geneType = document.getElementById('geneType');
const geneLevel = document.getElementById('geneLevel');
const geneGroup = document.getElementById('geneGroup');
const geneCategory = document.getElementById('geneCategory');
const openingSection = document.getElementById('openingSection');
const openingSectionField = document.getElementById('openingSectionField');
const comprehensivePhase = document.getElementById('comprehensivePhase');
const comprehensiveSection = document.getElementById('comprehensiveSection');
const bankTree = document.getElementById('bankTree');
const bankSearch = document.getElementById('bankSearch');
const TYPES = { endgame: { prefix: 'eg', label: '残局基础' }, attacking: { prefix: 'at', label: '基本攻杀' }, tactics: { prefix: 'tac', label: '基本战术' }, opening: { prefix: 'oc', label: '开局' }, comprehensive: { prefix: 'comp', label: '综合运用' } };
let classificationGroups = Object.fromEntries(Object.entries(CLASSIFICATION_GROUPS).map(([family, groups]) => [
  family, Object.fromEntries(Object.entries(groups).map(([group, categories]) => [group, [...categories]]))
]));

let board = createInitialBoard();
let turn = RED;
let selectedPalettePiece = null;
let pendingPlacementTimer;
let pendingPlacement;
let selectedSavedId = '';
let selectedPuzzleId = '';
const bankBranchState = new Map();
let replacementTarget = null;
let bankManifest = null;
let paletteSide = RED;
let puzzleLoadToken = 0;
let positionCheckToken = 0;
let selectedBoardSquare = null;
let resetFen = toFen(createGame({ board, turn }));
let resetBoardSide = RED;
let game = createGame({ board, turn });
let gameOriginFen = resetFen;
let mode = 'manual';
let humanSide = RED;
let running = false;
let engineThinking = false;
let engineToken = 0;
let engineAbort;
let engineTimer;
let legalTargets = [];
let loadingPuzzle = false;
let materialPuzzle = null;
let materialFen = '';
let materialToken = 0;
let materialMutationPending = false;
let recording = false;
let recordingFen = '';
let recordingStart = 0;
let draftMaterialFen = '';
const loadedMaterialFiles = { solution: '', explanation: '' };
const savedMaterialContents = { solution: '', explanation: '' };
const PUZZLE_RELOAD_KEY = 'rootgene-puzzle-reload';
let notationPlayback = null;
let playbackStep = 0;
let playbackTimer;
let playbackSnapshot = null;
const solutionText = document.getElementById('solutionText');
const explanationText = document.getElementById('explanationText');
const solutionStatus = document.getElementById('solutionStatus');
const explanationStatus = document.getElementById('explanationStatus');
const recordButton = document.getElementById('recordButton');
const solutionVariant = document.getElementById('solutionVariant');
const materialDialog = document.getElementById('materialListDialog');
const materialList = document.getElementById('materialList');
const helpDialog = document.getElementById('rootGeneHelpDialog');
document.getElementById('rootGeneHelpButton').addEventListener('click', () => helpDialog.showModal());
helpDialog.addEventListener('keydown', event => {
  if (event.key === 'Escape') helpDialog.close();
});

const panel = mountBoardControlPanel(document.getElementById('geneBoardToolbar'), {
  mode,
  onModeChange: switchMode,
  onAction: handleControl
});
panel.setVoice(false);
const audio = createBoardAudio(panel, {
  explanation: explanationText,
  onPause() { cancelEngine(); renderBoard(); },
  onStatus: message => setStatus(message, 'warning')
});
recordButton.addEventListener('click', toggleRecording);
document.getElementById('saveSolutionButton').addEventListener('click', () => saveMaterial('solution'));
document.getElementById('saveExplanationButton').addEventListener('click', () => saveMaterial('explanation'));
solutionVariant.addEventListener('change', () => {
  if (solutionVariant.value !== '') loadSelectedAnswer(Number(solutionVariant.value));
});
solutionText.addEventListener('input', () => {
  cancelEngine();
  exitNotationPlayback();
  updateBoardControls();
});
for (const kind of ['solution', 'explanation']) {
  document.getElementById(kind === 'solution' ? 'loadSolutionButton' : 'loadExplanationButton')
    .addEventListener('click', () => showMaterialList(kind));
}

boardElement.addEventListener('click', handleBoardClick);
boardElement.addEventListener('dblclick', handleBoardDoubleClick);
boardElement.addEventListener('keydown', handleBoardKeyDown);
paletteButtons.forEach(button => button.addEventListener('click', () => selectPalettePiece(button)));
firstMoverButton.addEventListener('click', toggleFirstMover);
document.getElementById('savePositionButton').addEventListener('click', savePuzzle);
document.getElementById('deletePuzzleButton').addEventListener('click', deletePuzzle);
rootSaveButton.addEventListener('click', savePuzzle);
document.getElementById('checkPositionButton').addEventListener('click', checkPosition);
document.getElementById('clearPositionButton').addEventListener('click', clearPosition);
for (const button of document.querySelectorAll('[data-palette-side]')) {
  button.addEventListener('click', () => {
    paletteSide = button.dataset.paletteSide;
    selectedBoardSquare = null;
    selectedPalettePiece = null;
    renderPalette();
    renderBoard();
    setStatus(`已切换为${paletteSide === RED ? '红方' : '黑方'}，请选择棋子。`, 'ready');
  });
}
geneType.addEventListener('change', () => {
  changeGeneSelection();
  populateGroups();
  syncComprehensiveControls();
  syncOpeningControls();
});
geneLevel.addEventListener('change', changeGeneSelection);
openingSection.addEventListener('change', updateNameFormat);
geneGroup.addEventListener('change', () => {
  if (geneType.value === 'opening' && geneGroup.value && openingSection.value !== 'both') {
    openingSection.value = geneGroup.value in OPENING_THINKING_GROUPS ? 'practice' : 'observation';
  }
  populateCategories();
  updateNameFormat();
  syncComprehensiveControls();
});
geneCategory.addEventListener('change', syncComprehensiveControls);
bankSearch.addEventListener('input', renderDirectory);
for (const [id, action] of [
  ['addClassificationGroup', 'add-group'],
  ['addClassificationCategory', 'add-category'],
  ['renameClassificationGroup', 'rename-group'],
  ['renameClassificationCategory', 'rename-category'],
  ['deleteClassificationGroup', 'delete-group'],
  ['deleteClassificationCategory', 'delete-category']
]) document.getElementById(id).addEventListener('click', () => manageClassification(action));

renderPalette();
populateGroups();
syncOpeningControls();
updateNameFormat();
renderBoard();
initializePage();

function populateGroups(selected = '') {
  geneGroup.replaceChildren(new Option('请选择组分类', ''));
  const names = Object.keys(classificationGroups[geneType.value] || {});
  if (geneType.value === 'opening') {
    for (const name of Object.keys(OPENING_KNOWLEDGE_CATEGORIES)) {
      if (!names.includes(name)) names.push(name);
    }
  }
  for (const group of names) {
    if (geneType.value === 'opening' && !(group in OPENING_KNOWLEDGE_CATEGORIES)
      && !(group in OPENING_THINKING_GROUPS) && group !== selected) continue;
    geneGroup.add(new Option(group, group));
  }
  geneGroup.value = selected;
  populateCategories();
}

function populateCategories(selected = '') {
  geneCategory.replaceChildren(new Option('请选择子分类', ''));
  for (const category of classificationGroups[geneType.value]?.[geneGroup.value] || []) {
    geneCategory.add(new Option(category, category));
  }
  geneCategory.value = selected;
}

function syncComprehensiveControls() {
  const isPrimary = geneType.value === 'comprehensive';
  comprehensivePhase.disabled = isPrimary;
  document.querySelectorAll('.classification-tools button').forEach(button => { button.disabled = isPrimary; });
  if (isPrimary) comprehensivePhase.value = geneCategory.value;
}

function syncOpeningControls() {
  openingSectionField.hidden = geneType.value !== 'opening';
  updateNameFormat();
}

function openingSectionForPuzzle(item, primary) {
  const sections = item?.lessonSections;
  if (sections?.includes('observation') && sections.includes('practice')) return 'both';
  return sections?.[0] || (primary?.group in OPENING_THINKING_GROUPS ? 'practice' : 'observation');
}

function selectedClassification(existing = null) {
  const primary = { family: geneType.value, group: geneGroup.value, category: geneCategory.value };
  if (!validClassification(primary, classificationGroups)) throw new Error('请选择主分类的组分类和子分类。');
  const related = (existing?.classifications || []).slice(1)
    .filter(entry => entry.family !== 'comprehensive')
    .filter(entry => entry.family !== primary.family || entry.group !== primary.group || entry.category !== primary.category);
  const previous = existing?.classifications?.[0];
  if (primary.family === 'opening' && previous?.family === 'opening'
      && previous.group in OPENING_THINKING_GROUPS
      && (previous.group !== primary.group || previous.category !== primary.category)) {
    related.push(previous);
  }
  if (primary.family === 'opening') {
    const openingClassifications = [primary, ...related].filter(entry => entry.family === 'opening');
    const hasThinking = openingClassifications.some(entry => entry.group in OPENING_THINKING_GROUPS);
    const hasKnowledge = openingClassifications.some(entry => !(entry.group in OPENING_THINKING_GROUPS));
    if (openingSection.value !== 'observation' && !hasThinking) throw new Error('开局思维需要关联六大思维主题之一。');
    if (openingSection.value !== 'practice' && !hasKnowledge) throw new Error('开局知识库需要关联具体开局分类。');
  }
  if (primary.family !== 'comprehensive' && comprehensivePhase.value) {
    related.push({ family: 'comprehensive', group: '综合运用', category: comprehensivePhase.value });
  }
  const unchangedPrimary = existing?.classifications?.[0]
    && ['family', 'group', 'category'].every(key => existing.classifications[0][key] === primary[key])
    && getCoursePuzzleLevel(existing) === geneLevel.value;
  const preserveSections = !['attacking', 'tactics', 'opening'].includes(geneType.value)
    && unchangedPrimary && existing.lessonSections?.length;
  const lessonSections = geneType.value === 'opening'
    ? (openingSection.value === 'both' ? ['observation', 'practice'] : [openingSection.value])
    : preserveSections ? [...existing.lessonSections] : [geneLevel.value === 'L1' ? 'observation' : 'practice'];
  const comprehensiveSections = comprehensiveSection.value === 'both' ? ['observation', 'practice']
    : comprehensiveSection.value ? [comprehensiveSection.value] : null;
  return { classifications: [primary, ...related], lessonSections, comprehensiveSections };
}

async function refreshClassificationGroups(selection = {}) {
  classificationGroups = await fetchClassificationGroups();
  populateGroups(selection.group ?? geneGroup.value);
  if (selection.category !== undefined) populateCategories(selection.category);
  renderDirectory();
}

async function manageClassification(action) {
  const family = geneType.value;
  const group = geneGroup.value;
  const category = geneCategory.value;
  const change = { action, family, group, category };
  if (action === 'add-group') {
    change.group = window.prompt('新组分类名称');
    if (!change.group) return;
    change.category = window.prompt('该组的第一个子分类名称');
    if (!change.category) return;
  } else if (action === 'add-category') {
    if (!group) return setStatus('请先选择组分类。', 'warning');
    change.category = window.prompt(`在“${group}”下新增子分类`);
    if (!change.category) return;
  } else if (action.startsWith('rename-')) {
    const current = action === 'rename-group' ? group : category;
    if (!current) return setStatus(action === 'rename-group' ? '请先选择组分类。' : '请先选择子分类。', 'warning');
    change.name = window.prompt('输入新的分类名称', current);
    if (!change.name || change.name === current) return;
  } else {
    const current = action === 'delete-group' ? group : category;
    if (!current) return setStatus(action === 'delete-group' ? '请先选择组分类。' : '请先选择子分类。', 'warning');
    if (!window.confirm(`删除“${current}”？若仍有棋局关联，系统会阻止删除。`)) return;
  }
  try {
    const groups = await mutateClassificationCatalog(change);
    classificationGroups = groups;
    const nextGroup = action === 'rename-group' ? change.name : group;
    const nextCategory = action === 'rename-category' ? change.name : category;
    populateGroups(groups[family][nextGroup] ? nextGroup : '');
    populateCategories(groups[family][nextGroup]?.includes(nextCategory) ? nextCategory : '');
    await loadCustomBank();
    if (materialPuzzle && bankManifest) {
      const current = bankManifest.categories.flatMap(entry => entry.items).find(item => item.id === materialPuzzle.id);
      if (current) materialPuzzle = current;
    }
    setStatus('分类目录已更新，并同步到题库目录和教学分类。', 'success');
  } catch (error) {
    setStatus(`分类维护失败：${error.message}`, 'error');
  }
}

function inferClassification(category, item) {
  if (item.classifications?.length) {
    return item.classifications.find(entry => validClassification(entry, classificationGroups)) || null;
  }
  const family = category.family;
  if (family === 'endgame') {
    const groups = { rook: '车', horse: '马', cannon: '炮', pawn: '兵卒' };
    const group = groups[category.key.split('/').at(-1)] || '组合';
    return { family, group, category: '' };
  }
  const selector = { attacking: selectAttackingPuzzles, tactics: selectTacticsPuzzles, opening: selectOpeningPuzzles }[family];
  if (!selector) return null;
  for (const [group, names] of Object.entries(classificationGroups[family] || {})) {
    for (const name of names) {
      if (selector(bankManifest, name).some(puzzle => puzzle.id === item.id)) return { family, group, category: name };
    }
  }
  return null;
}

function renderBoard() {
  cancelPendingPlacement();
  const feedback = mode === 'manual' && !recording ? null : getLessonMoveFeedback(game);
  const finished = feedback && isTerminalGameStatus(feedback.state);
  if (finished) {
    running = false;
    panel.setPlaying(false);
  }
  boardElement.replaceChildren(createStandardBoardArtwork('gene-grid-svg xiangqi-grid-svg'));
  for (let row = 0; row < board.length; row += 1) {
    for (let col = 0; col < board[row].length; col += 1) {
      const piece = board[row][col];
      const square = document.createElement('button');
      square.type = 'button';
      square.className = 'xiangqi-intersection gene-intersection';
      placeStandardIntersection(square, row, col);
      square.dataset.row = String(row);
      square.dataset.col = String(col);
      square.setAttribute('role', 'gridcell');
      square.setAttribute('aria-label', piece
        ? `${piece === piece.toUpperCase() ? '红方' : '黑方'}${getPieceLabel(piece)}，第 ${row + 1} 行第 ${col + 1} 路`
        : `空位，第 ${row + 1} 行第 ${col + 1} 路`);
      const selected = selectedBoardSquare?.row === row && selectedBoardSquare?.col === col;
      square.setAttribute('aria-selected', String(selected));
      if (selected) square.classList.add('board-piece-selected');
      if (mode === 'manual' && !recording && (selectedPalettePiece || selectedBoardSquare) && !piece) square.classList.add('palette-target');
      if ((mode !== 'manual' || recording) && legalTargets.some(target => target.row === row && target.col === col)) square.classList.add('palette-target');
      if (feedback?.capture?.row === row && feedback.capture.col === col) square.classList.add('gene-capture');
      if (piece && piece === feedback?.checkedKing) square.classList.add('gene-check');
      if (piece && piece === feedback?.losingKing) square.classList.add('gene-loser');
      if (piece?.toUpperCase() === 'K' && feedback?.state.winner && piece !== feedback.losingKing) square.classList.add('gene-winner');
      if (isCannonStartPosition(row, col)) appendStandardPositionMark(square, row, col, 'cannon-marker');
      if (isPawnStartPosition(row, col)) appendStandardPositionMark(square, row, col, 'pawn-marker');
      if (piece) square.append(createStandardPieceElement(piece, getPieceLabel(piece), 'gene-piece'));
      boardElement.append(square);
    }
  }
  document.querySelector('.gene-side-label').textContent = finished
    ? (feedback.state.type === 'invalid' ? '局面无效' : '棋局已结束')
    : `${turn === RED ? '红方' : '黑方'}走棋`;
  updateBoardControls(Boolean(finished));
  if (recording) updateRecording();
}

function updateBoardControls(finished) {
  if (finished === undefined) {
    const feedback = mode === 'manual' && !recording ? null : getLessonMoveFeedback(game);
    finished = Boolean(feedback && isTerminalGameStatus(feedback.state));
  }
  for (const square of boardElement.querySelectorAll('.gene-intersection')) {
    square.disabled = loadingPuzzle || ((mode !== 'manual' || recording)
      && (finished || engineThinking || mode === 'ai-ai' || (mode === 'human-ai' && game.turn !== humanSide)));
  }
  const canPlayNotation = mode === 'manual' && !recording && Boolean(solutionText.value.trim());
  panel.controls.play.disabled = loadingPuzzle || (mode === 'manual' ? !canPlayNotation : finished);
  panel.controls.undo.disabled = (playbackSnapshot ? playbackStep === 0 : !game.history.length) || engineThinking || loadingPuzzle;
  panel.controls.redo.disabled = (playbackSnapshot ? playbackStep === notationPlayback.moves.length : !canPlayNotation && !game.redoStack.length) || engineThinking || loadingPuzzle;
  panel.setPlaying(running);
}

function handleBoardClick(event) {
  if (playbackSnapshot) {
    cancelEngine();
    exitNotationPlayback();
    setStatus('已退出棋谱演示，恢复演示前局面，可继续摆棋。', 'ready');
    return;
  }
  const square = event.target.closest('.gene-intersection');
  if (!square) return;
  const row = Number(square.dataset.row);
  const col = Number(square.dataset.col);
  if (loadingPuzzle) return;
  if (mode !== 'manual' || recording) {
    handlePlaySquare({ row, col });
    return;
  }
  if (event.detail > 1) return;
  cancelPendingPlacement();
  const currentPiece = board[row][col];
  if (currentPiece && !selectedBoardSquare) {
    selectedPalettePiece = null;
    renderPalette();
  }
  if (!selectedPalettePiece) {
    if (!selectedBoardSquare) {
      if (!currentPiece) {
        setStatus('请先点击棋盘上的棋子，或从左侧棋子面板选择棋子。', 'warning');
        return;
      }
      selectedBoardSquare = { row, col };
      setStatus(`已选择${turnName(currentPiece)}${getPieceLabel(currentPiece)}，点击目标位置摆放，双击移除。`, 'ready');
    } else if (selectedBoardSquare.row === row && selectedBoardSquare.col === col) {
      selectedBoardSquare = null;
      setStatus('已取消棋子选择。', 'ready');
    } else {
      if (currentPiece?.toUpperCase() === 'K') {
        setStatus('不能覆盖将帅，请选择其它位置；移动将帅时请先选中将帅。', 'warning');
        return;
      }
      const place = () => {
        const piece = board[selectedBoardSquare.row][selectedBoardSquare.col];
        board[selectedBoardSquare.row][selectedBoardSquare.col] = null;
        board[row][col] = piece;
        selectedBoardSquare = null;
        markDirty(`${turnName(piece)}${getPieceLabel(piece)}已摆放到第 ${row + 1} 行第 ${col + 1} 路。`);
        renderBoard();
      };
      if (currentPiece && event.detail !== 0) {
        // Defer replacement so a double-click can remove the destination piece instead.
        pendingPlacement = place;
        pendingPlacementTimer = setTimeout(flushPendingPlacement, 500);
      } else {
        place();
      }
      return;
    }
    updateEditorSelection();
    return;
  }
  if (selectedPalettePiece.toUpperCase() === 'K') {
    for (const rank of board) {
      for (let col = 0; col < rank.length; col += 1) if (rank[col] === selectedPalettePiece) rank[col] = null;
    }
  }
  board[row][col] = selectedPalettePiece;
  markDirty(`${turnName(selectedPalettePiece)}${getPieceLabel(selectedPalettePiece)}已放置。`);
  renderBoard();
}

function cancelPendingPlacement() {
  clearTimeout(pendingPlacementTimer);
  pendingPlacementTimer = undefined;
  pendingPlacement = undefined;
}

function flushPendingPlacement() {
  const place = pendingPlacement;
  cancelPendingPlacement();
  if (place) place();
}

function updateEditorSelection() {
  for (const square of boardElement.querySelectorAll('.gene-intersection')) {
    const row = Number(square.dataset.row);
    const col = Number(square.dataset.col);
    const selected = selectedBoardSquare?.row === row && selectedBoardSquare?.col === col;
    square.setAttribute('aria-selected', String(Boolean(selected)));
    square.classList.toggle('board-piece-selected', Boolean(selected));
    square.classList.toggle('palette-target', Boolean((selectedPalettePiece || selectedBoardSquare) && !board[row][col]));
  }
}

function removeEditorPiece(row, col) {
  const piece = board[row][col];
  if (!piece) return;
  cancelPendingPlacement();
  board[row][col] = null;
  selectedBoardSquare = null;
  selectedPalettePiece = null;
  renderPalette();
  markDirty(`已移除${turnName(piece)}${getPieceLabel(piece)}。`);
  renderBoard();
}

function handleBoardDoubleClick(event) {
  if (playbackSnapshot) return;
  if (loadingPuzzle || mode !== 'manual' || recording) return;
  const square = event.target.closest('.gene-intersection');
  if (!square) return;
  removeEditorPiece(Number(square.dataset.row), Number(square.dataset.col));
}

function handleBoardKeyDown(event) {
  if (playbackSnapshot) return;
  if (loadingPuzzle || mode !== 'manual' || recording || !['Delete', 'Backspace'].includes(event.key)) return;
  const square = event.target.closest('.gene-intersection');
  if (!square || !selectedBoardSquare
    || Number(square.dataset.row) !== selectedBoardSquare.row || Number(square.dataset.col) !== selectedBoardSquare.col) return;
  event.preventDefault();
  removeEditorPiece(selectedBoardSquare.row, selectedBoardSquare.col);
}

function prepareBoardEditing() {
  if (loadingPuzzle) {
    puzzleLoadToken += 1;
    materialToken += 1;
    loadingPuzzle = false;
    solutionStatus.textContent = '棋局载入已中断，请重新载入并核对棋谱。';
    explanationStatus.textContent = '棋局载入已中断，请重新载入并核对解说。';
  }
  const wasRecording = recording;
  if (wasRecording) {
    stopRecording();
    cancelEngine();
    audio.stop();
    solutionStatus.textContent = '记录已结束，棋谱内容已保留；修改局面后请核对棋谱。';
  }
  if (mode !== 'manual') switchMode('manual');
  return wasRecording;
}

function selectPalettePiece(button) {
  const wasRecording = prepareBoardEditing();
  exitNotationPlayback();
  cancelPendingPlacement();
  selectedBoardSquare = null;
  selectedPalettePiece = selectedPalettePiece === button.dataset.pieceCode ? null : button.dataset.pieceCode;
  renderPalette();
  const message = selectedPalettePiece ? `已选择${turnName(selectedPalettePiece)}${getPieceLabel(selectedPalettePiece)}，点击棋盘交叉点放置。` : '已取消棋子选择。';
  setStatus(`${wasRecording ? '已结束记录；' : ''}${message}`, 'ready');
  renderBoard();
}

function toggleFirstMover() {
  if (recording && game.history.length !== recordingStart) {
    setStatus('已有记录的着法，请先结束记录，再修改先手。', 'warning');
    return;
  }
  const keepRecording = recording;
  if (keepRecording) {
    cancelEngine();
    audio.stop();
    if (mode !== 'manual') switchMode('manual');
    clearSelection();
  } else {
    prepareBoardEditing();
  }
  exitNotationPlayback();
  turn = turn === RED ? BLACK : RED;
  firstMoverButton.textContent = `先手：${turn === RED ? '红方' : '黑方'}`;
  markDirty(`已切换为${turn === RED ? '红方' : '黑方'}先行。`, keepRecording);
  renderBoard();
}

function clearPosition() {
  exitNotationPlayback();
  invalidateMaterials();
  selectedSavedId = '';
  selectedPuzzleId = '';
  comprehensivePhase.value = '';
  comprehensiveSection.value = '';
  syncComprehensiveControls();
  cancelEngine();
  audio.stop();
  puzzleLoadToken += 1;
  loadingPuzzle = false;
  selectedBoardSquare = null;
  board = Array.from({ length: 10 }, () => Array(9).fill(null));
  board[9][4] = 'K';
  board[0][4] = 'k';
  selectedPalettePiece = null;
  renderPalette();
  markDirty('棋盘已清空，仅保留红帅与黑将。');
  renderBoard();
}

function resetPosition() {
  exitNotationPlayback();
  stopRecording();
  cancelEngine();
  audio.stop();
  loadingPuzzle = false;
  puzzleLoadToken += 1;
  const position = parseFen(resetFen);
  board = position.board;
  turn = position.turn;
  panel.setSide(resetBoardSide);
  humanSide = resetBoardSide;
  game = createGame({ board, turn });
  gameOriginFen = resetFen;
  legalTargets = [];
  selectedBoardSquare = null;
  selectedPalettePiece = null;
  firstMoverButton.textContent = `先手：${turn === RED ? '红方' : '黑方'}`;
  renderPalette();
  renderBoard();
  setStatus('已恢复到载入时的局面与先手，未修改题库文件。', 'ready');
}

function validateBoard(fenInput) {
  const position = fenInput ? parseFen(fenInput) : { board, turn };
  const count = Object.create(null);
  for (const row of position.board) {
    for (const piece of row) if (piece) count[piece] = (count[piece] || 0) + 1;
  }
  if (count.K !== 1 || count.k !== 1) throw new Error('棋局必须恰好有一枚红帅和一枚黑将。');
  const limits = { K: 1, A: 2, E: 2, H: 2, R: 2, C: 2, P: 5 };
  for (const [piece, maximum] of Object.entries(limits)) {
    if ((count[piece] || 0) > maximum || (count[piece.toLowerCase()] || 0) > maximum) {
      throw new Error(`${getPieceLabel(piece)}每方最多 ${maximum} 枚。`);
    }
  }
  const state = createGame(position);
  const fen = toFen(state);
  if (!/^.+ [wb] - - 0 1$/.test(fen)) throw new Error('局面 FEN 生成失败。');
  return { fen, counts: count, state };
}

async function checkPositionDuplicates(fen, excludeId = '', expectedBoardFen = fen) {
  if (!bankManifest) throw new Error('题库目录尚未载入。');
  const selectedId = selectedSavedId;
  const loadToken = puzzleLoadToken;
  const token = ++positionCheckToken;
  const results = document.getElementById('positionMatches');
  results.textContent = '正在检查局面…';
  const latestManifest = await loadPuzzleBank();
  const matches = await findPositionDuplicates(fen, latestManifest, async file => {
    const response = await fetch(`${PUZZLE_BANK_BASE}${file}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`读取 ${file} 失败 (${response.status})`);
    return response.text();
  }, excludeId);
  if (token !== positionCheckToken || loadingPuzzle || puzzleLoadToken !== loadToken
    || validateBoard().fen !== expectedBoardFen || selectedSavedId !== selectedId) {
    throw new Error('局面或已选棋局在检查期间发生变化，请重新检查。');
  }
  results.replaceChildren();
  const summary = document.createElement('p');
  summary.textContent = matches.length ? `找到 ${matches.length} 个相同或相似局面：` : '未发现相同或相似局面。';
  results.append(summary);
  for (const { category, item, exact } of matches) {
    const row = document.createElement('div');
    const button = document.createElement('button');
    button.type = 'button';
    const classification = formatPuzzleClassification(category, item, inferClassification, Object.fromEntries(
      Object.entries(TYPES).map(([family, type]) => [family, type.label])
    ));
    button.textContent = `${exact ? '相同局面' : '行棋方不同'}：${classification} · ${item.title} · ${item.id}`;
    button.setAttribute('aria-label', `载入${exact ? '相同' : '行棋方不同'}局面：${classification} · ${item.title} · ${item.id}`);
    button.title = `点击载入 ${item.id}`;
    button.addEventListener('click', () => reloadForPuzzle(category, item));
    row.append(button);
    if (exact) {
      const replace = document.createElement('button');
      replace.type = 'button';
      replace.textContent = replacementTarget?.id === item.id ? '已选为替换对象' : '选为替换对象';
      replace.addEventListener('click', () => {
        replacementTarget = { id: item.id, title: item.title, fen };
        for (const other of results.querySelectorAll('[data-replace-id]')) {
          other.textContent = other.dataset.replaceId === item.id ? '已选为替换对象' : '选为替换对象';
        }
        setStatus(`已选择替换 ${item.id}；棋盘和输入内容不变。`, 'ready');
      });
      replace.dataset.replaceId = item.id;
      row.append(replace);
    }
    results.append(row);
  }
  results.scrollIntoView({ block: 'nearest' });
  return matches;
}

async function checkPosition() {
  flushPendingPlacement();
  let token = positionCheckToken;
  try {
    const pending = checkPositionDuplicates(validateBoard().fen);
    token = positionCheckToken;
    const matches = await pending;
    setStatus(`局面检查完成：找到 ${matches.length} 个相同或相似局面。`, 'success');
  } catch (error) {
    if (token !== positionCheckToken) return;
    document.getElementById('positionMatches').textContent = `查重失败：${error.message}`;
    setStatus(`局面查重失败：${error.message}`, 'error');
  }
}

async function savePuzzle() {
  flushPendingPlacement();
  setBusy(true);
  try {
    await savePuzzleWhileBusy(draftMaterialFen || (playbackSnapshot ? playbackSnapshot.fen : ''));
  } finally {
    setBusy(false);
  }
}

async function deletePuzzle() {
  if (!selectedPuzzleId || !materialPuzzle || selectedPuzzleId !== materialPuzzle.id) {
    setStatus('请先从题库目录载入要删除的棋局。', 'warning');
    return;
  }
  const { id, title } = materialPuzzle;
  if (!window.confirm(`删除棋局：${title}\n编号：${id}\n\n将删除题库记录及专属的局面、棋谱、解说等文件；共用文件保留。当前未保存的编辑也将清空。此操作不可撤销，确定删除吗？`)) return;
  setBusy(true);
  try {
    const response = await fetch(`http://localhost:8787/api/v1/chinese-chess/root-gene/puzzle/${encodeURIComponent(id)}`, {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expectedTitle: title, expectedFen: materialFen })
    });
    const result = await readServiceResponse(response, '删除棋局失败');
    clearPosition();
    geneName.value = '';
    updateNameFormat();
    if (!await loadCustomBank()) {
      setStatus(`已删除 ${id}，但目录刷新失败，请刷新页面。`, 'warning');
      return;
    }
    setStatus(`已删除 ${id}，清理 ${result.deletedFiles} 个专属文件。${result.sharedFiles ? '共用文件已保留。' : ''}`, 'success');
  } catch (error) {
    setStatus(`删除失败：${error.message}`, 'error');
  } finally {
    setBusy(false);
  }
}

async function savePuzzleWhileBusy(materialStartFen = '') {
  cancelEngine();
  audio.stop();
  let position;
  const currentBoardFen = toFen(createGame({ board, turn }));
  try { position = validateBoard(materialStartFen); }
  catch (error) { setStatus(error.message, 'error'); return; }
  const nameInput = geneName.value.trim();
  let name;
  try { name = parsePuzzleName(nameInput, TYPES[geneType.value].prefix, geneLevel.value, materialPuzzle?.title); }
  catch (error) { setStatus(error.message, 'error'); return; }
  const { title } = name;
  let classification;
  const existing = replacementTarget
    ? bankManifest?.categories.flatMap(category => category.items).find(item => item.id === replacementTarget.id)
    : selectedPuzzleId ? materialPuzzle : null;
  try { classification = selectedClassification(existing); }
  catch (error) { setStatus(error.message, 'error'); return; }
  let confirmedDuplicateIds = [];
  try {
    if (!await loadCustomBank()) throw new Error('无法刷新题库目录。');
    if (replacementTarget) {
      if (replacementTarget.fen !== position.fen) throw new Error('局面已改变，请重新检查并选择替换对象。');
      if (!/^[\p{L}\p{N}]+$/u.test(title)) throw new Error('新棋局名称只能包含文字和数字。');
      const target = replacementTarget;
      const id = name.id || await nextPuzzleId(title);
      const matches = await checkPositionDuplicates(position.fen, '', currentBoardFen);
      if (!matches.some(match => match.exact && match.item.id === target.id && match.item.title === target.title)) {
        throw new Error('替换对象已变化，请重新检查。');
      }
      if (validateBoard().fen !== currentBoardFen || geneName.value.trim() !== nameInput) {
        throw new Error('局面或名称在检查期间发生变化，请重新保存。');
      }
      if (!window.confirm(`用 ${id} 替换 ${target.id}？\n棋谱、解说和原文件将保留，其他相同局面不会删除。`)) return;
      const response = await fetch('http://localhost:8787/api/v1/chinese-chess/root-gene/replace', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, title, fen: position.fen, boardSide: panel.getSide(), replaceId: target.id, expectedTitle: target.title, ...classification })
      });
      const result = await readServiceResponse(response, '替换失败');
      replacementTarget = null;
      resetFen = position.fen;
      resetBoardSide = panel.getSide();
      if (!await loadCustomBank()) {
        setStatus(`已替换为 ${result.id}，但目录刷新失败，请刷新页面。`, 'warning');
        return;
      }
      const category = bankManifest.categories.find(entry => entry.items.some(item => item.id === result.id));
      const item = category?.items.find(entry => entry.id === result.id);
      if (!item) throw new Error(`替换已保存，但目录未找到 ${result.id}，请刷新页面。`);
      selectedSavedId = result.id;
      selectedPuzzleId = result.id;
      materialPuzzle = { ...item, rootGene: 'manual' };
      materialFen = position.fen;
      if (!materialStartFen) gameOriginFen = position.fen;
      updateMaterialVersions();
      if (!materialStartFen) await loadMaterials(0);
      setStatus(`已用 ${result.id} 替换 ${result.replacedId}，并按分类和级别加入专题。`, 'success');
      return true;
    }
    if (selectedPuzzleId && materialPuzzle && !selectedSavedId
      && (!materialStartFen || materialStartFen === materialFen)) {
      const previous = materialPuzzle;
      const positionChanged = position.fen !== materialFen;
      const sameIdentity = title === previous.title
        && selectedPuzzleId.startsWith(`${TYPES[geneType.value].prefix}_`)
        && getCoursePuzzleLevel(previous) === geneLevel.value;
      const id = name.id || (sameIdentity ? selectedPuzzleId : await nextPuzzleId(title));
      const matches = await checkPositionDuplicates(position.fen, selectedPuzzleId, currentBoardFen);
      if (validateBoard().fen !== currentBoardFen || geneName.value.trim() !== nameInput) {
        throw new Error('局面或名称在检查期间发生变化，请重新保存。');
      }
      if (matches.some(match => match.exact)
        && !window.confirm('题库中已有相同局面。请先查看匹配结果；确定仍要保存吗？')) return;
      if (!window.confirm(`保存对 ${selectedPuzzleId} 的修改${id !== selectedPuzzleId ? `，编号更新为 ${id}` : ''}？\n原棋谱和解说保留。${positionChanged ? '局面已改变，请检查旧棋谱和解说是否仍然适用。' : ''}`)) return;
      const response = await fetch('http://localhost:8787/api/v1/chinese-chess/root-gene/puzzle', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id, title, fen: position.fen, boardSide: panel.getSide(), updateSourceId: selectedPuzzleId,
          expectedTitle: previous.title, expectedFen: materialFen,
          confirmedDuplicateIds: matches.filter(match => match.exact).map(match => match.item.id), ...classification
        })
      });
      const result = await readServiceResponse(response, '保存原题修改失败');
      selectedPuzzleId = result.id;
      materialPuzzle = result.item;
      materialFen = position.fen;
      resetFen = position.fen;
      resetBoardSide = panel.getSide();
      gameOriginFen = position.fen;
      draftMaterialFen = '';
      updateBoardControls();
      if (!await loadCustomBank()) {
        setStatus(`已修改 ${result.id}，但目录刷新失败，请刷新页面。`, 'warning');
        return true;
      }
      setStatus(`已修改：${result.id}；棋谱、解说和当前棋盘均已保留。${positionChanged ? '请核对材料是否适用。' : ''}`, 'success');
      return true;
    }
    const sameCustom = selectedSavedId && materialPuzzle?.title === title
      && selectedSavedId.startsWith(`${TYPES[geneType.value].prefix}_`)
      && selectedSavedId.includes(`_${geneLevel.value}-`)
      && (!name.id || name.id === selectedSavedId);
    if (!sameCustom && !/^[\p{L}\p{N}]+$/u.test(title)) throw new Error('新棋局名称只能包含文字和数字。');
    const id = sameCustom ? selectedSavedId : name.id || await nextPuzzleId(title);
    if (!sameCustom && bankManifest.categories.some(category => category.items.some(item => item.id === id))) {
      throw new Error(`编号 ${id} 已存在，请更换序号或载入原棋局。`);
    }
    if (sameCustom && position.fen !== materialFen
      && (materialPuzzle.solutions?.length || materialPuzzle.explanations?.length)
      && !window.confirm('修改局面会删除此手工棋局的旧棋谱和解说，请先备份。确定继续吗？')) return;
    const matches = await checkPositionDuplicates(position.fen, selectedSavedId || '', currentBoardFen);
    if (validateBoard().fen !== currentBoardFen || geneName.value.trim() !== nameInput) {
      throw new Error('局面或名称在检查期间发生变化，请重新保存。');
    }
    if (!sameCustom && classification.classifications[0].family === 'opening') {
      const primary = classification.classifications[0];
      const repeated = matches.find(match => match.exact && match.item.title === title
        && match.item.classifications?.[0]?.family === primary.family
        && match.item.classifications[0].group === primary.group
        && match.item.classifications[0].category === primary.category);
      if (repeated) throw new Error(`开局 ${repeated.item.id} 已存在，请点击下方匹配结果载入后修改。`);
    }
    if (matches.some(match => match.exact)
      && !window.confirm('题库中已有相同局面。请先查看匹配结果；确定仍要保存吗？')) return;
    confirmedDuplicateIds = matches.filter(match => match.exact).map(match => match.item.id);
    const updatingIdentity = Boolean(selectedSavedId && !sameCustom);
    if (updatingIdentity
      && !window.confirm(`将 ${selectedSavedId} 更新为 ${id}，旧编号将从题库移除，棋谱和解说保留。${position.fen !== materialFen ? '\n局面已改变，请检查旧棋谱和解说是否仍然适用。' : ''}\n确定继续吗？`)) return;
    setStatus('正在保存到中国象棋题库…', 'ready');
    const response = await fetch('http://localhost:8787/api/v1/chinese-chess/root-gene/puzzle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id, title, fen: position.fen, boardSide: panel.getSide(), updateExisting: Boolean(sameCustom), confirmedDuplicateIds, ...classification,
        ...(updatingIdentity ? { updateCustomId: selectedSavedId, expectedTitle: materialPuzzle.title, expectedFen: materialFen } : {})
      })
    });
    const result = await readServiceResponse(response, '保存棋局失败');
    const previousMaterial = materialPuzzle;
    selectedSavedId = result.id;
    selectedPuzzleId = result.id;
    materialPuzzle = { ...result.item, id: result.id, rootGene: 'manual' };
    for (const key of ['solutions', 'explanations']) materialPuzzle[key] = (result.item[key] || []).map(file => `endgame/L1/${file}`);
    if (updatingIdentity) {
      for (const [kind, key] of [['solution', 'solutions'], ['explanation', 'explanations']]) {
        const index = previousMaterial[key]?.indexOf(loadedMaterialFiles[kind]) ?? -1;
        if (index >= 0) loadedMaterialFiles[kind] = materialPuzzle[key][index];
      }
    }
    materialFen = position.fen;
    resetFen = position.fen;
    resetBoardSide = panel.getSide();
    stopRecording();
    if (!materialStartFen) {
      gameOriginFen = position.fen;
      draftMaterialFen = '';
    }
    updateBoardControls();
    updateMaterialVersions();
    if (!await loadCustomBank()) {
      setStatus(`已保存 ${result.id}，但目录刷新失败，请刷新页面。`, 'warning');
      return true;
    }
    setStatus(result.warning || `已${updatingIdentity ? '更新' : '保存'}：${result.id} · 已按分类和级别加入专题。`, result.warning ? 'warning' : 'success');
    return true;
  } catch (error) {
    setStatus(`未保存：${error.message || '无法连接本地题库服务。'}`, 'error');
  }
}

async function nextPuzzleId(title) {
  const stem = `${TYPES[geneType.value].prefix}_${title}_${geneLevel.value}-`;
  const response = await fetch('http://localhost:8787/api/v1/chinese-chess/root-gene/next-id', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stem })
  });
  const result = await readServiceResponse(response, '无法生成编号');
  return result.id;
}

async function loadCustomBank() {
  try {
    bankManifest = await loadPuzzleBank();
    renderDirectory();
    return true;
  } catch (error) {
    setStatus(error.message || '题库清单载入失败。', 'error');
    document.getElementById('bankSummary').textContent = error.message;
    return false;
  }
}

async function initializePage() {
  let state;
  try {
    const stored = sessionStorage.getItem(PUZZLE_RELOAD_KEY);
    if (stored) {
      sessionStorage.removeItem(PUZZLE_RELOAD_KEY);
      const saved = JSON.parse(stored);
      if (!saved || typeof saved.id !== 'string' || typeof saved.categoryKey !== 'string'
        || typeof saved.family !== 'string' || typeof saved.search !== 'string'
        || !Number.isFinite(saved.scrollTop) || !Array.isArray(saved.branches)
        || !saved.branches.every(entry => Array.isArray(entry) && entry.length === 2
          && typeof entry[0] === 'string' && typeof entry[1] === 'boolean')) throw new Error('保存的棋局状态无效。');
      state = saved;
      bankSearch.value = state.search;
      for (const [key, open] of state.branches) bankBranchState.set(key, open);
      setBusy(true);
    }
  } catch (error) {
    setStatus(`无法恢复棋局：${error.message}`, 'error');
  }
  try {
    const [bankLoaded, classificationError] = await Promise.all([
      loadCustomBank(),
      refreshClassificationGroups().then(() => null, error => error)
    ]);
    if (!state || !bankLoaded) {
      if (classificationError) setStatus(`分类目录载入失败：${classificationError.message}`, 'error');
      return;
    }
    const category = bankManifest.categories.find(entry => entry.key === state.categoryKey
      && entry.family === state.family && entry.items.some(item => item.id === state.id));
    if (!category) throw new Error(`题库中未找到棋局 ${state.id}。`);
    await loadSavedPuzzle(category, category.items.find(item => item.id === state.id));
    bankTree.scrollTop = state.scrollTop;
    if (classificationError) setStatus(`分类目录载入失败：${classificationError.message}；请重新载入棋局并检查分类。`, 'error');
  } catch (error) {
    setStatus(`无法恢复棋局：${error.message}`, 'error');
  } finally {
    if (state) setBusy(false);
  }
}

function reloadForPuzzle(category, item) {
  const changedBoard = toFen(createGame({ board, turn })) !== resetFen || panel.getSide() !== resetBoardSide;
  const changedMaterials = solutionText.value !== savedMaterialContents.solution
    || explanationText.value !== savedMaterialContents.explanation;
  const savedPhase = materialPuzzle?.classifications?.find(entry => entry.family === 'comprehensive')?.category || '';
  const savedSections = materialPuzzle?.comprehensiveSections;
  const savedSection = savedSections?.length === 2 ? 'both' : savedSections?.[0] || '';
  const changedComprehensive = comprehensivePhase.value !== savedPhase || comprehensiveSection.value !== savedSection;
  const changedOpeningSection = materialPuzzle?.classifications?.[0]?.family === 'opening'
    && openingSection.value !== openingSectionForPuzzle(materialPuzzle, materialPuzzle.classifications[0]);
  if ((changedBoard || changedMaterials || changedComprehensive || changedOpeningSection)
    && !window.confirm(`载入 ${item.title || item.id} 将刷新页面，未保存的局面、分类、棋谱和解说会丢失。确定继续吗？`)) return;
  for (const branch of bankTree.querySelectorAll('details')) {
    bankBranchState.set(directoryBranchKey(branch), branch.open);
  }
  try {
    sessionStorage.setItem(PUZZLE_RELOAD_KEY, JSON.stringify({
      id: item.id, categoryKey: category.key, family: category.family,
      search: bankSearch.value, branches: [...bankBranchState], scrollTop: bankTree.scrollTop
    }));
    window.location.reload();
  } catch (error) {
    setStatus(`无法刷新页面并载入棋局：${error.message}`, 'error');
  }
}

async function loadSavedPuzzle(category, item) {
  if (toFen(createGame({ board, turn })) !== resetFen
    && !window.confirm(`载入 ${item.title || item.id} 将替换当前棋盘，未保存的局面会丢失。确定继续吗？`)) return;
  positionCheckToken += 1;
  replacementTarget = null;
  document.getElementById('positionMatches').replaceChildren();
  invalidateMaterials();
  cancelEngine();
  audio.stop();
  loadingPuzzle = true;
  renderBoard();
  const token = ++puzzleLoadToken;
  try {
    const response = await fetch(`${PUZZLE_BANK_BASE}${item.fen}`, { cache: 'no-store' });
    if (!response.ok) throw new Error('局面文件载入失败。');
    const position = parseFen(await response.text());
    if (token !== puzzleLoadToken) return;
    board = position.board;
    turn = position.turn;
    resetBoardSide = item.boardSide === BLACK ? BLACK : RED;
    panel.setSide(resetBoardSide);
    humanSide = resetBoardSide;
    game = createGame({ board, turn });
    gameOriginFen = toFen(game);
    legalTargets = [];
    resetFen = toFen(createGame({ board, turn }));
    materialFen = resetFen;
    materialPuzzle = item;
    selectedBoardSquare = null;
    selectedPuzzleId = item.id;
    if (TYPES[category.family]) geneType.value = category.family;
    const level = getCoursePuzzleLevel(item, category.level);
    geneLevel.value = /^L[1-3]$/.test(level) ? level : 'L1';
    selectedSavedId = item.rootGene === 'manual' ? item.id : '';
    const primary = item.classifications?.[0] || inferClassification(category, item);
    if (primary) geneType.value = primary.family;
    openingSection.value = openingSectionForPuzzle(item, primary);
    syncOpeningControls();
    populateGroups(primary?.group);
    populateCategories(primary?.category);
    comprehensivePhase.value = item.classifications?.find(entry => entry.family === 'comprehensive')?.category || '';
    const sections = item.comprehensiveSections;
    comprehensiveSection.value = sections?.length === 2 ? 'both' : sections?.[0] || '';
    syncComprehensiveControls();
    geneName.value = item.title;
    updateNameFormat();
    firstMoverButton.textContent = `先手：${turn === RED ? '红方' : '黑方'}`;
    selectedPalettePiece = null;
    renderPalette();
    renderBoard();
    bankTree.querySelectorAll('[data-puzzle-id]').forEach(button => {
      button.classList.toggle('selected', button.dataset.puzzleId === selectedPuzzleId);
    });
    setStatus(`已载入 ${item.title || item.id}。${!/^L[1-3]$/.test(level) ? '原题未分级；保存时使用左侧所选级别。' : ''}`, 'success');
    updateMaterialVersions();
    await loadMaterials(0);
  } catch (error) {
    if (token !== puzzleLoadToken) return;
    setStatus(error.message || '局面载入失败。', 'error');
  } finally {
    if (token === puzzleLoadToken) {
      loadingPuzzle = false;
      renderBoard();
    }
  }
}

function renderPalette() {
  for (const button of document.querySelectorAll('[data-palette-side]')) {
    button.setAttribute('aria-pressed', String(button.dataset.paletteSide === paletteSide));
  }
  for (const button of paletteButtons) {
    const code = paletteSide === RED ? button.dataset.pieceType : button.dataset.pieceType.toLowerCase();
    button.dataset.pieceCode = code;
    button.setAttribute('aria-label', `${turnName(code)}${getPieceLabel(code)}`);
    button.setAttribute('aria-pressed', String(code === selectedPalettePiece));
    button.classList.toggle('active', code === selectedPalettePiece);
    button.replaceChildren(createStandardPieceElement(code, getPieceLabel(code)));
  }
}

function updateNameFormat() {
  const sectionLabel = geneType.value === 'opening'
    ? (openingSection.value === 'both' ? '开局知识库和开局思维'
      : openingSection.value === 'practice' ? '开局思维' : '开局知识库')
    : (geneLevel.value === 'L1' ? '动态观察' : '操作练习');
  document.getElementById('nameFormat').textContent = `编号：${TYPES[geneType.value].prefix}_名称_${geneLevel.value}-序号；${sectionLabel}`;
}

function changeGeneSelection() {
  updateNameFormat();
}

function renderDirectory() {
  if (!bankManifest) return;
  for (const branch of bankTree.querySelectorAll('details')) {
    bankBranchState.set(directoryBranchKey(branch), branch.open);
  }
  const manifest = {
    ...bankManifest,
    categories: bankManifest.categories.filter(category => TYPES[category.family] || category.family === 'opening')
  };
  bankTree.replaceChildren();
  renderPuzzleBank(bankTree, manifest, bankSearch.value.trim().toLocaleLowerCase(), selectedPuzzleId, reloadForPuzzle);
  for (const branch of bankTree.querySelectorAll('details')) {
    branch.open = bankBranchState.get(directoryBranchKey(branch)) || false;
  }
  document.getElementById('bankSummary').textContent = `${manifest.categories.reduce((total, category) => total + category.items.length, 0)} 个棋局 · 点击目录载入`;
}

function directoryBranchKey(branch) {
  const path = [];
  while (branch && bankTree.contains(branch)) {
    path.unshift(branch.firstElementChild.textContent.replace(/ \(\d+\)$/, ''));
    branch = branch.parentElement.closest('details');
  }
  return JSON.stringify(path);
}

function markDirty(message, keepRecording = false) {
  if (!keepRecording) stopRecording();
  draftMaterialFen = '';
  positionCheckToken += 1;
  replacementTarget = null;
  document.getElementById('positionMatches').replaceChildren();
  game = createGame({ board, turn });
  gameOriginFen = toFen(game);
  if (keepRecording) {
    recordingFen = gameOriginFen;
    draftMaterialFen = recordingFen;
    recordingStart = 0;
  }
  legalTargets = [];
  setStatus(message, 'ready');
}

function turnName(piece) {
  return piece === piece.toUpperCase() ? '红方' : '黑方';
}

function setStatus(message, state = '') {
  statusText.textContent = message;
  statusText.dataset.state = state;
}

function setBusy(busy) {
  document.querySelectorAll('#savePositionButton, #rootGeneFooterSave').forEach(button => { button.disabled = busy; });
  document.querySelector('.rootgene-workspace').inert = busy;
}

function cancelEngine() {
  clearTimeout(playbackTimer);
  engineToken += 1;
  engineAbort?.abort();
  engineAbort = null;
  clearTimeout(engineTimer);
  engineThinking = false;
  running = false;
  panel.setPlaying(false);
  updateBoardControls();
}

function clearSelection() {
  selectedBoardSquare = null;
  selectedPalettePiece = null;
  legalTargets = [];
  renderPalette();
}

function switchMode(value) {
  cancelEngine();
  exitNotationPlayback();
  audio.stop();
  mode = value;
  humanSide = panel.getSide() === 'red' ? RED : BLACK;
  clearSelection();
  panel.setMode(mode);
  running = mode === 'human-ai';
  renderPlayStatus();
  continueEngine();
}

function handleControl(action) {
  if (mode === 'manual' && !recording && (action === 'play'
    || (action === 'redo' && solutionText.value.trim())
    || (playbackSnapshot && ['undo', 'redo', 'reset'].includes(action)))) {
    handleNotationControl(action);
    return;
  }
  if (action === 'reset') {
    resetPosition();
  } else if (action === 'play') {
    if (running) cancelEngine();
    else running = mode !== 'manual';
    renderPlayStatus();
    continueEngine();
  } else if (action === 'undo' || action === 'redo') {
    cancelEngine();
    audio.stop();
    const changed = action === 'undo' ? undoMove(game) : redoMove(game);
    clearSelection();
    syncGame();
    renderPlayStatus();
    if (changed && action === 'redo') audio.move(game);
  } else if (action === 'side') {
    cancelEngine();
    audio.stop();
    humanSide = panel.getSide() === 'red' ? RED : BLACK;
    clearSelection();
    running = mode === 'human-ai';
    renderPlayStatus();
    continueEngine();
  }
}

function exitNotationPlayback() {
  if (!playbackSnapshot) return;
  clearTimeout(playbackTimer);
  running = false;
  game = playbackSnapshot.game;
  gameOriginFen = playbackSnapshot.origin;
  playbackSnapshot = null;
  notationPlayback = null;
  document.getElementById('solutionPlayback').hidden = true;
  solutionText.hidden = false;
  syncGame();
  renderBoard();
}

function showNotationStep(step) {
  const position = parseFen(playbackSnapshot.fen);
  game = createGame(position);
  playbackStep = Math.max(0, Math.min(step, notationPlayback.moves.length));
  for (const move of notationPlayback.moves.slice(0, playbackStep)) {
    if (!makeMove(game, move.from, move.to)) throw new Error('棋谱演示着法无法应用。');
  }
  syncGame();
  renderBoard();
  const notationView = document.getElementById('solutionPlayback');
  const buttons = notationView.querySelectorAll('button');
  buttons.forEach((button, index) => {
    const active = index === playbackStep - 1;
    button.classList.toggle('current', active);
    button.setAttribute('aria-current', active ? 'step' : 'false');
  });
  const current = buttons[playbackStep - 1];
  if (current) {
    notationView.scrollTop += current.getBoundingClientRect().top
      - notationView.getBoundingClientRect().top - (notationView.clientHeight - current.offsetHeight) / 2;
  } else {
    notationView.scrollTop = 0;
  }
  setStatus(`棋谱演示 · ${playbackStep}/${notationPlayback.moves.length} 着${playbackStep ? `：${notationPlayback.moves[playbackStep - 1].notation}` : ''}`, 'ready');
}

function handleNotationControl(action) {
  if (action === 'play' && running) {
    cancelEngine();
    return;
  }
  cancelEngine();
  audio.stop();
  try {
    if (!playbackSnapshot) {
      const fen = draftMaterialFen || gameOriginFen;
      const parsed = buildNotationPlayback(fen, solutionText.value);
      notationPlayback = parsed;
      playbackSnapshot = { game, origin: gameOriginFen, fen };
      playbackStep = 0;
      const notationView = document.getElementById('solutionPlayback');
      notationView.replaceChildren();
      const startsRed = parseFen(fen).turn === RED;
      let round;
      notationPlayback.moves.forEach((move, index) => {
        const ply = index + (startsRed ? 0 : 1);
        if (index === 0 || ply % 2 === 0) {
          round = document.createElement('div');
          round.className = 'solution-playback-round';
          const number = document.createElement('span');
          number.textContent = `${Math.floor(ply / 2) + 1}.`;
          round.append(number);
          if (index === 0 && !startsRed) {
            const emptyRed = document.createElement('span');
            emptyRed.textContent = '—';
            emptyRed.setAttribute('aria-label', '第一回合红方为空，黑方先走');
            round.append(emptyRed);
          }
          notationView.append(round);
        }
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = move.notation;
        button.dataset.side = ply % 2 === 0 ? 'red' : 'black';
        button.setAttribute('aria-label', `第 ${index + 1} 着：${move.notation}`);
        button.addEventListener('click', () => {
          cancelEngine();
          audio.stop();
          showNotationStep(index + 1);
        });
        round.append(button);
      });
      solutionText.hidden = true;
      notationView.hidden = false;
      clearSelection();
    }
    if (action !== 'play') {
      showNotationStep(action === 'reset' ? 0 : playbackStep + (action === 'redo' ? 1 : -1));
      if (action === 'redo' && playbackStep) audio.move(game);
      return;
    }
    if (playbackStep === notationPlayback.moves.length) playbackStep = 0;
    running = true;
    const advance = () => {
      try {
        showNotationStep(playbackStep + 1);
        audio.move(game);
        if (playbackStep === notationPlayback.moves.length) cancelEngine();
        else playbackTimer = setTimeout(advance, 2600 - panel.getSpeed() * 200);
      } catch (error) {
        cancelEngine();
        setStatus(`棋谱播放失败：${error.message}`, 'error');
      }
    };
    advance();
  } catch (error) {
    cancelEngine();
    setStatus(`棋谱无法播放：${error.message}`, 'error');
  }
}

function syncGame() {
  board = game.board;
  turn = game.turn;
  firstMoverButton.textContent = `先手：${turn === RED ? '红方' : '黑方'}`;
}

function renderPlayStatus() {
  renderBoard();
  const label = { manual: recording ? '手动记录' : '手动摆子', 'human-ai': '人机对弈', 'ai-ai': 'AI-AI' }[mode];
  const feedback = mode === 'manual' && !recording ? null : getLessonMoveFeedback(game);
  if (feedback && isTerminalGameStatus(feedback.state)) {
    const guidance = feedback.state.type === 'invalid'
      ? '请上一步、重置或结束记录后调整局面'
      : '棋局已结束，切换模式不会继续对局；请上一步（必要时多退几步）或重置';
    setStatus(`${label} · ${feedback.text} · ${guidance}`, 'ready');
    return;
  }
  setStatus(`${label} · ${turn === RED ? '红方' : '黑方'}走棋 · ${feedback?.text || (engineThinking ? '引擎思考中…' : mode === 'manual' ? '点击棋子后选择摆放位置' : running ? '保留当前局面' : '已暂停，点击播放继续')}`, 'ready');
}

function handlePlaySquare(point) {
  if (engineThinking || mode === 'ai-ai' || (mode === 'human-ai' && game.turn !== humanSide)
    || isTerminalGameStatus(getGameStatus(game))) return;
  if (selectedBoardSquare && legalTargets.some(target => target.row === point.row && target.col === point.col)) {
    if (!makeMove(game, selectedBoardSquare, point)) {
      setStatus('当前着法不合法。', 'warning');
      return;
    }
    clearSelection();
    syncGame();
    running = true;
    renderPlayStatus();
    audio.move(game);
    continueEngine();
    return;
  }
  const piece = board[point.row][point.col];
  const sameSquare = selectedBoardSquare?.row === point.row && selectedBoardSquare?.col === point.col;
  selectedBoardSquare = !sameSquare && piece && (piece === piece.toUpperCase() ? RED : BLACK) === game.turn ? point : null;
  legalTargets = selectedBoardSquare ? getLegalMoves(game, point) : [];
  renderPlayStatus();
}

function continueEngine() {
  if (loadingPuzzle || mode === 'manual' || !running || engineThinking
    || (mode === 'human-ai' && game.turn === humanSide)) return;
  if (isTerminalGameStatus(getGameStatus(game))) {
    running = false;
    renderPlayStatus();
    return;
  }
  requestEngineMove();
}

async function requestEngineMove() {
  const token = ++engineToken;
  engineAbort = new AbortController();
  engineThinking = true;
  renderPlayStatus();
  try {
    const response = await fetch('http://localhost:8787/api/v1/chinese-chess/engine/ai-ai/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: engineAbort.signal,
      body: JSON.stringify({ fen: toFen(game), history: getEngineHistory(game), side: game.turn, settings: loadEngineSettings() })
    });
    const result = await response.json();
    if (token !== engineToken) return;
    if (!response.ok) throw new Error(result.error || `引擎请求失败 (${response.status})`);
    if (!result.move || !makeMove(game, result.move.from, result.move.to)) throw new Error('引擎返回了无法应用的着法。');
    engineThinking = false;
    clearSelection();
    syncGame();
    renderPlayStatus();
    audio.move(game);
    engineTimer = setTimeout(continueEngine, 2600 - panel.getSpeed() * 200);
  } catch (error) {
    if (token !== engineToken) return;
    cancelEngine();
    renderPlayStatus();
    setStatus(`引擎不可用：${error.message}。请启动本地服务（8787），点击播放重试；当前局面已保留。`, 'error');
  } finally {
    if (token === engineToken) engineAbort = null;
  }
}

window.addEventListener('pagehide', cancelEngine);

function stopRecording() {
  recording = false;
  recordButton.textContent = '开始记录';
  recordButton.classList.remove('recording');
  updateBoardControls();
}

function invalidateMaterials() {
  exitNotationPlayback();
  materialToken += 1;
  stopRecording();
  materialPuzzle = null;
  materialFen = '';
  draftMaterialFen = '';
  loadedMaterialFiles.solution = '';
  loadedMaterialFiles.explanation = '';
  savedMaterialContents.solution = '';
  savedMaterialContents.explanation = '';
  solutionText.value = '';
  explanationText.value = '';
  solutionVariant.replaceChildren(new Option('暂无答案', ''));
  document.getElementById('solutionVersion').value = '1';
  document.getElementById('explanationVersion').value = '1';
  solutionStatus.textContent = '摆好局面后可直接开始记录；保存棋谱时会先保存起始局面。';
  explanationStatus.textContent = '请编辑当前局面的解说。';
  audio.refresh();
}

function toggleRecording() {
  exitNotationPlayback();
  flushPendingPlacement();
  cancelEngine();
  audio.stop();
  if (recording) {
    stopRecording();
    solutionStatus.textContent = '记录已结束，可保存棋谱。';
    renderBoard();
    return;
  }
  try { recordingFen = validateBoard().fen; }
  catch (error) {
    solutionStatus.textContent = `无法开始记录：${error.message}`;
    return;
  }
  draftMaterialFen = recordingFen;
  recordingStart = game.history.length;
  recording = true;
  clearSelection();
  solutionText.value = '';
  recordButton.textContent = '结束记录';
  recordButton.classList.add('recording');
  solutionStatus.textContent = '正在记录：手动走棋，或切换人机／AI-AI 后点击播放。';
  renderBoard();
}

function updateRecording() {
  try {
    solutionText.value = formatRecordedNotation(recordingFen, game.history.slice(recordingStart));
    solutionStatus.textContent = `正在记录 · 已记录 ${game.history.length - recordingStart} 着；走棋后自动记谱，再点击“结束记录”。`;
  } catch (error) {
    stopRecording();
    cancelEngine();
    solutionStatus.textContent = `记录失败：${error.message} 请调整或手工输入可识别棋谱。`;
  }
}

function updateMaterialVersions() {
  const solutions = materialPuzzle?.solutions || [];
  const currentAnswer = solutions.indexOf(loadedMaterialFiles.solution);
  solutionVariant.replaceChildren();
  if (solutions.length && currentAnswer < 0) solutionVariant.append(new Option('请选择答案', ''));
  for (const [index] of solutions.entries()) {
    solutionVariant.append(new Option(`答案 ${index + 1}`, String(index)));
  }
  if (!solutionVariant.options.length) solutionVariant.append(new Option('暂无答案', ''));
  else solutionVariant.value = currentAnswer < 0 ? '' : String(currentAnswer);
  for (const kind of ['solution', 'explanation']) {
    const files = materialPuzzle?.[kind === 'solution' ? 'solutions' : 'explanations'] || [];
    const index = files.indexOf(loadedMaterialFiles[kind]);
    const input = document.getElementById(`${kind}Version`);
    input.max = String(Math.min(999, files.length + 1));
    input.value = String(index < 0 ? 1 : index + 1);
  }
}

function showMaterialList(kind) {
  renderMaterialList(kind);
  materialDialog.showModal();
}

function renderMaterialList(kind) {
  const label = kind === 'solution' ? '答案' : '解说';
  document.getElementById('materialListTitle').textContent = `${label}列表`;
  const listStatus = document.getElementById('materialListStatus');
  listStatus.textContent = '';
  materialList.replaceChildren();
  const puzzle = materialPuzzle;
  const files = puzzle?.[kind === 'solution' ? 'solutions' : 'explanations'] || [];
  if (!files.length) {
    const note = document.createElement('p');
    note.textContent = puzzle ? `当前棋局暂无已保存的${label}。` : `请先从题库目录载入棋局，再选择${label}。`;
    materialList.append(note);
  }
  for (const [index, file] of files.entries()) {
    const row = document.createElement('div');
    row.className = 'material-list-row';
    const link = document.createElement('a');
    link.href = `${PUZZLE_BANK_BASE}${file}`;
    link.textContent = `${label} ${index + 1} · ${file.split('/').at(-1)}`;
    link.addEventListener('click', async event => {
      event.preventDefault();
      if (puzzle !== materialPuzzle) return;
      cancelEngine();
      stopRecording();
      audio.stop();
      const token = ++materialToken;
      listStatus.textContent = '正在载入…';
      if (await loadMaterialFile(kind, file, token)) {
        draftMaterialFen = '';
        if (kind === 'solution') solutionVariant.value = String(index);
        materialDialog.close();
      } else if (token === materialToken) {
        listStatus.textContent = (kind === 'solution' ? solutionStatus : explanationStatus).textContent;
      }
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '删除';
    remove.setAttribute('aria-label', `删除${label} ${index + 1}`);
    remove.addEventListener('click', () => deleteMaterial(kind, index, file, puzzle));
    row.append(link, remove);
    materialList.append(row);
  }
}

async function deleteMaterial(kind, index, file, puzzle) {
  if (puzzle !== materialPuzzle || materialMutationPending) return;
  const label = kind === 'solution' ? '答案' : '解说';
  if (!window.confirm(`删除${label} ${index + 1}（${file.split('/').at(-1)}）？\n删除后列表序号会自动调整，其他文件名不变。此操作不可撤销。`)) return;
  const listStatus = document.getElementById('materialListStatus');
  materialMutationPending = true;
  setBusy(true);
  materialToken += 1;
  try {
    const files = puzzle[kind === 'solution' ? 'solutions' : 'explanations'];
    const response = await fetch(`http://localhost:8787/api/v1/chinese-chess/root-gene/puzzle/${encodeURIComponent(puzzle.id)}/materials`, {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, version: index + 1, expectedCount: files.length, expectedPath: file })
    });
    const result = await readServiceResponse(response, '删除材料失败');
    if (puzzle !== materialPuzzle) return;
    if (!Array.isArray(result.files)) throw new Error('服务返回的材料列表无效。');
    puzzle[kind === 'solution' ? 'solutions' : 'explanations'] = result.files;
    if (loadedMaterialFiles[kind] === file) {
      loadedMaterialFiles[kind] = '';
      savedMaterialContents[kind] = '';
      (kind === 'solution' ? solutionStatus : explanationStatus).textContent = `已删除${label}；编辑框内容保留。`;
    }
    updateMaterialVersions();
    renderMaterialList(kind);
    listStatus.textContent = `已删除${label}。${result.shared ? '共用文件已保留。' : ''}`;
    if (!await loadCustomBank()) listStatus.textContent += '题库目录刷新失败，请刷新页面。';
  } catch (error) {
    listStatus.textContent = `删除失败：${describeLocalServiceError(error)}`;
  } finally {
    materialMutationPending = false;
    setBusy(false);
  }
}

async function loadMaterialFile(kind, file, token) {
  const editor = kind === 'solution' ? solutionText : explanationText;
  const status = kind === 'solution' ? solutionStatus : explanationStatus;
  try {
    const response = await fetch(`${PUZZLE_BANK_BASE}${file}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`文件载入失败 (${response.status})`);
    const text = await response.text();
    if (token !== materialToken) return false;
    if (kind === 'solution') exitNotationPlayback();
    editor.value = text;
    savedMaterialContents[kind] = editor.value;
    loadedMaterialFiles[kind] = file;
    const files = materialPuzzle?.[kind === 'solution' ? 'solutions' : 'explanations'] || [];
    const index = files.indexOf(file);
    if (index >= 0) {
      document.getElementById(`${kind}Version`).value = String(index + 1);
      if (kind === 'solution') solutionVariant.value = String(index);
    }
    status.textContent = `已载入：${file.split('/').at(-1)}`;
    audio.refresh();
    updateBoardControls();
    return true;
  } catch (error) {
    if (token === materialToken) status.textContent = `载入失败：${error.message}；编辑内容已保留。`;
    return false;
  }
}

async function loadSelectedAnswer(index) {
  const file = materialPuzzle?.solutions?.[index];
  if (!file) return;
  cancelEngine();
  stopRecording();
  audio.stop();
  await loadMaterialFile('solution', file, ++materialToken);
}

async function loadMaterials(index) {
  const token = ++materialToken;
  const puzzle = materialPuzzle;
  if (!puzzle) return;
  draftMaterialFen = '';
  exitNotationPlayback();
  stopRecording();
  audio.stop();
  await Promise.all(['solution', 'explanation'].map(async kind => {
    const editor = kind === 'solution' ? solutionText : explanationText;
    const status = kind === 'solution' ? solutionStatus : explanationStatus;
    const file = kind === 'solution' ? puzzle.solutions?.[index] : puzzle.explanations?.[0];
    editor.value = '';
    loadedMaterialFiles[kind] = '';
    savedMaterialContents[kind] = '';
    if (!file) { status.textContent = `暂无${kind === 'solution' ? '答案' : '解说'}，可直接编辑。`; return; }
    await loadMaterialFile(kind, file, token);
  }));
  if (token === materialToken) {
    audio.refresh();
    updateBoardControls();
  }
}

async function saveMaterial(kind) {
  flushPendingPlacement();
  cancelEngine();
  if (recording) updateRecording();
  stopRecording();
  const status = kind === 'solution' ? solutionStatus : explanationStatus;
  const editorText = (kind === 'solution' ? solutionText : explanationText).value.trim();
  let text = editorText;
  if (!text) { status.textContent = '保存内容不能为空。'; return; }
  const startFen = draftMaterialFen || gameOriginFen;
  const version = Number(document.getElementById(`${kind}Version`).value);
  if (!Number.isInteger(version) || version < 1 || version > 999) { status.textContent = '版本号须为 1–999 的整数。'; return; }
  const files = !materialPuzzle || materialFen !== startFen ? [] : materialPuzzle[kind === 'solution' ? 'solutions' : 'explanations'] || [];
  if (version > files.length + 1) { status.textContent = `请选择已有序号或新序号 ${files.length + 1}。`; return; }
  if (kind === 'solution') {
    try { text = formatSolutionNotation(startFen, text); }
    catch (error) { status.textContent = `棋谱校验失败：${error.message}`; return; }
  }
  const label = kind === 'solution' ? '棋谱' : '解说';
  const previousFile = files[version - 1];
  let suffix = version;
  const stem = `${materialPuzzle?.id || geneName.value.trim() || '棋局'}${kind === 'explanation' ? '_exp' : ''}`;
  let suggested = previousFile?.split('/').at(-1);
  if (!suggested) {
    do { suggested = `${stem}-${String(suffix++).padStart(3, '0')}.txt`; }
    while (files.some(file => file.split('/').at(-1) === suggested));
  }
  const enteredName = window.prompt(`保存${label} ${version}：可修改文件名。`, suggested);
  if (enteredName === null) return;
  const filename = enteredName.trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _()-]*\.txt$/u.test(filename) || filename.length > 180) {
    status.textContent = '文件名需为文字、数字、下划线或连接符，并以 .txt 结尾。';
    return;
  }
  if (previousFile && !window.confirm(`覆盖${label} ${version}（${previousFile.split('/').at(-1)}）？`)) return;
  const button = document.getElementById(kind === 'solution' ? 'saveSolutionButton' : 'saveExplanationButton');
  button.disabled = true;
  setBusy(true);
  try {
    if (!materialPuzzle || materialFen !== startFen
      || (materialPuzzle.boardSide || RED) !== panel.getSide()) {
      if (!await savePuzzleWhileBusy(startFen)) {
        status.textContent = `材料未保存：${statusText.textContent}；编辑内容已保留。`;
        return;
      }
    }
    const puzzle = materialPuzzle;
    const savedFiles = puzzle[kind === 'solution' ? 'solutions' : 'explanations'] || [];
    const savedPreviousFile = savedFiles[version - 1];
    if (savedPreviousFile && savedPreviousFile !== previousFile
      && !window.confirm(`覆盖${label} ${version}（${savedPreviousFile.split('/').at(-1)}）？`)) {
      status.textContent = '材料未保存：已取消覆盖；起始局面已保存，编辑内容已保留。';
      return;
    }
    const token = materialToken;
    const response = await fetch(`http://localhost:8787/api/v1/chinese-chess/root-gene/puzzle/${encodeURIComponent(puzzle.id)}/materials`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, version, filename, text, expectedCount: savedFiles.length, expectedPath: savedPreviousFile || '' })
    });
    const result = await readServiceResponse(response, '保存材料失败');
    if (token !== materialToken) return;
    if (!Array.isArray(result.files) || typeof result.bankRelativePath !== 'string') throw new Error('服务返回的材料列表无效。');
    const listName = kind === 'solution' ? 'solutions' : 'explanations';
    const path = result.bankRelativePath;
    puzzle[listName] = result.files;
    loadedMaterialFiles[kind] = path;
    updateMaterialVersions();
    const editor = kind === 'solution' ? solutionText : explanationText;
    if (editor.value.trim() === editorText) {
      if (kind === 'solution') editor.value = text;
      savedMaterialContents[kind] = editor.value;
    } else {
      savedMaterialContents[kind] = text;
    }
    updateBoardControls();
    document.getElementById(`${kind}Version`).value = String(version);
    status.textContent = `已保存${label} ${version}：${filename}。`;
    await loadCustomBank();
  } catch (error) {
    status.textContent = `保存失败：${describeLocalServiceError(error)}；编辑内容已保留，请确认服务已启动后重试。`;
  } finally {
    button.disabled = false;
    setBusy(false);
  }
}
