import { createGame, passTurn, playStone } from '../core.mjs';
import { libertyAnchor, libertyPosition } from '../academy/liberties-schema.mjs';
import { defaultKomi, loadGoSettings } from '../settings.mjs';
import { courses as courseGroups, loadCourseDirectory } from '../play/bank-directory.mjs?v=remove-life-unit-1';
import { libertyExerciseName } from '../academy/liberties-directory.mjs?v=tiger-04-1';
import { copyEditorPosition, editorDirectoryEntries, validateEditorBank } from '../academy/editor-bank.mjs?v=deleted-entries-1';
import { loadStoredLibertiesBank } from '../academy/liberties-storage.mjs?v=deleted-entries-1';
import { coordinateName } from '../board-grid.mjs';
import { boardPoint } from '../academy/board-schema.mjs?v=corner-star-moves-1';
import { editorCourses as courses, editorCourseGroup as courseGroupFor } from '../academy/editor-courses.mjs?v=pass-course-1';
const numberedCourse = id => id === 'liberties' || id === 'capture';
const ids = ['courseGroup', 'courseLesson', 'kind', 'entry', 'addEntry', 'deleteEntry', 'label', 'partField', 'part', 'addPart',
  'exampleLabelField', 'exampleLabel',
  'playFrame', 'editorManagement', 'editMode', 'clearBoard', 'boardStatus', 'status', 'save', 'bankTree', 'bankStatus',
  'saveRecord', 'recordStatus', 'moveCount', 'moveList', 'moveNumbersButton', 'moveNumbersIndicator',
  'explanation', 'saveExplanation', 'explanationStatus',
  'copyDialog', 'copyForm', 'copyGroup', 'copyNumber', 'copyError', 'cancelCopy', 'copyNotice', 'copySubmit',
  'draftDestination', 'draftCourse', 'draftKind', 'draftGroup'];
const el = Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));
// The iframe's management controls are attached later and remain controlled by the game.
const controls = [...document.querySelectorAll('.editor-layout button, .editor-layout input, .editor-layout select, .editor-layout textarea')];
const palette = [...document.querySelectorAll('[data-color]')];
let bank = null;
let course = 'liberties';
let saved = '';
let kind = 'demos';
let entryIndex = 0;
let partIndex = 0;
let size = 9;
let color = 'B';
let busy = false;
let playing = false;
let frameReady = false;
let playAfterLoad = false;
let awaitingSelection = true;
const draftEntry = { label: '', steps: [{ label: '题目局面', stones: [] }] };
const emptyDraft = JSON.stringify(draftEntry);
let moveNumbersVisible = false;
let latestGameMoves = { size: null, moves: [] };
let savedPartIndexes = new WeakMap();
let editingSnapshots = new Map();
let editRequest = false;
let editTimer = null;
let recordRequest = null;
let recordRequestId = 0;
const directoryLists = new Map();
const directoryBanks = new Map();
const deletionSupport = new Map();
const groupLessons = new Map();
const bankChanges = typeof window.BroadcastChannel === 'function'
  ? new window.BroadcastChannel('go-editor-bank-changes') : null;
const frameTimer = window.setTimeout(() => {
  if (!frameReady) status('棋盘加载超时，请刷新页面重试。', true);
}, 15000);

document.getElementById('showHelp').addEventListener('click', () => document.getElementById('helpDialog').showModal());

const currentEntry = () => awaitingSelection ? draftEntry : bank[kind][entryIndex];
const parts = () => currentEntry().steps || currentEntry().examples || [currentEntry()];
const currentPart = () => parts()[partIndex];
const dirty = () => {
  if (!bank) return false;
  if (playing && latestGameMoves.size === size && latestGameMoves.moves.length) return true;
  if (awaitingSelection && JSON.stringify(draftEntry) !== emptyDraft) return true;
  if (JSON.stringify(bank) !== saved) return true;
  const baseline = JSON.parse(saved);
  for (const [part, snapshots] of editingSnapshots) {
    const old = savedPartFor(part, baseline);
    for (const [boardSize, snapshot] of snapshots) {
      const record = recordWithoutExplanation({ turn: snapshot.initial.turn, komi: snapshot.komi, moves: snapshot.game.moves });
      if (snapshot.edited
        || JSON.stringify(recordWithoutExplanation(old?.records?.[boardSize])) !== JSON.stringify(record)) return true;
    }
  }
  return false;
};
const currentSnapshot = () => bank ? editingSnapshots.get(currentPart())?.get(size) : undefined;

function restoreSavedSnapshot() {
  if (!bank || currentSnapshot() || awaitingSelection) return;
  const record = currentPart().records?.[size];
  if (!record) return;
  const position = libertyPosition(currentPart(), size);
  const game = createGame(size, { board: position.board, turn: record.turn });
  for (const move of record.moves) {
    if (!(move.pass ? passTurn(game) : playStone(game, move.row, move.col))) {
      throw new Error('已保存棋谱包含非法着法，无法载入题库棋局。');
    }
  }
  const snapshots = editingSnapshots.get(currentPart()) || new Map();
  snapshots.set(size, {
    board: structuredClone(game.board),
    game: structuredClone(game),
    initial: createGame(size, { board: position.board, turn: record.turn }),
    komi: record.komi,
    edited: false,
    saved: true
  });
  editingSnapshots.set(currentPart(), snapshots);
}

function bankParts(value) {
  return [
    ...value.demos.flatMap(entry => entry.steps),
    ...value.practices.flatMap(entry => entry.steps || entry.examples || [entry]),
    ...(value.quizzes || []).flatMap(entry => entry.steps || [entry])
  ];
}

function rememberSavedParts() {
  savedPartIndexes = new WeakMap(bankParts(bank).map((part, index) => [part, index]));
}

function copyField(target, source, field) {
  if (source?.[field] === undefined) delete target[field];
  else target[field] = structuredClone(source[field]);
}

function boardSnapshot(value) {
  const copy = structuredClone(value);
  for (const part of bankParts(copy)) {
    delete part.records;
    delete part.explanations;
  }
  return JSON.stringify(copy);
}

function explanationOf(part, boardSize) {
  return part?.explanations?.[boardSize] ?? part?.records?.[boardSize]?.explanation ?? '';
}

function recordWithoutExplanation(record) {
  if (!record) return null;
  const { explanation, ...data } = record;
  if (Array.isArray(data.moves)) {
    data.moves = data.moves.map(move => move.pass
      ? { color: move.color, pass: true }
      : { color: move.color, row: move.row, col: move.col, pass: false });
  }
  return data;
}

function savedPartFor(part, baseline) {
  return part.positionRef && bankParts(baseline).find(item => item.positionRef === part.positionRef);
}

function boardSavePayload(baseline) {
  const candidate = structuredClone(bank);
  const drafts = bankParts(bank);
  const oldParts = bankParts(baseline);
  const previous = new Map(bankParts(baseline).map(part => [part.positionRef, part]));
  for (const [index, part] of bankParts(candidate).entries()) {
    if (part.editorDeleted) continue;
    const oldIndex = savedPartIndexes.get(drafts[index]);
    const old = part.positionRef ? previous.get(part.positionRef) : oldParts[oldIndex];
    copyField(part, old, 'records');
    copyField(part, old, 'explanations');
    if (!old?.records) continue;
    for (const boardSize of [9, 13, 19]) {
      if (!part.records?.[boardSize]
        || JSON.stringify(libertyPosition(part, boardSize).board) === JSON.stringify(libertyPosition(old, boardSize).board)) continue;
      if (part.explanations?.[boardSize] === undefined && old.records[boardSize].explanation) {
        part.explanations = { ...part.explanations, [boardSize]: old.records[boardSize].explanation };
      }
      delete part.records[boardSize];
    }
    if (part.records && !Object.keys(part.records).length) delete part.records;
  }
  return candidate;
}

