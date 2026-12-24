import { createGame } from '../core.mjs';
import { libertyAnchor, libertyPosition, validateLibertiesBank } from '../academy/liberties-schema.mjs';
import { defaultKomi, loadGoSettings } from '../settings.mjs';
import { courses as courseGroups, loadCourseDirectory } from '../play/bank-directory.mjs';
import { libertyExerciseName } from '../academy/liberties-directory.mjs?v=tiger-04-1';
import { copyEditorPosition, editorDirectoryEntries, validateEditorBank } from '../academy/editor-bank.mjs?v=capture-name-1';
import { loadStoredLibertiesBank } from '../academy/liberties-storage.mjs';
import { coordinateName } from '../board-grid.mjs';
import { boardPoint, validateBoardBank } from '../academy/board-schema.mjs';
import { validateCaptureBank } from '../academy/capture-schema.mjs';
import { validateSuicideBank } from '../academy/suicide-schema.mjs?v=tiger-04-1';
import { validateKoBank } from '../academy/ko-schema.mjs';

const courses = {
  liberties: { title: '气与棋串', file: 'liberties-bank.mjs', validate: validateLibertiesBank },
  board: { title: '棋盘与落子', file: 'board-bank.mjs', validate: validateBoardBank },
  capture: { title: '提子', file: 'capture-bank.mjs', validate: validateCaptureBank },
  suicide: { title: '禁入点', file: 'suicide-bank.mjs', validate: validateSuicideBank, version: 'tiger-04-1' },
  ko: { title: '打劫', file: 'ko-bank.mjs', validate: validateKoBank },
  life: { title: '双眼与经典眼形', group: 'shape-basics.html', file: 'life-bank.mjs', validate: validateLibertiesBank }
};
const courseGroupFor = id => courses[id].group || 'basic-rules.html';
const numberedCourse = id => id === 'liberties' || id === 'capture';
const ids = ['courseGroup', 'courseLesson', 'kind', 'entry', 'addEntry', 'deleteEntry', 'label', 'partField', 'part', 'addPart', 'deletePart',
  'exampleLabelField', 'exampleLabel',
  'playFrame', 'editMode', 'playMode', 'clearBoard', 'boardStatus', 'status', 'save', 'reload', 'bankTree', 'bankStatus',
  'captureRecord', 'deleteRecord', 'saveRecord', 'recordStatus', 'moveCount', 'moveList', 'moveNumbersButton', 'moveNumbersIndicator',
  'explanation', 'saveExplanation', 'explanationStatus',
  'copyDialog', 'copyForm', 'copyGroup', 'copyNumber', 'copyError', 'cancelCopy'];
const el = Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));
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
let moveNumbersVisible = false;
let latestGameMoves = { size: null, moves: [] };
let savedPartIndexes = new WeakMap();
const directoryLists = new Map();
const directoryBanks = new Map();
const groupLessons = new Map();
const bankChanges = typeof window.BroadcastChannel === 'function'
  ? new window.BroadcastChannel('go-editor-bank-changes') : null;
const frameTimer = window.setTimeout(() => {
  if (!frameReady) status('棋盘加载超时，请刷新页面重试。', true);
}, 15000);

document.getElementById('showHelp').addEventListener('click', () => document.getElementById('helpDialog').showModal());

const currentEntry = () => bank[kind][entryIndex];
const parts = () => currentEntry().steps || currentEntry().examples || [currentEntry()];
const currentPart = () => parts()[partIndex];
const dirty = () => bank && JSON.stringify(bank) !== saved;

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
  const { explanation, ...moves } = record;
  return moves;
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

