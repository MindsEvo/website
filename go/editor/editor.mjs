import { createGame } from '../core.mjs';
import { libertyAnchor, libertyPosition, validateLibertiesBank } from '../academy/liberties-schema.mjs';
import { defaultKomi, loadGoSettings } from '../settings.mjs';
import { courses as courseGroups, loadCourseDirectory } from '../play/bank-directory.mjs';
import { libertyDirectoryEntries, libertyExerciseName, libertyExplanation } from '../academy/liberties-directory.mjs';
import { loadStoredLibertiesBank } from '../academy/liberties-storage.mjs';
import { coordinateName } from '../board-grid.mjs';
import { boardPoint, boardRegionLabels, validateBoardBank } from '../academy/board-schema.mjs';
import { validateCaptureBank } from '../academy/capture-schema.mjs';

const courses = {
  liberties: { title: '气与棋串', file: 'liberties-bank.mjs', validate: validateLibertiesBank },
  board: { title: '棋盘与落子', file: 'board-bank.mjs', validate: validateBoardBank },
  capture: { title: '提子', file: 'capture-bank.mjs', validate: validateCaptureBank }
};
const numberedCourse = id => id === 'liberties' || id === 'capture';
const ids = ['courseGroup', 'courseLesson', 'kind', 'entry', 'addEntry', 'deleteEntry', 'label', 'hintField', 'hint', 'partField', 'part', 'addPart', 'deletePart',
  'exampleLabelField', 'exampleLabel',
  'playFrame', 'editMode', 'playMode', 'clearBoard', 'boardStatus', 'status', 'save', 'reload', 'bankTree', 'bankStatus',
  'captureRecord', 'deleteRecord', 'recordMoves', 'recordExplanation', 'recordStatus', 'answersField', 'answers'];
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
const directoryLists = new Map();
const directoryBanks = new Map();
const basicLessons = new Map();
const answerNames = { center: '中央', top: '上边', corner: '左上角', right: '右边', bottom: '下边', bottomLeft: '左下角', bottomRight: '右下角' };
const regionNames = Object.fromEntries(Object.entries(boardRegionLabels).map(([key, value]) => [value, key]));
const frameTimer = window.setTimeout(() => {
  if (!frameReady) status('棋盘加载超时，请刷新页面重试。', true);
}, 15000);

document.getElementById('showHelp').addEventListener('click', () => document.getElementById('helpDialog').showModal());

const currentEntry = () => bank[kind][entryIndex];
const parts = () => kind === 'demos' ? currentEntry().steps : currentEntry().examples || [currentEntry()];
const currentPart = () => parts()[partIndex];
const dirty = () => bank && JSON.stringify(bank) !== saved;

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
    libertyDirectoryEntries(listedBank, type, numberedCourse(courseId), courseId === 'capture').forEach(item => {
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
        && (type === 'demos' && courseId !== 'capture' || partIndex === item.partIndex)));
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
        setBusy(false);
      });
      list.append(entry);
    });
  }
}

function returnToEditing() {
  playing = false;
  el.editMode.setAttribute('aria-pressed', 'true');
  el.playMode.setAttribute('aria-pressed', 'false');
  renderBoard();
  setBusy(false);
}

function status(message, error = false) {
  el.status.textContent = message;
  el.status.dataset.error = String(error);
}

function setBusy(value) {
  busy = value;
  controls.forEach(control => { control.disabled = value || !bank || (playing && control !== el.editMode && control !== el.captureRecord); });
  el.reload.disabled = value || playing;
  el.playMode.disabled = value || !bank || !frameReady || playing;
  el.clearBoard.disabled = value || !bank || !frameReady || playing;
  if (!value && bank && !playing) updateActions();
  if (!value && bank) renderRecord();
  renderDirectory();
  if (frameReady && !playing) renderBoard();
}