function boardSavePart(candidate, draftPart) {
  const index = savedPartIndexes.get(draftPart);
  if (index !== undefined) return bankParts(candidate)[index];
  const draftIndex = bankParts(bank).indexOf(draftPart);
  if (draftIndex >= 0) return bankParts(candidate)[draftIndex];
  return savedPartFor(draftPart, candidate);
}

function completeSavePayload(baseline) {
  const candidate = boardSavePayload(baseline);
  if (awaitingSelection) return candidate;
  const draftPart = currentPart();
  const target = boardSavePart(candidate, draftPart);
  if (!target) throw new Error('当前棋局不在题库目录中。');
  const explanation = explanationOf(draftPart, size);
  if (explanation || target.explanations?.[size] !== undefined) {
    target.explanations = { ...target.explanations, [size]: explanation };
  }
  if (target.records?.[size]) target.records[size].explanation = explanation;
  const snapshot = currentSnapshot();
  if (!snapshot) return candidate;
  const anchor = libertyPosition(target, size);
  const startBoard = snapshot.edited ? snapshot.board : snapshot.initial.board;
  const positions = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (startBoard[row][col]) positions.push([row - anchor.row, col - anchor.col, startBoard[row][col]]);
    }
  }
  target.positions = { ...target.positions, [size]: positions };
  if (snapshot.edited) {
    if (target.records?.[size]) delete target.records[size];
    if (target.records && !Object.keys(target.records).length) delete target.records;
  }
  if (snapshot.edited || !snapshot.game.moves.length) return candidate;
  if (JSON.stringify(snapshot.initial.board) !== JSON.stringify(startBoard)) {
    throw new Error('当前对弈的起始局面与待保存棋局不一致；请先清空旧记录并从该局面重新开始。');
  }
  target.records = {
    ...target.records,
    [size]: {
      turn: snapshot.initial.turn,
      komi: snapshot.komi,
      moves: recordWithoutExplanation({ turn: snapshot.initial.turn, komi: snapshot.komi, moves: snapshot.game.moves }).moves,
      explanation: explanationOf(draftPart, size)
    }
  };
  return candidate;
}

function componentSavePayload(baseline, component) {
  const draftPart = currentPart();
  const candidate = structuredClone(baseline);
  const target = savedPartFor(draftPart, candidate);
  if (!target || JSON.stringify(libertyPosition(target, size).board) !== JSON.stringify(libertyPosition(draftPart, size).board)) {
    throw new Error('当前棋局尚未保存，或起始局面已更改；请先点击“保存到题库”。');
  }
  if (component === 'record') {
    const record = draftPart.records?.[size];
    if (!record) throw new Error('没有可保存的棋谱。');
    target.records = { ...target.records, [size]: { ...structuredClone(record), explanation: explanationOf(target, size) } };
  } else {
    const explanation = explanationOf(draftPart, size);
    target.explanations = { ...target.explanations, [size]: explanation };
    if (target.records?.[size]) target.records[size].explanation = explanation;
  }
  return candidate;
}

function send(message) {
  el.playFrame.contentWindow.postMessage(message, window.location.origin);
}

function renderDirectory() {
  for (const { courseId, type, button, list } of directoryLists.values()) {
    const listedBank = courseId === course && bank ? bank : directoryBanks.get(courseId);
    button.disabled = !listedBank || listedBank instanceof Error || busy;
    if (listedBank instanceof Error) button.title = `题库加载失败：${listedBank.message}`;
    list.replaceChildren();
    if (!listedBank || listedBank instanceof Error) continue;
    const items = editorDirectoryEntries(listedBank, type, courseId);
    button.disabled = button.disabled || !items.length;
    items.forEach(item => {
      const entry = document.createElement('button');
      entry.type = 'button';
      entry.className = 'bank-item';
      entry.textContent = (item.label || '（未命名）').replace(/\{([A-Za-z0-9]+)\}/g, (match, name) => {
        try {
          const [row, col] = boardPoint(name, size);
          return `${coordinateName(col)}${size - row}`;
        } catch {
          return match;
        }
      });
      entry.setAttribute('aria-pressed', String(!awaitingSelection && courseId === course && kind === type && entryIndex === item.entryIndex
        && (type === 'demos' && !['capture', 'suicide', 'ko'].includes(courseId) || partIndex === item.partIndex)));
      entry.addEventListener('click', async () => {
        if (busy) return;
        if (courseId !== course) {
          await load(courseId, { kind: type, entryIndex: item.entryIndex, partIndex: item.partIndex });
          return;
        }
        if (awaitingSelection && dirty() && !window.confirm('载入棋局会丢弃未保存的临时棋局，确定继续吗？')) return;
        if (awaitingSelection) editingSnapshots.delete(draftEntry.steps[0]);
        kind = type;
        entryIndex = item.entryIndex;
        partIndex = item.partIndex;
        awaitingSelection = false;
        renderForm();
        playAfterLoad = true;
        setBusy(false);
      });
      list.append(entry);
    });
  }
}

function returnToEditing() {
  playAfterLoad = false;
  playing = false;
  el.editMode.setAttribute('aria-pressed', 'true');
  setBusy(false);
}

function enterPlayMode(nextMode = 'manual') {
  if (!frameReady || !bank || busy || playing) return;
  playAfterLoad = false;
  const snapshot = currentSnapshot();
  const record = snapshot?.saved ? currentPart().records?.[size] : snapshot ? null : currentPart().records?.[size];
  const startFresh = snapshot && !snapshot.saved && (snapshot.edited || snapshot.game.scoring || snapshot.game.finished);
  if (startFresh && snapshot.game.moves.length
    && JSON.stringify(recordWithoutExplanation(currentPart().records?.[size]))
      !== JSON.stringify(recordWithoutExplanation({ turn: snapshot.initial.turn, komi: snapshot.komi, moves: snapshot.game.moves }))) {
    status('请先保存原对局棋谱，再从修改后的局面开始新对弈。', true);
    return;
  }
  const board = snapshot?.board || libertyPosition(currentPart(), size).board;
  const settings = loadGoSettings();
  const game = snapshot && !startFresh ? structuredClone(snapshot.game)
    : createGame(size, { board, turn: snapshot?.game.turn || currentPart().turn || currentEntry().turn || 'B' });
  latestGameMoves = { size, moves: structuredClone(game.moves) };
  playing = true;
  el.editMode.setAttribute('aria-pressed', 'false');
  setBusy(false);
  el.boardStatus.textContent = '';
  if (record) game.turn = record.turn;
  send({ type: 'go-play-position', game,
    komi: snapshot?.komi ?? record?.komi ?? (settings.size === size ? settings.komi : defaultKomi(size)),
    mode: nextMode, record });
}

function status(message, error = false) {
  el.status.textContent = message;
  el.status.dataset.error = String(error);
}