function componentSavePayload(baseline, component) {
  const draftPart = currentPart();
  const candidate = structuredClone(baseline);
  const target = savedPartFor(draftPart, candidate);
  if (!target || JSON.stringify(libertyPosition(target, size).board) !== JSON.stringify(libertyPosition(draftPart, size).board)) {
    throw new Error('当前棋局尚未保存，或起始局面已更改；请先点击“保存到题库”。');
  }
  if (component === 'record') {
    const record = draftPart.records?.[size];
    if (record) {
      target.records = { ...target.records, [size]: { ...structuredClone(record), explanation: explanationOf(target, size) } };
    } else if (target.records?.[size]) {
      if (target.explanations?.[size] === undefined && target.records[size].explanation) {
        target.explanations = { ...target.explanations, [size]: target.records[size].explanation };
      }
      delete target.records[size];
      if (!Object.keys(target.records).length) delete target.records;
    }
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
      entry.setAttribute('aria-pressed', String(courseId === course && kind === type && entryIndex === item.entryIndex
        && (type === 'demos' && !['capture', 'suicide', 'ko'].includes(courseId) || partIndex === item.partIndex)));
      entry.addEventListener('click', async () => {
        if (busy) return;
        if (courseId !== course) {
          await load(courseId, { kind: type, entryIndex: item.entryIndex, partIndex: item.partIndex });
          return;
        }
        kind = type;
        entryIndex = item.entryIndex;
        partIndex = item.partIndex;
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
  el.playMode.setAttribute('aria-pressed', 'false');
  renderBoard();
  setBusy(false);
}

function enterPlayMode() {
  if (!frameReady || !bank || busy || playing) return;
  playAfterLoad = false;
  const { board } = libertyPosition(currentPart(), size);
  const record = currentPart().records?.[size];
  const settings = loadGoSettings();
  playing = true;
  el.editMode.setAttribute('aria-pressed', 'false');
  el.playMode.setAttribute('aria-pressed', 'true');
  setBusy(false);
  el.boardStatus.textContent = '正在对弈；返回“编辑摆子”可修改题目起始局面。完成后可记录棋谱。';
  send({ type: 'go-play-position', game: createGame(size, {
    board, turn: record?.turn || currentPart().turn || currentEntry().turn || 'B'
  }),
  komi: record?.komi ?? (settings.size === size ? settings.komi : defaultKomi(size)), mode: 'manual', record });
}

function status(message, error = false) {
  el.status.textContent = message;
  el.status.dataset.error = String(error);
}

function setBusy(value) {
  busy = value;
  controls.forEach(control => { control.disabled = value || !bank || (playing
    && ![el.editMode, el.captureRecord, el.moveNumbersButton, el.save, el.explanation, el.saveRecord, el.saveExplanation].includes(control)); });
  el.reload.disabled = value || playing;
  el.playMode.disabled = value || !bank || !frameReady || playing;
  el.clearBoard.disabled = value || !bank || !frameReady || playing;
  if (!value && bank) updateActions();
  if (!value && bank) renderRecord();
  renderDirectory();
  if (frameReady && !playing) renderBoard();
  if (!value && playAfterLoad && frameReady && bank) enterPlayMode();
}

function updateActions() {
  const baseline = JSON.parse(saved);
  const part = currentPart();
  const old = savedPartFor(part, baseline);
  el.deleteEntry.disabled = busy || playing || !currentEntry().editorGroup;
  el.deletePart.disabled = busy || playing || parts().length <= 1;
  el.save.disabled = busy || (boardSnapshot(bank) === boardSnapshot(baseline)
    && bankParts(bank).every(item => item.positionRef));
  el.saveRecord.disabled = busy || JSON.stringify(recordWithoutExplanation(part.records?.[size]))
    === JSON.stringify(recordWithoutExplanation(old?.records?.[size]));
  el.saveExplanation.disabled = busy || explanationOf(part, size) === explanationOf(old, size);
}

function fillOptions(select, entries, selected) {
  select.replaceChildren();
  entries.forEach((name, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = name;
    select.append(option);
  });
  select.value = String(selected);
}

function renderForm() {
  if (playing) returnToEditing();
  const entry = currentEntry();
  const part = currentPart();
  renderExplanation();
  const demo = kind === 'demos';
  el.courseGroup.value = courseGroupFor(course);
  renderCourseLessons(el.courseGroup.value);
  el.courseLesson.value = course;
  el.kind.value = kind;
  for (const option of el.kind.options) option.disabled = !bank[option.value]?.length;
  fillOptions(el.entry, bank[kind].map(item => item.label), entryIndex);
  el.label.value = entry.label;
  const hasExamples = !demo && Boolean(entry.examples);
  el.exampleLabelField.hidden = !hasExamples || numberedCourse(course);
  el.exampleLabel.value = hasExamples ? part.label : '';
  el.partField.hidden = demo || course === 'board' || (kind === 'quizzes' && parts().length <= 1);
  el.addPart.hidden = demo || course === 'board' || !numberedCourse(course) || Boolean(entry.steps) || kind === 'quizzes';
  el.deletePart.hidden = course === 'board' || demo
    || (!demo && !numberedCourse(course)) || kind === 'quizzes';
  el.deleteEntry.hidden = !entry.editorGroup;
  fillOptions(el.part, demo ? [] : parts().map((item, index) => numberedCourse(course)
    ? libertyExerciseName(entry.label, index, 'L2', item.number) : item.label || '当前局面'), partIndex);
  palette.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.color === color)));
  updateActions();
  renderDirectory();
  renderBoard();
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
  const { board } = libertyPosition(currentPart(), size);
  send({ type: 'go-editor-position', game: createGame(size, { board }), target: null, locked: busy });
  renderRecord();
  if (course === 'board') {
    el.boardStatus.textContent = '当前尺寸可独立摆子；请检查步骤解说、标记和练习答案是否仍与局面一致。';
    return;
  }
  el.boardStatus.textContent = '编辑题库与已发布课程分开；教学内容需另行同步。';
}

