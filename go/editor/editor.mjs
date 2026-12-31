import { createGame } from '../core.mjs';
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
let awaitingSelection = true;
const draftEntry = { label: '', steps: [{ label: '题目局面', stones: [] }] };
const emptyDraft = JSON.stringify(draftEntry);
let activePlaySize = null;
let activePlayHasMoves = false;
let savedPartIndexes = new WeakMap();
let editRequest = false;
let editTimer = null;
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
  if (playing && activePlaySize === size && activePlayHasMoves) return true;
  if (awaitingSelection && JSON.stringify(draftEntry) !== emptyDraft) return true;
  return JSON.stringify(bank) !== saved;
};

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

function boardSavePayload() {
  return structuredClone(bank);
}

function writeCurrentBoard(game) {
  if (!bank || awaitingSelection || !game || game.size !== size) throw new Error('当前棋局无效。');
  const part = currentPart();
  const anchor = libertyPosition(part, size);
  const positions = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (game.board[row][col]) positions.push([row - anchor.row, col - anchor.col, game.board[row][col]]);
    }
  }
  part.positions = { ...part.positions, [size]: positions };
  part.turn = game.turn;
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
        kind = type;
        entryIndex = item.entryIndex;
        partIndex = item.partIndex;
        awaitingSelection = false;
        renderForm();
        setBusy(false);
      });
      list.append(entry);
    });
  }
}

function returnToEditing() {
  playing = false;
  el.editMode.setAttribute('aria-pressed', 'true');
  setBusy(false);
}

function enterPlayMode(nextMode = 'manual') {
  if (!frameReady || !bank || busy || playing) return;
  const board = libertyPosition(currentPart(), size).board;
  const settings = loadGoSettings();
  const game = createGame(size, { board, turn: currentPart().turn || currentEntry().turn || 'B' });
  activePlaySize = size;
  activePlayHasMoves = false;
  playing = true;
  el.editMode.setAttribute('aria-pressed', 'false');
  setBusy(false);
  el.boardStatus.textContent = '';
  send({ type: 'go-play-position', game,
    komi: settings.size === size ? settings.komi : defaultKomi(size),
    mode: nextMode });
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
    && ![el.editMode, el.addEntry, el.deleteEntry, el.save].includes(control)); });
  el.clearBoard.disabled = value || !bank || !frameReady || playing;
  if (!value && bank) updateActions();
  renderDirectory();
  if (frameReady && !playing) renderBoard();
}

function updateActions() {
  if (awaitingSelection) {
    el.save.disabled = busy || !frameReady;
    el.deleteEntry.disabled = true;
    return;
  }
  const baseline = JSON.parse(saved);
  el.deleteEntry.disabled = busy;
  const hasCurrentPlay = playing && activePlaySize === size && activePlayHasMoves;
  el.save.disabled = busy || (!hasCurrentPlay && JSON.stringify(bank) === JSON.stringify(baseline));
}