function setBusy(value) {
  busy = value;
  el.editorManagement.dataset.editing = String(!playing);
  controls.forEach(control => { control.disabled = value || !bank
    || (awaitingSelection && control === el.label) || (playing
    && ![el.editMode, el.addEntry, el.deleteEntry, el.moveNumbersButton, el.save, el.explanation, el.saveRecord, el.saveExplanation].includes(control)); });
  el.clearBoard.disabled = value || !bank || !frameReady || playing;
  if (!value && bank) updateActions();
  if (!value && bank) renderRecord();
  renderDirectory();
  if (frameReady && !playing) renderBoard();
  if (!value && playAfterLoad && frameReady && bank) enterPlayMode();
}

function updateActions() {
  if (awaitingSelection) {
    el.save.disabled = busy || !frameReady;
    el.deleteEntry.disabled = true;
    el.saveRecord.disabled = busy || !frameReady || (playing
      ? latestGameMoves.size !== size || !latestGameMoves.moves.length : !currentSnapshot()?.game.moves.length);
    el.saveExplanation.disabled = busy || !explanationOf(currentPart(), size);
    return;
  }
  const baseline = JSON.parse(saved);
  const part = currentPart();
  const old = savedPartFor(part, baseline);
  el.deleteEntry.disabled = busy;
  el.save.disabled = busy || (boardSnapshot(bank) === boardSnapshot(baseline)
    && bankParts(bank).every(item => item.editorDeleted || item.positionRef));
  el.saveRecord.disabled = busy || !frameReady || (playing
    ? latestGameMoves.size !== size || !latestGameMoves.moves.length
    : !currentSnapshot()?.game.moves.length);
  el.saveExplanation.disabled = busy || explanationOf(part, size) === explanationOf(old, size);
}

function renderForm(preservePlay = false) {
  if (playing && !preservePlay) returnToEditing();
  restoreSavedSnapshot();
  const entry = currentEntry();
  const part = currentPart();
  renderExplanation();
  const demo = kind === 'demos';
  el.courseGroup.value = courseGroupFor(course);
  renderCourseLessons(el.courseGroup.value);
  el.courseLesson.value = course;
  el.kind.value = kind;
  for (const option of el.kind.options) option.disabled = !editorDirectoryEntries(bank, option.value, course).length;
  el.entry.replaceChildren();
  if (awaitingSelection) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = '未关联棋局';
    option.disabled = true;
    el.entry.append(option);
  }
  const activeEntries = new Set(editorDirectoryEntries(bank, kind, course).map(item => item.entryIndex));
  bank[kind].forEach((item, index) => {
    if (!activeEntries.has(index)) return;
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = item.label;
    el.entry.append(option);
  });
  el.entry.value = awaitingSelection ? '' : String(entryIndex);
  el.label.value = awaitingSelection ? '' : entry.label;
  const hasExamples = !demo && Boolean(entry.examples);
  el.exampleLabelField.hidden = awaitingSelection || !hasExamples || numberedCourse(course);
  el.exampleLabel.value = hasExamples && !awaitingSelection ? part.label : '';
  const activeParts = awaitingSelection ? [] : editorDirectoryEntries(bank, kind, course).filter(item => item.entryIndex === entryIndex);
  el.partField.hidden = awaitingSelection || demo || course === 'board' || (kind === 'quizzes' && activeParts.length <= 1);
  el.addPart.hidden = awaitingSelection || demo || course === 'board' || !numberedCourse(course) || Boolean(entry.steps) || kind === 'quizzes';
  el.deleteEntry.hidden = false;
  el.part.replaceChildren();
  if (!demo) activeParts.forEach(item => {
    const option = document.createElement('option');
    option.value = String(item.partIndex);
    option.textContent = numberedCourse(course)
      ? libertyExerciseName(entry.label, item.partIndex, 'L2', item.position.number) : item.position.label || '当前局面';
    el.part.append(option);
  });
  el.part.value = String(partIndex);
  palette.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.color === color)));
  updateActions();
  renderDirectory();
  if (!playing) renderBoard();
}

function renderExplanation() {
  const part = currentPart();
  el.explanation.value = part.explanations?.[size] ?? part.records?.[size]?.explanation ?? '';
  el.explanationStatus.textContent = '';
  el.explanationStatus.dataset.error = 'false';
}

function renderBoard() {
  if (!frameReady) return;
  if (!bank) {
    send({ type: 'go-editor-position', game: createGame(size), target: null, locked: true });
    return;
  }
  const board = currentSnapshot()?.board || libertyPosition(currentPart(), size).board;
  send({ type: 'go-editor-position', game: createGame(size, { board }), target: null, locked: busy });
  renderRecord();
  if (currentSnapshot()?.game.moves.length) renderMoveList(currentSnapshot().game.moves, size, true);
  if (awaitingSelection) {
    el.boardStatus.textContent = '';
    return;
  }
  if (currentSnapshot()) {
    el.boardStatus.textContent = '当前对局已保留；点击“保存到题库”将同时保存起始局面、棋谱和解说。';
    return;
  }
  if (course === 'board') {
    el.boardStatus.textContent = '当前尺寸可独立摆子；请检查步骤解说、标记和练习答案是否仍与局面一致。';
    return;
  }
  const item = currentDirectoryItem().item;
  if (course === 'score' && kind === 'practices' && item?.group === 'practices:4' && item.number === 1) {
    el.boardStatus.textContent = '保存后的九路局面用于人工手动数子练习，按棋子均存活计算答案。';
    return;
  }
  el.boardStatus.textContent = '当前显示正式题库棋局；点击“保存到题库”会直接更新系统内容。';
}

function renderRecord() {
  const record = currentPart().records?.[size];
  el.recordStatus.dataset.error = 'false';
  el.recordStatus.textContent = record
    ? `${size} 路：${record.turn === 'B' ? '黑' : '白'}先，${record.moves.length} 手，白贴 ${record.komi} 目。`
    : `${size} 路尚无棋谱。`;
}

function setRecordStatus(message, error = false) {
  el.recordStatus.textContent = message;
  el.recordStatus.dataset.error = String(error);
}

function renderMoveList(moves, boardSize, loadedRecord = false) {
  el.moveCount.textContent = `${moves.length} 手${loadedRecord ? '（棋谱）' : ''}`;
  el.moveList.replaceChildren();
  if (!moves.length) {
    const empty = document.createElement('li');
    empty.className = 'move-empty';
    empty.textContent = '棋局开始后，落子记录会显示在这里。';
    el.moveList.append(empty);
    return;
  }
  moves.forEach((move, index) => {
    const item = document.createElement('li');
    item.className = 'move-item';
    const number = document.createElement('span');
    number.className = 'move-number';
    number.textContent = `${index + 1}.`;
    const colorName = document.createElement('span');
    colorName.className = 'move-color';
    colorName.textContent = move.color === 'B' ? '黑' : '白';
    const coordinate = document.createElement('span');
    coordinate.className = 'move-coordinate';
    coordinate.textContent = move.pass ? '停着' : `${coordinateName(move.col)} ${boardSize - move.row}`;
    item.append(number, colorName, coordinate);
    el.moveList.append(item);
  });
  el.moveList.scrollTop = el.moveList.scrollHeight;
}

function setMoveNumbersControl(visible) {
  moveNumbersVisible = visible;
  el.moveNumbersButton.setAttribute('aria-pressed', String(visible));
  el.moveNumbersButton.title = visible ? '点击隐藏棋子编号' : '点击显示棋子编号';
  el.moveNumbersIndicator.textContent = visible ? '编号开' : '编号关';
}