function renderRecord() {
  const record = currentPart().records?.[size];
  el.captureRecord.disabled = busy || !frameReady || !playing;
  el.deleteRecord.disabled = busy || playing || !record;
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

function discardRecordForPositionChange() {
  if (!currentPart().records?.[size]) return true;
  if (!window.confirm('更改起始局面会删除此尺寸的棋谱，确定继续吗？')) return false;
  if (currentPart().explanations?.[size] === undefined && currentPart().records[size].explanation) {
    currentPart().explanations = { ...currentPart().explanations, [size]: currentPart().records[size].explanation };
  }
  delete currentPart().records[size];
  if (!Object.keys(currentPart().records).length) delete currentPart().records;
  return true;
}

function place(row, col, targetRow, targetCol, stoneColor) {
  if (busy || playing || !bank) return;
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
  let response;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);
  const endpoint = new URL('http://localhost:8787/api/v1/go/bank/workspace');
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
    throw new Error(`本地服务返回了无效响应（HTTP ${response.status}），请刷新题库核对。`);
  }
  if (response.status === 400 && courseId === 'life' && result.error === '不支持的围棋题库类型。') {
    throw new ServiceVersionError('本地服务尚未支持双眼题库，请重启本地服务后保存');
  }
  if (!response.ok || !result.ok) throw new Error(result.error || `本地服务错误（HTTP ${response.status}）。`);
  if (result.workspace !== true) throw new ServiceVersionError('本地服务尚未支持独立编辑题库，请重启本地服务后保存');
  return validateEditorBank(result.bank, courseId);
}

async function load(courseId = course, selection = { kind: 'demos', entryIndex: 0, partIndex: 0 }) {
  if (dirty() && !window.confirm('重新载入会丢弃未保存的修改，确定继续吗？')) return;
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
      directoryBanks.set(course, bank);
      saved = JSON.stringify(bank);
      rememberSavedParts();
      ({ kind, entryIndex, partIndex } = selection);
      if (!bank[kind]?.[entryIndex]) { kind = 'demos'; entryIndex = 0; partIndex = 0; }
      renderForm();
      status(`已${offline ? '从网页' : ''}载入${courses[course].title}题库（版本 ${bank.revision}）${offline ? `，${offlineReason}` : ''}。`);
      playAfterLoad = true;
    }
    setBusy(false);
  }
}