function updateActions() {
  el.deleteEntry.disabled = busy || bank[kind].length <= 1;
  el.deletePart.disabled = busy || parts().length <= 1;
  el.save.disabled = busy || !dirty();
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
  const demo = kind === 'demos';
  el.courseGroup.value = 'basic-rules.html';
  el.courseLesson.value = course;
  el.kind.value = kind;
  fillOptions(el.entry, bank[kind].map(item => item.label), entryIndex);
  el.label.value = entry.label;
  el.hintField.hidden = demo || course !== 'board';
  el.hint.value = (course === 'board' ? entry.prompt : entry.hint) || '';
  el.answersField.hidden = demo || course !== 'board';
  el.answers.value = !demo && course === 'board' ? entry.moves.map(move => (
    move.region ? `${boardRegionLabels[move.region]}*${move.count}` : answerNames[move.point] || move.point
  )).join('、') : '';
  const hasExamples = !demo && Boolean(entry.examples);
  el.exampleLabelField.hidden = !hasExamples || numberedCourse(course);
  el.exampleLabel.value = hasExamples ? part.label : '';
  el.partField.hidden = demo || course === 'board';
  el.addPart.hidden = demo || course === 'board';
  el.deletePart.hidden = course === 'board' || (demo && (course !== 'capture' || parts().length <= 1));
  fillOptions(el.part, demo ? [] : parts().map((item, index) => numberedCourse(course)
    ? libertyExerciseName(entry.label, index, 'L2', item.number) : item.label || '当前局面'), partIndex);
  palette.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.color === color)));
  updateActions();
  renderDirectory();
  renderBoard();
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
  el.boardStatus.textContent = '';
}

function renderRecord() {
  const record = currentPart().records?.[size];
  el.captureRecord.disabled = busy || !frameReady || !playing;
  el.deleteRecord.disabled = busy || playing || !record;
  el.recordExplanation.disabled = busy || playing || (!numberedCourse(course) && !record);
  el.recordMoves.value = record ? record.moves.map((move, index) =>
    `${index + 1}. ${move.color === 'B' ? '黑' : '白'} ${move.pass ? '停着' : `${coordinateName(move.col)}${size - move.row}`}`
  ).join('  ') : '';
  el.recordExplanation.value = numberedCourse(course) ? libertyExplanation(currentPart(), size) : record?.explanation || '';
  el.recordStatus.textContent = record
    ? `${size} 路：${record.turn === 'B' ? '黑' : '白'}先，${record.moves.length} 手，白贴 ${record.komi} 目。`
    : `${size} 路尚无棋谱。`;
}

function discardRecordForPositionChange() {
  if (!currentPart().records?.[size]) return true;
  if (!window.confirm('更改起始局面会删除此尺寸的棋谱，请检查解说是否仍然适用。确定继续吗？')) return false;
  if (numberedCourse(course) && currentPart().explanations?.[size] === undefined && currentPart().records[size].explanation) {
    currentPart().explanations = { ...currentPart().explanations, [size]: currentPart().records[size].explanation };
  }
  delete currentPart().records[size];
  if (!Object.keys(currentPart().records).length) delete currentPart().records;
  return true;
}

function markTeachingTargetPending() {
  if (!numberedCourse(course)) return;
  const pending = currentPart().pendingTargets || [];
  if (!pending.includes(size)) currentPart().pendingTargets = [...pending, size];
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
  markTeachingTargetPending();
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
  try {
    response = await fetch(`http://localhost:8787/api/v1/go/${courses[courseId].file.replace('.mjs', '')}`, { ...options, signal: controller.signal });
  } catch (error) {
    const detail = controller.signal.aborted ? '连接超时' : error.message;
    throw new ServiceUnavailableError(`无法连接本地题库服务（端口 8787）：${detail}`);
  } finally {
    window.clearTimeout(timeout);
  }
  if (courseId === 'capture' && response.status === 404) {
    throw new ServiceVersionError('本地服务尚未加载提子题库，请重启本地服务后保存');
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(`本地服务返回了无效响应（HTTP ${response.status}），请刷新题库核对。`);
  }
  if (!response.ok || !result.ok) throw new Error(result.error || `本地服务错误（HTTP ${response.status}）。`);
  return courses[courseId].validate(result.bank);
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
      ({ kind, entryIndex, partIndex } = selection);
      if (!bank[kind]?.[entryIndex]) { kind = 'demos'; entryIndex = 0; partIndex = 0; }
      renderForm();
      status(`已${offline ? '从网页' : ''}载入${courses[course].title}题库（版本 ${bank.revision}）${offline ? `，${offlineReason}` : ''}。`);
    }
    setBusy(false);
  }
}