function discardRecordForPositionChange(confirmed = false) {
  if (!currentPart().records?.[size]) return true;
  if (!confirmed && !window.confirm('更改起始局面会删除此尺寸的棋谱，确定继续吗？')) return false;
  if (currentPart().explanations?.[size] === undefined && currentPart().records[size].explanation) {
    currentPart().explanations = { ...currentPart().explanations, [size]: currentPart().records[size].explanation };
  }
  delete currentPart().records[size];
  if (!Object.keys(currentPart().records).length) delete currentPart().records;
  return true;
}

function place(row, col, targetRow, targetCol, stoneColor) {
  if (busy || playing || !bank) return;
  const snapshot = currentSnapshot();
  if (snapshot) {
    if (snapshot.board[row][col] === stoneColor) return;
    snapshot.board[row][col] = stoneColor;
    snapshot.edited = true;
    snapshot.saved = false;
    status('当前对局局面已修改；请另存为新棋局，原题及棋谱不变。');
    renderBoard();
    return;
  }
  const dr = row - targetRow;
  const dc = col - targetCol;
  const candidate = structuredClone(currentPart());
  if (libertyPosition(candidate, size).board[row][col] === stoneColor) return;
  const stones = (candidate.positions?.[size] ?? candidate.stones).filter(stone => stone[0] !== dr || stone[1] !== dc);
  if (stoneColor) stones.push([dr, dc, stoneColor]);
  candidate.positions = { ...candidate.positions, [size]: stones };
  try {
    libertyPosition(candidate, size);
  } catch (error) {
    status(error.message, true);
    return;
  }
  if (!discardRecordForPositionChange()) return;
  currentPart().positions = candidate.positions;
  status(`${size} 路局面已修改，其他尺寸不受影响；保存后生效。`);
  renderBoard();
  updateActions();
}

class ServiceUnavailableError extends Error {}
class ServiceVersionError extends ServiceUnavailableError {}

async function request(options, courseId = course) {
  if (options.method === 'PUT' && bankParts(JSON.parse(options.body)).some(part => part.editorDeleted)) {
    deletionSupport.delete(courseId);
    await request({ cache: 'no-store' }, courseId);
    if (!deletionSupport.get(courseId)) {
      throw new ServiceVersionError('本地题库服务尚未支持删除棋局，请重启本地服务后重试。');
    }
  }
  let response;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);
  const endpoint = new URL('http://localhost:8787/api/v1/go/bank');
  endpoint.searchParams.set('course', courseId);
  try {
    response = await fetch(endpoint, { ...options, signal: controller.signal });
  } catch (error) {
    const detail = controller.signal.aborted ? '连接超时' : error.message;
    throw new ServiceUnavailableError(`无法连接本地题库服务（端口 8787）：${detail}`);
  } finally {
    window.clearTimeout(timeout);
  }
  if (response.status === 404) {
    throw new ServiceVersionError('本地服务尚未提供统一围棋题库接口，请重启本地服务后保存');
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(`本地服务返回了无效响应（HTTP ${response.status}），请刷新网页核对。`);
  }
  if (response.status === 400 && ['life', 'score', 'pass'].includes(courseId) && result.error === '不支持的围棋题库类型。') {
    throw new ServiceVersionError(`本地服务尚未支持${courses[courseId].title}题库，请重启本地服务后保存`);
  }
  if (response.status === 409) {
    throw new Error(`${result.error || '题库版本冲突。'}请先保留未保存的修改，再刷新网页后重试。`);
  }
  if (!response.ok || !result.ok) throw new Error(result.error || `本地服务错误（HTTP ${response.status}）。`);
  if (result.workspace === true) throw new ServiceVersionError('本地服务仍返回临时题库，请重启本地服务后保存');
  if (options.method !== 'PUT') deletionSupport.set(courseId, result.capabilities?.deletedGames === true);
  return validateEditorBank(result.bank, courseId);
}

async function load(courseId = course, selection = awaitingSelection ? null : { kind: 'demos', entryIndex: 0, partIndex: 0 }) {
  const keepDraft = awaitingSelection && selection === null;
  if (!keepDraft && dirty() && !window.confirm('切换课程会丢弃未保存的修改，确定继续吗？')) return;
  setBusy(true);
  status('正在载入题库…');
  let loaded;
  let offline = false;
  let offlineReason = '';
  try {
    loaded = await request({ cache: 'no-store' }, courseId);
  } catch (error) {
    if (error instanceof ServiceUnavailableError) {
      try {
        const url = new URL(`../academy/${courses[courseId].file}`, import.meta.url);
        url.searchParams.set('read', String(Date.now()));
        loaded = await loadStoredLibertiesBank((await import(url.href)).default, url, courses[courseId].validate);
        offline = true;
        offlineReason = error instanceof ServiceVersionError ? error.message : '尚未连接本地服务';
      } catch (fallbackError) {
        status(`${error.message}；网页题库也无法载入：${fallbackError.message}`, true);
      }
    } else {
      status(error.message, true);
    }
  } finally {
    if (loaded) {
      if (bank && courseId !== course) directoryBanks.set(course, JSON.parse(saved));
      course = courseId;
      bank = loaded;
      if (!keepDraft) editingSnapshots = new Map();
      directoryBanks.set(course, bank);
      saved = JSON.stringify(bank);
      rememberSavedParts();
      awaitingSelection = selection === null;
      ({ kind, entryIndex, partIndex } = selection || { kind: 'demos', entryIndex: 0, partIndex: 0 });
      if (!awaitingSelection) {
        const selected = editorDirectoryEntries(bank, kind, course)
          .find(item => item.entryIndex === entryIndex && item.partIndex === partIndex);
        const first = selected || ['demos', 'practices', 'quizzes'].flatMap(type =>
          editorDirectoryEntries(bank, type, course).map(item => ({ ...item, type })))[0];
        if (first) {
          kind = first.type || kind;
          entryIndex = first.entryIndex;
          partIndex = first.partIndex;
        } else awaitingSelection = true;
      }
      renderForm();
      status(`已${offline ? '从网页' : ''}载入${courses[course].title}题库（版本 ${bank.revision}）${offline ? `，${offlineReason}` : ''}。`);
      playAfterLoad = !awaitingSelection;
    }
    setBusy(false);
  }
}