el.kind.addEventListener('change', () => { kind = el.kind.value; entryIndex = 0; partIndex = 0; renderForm(); });
el.courseGroup.addEventListener('change', async () => {
  const selectedGroup = el.courseGroup.value;
  const firstCourse = Object.keys(courses).find(id => courseGroupFor(id) === selectedGroup);
  if (firstCourse && selectedGroup !== courseGroupFor(course)) await load(firstCourse);
  el.courseGroup.value = courseGroupFor(course);
  renderCourseLessons(el.courseGroup.value);
});
el.courseLesson.addEventListener('change', async () => {
  await load(el.courseLesson.value);
});
el.entry.addEventListener('change', () => { entryIndex = Number(el.entry.value); partIndex = 0; renderForm(); });
el.part.addEventListener('change', () => { partIndex = Number(el.part.value); renderForm(); });
el.label.addEventListener('input', () => {
  currentEntry().label = el.label.value;
  el.entry.options[entryIndex].textContent = el.label.value || '（未命名）';
  renderDirectory();
  if (numberedCourse(course) && kind === 'practices') {
    fillOptions(el.part, parts().map((item, index) => libertyExerciseName(currentEntry().label, index, 'L2', item.number)), partIndex);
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
el.deleteRecord.addEventListener('click', () => {
  if (!currentPart().records?.[size] || !window.confirm(`删除 ${size} 路棋谱？点击“保存棋谱”后生效。`)) return;
  if (currentPart().explanations?.[size] === undefined && currentPart().records[size].explanation) {
    currentPart().explanations = { ...currentPart().explanations, [size]: currentPart().records[size].explanation };
  }
  delete currentPart().records[size];
  if (!Object.keys(currentPart().records).length) delete currentPart().records;
  renderRecord();
  setRecordStatus('棋谱已从草稿删除；点击“保存棋谱”后生效。');
  updateActions();
});
el.captureRecord.addEventListener('click', () => {
  if (playing && !busy) send({ type: 'go-editor-request-record' });
});
el.moveNumbersButton.addEventListener('click', () => {
  setMoveNumbersControl(!moveNumbersVisible);
  send({ type: 'go-editor-toggle-move-numbers', show: moveNumbersVisible });
});
el.exampleLabel.addEventListener('input', () => {
  currentPart().label = el.exampleLabel.value;
  el.part.options[partIndex].textContent = el.exampleLabel.value || '（未命名）';
  updateActions();
});
function currentDirectoryItem() {
  const items = editorDirectoryEntries(bank, kind, course);
  const item = items.find(value => value.entryIndex === entryIndex
    && (value.partIndex === partIndex || currentEntry().steps));
  return { items, item };
}

el.addEntry.addEventListener('click', () => {
  if (busy || playing || !bank) return;
  const { items, item } = currentDirectoryItem();
  if (!item) {
    status('当前棋局不在题库目录中，无法另存。', true);
    return;
  }
  const numbers = items.filter(value => value.group === item.group).map(value => value.number);
  el.copyGroup.textContent = `分类：${item.groupLabel}`;
  el.copyNumber.value = String(Math.max(...numbers) + 1);
  el.copyError.textContent = '';
  el.copyDialog.showModal();
});
el.cancelCopy.addEventListener('click', () => el.copyDialog.close());
el.copyForm.addEventListener('submit', event => {
  event.preventDefault();
  if (busy || playing || !bank) return;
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
  const restored = structuredClone(original);
  const restoredParts = restored.steps || restored.examples || [restored];
  restoredParts.forEach((part, index) => savedPartIndexes.set(part, oldIndexes[index]));
  bank[kind][entryIndex] = restored;
  bank[kind].push({
    label: `${item.groupLabel}-${String(number).padStart(2, '0')}`,
    editorGroup: item.group, editorGroupLabel: item.groupLabel, editorNumber: number, steps: [position]
  });
  entryIndex = bank[kind].length - 1;
  partIndex = 0;
  el.copyDialog.close();
  renderForm();
  status('已创建新棋局草稿；请点击“保存到题库”。');
});
palette.forEach(button => button.addEventListener('click', () => {
  color = button.dataset.color;
  palette.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
}));
el.deleteEntry.addEventListener('click', () => {
  if (!currentEntry().editorGroup || !window.confirm(`删除“${currentEntry().label}”及其棋谱和解说？保存后才会生效。`)) return;
  bank[kind].splice(entryIndex, 1);
  entryIndex = Math.min(entryIndex, bank[kind].length - 1);
  partIndex = 0;
  renderForm();
});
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
el.deletePart.addEventListener('click', () => {
  if (kind === 'demos' && course === 'capture') {
    if (parts().length <= 1 || !window.confirm('删除当前棋局？')) return;
    parts().splice(partIndex, 1);
    partIndex = Math.min(partIndex, parts().length - 1);
    renderForm();
    return;
  }
  if (kind !== 'practices' || !numberedCourse(course) || parts().length <= 1 || !window.confirm('删除当前棋局？')) return;
  parts().forEach((part, index) => { if (part.number === undefined) part.number = index + 1; });
  parts().splice(partIndex, 1);
  partIndex = Math.min(partIndex, parts().length - 1);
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
    candidate = section === 'board' ? boardSavePayload(baseline) : componentSavePayload(baseline, section);
    validateEditorBank(candidate, course);
  } catch (error) {
    message(`无法保存${label}：${error.message}`, true);
    return;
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
      if (updated.length !== drafts.length) throw new Error('保存响应的棋局数量不匹配，请重新载入核对。');
      updated.forEach((part, index) => {
        copyField(part, drafts[index], 'records');
        copyField(part, drafts[index], 'explanations');
      });
      bank = merged;
      rememberSavedParts();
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
}
el.save.addEventListener('click', () => saveSection('board'));
el.saveRecord.addEventListener('click', () => saveSection('record'));
el.saveExplanation.addEventListener('click', () => saveSection('explanation'));
el.reload.addEventListener('click', () => load());
el.editMode.addEventListener('click', () => {
  playAfterLoad = false;
  if (playing) returnToEditing();
});
el.clearBoard.addEventListener('click', () => {
  if (busy || playing || !bank || !frameReady) return;
  const { board } = libertyPosition(currentPart(), size);
  if (!board.some(row => row.some(Boolean)) || !discardRecordForPositionChange()) return;
  currentPart().positions = { ...currentPart().positions, [size]: [] };
  status(`已清空 ${size} 路棋盘，其他尺寸不受影响；保存后生效。`);
  renderBoard();
  updateActions();
});
el.playMode.addEventListener('click', enterPlayMode);
window.addEventListener('message', event => {
  if (event.origin !== window.location.origin || event.source !== el.playFrame.contentWindow) return;
  if (event.data?.type === 'go-play-ready') {
    frameReady = true;
    window.clearTimeout(frameTimer);
    setBusy(busy);
  } else if (event.data?.type === 'go-play-height' && Number.isFinite(event.data.height)) {
    el.playFrame.style.height = `${Math.max(200, event.data.height)}px`;
  } else if (event.data?.type === 'go-editor-moves' && event.data.size === size && Array.isArray(event.data.moves)) {
    latestGameMoves = { size, moves: event.data.moves.map(move => ({ ...move })) };
    const loadedRecord = !event.data.moves.length && Array.isArray(event.data.recordMoves) && event.data.recordMoves.length;
    renderMoveList(loadedRecord ? event.data.recordMoves : event.data.moves, size, Boolean(loadedRecord));
    setMoveNumbersControl(Boolean(event.data.showMoveNumbers));
    if (playing && event.data.moves.length) {
      setRecordStatus(`当前对弈已有 ${event.data.moves.length} 手，可点击“记录当前对弈”生成草稿。`);
    }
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
  } else if (event.data?.type === 'go-editor-record' && playing && bank && !busy) {
    const { initial, moves, komi, recordSize } = event.data;
    const movesToRecord = Array.isArray(moves) && moves.length
      ? moves : latestGameMoves.size === size ? latestGameMoves.moves : moves;
    const { board } = libertyPosition(currentPart(), size);
    if (recordSize !== size || !initial || JSON.stringify(initial.board) !== JSON.stringify(board)
      || initial.previousPositionKey || initial.moves?.length || initial.captures?.B || initial.captures?.W) {
      setRecordStatus('当前对弈的起始局面与题目不一致，请返回编辑并重新开始验证。', true);
      return;
    }
    if (!Array.isArray(movesToRecord) || !movesToRecord.length) {
      setRecordStatus('尚无落子记录，请先完成至少一手。', true);
      return;
    }
    if (currentPart().records?.[size] && !window.confirm(`替换已有的 ${size} 路棋谱？`)) return;
    const candidate = structuredClone(bank);
    const candidateEntry = candidate[kind][entryIndex];
    const candidatePart = candidateEntry.steps ? candidateEntry.steps[partIndex]
      : (candidateEntry.examples || [candidateEntry])[partIndex];
    candidatePart.records = { ...candidatePart.records, [size]: {
      turn: initial.turn, komi, moves: movesToRecord,
      explanation: currentPart().explanations?.[size] ?? currentPart().records?.[size]?.explanation ?? ''
    } };
    try {
      validateEditorBank(candidate, course);
    } catch (error) {
      setRecordStatus(`无法记录棋谱：${error.message}`, true);
      return;
    }
    currentPart().records = candidatePart.records;
    send({ type: 'go-editor-set-record', record: candidatePart.records[size] });
    renderRecord();
    updateActions();
    setRecordStatus('棋谱已记录到草稿；点击“保存棋谱”后生效。');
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
load();
for (const [id, config] of Object.entries(courses)) {
  const url = new URL(`../academy/${config.file}`, import.meta.url);
  if (config.version) url.searchParams.set('v', config.version);
  request({ cache: 'no-store' }, id)
    .catch(error => {
      if (!(error instanceof ServiceUnavailableError)) throw error;
      return import(url.href).then(module => loadStoredLibertiesBank(module.default, url, config.validate));
    })
    .then(value => { if (!directoryBanks.has(id)) directoryBanks.set(id, value); renderDirectory(); })
    .catch(error => { if (!directoryBanks.has(id)) directoryBanks.set(id, error); renderDirectory(); });
}