el.kind.addEventListener('change', () => { kind = el.kind.value; entryIndex = 0; partIndex = 0; renderForm(); });
el.courseLesson.addEventListener('change', async () => {
  await load(el.courseLesson.value);
  if (bank) renderForm();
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
el.hint.addEventListener('input', () => {
  if (course !== 'board') return;
  currentEntry().prompt = el.hint.value;
  updateActions();
});
el.answers.addEventListener('input', () => {
  if (course !== 'board' || kind !== 'practices') return;
  const names = Object.fromEntries(Object.entries(answerNames).map(([key, value]) => [value, key]));
  currentEntry().moves = el.answers.value.split(/[、,，\s]+/).filter(Boolean).map(value => {
    const match = /^([^*×]+)(?:[*×](\d+))?$/.exec(value);
    if (match && Object.hasOwn(regionNames, match[1])) {
      return { region: regionNames[match[1]], count: match[2] === undefined ? 1 : Number(match[2]) };
    }
    return { point: names[value] || (Object.hasOwn(answerNames, value) || ['centerUp', 'centerRight'].includes(value) ? value : value.toUpperCase()) };
  });
  updateActions();
});
el.recordExplanation.addEventListener('input', () => {
  const record = currentPart().records?.[size];
  if (playing) return;
  if (numberedCourse(course)) {
    currentPart().explanations = { ...currentPart().explanations, [size]: el.recordExplanation.value };
    if (record) record.explanation = el.recordExplanation.value;
  } else if (record) {
    record.explanation = el.recordExplanation.value;
  } else return;
  updateActions();
});
el.deleteRecord.addEventListener('click', () => {
  if (!currentPart().records?.[size] || !window.confirm(`删除 ${size} 路棋谱？保存题库后生效。`)) return;
  if (numberedCourse(course) && currentPart().explanations?.[size] === undefined && currentPart().records[size].explanation) {
    currentPart().explanations = { ...currentPart().explanations, [size]: currentPart().records[size].explanation };
  }
  delete currentPart().records[size];
  if (!Object.keys(currentPart().records).length) delete currentPart().records;
  renderRecord();
  updateActions();
});
el.captureRecord.addEventListener('click', () => {
  if (playing && !busy) send({ type: 'go-editor-request-record' });
});
el.exampleLabel.addEventListener('input', () => {
  currentPart().label = el.exampleLabel.value;
  el.part.options[partIndex].textContent = el.exampleLabel.value || '（未命名）';
  updateActions();
});
palette.forEach(button => button.addEventListener('click', () => {
  color = button.dataset.color;
  palette.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
}));
el.addEntry.addEventListener('click', () => {
  const part = course === 'board' ? { stones: [] } : { stones: [[0, 0, course === 'capture' ? 'W' : 'B']], pendingTargets: [9, 13, 19] };
  bank[kind].push(kind === 'demos'
    ? { label: '新动态观察', steps: [{ ...part, text: course === 'board' ? '请观察棋盘。' : '请观察棋盘上的棋子。' }] }
    : course === 'board'
      ? { label: '新落子练习', ...part, prompt: '请在 {center} 落子。', moves: [{ point: 'center' }] }
      : { label: course === 'capture' ? '新提子练习' : '新找气练习', ...part,
        hint: course === 'capture' ? '请找出白棋串的最后一口气。' : '请点击黑棋串上下左右相邻的空点。' });
  entryIndex = bank[kind].length - 1;
  partIndex = 0;
  renderForm();
  status('已新增题目，保存后生效。');
});
el.deleteEntry.addEventListener('click', () => {
  if (bank[kind].length <= 1 || !window.confirm(`删除“${currentEntry().label}”？保存后才会生效。`)) return;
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
    for (const field of ['positions', 'positionRef', 'records', 'explanations', 'corner', 'edge', 'anchor', 'pendingTargets', 'targets', 'solutions']) if (entry[field] !== undefined) first[field] = entry[field];
    for (const field of ['stones', 'positions', 'positionRef', 'records', 'explanations', 'number', 'corner', 'edge', 'anchor', 'pendingTargets', 'targets', 'solutions']) delete entry[field];
    entry.examples = [first];
  }
  entry.examples.forEach((example, index) => { if (example.number === undefined) example.number = index + 1; });
  const number = Math.max(...entry.examples.map(example => example.number)) + 1;
  entry.examples.push({ label: `例子 ${number}`, number, anchor: libertyAnchor(currentPart()),
    stones: [[0, 0, course === 'capture' ? 'W' : 'B']], pendingTargets: [9, 13, 19] });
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
el.save.addEventListener('click', async () => {
  try {
    courses[course].validate(bank);
  } catch (error) {
    status(`无法保存：${error.message}`, true);
    return;
  }
  setBusy(true);
  status('正在保存题库…');
  try {
    bank = await request({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bank) });
    directoryBanks.set(course, bank);
    saved = JSON.stringify(bank);
    renderForm();
    status(`已保存版本 ${bank.revision}。请刷新教学页和对弈页以使用最新内容。`);
  } catch (error) {
    status(`未能确认保存：${error.message} 未保存的内容仍在本页，请核对后重试。`, true);
  } finally {
    setBusy(false);
  }
});
el.reload.addEventListener('click', () => load());
el.editMode.addEventListener('click', () => {
  if (playing) returnToEditing();
});
el.clearBoard.addEventListener('click', () => {
  if (busy || playing || !bank || !frameReady) return;
  const { board } = libertyPosition(currentPart(), size);
  if (!board.some(row => row.some(Boolean)) || !discardRecordForPositionChange()) return;
  currentPart().positions = { ...currentPart().positions, [size]: [] };
  markTeachingTargetPending();
  status(`已清空 ${size} 路棋盘，其他尺寸和解说不受影响；保存后生效。`);
  renderBoard();
  updateActions();
});
el.playMode.addEventListener('click', () => {
  if (!frameReady || !bank || busy || playing) return;
  const { board } = libertyPosition(currentPart(), size);
  const record = currentPart().records?.[size];
  const settings = loadGoSettings();
  playing = true;
  el.editMode.setAttribute('aria-pressed', 'false');
  el.playMode.setAttribute('aria-pressed', 'true');
  setBusy(false);
  el.boardStatus.textContent = '正在对弈验证；返回编辑摆子将保留原题目局面，不保存验证时的落子。';
  send({ type: 'go-play-position', game: createGame(size, { board, turn: record?.turn || currentPart().turn }),
    komi: record?.komi ?? (settings.size === size ? settings.komi : defaultKomi(size)), mode: 'manual' });
});
window.addEventListener('message', event => {
  if (event.origin !== window.location.origin || event.source !== el.playFrame.contentWindow) return;
  if (event.data?.type === 'go-play-ready') {
    frameReady = true;
    window.clearTimeout(frameTimer);
    setBusy(busy);
  } else if (event.data?.type === 'go-play-height' && Number.isFinite(event.data.height)) {
    el.playFrame.style.height = `${Math.max(200, event.data.height)}px`;
  } else if (event.data?.type === 'go-editor-size' && !playing && bank && [9, 13, 19].includes(event.data.size)) {
    size = event.data.size;
    renderBoard();
  } else if (['go-editor-point', 'go-editor-remove'].includes(event.data?.type) && !playing && bank
    && Number.isInteger(event.data.row) && Number.isInteger(event.data.col)
    && event.data.row >= 0 && event.data.row < size && event.data.col >= 0 && event.data.col < size) {
    const { row, col } = libertyPosition(currentPart(), size);
    place(event.data.row, event.data.col, row, col, event.data.type === 'go-editor-remove' ? null : color);
  } else if (event.data?.type === 'go-editor-record' && playing && bank && !busy) {
    const { initial, moves, komi, recordSize } = event.data;
    const { board } = libertyPosition(currentPart(), size);
    if (recordSize !== size || !initial || JSON.stringify(initial.board) !== JSON.stringify(board)
      || initial.previousPositionKey || initial.moves?.length || initial.captures?.B || initial.captures?.W) {
      status('当前对弈的起始局面与题目不一致，请返回编辑并重新开始验证。', true);
      return;
    }
    if (!Array.isArray(moves) || !moves.length) {
      status('尚无落子记录，请先完成至少一手。', true);
      return;
    }
    if (currentPart().records?.[size] && !window.confirm(`替换已有的 ${size} 路棋谱？原解说会保留。`)) return;
    const candidate = structuredClone(bank);
    const candidateEntry = candidate[kind][entryIndex];
    const candidatePart = kind === 'demos' ? candidateEntry.steps[partIndex] : (candidateEntry.examples || [candidateEntry])[partIndex];
    candidatePart.records = { ...candidatePart.records, [size]: {
      turn: initial.turn, komi, moves, explanation: currentPart().records?.[size]?.explanation || ''
    } };
    try {
      courses[course].validate(candidate);
    } catch (error) {
      status(`无法记录棋谱：${error.message}`, true);
      return;
    }
    currentPart().records = candidatePart.records;
    renderRecord();
    status('棋谱已记录到草稿，返回编辑可填写解说；点击“保存到题库”后生效。');
  } else if (event.data?.type === 'go-play-position-error') {
    returnToEditing();
    status(`无法载入棋盘：${event.data.message}`, true);
  }
});
el.playFrame.addEventListener('error', () => {
  window.clearTimeout(frameTimer);
  status('棋盘加载失败，请刷新页面重试。', true);
});
loadCourseDirectory(el.bankTree, el.bankStatus, ({ course: group, lesson, level, button, list }) => {
  const courseId = group.file === 'basic-rules.html' && Object.keys(courses).find(id => courses[id].title === lesson.title);
  if (group.file === 'basic-rules.html' && !basicLessons.has(lesson.index)) {
    basicLessons.set(lesson.index, { title: lesson.title, id: courseId });
    el.courseLesson.replaceChildren();
    [...basicLessons.entries()].sort((a, b) => a[0] - b[0]).forEach(([, item]) => {
      const option = document.createElement('option');
      option.value = item.id || '';
      option.textContent = item.title + (item.id ? '' : '（暂不可编辑）');
      option.disabled = !item.id;
      el.courseLesson.append(option);
    });
    el.courseLesson.value = course;
  }
  if (!courseId) {
    button.disabled = true;
    button.title = '暂不支持编辑';
    button.textContent += '（暂不可编辑）';
    return;
  }
  const type = level.heading === '动态观察' ? 'demos' : 'practices';
  list.hidden = true;
  button.addEventListener('click', () => { list.hidden = !list.hidden; });
  directoryLists.set(`${courseId}:${type}`, { courseId, type, button, list });
  renderDirectory();
});
for (const [title, file] of courseGroups) {
  const option = document.createElement('option');
  option.value = file;
  option.textContent = title + (file === 'basic-rules.html' ? '' : '（暂不可编辑）');
  option.disabled = file !== 'basic-rules.html';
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
  import(url.href)
    .then(module => loadStoredLibertiesBank(module.default, url, config.validate))
    .then(value => { if (!directoryBanks.has(id)) directoryBanks.set(id, value); renderDirectory(); })
    .catch(error => { if (!directoryBanks.has(id)) directoryBanks.set(id, error); renderDirectory(); });
}