el.kind.addEventListener('change', () => {
  kind = el.kind.value;
  const first = editorDirectoryEntries(bank, kind, course)[0];
  entryIndex = first?.entryIndex ?? 0;
  partIndex = first?.partIndex ?? 0;
  renderForm();
});
el.courseGroup.addEventListener('change', async () => {
  const selectedGroup = el.courseGroup.value;
  const firstCourse = Object.keys(courses).find(id => courseGroupFor(id) === selectedGroup);
  if (firstCourse && selectedGroup !== courseGroupFor(course)) await load(firstCourse);
  el.courseGroup.value = courseGroupFor(course);
  renderCourseLessons(el.courseGroup.value);
});
el.courseLesson.addEventListener('change', async () => {
  await load(el.courseLesson.value);
  el.courseLesson.value = course;
});
el.entry.addEventListener('change', () => {
  if (el.entry.value === '') return;
  if (awaitingSelection && dirty() && !window.confirm('载入棋局会丢弃未保存的临时棋局，确定继续吗？')) {
    el.entry.value = '';
    return;
  }
  if (awaitingSelection) editingSnapshots.delete(draftEntry.steps[0]);
  entryIndex = Number(el.entry.value);
  partIndex = editorDirectoryEntries(bank, kind, course).find(item => item.entryIndex === entryIndex)?.partIndex ?? 0;
  awaitingSelection = false;
  renderForm();
  setBusy(false);
});
el.part.addEventListener('change', () => { partIndex = Number(el.part.value); renderForm(); });
el.label.addEventListener('input', () => {
  currentEntry().label = el.label.value;
  const selected = [...el.entry.options].find(option => option.value === String(entryIndex));
  if (selected) selected.textContent = el.label.value || '（未命名）';
  renderDirectory();
  if (numberedCourse(course) && kind === 'practices') {
    renderForm();
  }
  updateActions();
});
el.explanation.addEventListener('input', () => {
  currentPart().explanations = { ...currentPart().explanations, [size]: el.explanation.value };
  if (currentPart().records?.[size]) currentPart().records[size].explanation = el.explanation.value;
  el.explanationStatus.textContent = '解说有未保存的修改。';
  el.explanationStatus.dataset.error = 'false';
  updateActions();
});
el.moveNumbersButton.addEventListener('click', () => {
  setMoveNumbersControl(!moveNumbersVisible);
  send({ type: 'go-editor-toggle-move-numbers', show: moveNumbersVisible });
});
el.exampleLabel.addEventListener('input', () => {
  currentPart().label = el.exampleLabel.value;
  const selected = [...el.part.options].find(option => option.value === String(partIndex));
  if (selected) selected.textContent = el.exampleLabel.value || '（未命名）';
  updateActions();
});
function currentDirectoryItem() {
  const items = editorDirectoryEntries(bank, kind, course);
  const item = items.find(value => value.entryIndex === entryIndex
    && (value.partIndex === partIndex || currentEntry().steps));
  return { items, item };
}

function openCopyDialog() {
  if (awaitingSelection) {
    el.copyGroup.hidden = true;
    el.draftDestination.hidden = false;
    el.copyNotice.textContent = '保存当前起始局面；棋谱和解说需在棋局保存后分别保存。';
    el.draftCourse.replaceChildren();
    for (const [id, config] of Object.entries(courses)) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = `${courseGroupFor(id) === 'basic-rules.html' ? '基础规则' : '棋形基础'} · ${config.title}`;
      el.draftCourse.append(option);
    }
    el.draftCourse.value = course;
    el.draftKind.value = kind;
    renderDraftGroups();
    el.copyDialog.showModal();
    return;
  }
  const { items, item } = currentDirectoryItem();
  if (!item) {
    status('当前棋局不在题库目录中，无法另存。', true);
    return;
  }
  const numbers = items.filter(value => value.group === item.group).map(value => value.number);
  el.copyGroup.hidden = false;
  el.draftDestination.hidden = true;
  el.copyNotice.textContent = '将起始摆子保存为新棋局，同时保存本题库中其他未保存的棋局修改；棋谱和解说仍需分别保存。原题恢复为已保存的局面，原有棋谱不变。';
  el.copyGroup.textContent = `分类：${item.groupLabel}`;
  el.copyNumber.value = String(Math.max(...numbers) + 1);
  el.copyError.textContent = '';
  el.copyDialog.showModal();
}

function renderDraftGroups() {
  const targetCourse = el.draftCourse.value;
  const targetKind = el.draftKind.value;
  const targetBank = targetCourse === course ? bank : directoryBanks.get(targetCourse);
  el.draftGroup.replaceChildren();
  el.copyError.textContent = '';
  if (!targetBank || targetBank instanceof Error) {
    el.copyError.textContent = targetBank instanceof Error ? `题库加载失败：${targetBank.message}` : '题库正在加载，请稍候。';
    el.copyNumber.value = '';
    return;
  }
  const items = editorDirectoryEntries(targetBank, targetKind, targetCourse, { includeDeleted: true });
  const groups = new Map(items.map(item => [item.group, item.groupLabel]));
  for (const [group, label] of groups) {
    const option = document.createElement('option');
    option.value = group;
    option.textContent = label;
    el.draftGroup.append(option);
  }
  if (!groups.size) {
    el.copyError.textContent = '此内容类型没有可用分类，请选择其他类型。';
    el.copyNumber.value = '';
    return;
  }
  el.draftGroup.value = groups.keys().next().value;
  updateDraftNumber(items);
}

function updateDraftNumber(items) {
  const numbers = items.filter(item => item.group === el.draftGroup.value && !item.position.editorDeleted).map(item => item.number);
  el.copyNumber.value = numbers.length ? String(Math.max(...numbers) + 1) : '1';
}

el.draftCourse.addEventListener('change', renderDraftGroups);
el.draftKind.addEventListener('change', renderDraftGroups);
el.draftGroup.addEventListener('change', () => {
  const targetBank = el.draftCourse.value === course ? bank : directoryBanks.get(el.draftCourse.value);
  if (targetBank && !(targetBank instanceof Error)) {
    updateDraftNumber(editorDirectoryEntries(targetBank, el.draftKind.value, el.draftCourse.value, { includeDeleted: true }));
  }
});

async function saveDraft() {
  const targetCourse = el.draftCourse.value;
  const targetKind = el.draftKind.value;
  const targetGroup = el.draftGroup.value;
  const input = el.copyNumber.value.trim();
  const number = Number(input);
  if (!courses[targetCourse] || !['demos', 'practices', 'quizzes'].includes(targetKind) || !targetGroup
    || !/^[1-9]\d*$/.test(input) || !Number.isSafeInteger(number)) {
    el.copyError.textContent = '请选择有效的课程、类型、分类和正整数序号。';
    return;
  }
  const formControls = [el.draftCourse, el.draftKind, el.draftGroup, el.copyNumber, el.copySubmit, el.cancelCopy];
  formControls.forEach(control => { control.disabled = true; });
  setBusy(true);
  el.copyError.textContent = '正在保存棋局…';
  try {
    const targetBank = await request({ cache: 'no-store' }, targetCourse);
    const items = editorDirectoryEntries(targetBank, targetKind, targetCourse, { includeDeleted: true });
    const groupItems = items.filter(item => item.group === targetGroup);
    if (!groupItems.length) throw new Error('所选分类已不存在，请重新选择。');
    if (groupItems.some(item => !item.position.editorDeleted && item.number === number)) throw new Error('序号已存在，请选择其他序号。');
    const item = groupItems[0];
    const draftPart = currentPart();
    const position = copyEditorPosition(draftPart);
    targetBank[targetKind].push({
      label: `${item.groupLabel}-${String(number).padStart(2, '0')}`,
      editorGroup: targetGroup, editorGroupLabel: item.groupLabel, editorNumber: number, steps: [position]
    });
    validateEditorBank(targetBank, targetCourse);
    const result = await request({ method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(targetBank) }, targetCourse);
    const index = result[targetKind].findIndex(entry => entry.editorGroup === targetGroup
      && entry.editorNumber === number && !entry.steps[0].editorDeleted);
    if (index < 0) throw new Error('保存响应中未找到新棋局，请刷新网页核对。');
    const snapshots = editingSnapshots.get(draftPart);
    const newPart = result[targetKind][index].steps[0];
    const persisted = JSON.stringify(result);
    copyField(newPart, draftPart, 'explanations');
    course = targetCourse;
    kind = targetKind;
    entryIndex = index;
    partIndex = 0;
    bank = result;
    saved = persisted;
    awaitingSelection = false;
    editingSnapshots = new Map();
    if (snapshots?.size) editingSnapshots.set(newPart, snapshots);
    rememberSavedParts();
    directoryBanks.set(course, bank);
    bankChanges?.postMessage({ course, revision: result.revision });
    el.copyDialog.close();
    renderForm(true);
    status(`棋局已保存（版本 ${result.revision}）。`);
  } catch (error) {
    el.copyError.textContent = `未能确认保存棋局：${error.message} 临时棋局仍保留在本页。`;
  } finally {
    formControls.forEach(control => { control.disabled = false; });
    setBusy(false);
  }
}