function renderForm(preservePlay = false) {
  if (playing && !preservePlay) returnToEditing();
  const entry = currentEntry();
  const part = currentPart();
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

function renderBoard() {
  if (!frameReady) return;
  if (!bank) {
    send({ type: 'go-editor-position', game: createGame(size), target: null, locked: true });
    return;
  }
  const board = libertyPosition(currentPart(), size).board;
  send({ type: 'go-editor-position', game: createGame(size, { board }), target: null, locked: busy });
  if (awaitingSelection) {
    el.boardStatus.textContent = '';
    return;
  }
  if (course === 'board') {
    el.boardStatus.textContent = '当前尺寸的棋盘可直接编辑并保存。';
    return;
  }
  el.boardStatus.textContent = '当前显示正式题库棋局；点击“保存到题库”会直接更新系统内容。';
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
  currentPart().positions = candidate.positions;
  status(`${size} 路棋盘已修改；点击“保存到题库”直接更新。`);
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
  const selection = el.courseLesson.value === 'score'
    ? { kind: 'practices', entryIndex: 0, partIndex: 0 }
    : undefined;
  await load(el.courseLesson.value, selection);
  el.courseLesson.value = course;
});
el.entry.addEventListener('change', () => {
  if (el.entry.value === '') return;
  if (awaitingSelection && dirty() && !window.confirm('载入棋局会丢弃未保存的临时棋局，确定继续吗？')) {
    el.entry.value = '';
    return;
  }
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
    el.copyNotice.textContent = '将当前棋盘保存为该题库中的新棋局。';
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
  el.copyNotice.textContent = '将当前棋盘保存为新棋局，同时保存本题库中其他未保存的修改；原题恢复为已保存棋盘。';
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
    const newPart = result[targetKind][index].steps[0];
    const persisted = JSON.stringify(result);
    course = targetCourse;
    kind = targetKind;
    entryIndex = index;
    partIndex = 0;
    bank = result;
    saved = persisted;
    awaitingSelection = false;
    rememberSavedParts();
    directoryBanks.set(course, bank);
    bankChanges?.postMessage({ course, revision: result.revision });
    el.copyDialog.close();
    renderForm(true);
    status(`棋局已保存（版本 ${result.revision}）。`);
  } catch (error) {
    el.copyError.textContent = `未能确认保存棋局：${error.message} 当前修改仍在编辑器中。`;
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
  const restored = structuredClone(original);
  const restoredParts = restored.steps || restored.examples || [restored];
  restoredParts.forEach((part, index) => {
    savedPartIndexes.set(part, oldIndexes[index]);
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
  if (!window.confirm(`删除“${item.label}”？此操作会直接更新系统题库，并同时保存本题库中其他未保存的棋局修改。`)) return;
  return deleteCurrentGame();
});

async function deleteCurrentGame() {
  const previousEntryIndex = entryIndex;
  const previousPartIndex = partIndex;
  const previousEntry = currentEntry();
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
  bank[kind][entryIndex] = replacement;
  draftEntry.label = '';
  draftEntry.steps = [{ label: '题目局面', stones: [] }];
  awaitingSelection = true;
  entryIndex = 0;
  partIndex = 0;
  if (await saveSection('board')) return;
  bank[kind][previousEntryIndex] = previousEntry;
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
    for (const field of ['positions', 'positionRef', 'records', 'explanations', 'corner', 'edge', 'anchor', 'pendingTargets', 'targets', 'solutions']) if (entry[field] !== undefined) first[field] = structuredClone(entry[field]);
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
async function saveSection() {
  const label = '棋局';
  const message = (text, error = false) => {
    status(text, error);
  };
  let candidate;
  try {
    candidate = boardSavePayload();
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
    const drafts = bankParts(bank);
    const merged = structuredClone(result);
    if (bankParts(merged).length !== drafts.length) throw new Error('保存响应的棋局数量不匹配，请刷新网页核对。');
    bank = merged;
    rememberSavedParts();
    directoryBanks.set(course, bank);
    saved = JSON.stringify(result);
    bankChanges?.postMessage({ course, revision: result.revision });
    if (playing) renderDirectory();
    else renderForm();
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
  else return saveSection();
});
function requestEditing(purpose) {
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
  const { board } = libertyPosition(currentPart(), size);
  if (!board.some(row => row.some(Boolean))) return;
  currentPart().positions = { ...currentPart().positions, [size]: [] };
  status(`已清空 ${size} 路棋盘；点击“保存到题库”直接更新。`);
  renderBoard();
  updateActions();
});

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
      if (!game || game.size !== size || !Array.isArray(game.board) || !['B', 'W'].includes(game.turn)) throw new Error('当前棋盘无效。');
      createGame(size, { board: game.board, turn: game.turn });
      writeCurrentBoard(game);
      returnToEditing();
      if (purpose === 'save') void saveSection();
      else if (purpose === 'copy') openCopyDialog();
      else if (purpose === 'delete') void deleteCurrentGame();
    } catch (error) {
      setBusy(false);
      status(`无法读取当前棋盘：${error.message}`, true);
    }
  } else if (event.data?.type === 'go-editor-start-play' && !playing && !busy
    && ['manual', 'human-ai', 'ai-ai'].includes(event.data.mode)) {
    enterPlayMode(event.data.mode);
  } else if (event.data?.type === 'go-play-height' && Number.isFinite(event.data.height)) {
    el.playFrame.style.height = `${Math.max(200, event.data.height)}px`;
  } else if (event.data?.type === 'go-editor-moves' && event.data.size === size && Array.isArray(event.data.moves)) {
    activePlaySize = size;
    activePlayHasMoves = event.data.moves.length > 0;
    if (bank) updateActions();
  } else if (event.data?.type === 'go-editor-size' && !busy && !playing && bank && [9, 13, 19].includes(event.data.size)) {
    size = event.data.size;
    renderBoard();
    updateActions();
  } else if (['go-editor-point', 'go-editor-remove'].includes(event.data?.type) && !playing && bank
    && Number.isInteger(event.data.row) && Number.isInteger(event.data.col)
    && event.data.row >= 0 && event.data.row < size && event.data.col >= 0 && event.data.col < size) {
    const { row, col } = libertyPosition(currentPart(), size);
    place(event.data.row, event.data.col, row, col, event.data.type === 'go-editor-remove' ? null : color);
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
load(course, course === 'score' ? { kind: 'practices', entryIndex: 0, partIndex: 0 } : null);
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