el.addEntry.addEventListener('click', () => {
  if (busy || !bank) return;
  if (awaitingSelection) {
    openCopyDialog();
    return;
  }
  if (playing) {
    requestEditing('copy');
    return;
  }
  openCopyDialog();
});
el.cancelCopy.addEventListener('click', () => el.copyDialog.close());
el.copyForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || !bank) return;
  if (awaitingSelection) {
    await saveDraft();
    return;
  }
  if (playing) return;
  const baseline = JSON.parse(saved);
  const oldIndexes = parts().map(part => savedPartIndexes.get(part));
  const firstSavedPart = bankParts(baseline)[oldIndexes[0]];
  const original = baseline[kind]?.find(entry => (entry.steps || entry.examples || [entry]).includes(firstSavedPart));
  if (!original) {
    el.copyError.textContent = '请先保存当前新棋局，再另存一份。';
    return;
  }
  const originalParts = original.steps || original.examples || [original];
  if (originalParts.length !== oldIndexes.length || oldIndexes.some(index => index === undefined)) {
    el.copyError.textContent = '请先保存当前题目的结构修改，再另存棋局。';
    return;
  }
  const { items, item } = currentDirectoryItem();
  if (!item) {
    el.copyError.textContent = '当前棋局不在题库目录中，无法另存。';
    return;
  }
  const numbers = new Set(items.filter(value => value.group === item.group).map(value => value.number));
  const input = el.copyNumber.value.trim();
  const number = Number(input);
  if (!/^[1-9]\d*$/.test(input) || !Number.isSafeInteger(number) || numbers.has(number)) {
    el.copyError.textContent = '序号必须是此分类中未使用的正整数。';
    return;
  }
  const position = copyEditorPosition(currentPart());
  if (position.turn === undefined && currentEntry().turn !== undefined) position.turn = currentEntry().turn;
  const previousParts = parts();
  const restored = structuredClone(original);
  const restoredParts = restored.steps || restored.examples || [restored];
  restoredParts.forEach((part, index) => {
    savedPartIndexes.set(part, oldIndexes[index]);
    const snapshots = editingSnapshots.get(previousParts[index]);
    if (snapshots) {
      editingSnapshots.delete(previousParts[index]);
      editingSnapshots.set(part, snapshots);
    }
  });
  bank[kind][entryIndex] = restored;
  bank[kind].push({
    label: `${item.groupLabel}-${String(number).padStart(2, '0')}`,
    editorGroup: item.group, editorGroupLabel: item.groupLabel, editorNumber: number, steps: [position]
  });
  entryIndex = bank[kind].length - 1;
  partIndex = 0;
  el.copyDialog.close();
  renderForm();
  await saveSection('board');
});
palette.forEach(button => button.addEventListener('click', () => {
  color = button.dataset.color;
  palette.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
}));
el.deleteEntry.addEventListener('click', () => {
  if (busy || !bank || awaitingSelection) return;
  const { item } = currentDirectoryItem();
  if (!item) {
    status('当前棋局不在题库目录中，无法删除。', true);
    return;
  }
  if (!window.confirm(`删除“${item.label}”及其棋谱和解说？此操作会直接更新系统题库，并同时保存本题库中其他未保存的棋局修改。`)) return;
  if (playing) requestEditing('delete');
  else return deleteCurrentGame();
});

async function deleteCurrentGame() {
  const previousEntryIndex = entryIndex;
  const previousPartIndex = partIndex;
  const previousEntry = currentEntry();
  const previousParts = parts();
  const previousSnapshots = editingSnapshots;
  const replacement = structuredClone(previousEntry);
  const replacementParts = replacement.steps || replacement.examples || [replacement];
  if (replacement.examples) {
    replacement.examples.forEach((part, index) => { if (part.number === undefined) part.number = index + 1; });
  }
  const removed = replacementParts[partIndex];
  const marker = { label: removed.label || '已删除棋局', stones: [], editorDeleted: true };
  if (removed.number !== undefined) marker.number = removed.number;
  if (replacement.examples) replacement.examples[partIndex] = marker;
  else if (replacement.steps) replacement.steps = [marker];
  else {
    for (const field of Object.keys(replacement)) {
      if (!['label', 'number', 'editorLessonIndex'].includes(field)) delete replacement[field];
    }
    Object.assign(replacement, marker, { label: previousEntry.label });
  }
  const remainingParts = replacement.steps || replacement.examples || [replacement];
  const snapshots = new Map(previousSnapshots);
  previousParts.forEach((part, index) => {
    const updated = replacement.examples && index !== partIndex ? remainingParts[index] : null;
    if (updated && savedPartIndexes.has(part)) savedPartIndexes.set(updated, savedPartIndexes.get(part));
    if (updated && snapshots.has(part)) snapshots.set(updated, snapshots.get(part));
    snapshots.delete(part);
  });
  bank[kind][entryIndex] = replacement;
  editingSnapshots = snapshots;
  draftEntry.label = '';
  draftEntry.steps = [{ label: '题目局面', stones: [] }];
  awaitingSelection = true;
  entryIndex = 0;
  partIndex = 0;
  if (await saveSection('board')) return;
  bank[kind][previousEntryIndex] = previousEntry;
  editingSnapshots = previousSnapshots;
  awaitingSelection = false;
  entryIndex = previousEntryIndex;
  partIndex = previousPartIndex;
  renderForm();
  setBusy(false);
}
el.addPart.addEventListener('click', () => {
  if (kind !== 'practices' || !numberedCourse(course)) return;
  const entry = currentEntry();
  if (!entry.examples) {
    const first = { label: '例子一', stones: entry.stones, number: entry.number ?? 1 };
    if (savedPartIndexes.has(entry)) savedPartIndexes.set(first, savedPartIndexes.get(entry));
    for (const field of ['positions', 'positionRef', 'records', 'explanations', 'corner', 'edge', 'anchor', 'pendingTargets', 'targets', 'solutions']) if (entry[field] !== undefined) first[field] = entry[field];
    for (const field of ['stones', 'positions', 'positionRef', 'records', 'explanations', 'number', 'corner', 'edge', 'anchor', 'pendingTargets', 'targets', 'solutions']) delete entry[field];
    entry.examples = [first];
  }
  entry.examples.forEach((example, index) => { if (example.number === undefined) example.number = index + 1; });
  const group = `${kind}:${entryIndex}`;
  const number = Math.max(...editorDirectoryEntries(bank, kind, course)
    .filter(item => item.group === group).map(item => item.number)) + 1;
  entry.examples.push({ label: `例子 ${number}`, number, anchor: libertyAnchor(currentPart()),
    stones: [[0, 0, course === 'capture' ? 'W' : 'B']] });
  partIndex = parts().length - 1;
  renderForm();
});
async function saveSection(section) {
  const label = section === 'board' ? '棋局' : section === 'record' ? '棋谱' : '解说';
  const message = (text, error = false) => {
    if (section === 'board') status(text, error);
    else if (section === 'record') setRecordStatus(text, error);
    else {
      el.explanationStatus.textContent = text;
      el.explanationStatus.dataset.error = String(error);
    }
  };
  let candidate;
  try {
    const baseline = JSON.parse(saved);
    candidate = section === 'board' ? completeSavePayload(baseline) : componentSavePayload(baseline, section);
    validateEditorBank(candidate, course);
  } catch (error) {
    message(`无法保存${label}：${error.message}`, true);
    return false;
  }
  setBusy(true);
  message(`正在保存${label}…`);
  let resultMessage;
  let failed = false;
  try {
    const result = await request({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(candidate) });
    if (section === 'board') {
      const drafts = bankParts(bank);
      const merged = structuredClone(result);
      const updated = bankParts(merged);
      if (updated.length !== drafts.length) throw new Error('保存响应的棋局数量不匹配，请刷新网页核对。');
      const snapshots = new Map();
      updated.forEach((part, index) => {
        const savedCurrentSnapshot = drafts[index] === currentPart() && currentSnapshot();
        if (!savedCurrentSnapshot) {
          copyField(part, drafts[index], 'records');
          copyField(part, drafts[index], 'explanations');
        }
        const draftSnapshots = editingSnapshots.get(drafts[index]);
        if (draftSnapshots?.size) {
          const remaining = new Map(draftSnapshots);
          if (drafts[index] === currentPart() && currentSnapshot()) remaining.delete(size);
          if (remaining.size) snapshots.set(part, remaining);
        }
      });
      editingSnapshots = snapshots;
      bank = merged;
      rememberSavedParts();
      restoreSavedSnapshot();
    } else {
      bank.revision = result.revision;
    }
    directoryBanks.set(course, bank);
    saved = JSON.stringify(result);
    bankChanges?.postMessage({ course, revision: result.revision });
    if (playing) {
      renderRecord();
      renderDirectory();
    } else {
      renderForm();
    }
    resultMessage = `${label}已保存（版本 ${result.revision}）。`;
  } catch (error) {
    failed = true;
    resultMessage = `未能确认保存${label}：${error.message} 未保存的内容仍在本页，请核对后重试。`;
  } finally {
    setBusy(false);
  }
  message(resultMessage, failed);
  return !failed;
}
el.save.addEventListener('click', () => {
  if (awaitingSelection) openCopyDialog();
  else if (playing) requestEditing('save');
  else return saveSection('board');
});
el.saveRecord.addEventListener('click', () => {
  if (busy || !bank || !frameReady) return;
  if (awaitingSelection) {
    setRecordStatus('请先保存起始棋局，再保存棋谱。', true);
    return;
  }
  if (!playing) {
    const snapshot = currentSnapshot();
    if (snapshot) void saveGameRecord({ initial: snapshot.initial, moves: snapshot.game.moves, komi: snapshot.komi, recordSize: size });
    return;
  }
  const requestId = ++recordRequestId;
  setBusy(true);
  setRecordStatus('正在读取当前对弈…');
  const timer = window.setTimeout(() => {
    if (recordRequest?.id !== requestId) return;
    recordRequest = null;
    setBusy(false);
    setRecordStatus('无法读取当前对弈，请重试。', true);
  }, 5000);
  recordRequest = { id: requestId, timer };
  send({ type: 'go-editor-request-record', requestId });
});
el.saveExplanation.addEventListener('click', () => {
  if (awaitingSelection) {
    el.explanationStatus.textContent = '请先保存起始棋局，再保存解说。';
    el.explanationStatus.dataset.error = 'true';
  } else return saveSection('explanation');
});
function requestEditing(purpose) {
  playAfterLoad = false;
  if (!playing || busy || editRequest) return;
  editRequest = purpose;
  setBusy(true);
  editTimer = window.setTimeout(() => {
    if (!editRequest) return;
    editRequest = false;
    setBusy(false);
    status('无法读取当前对局，棋盘未切换；请重试。', true);
  }, 5000);
  send({ type: 'go-editor-request-snapshot' });
}
el.editMode.addEventListener('click', () => requestEditing('edit'));
el.clearBoard.addEventListener('click', () => {
  if (busy || playing || !bank || !frameReady) return;
  const snapshot = currentSnapshot();
  if (snapshot) {
    if (snapshot.game.moves.length && !discardRecordForPositionChange()) return;
    snapshot.board = snapshot.board.map(row => row.map(() => null));
    snapshot.edited = true;
    snapshot.saved = false;
    status(`已清空 ${size} 路棋盘；点击“保存到题库”后更新该尺寸的起始局面和棋谱。`);
    renderBoard();
    return;
  }
  const { board } = libertyPosition(currentPart(), size);
  if (!board.some(row => row.some(Boolean)) || !discardRecordForPositionChange()) return;
  currentPart().positions = { ...currentPart().positions, [size]: [] };
  status(`已清空 ${size} 路棋盘，其他尺寸不受影响；保存后生效。`);
  renderBoard();
  updateActions();
});
async function saveGameRecord({ initial, moves, komi, recordSize }) {
  const { board } = libertyPosition(currentPart(), size);
  if (recordSize !== size || !initial || JSON.stringify(initial.board) !== JSON.stringify(board)
    || initial.previousPositionKey || initial.moves?.length || initial.captures?.B || initial.captures?.W) {
    setRecordStatus('当前对弈的起始局面与题目不一致，请返回编辑并重新开始验证。', true);
    return;
  }
  if (!Array.isArray(moves) || !moves.length) {
    setRecordStatus('尚无落子记录，请先完成至少一手。', true);
    return;
  }
  if (currentPart().records?.[size] && !window.confirm(`替换已有的 ${size} 路棋谱？`)) return;
  const candidate = structuredClone(bank);
  const candidateEntry = candidate[kind][entryIndex];
  const candidatePart = candidateEntry.steps ? candidateEntry.steps[partIndex]
    : (candidateEntry.examples || [candidateEntry])[partIndex];
  candidatePart.records = { ...candidatePart.records, [size]: {
    turn: initial.turn, komi, moves,
    explanation: currentPart().explanations?.[size] ?? currentPart().records?.[size]?.explanation ?? ''
  } };
  try {
    validateEditorBank(candidate, course);
  } catch (error) {
    setRecordStatus(`无法保存棋谱：${error.message}`, true);
    return;
  }
  candidatePart.records[size].moves = recordWithoutExplanation(candidatePart.records[size]).moves;
  const previousRecords = currentPart().records;
  currentPart().records = candidatePart.records;
  if (!await saveSection('record')) {
    if (previousRecords === undefined) delete currentPart().records;
    else currentPart().records = previousRecords;
    updateActions();
    return;
  }
  if (playing && !currentSnapshot()) send({ type: 'go-editor-set-record', record: candidatePart.records[size] });
}

window.addEventListener('message', event => {
  if (event.origin !== window.location.origin || event.source !== el.playFrame.contentWindow) return;
  if (event.data?.type === 'go-play-ready') {
    window.clearTimeout(frameTimer);
    const management = el.playFrame.contentDocument?.querySelector('.game-management');
    if (!management) {
      frameReady = false;
      el.editorManagement.replaceChildren();
      status('棋局管理加载失败，请刷新页面重试。', true);
      setBusy(busy);
      return;
    }
    // Move the live controls so their game state and event handlers stay in the iframe.
    el.editorManagement.replaceChildren(management);
    frameReady = true;
    setBusy(busy);
  } else if (event.data?.type === 'go-editor-snapshot' && editRequest && playing && bank) {
    window.clearTimeout(editTimer);
    const purpose = editRequest;
    editRequest = false;
    const { game, komi } = event.data;
    try {
      if (!game || game.size !== size || !Array.isArray(game.moves) || !Array.isArray(game.history)
        || !Number.isFinite(komi)) throw new Error('对局状态无效。');
      createGame(size, { board: game.board, turn: game.turn });
      if (game.moves.length) {
        const snapshots = editingSnapshots.get(currentPart()) || new Map();
        snapshots.set(size, { board: structuredClone(game.board), game: structuredClone(game),
          initial: structuredClone(game.history[0] || game), komi, edited: false });
        editingSnapshots.set(currentPart(), snapshots);
      }
      returnToEditing();
      if (purpose === 'save') void saveSection('board');
      else if (purpose === 'copy') openCopyDialog();
      else if (purpose === 'delete') void deleteCurrentGame();
    } catch (error) {
      setBusy(false);
      status(`无法保留当前对局：${error.message}`, true);
    }
  } else if (event.data?.type === 'go-editor-start-play' && !playing && !busy
    && ['manual', 'human-ai', 'ai-ai'].includes(event.data.mode)) {
    enterPlayMode(event.data.mode);
  } else if (event.data?.type === 'go-play-height' && Number.isFinite(event.data.height)) {
    el.playFrame.style.height = `${Math.max(200, event.data.height)}px`;
  } else if (event.data?.type === 'go-editor-moves' && event.data.size === size && Array.isArray(event.data.moves)) {
    if (!playing && currentSnapshot()) {
      renderMoveList(currentSnapshot().game.moves, size);
      setMoveNumbersControl(Boolean(event.data.showMoveNumbers));
      return;
    }
    const movesChanged = latestGameMoves.size !== size
      || JSON.stringify(latestGameMoves.moves) !== JSON.stringify(event.data.moves);
    latestGameMoves = { size, moves: event.data.moves.map(move => ({ ...move })) };
    const loadedRecord = !event.data.moves.length && Array.isArray(event.data.recordMoves) && event.data.recordMoves.length;
    renderMoveList(loadedRecord ? event.data.recordMoves : event.data.moves, size, Boolean(loadedRecord));
    setMoveNumbersControl(Boolean(event.data.showMoveNumbers));
    if (playing && !busy && movesChanged && event.data.moves.length) {
      setRecordStatus('');
    }
    if (bank) updateActions();
  } else if (event.data?.type === 'go-editor-size' && !busy && !playing && bank && [9, 13, 19].includes(event.data.size)) {
    size = event.data.size;
    renderExplanation();
    renderBoard();
    updateActions();
  } else if (['go-editor-point', 'go-editor-remove'].includes(event.data?.type) && !playing && bank
    && Number.isInteger(event.data.row) && Number.isInteger(event.data.col)
    && event.data.row >= 0 && event.data.row < size && event.data.col >= 0 && event.data.col < size) {
    const { row, col } = libertyPosition(currentPart(), size);
    place(event.data.row, event.data.col, row, col, event.data.type === 'go-editor-remove' ? null : color);
  } else if (event.data?.type === 'go-editor-record' && recordRequest && playing && bank
    && event.data.requestId === recordRequest.id) {
    window.clearTimeout(recordRequest.timer);
    recordRequest = null;
    setBusy(false);
    void saveGameRecord(event.data);
  } else if (event.data?.type === 'go-play-position-error') {
    returnToEditing();
    status(`无法载入棋盘：${event.data.message}`, true);
  }
});
el.playFrame.addEventListener('error', () => {
  window.clearTimeout(frameTimer);
  status('棋盘加载失败，请刷新页面重试。', true);
});
function renderCourseLessons(groupFile) {
  el.courseLesson.replaceChildren();
  const lessons = groupLessons.get(groupFile);
  if (!lessons) return;
  [...lessons.entries()].sort((a, b) => a[0] - b[0]).forEach(([, item]) => {
    const option = document.createElement('option');
    option.value = item.id || '';
    option.textContent = item.title + (item.id ? '' : '（暂不可编辑）');
    option.disabled = !item.id;
    el.courseLesson.append(option);
  });
  el.courseLesson.value = course;
}

loadCourseDirectory(el.bankTree, el.bankStatus, ({ course: group, lesson, level, button, list }) => {
  const courseId = Object.keys(courses).find(id => courseGroupFor(id) === group.file && courses[id].title === lesson.title);
  if (!groupLessons.has(group.file)) groupLessons.set(group.file, new Map());
  const lessons = groupLessons.get(group.file);
  if (!lessons.has(lesson.index)) {
    lessons.set(lesson.index, { title: lesson.title, id: courseId });
    if (el.courseGroup.value === group.file) renderCourseLessons(group.file);
  }
  if (!courseId) {
    button.disabled = true;
    button.title = '暂不支持编辑';
    button.textContent += '（暂不可编辑）';
    return;
  }
  const type = level.heading === '动态观察' ? 'demos' : level.heading === '问答练习' ? 'quizzes' : 'practices';
  list.hidden = true;
  button.addEventListener('click', () => { list.hidden = !list.hidden; });
  directoryLists.set(`${courseId}:${type}`, { courseId, type, button, list });
  renderDirectory();
});
for (const [title, file] of courseGroups) {
  const option = document.createElement('option');
  option.value = file;
  const supported = Object.keys(courses).some(id => courseGroupFor(id) === file);
  option.textContent = title + (supported ? '' : '（暂不可编辑）');
  option.disabled = !supported;
  el.courseGroup.append(option);
}
el.courseGroup.value = 'basic-rules.html';
window.addEventListener('beforeunload', event => {
  if (!dirty()) return;
  event.preventDefault();
  event.returnValue = '';
});
setBusy(true);
load(course, null);
for (const [id, config] of Object.entries(courses)) {
  const url = new URL(`../academy/${config.file}`, import.meta.url);
  if (config.version) url.searchParams.set('v', config.version);
  request({ cache: 'no-store' }, id)
    .catch(error => {
      if (!(error instanceof ServiceUnavailableError)) throw error;
      return import(url.href).then(module => loadStoredLibertiesBank(module.default, url, config.validate));
    })
    .then(value => {
      if (!directoryBanks.has(id)) directoryBanks.set(id, value);
      renderDirectory();
      if (awaitingSelection && el.copyDialog.open && el.draftCourse.value === id && !el.draftGroup.options.length) renderDraftGroups();
    })
    .catch(error => {
      if (!directoryBanks.has(id)) directoryBanks.set(id, error);
      renderDirectory();
      if (awaitingSelection && el.copyDialog.open && el.draftCourse.value === id) renderDraftGroups();
    });
}
