import { createGame, getGroupInfo } from '../core.mjs';
import { libertyPosition, validateLibertiesBank } from '../academy/liberties-schema.mjs';
import { defaultKomi, loadGoSettings } from '../settings.mjs';
import { loadCourseDirectory } from '../play/bank-directory.mjs';

const api = 'http://localhost:8787/api/v1/go/liberties-bank';
const ids = ['kind', 'entry', 'addEntry', 'deleteEntry', 'label', 'hintField', 'hint', 'partField', 'part', 'addPart', 'deletePart',
  'exampleLabelField', 'exampleLabel', 'narrationField', 'narration', 'demoOptions', 'highlight', 'diagonals',
  'playFrame', 'editMode', 'playMode', 'boardStatus', 'connectionStatus', 'status', 'save', 'reload', 'bankTree', 'bankStatus'];
const el = Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));
const controls = [...document.querySelectorAll('.editor-layout button, .editor-layout input, .editor-layout select, .editor-layout textarea')];
const palette = [...document.querySelectorAll('[data-color]')];
let bank = null;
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
const frameTimer = window.setTimeout(() => {
  if (!frameReady) status('棋盘加载超时，请刷新页面重试。', true);
}, 15000);

const currentEntry = () => bank[kind][entryIndex];
const parts = () => kind === 'demos' ? currentEntry().steps : currentEntry().examples || [currentEntry()];
const currentPart = () => parts()[partIndex];
const dirty = () => bank && JSON.stringify(bank) !== saved;

function send(message) {
  el.playFrame.contentWindow.postMessage(message, window.location.origin);
}

function renderDirectory() {
  for (const [type, { button, list }] of directoryLists) {
    button.disabled = !bank || busy;
    list.replaceChildren();
    if (!bank) continue;
    bank[type].forEach((item, index) => {
      const entry = document.createElement('button');
      entry.type = 'button';
      entry.className = 'bank-item';
      entry.textContent = item.label || '（未命名）';
      entry.setAttribute('aria-pressed', String(kind === type && entryIndex === index));
      entry.addEventListener('click', () => {
        if (busy) return;
        kind = type;
        entryIndex = index;
        partIndex = 0;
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

function connectionWarning(message) {
  el.connectionStatus.textContent = message;
  el.connectionStatus.hidden = !message;
}

function setBusy(value) {
  busy = value;
  controls.forEach(control => { control.disabled = value || !bank || (playing && control !== el.editMode); });
  el.reload.disabled = value || playing;
  el.playMode.disabled = value || !bank || !frameReady || playing;
  if (!value && bank && !playing) updateActions();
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
  el.kind.value = kind;
  fillOptions(el.entry, bank[kind].map(item => item.label), entryIndex);
  el.label.value = entry.label;
  el.hintField.hidden = demo;
  el.hint.value = entry.hint || '';
  el.narrationField.hidden = !demo;
  el.narration.value = part.text || '';
  el.demoOptions.hidden = !demo;
  el.highlight.checked = Boolean(part.highlight);
  el.diagonals.checked = Boolean(part.diagonals);
  const hasExamples = !demo && Boolean(entry.examples);
  el.exampleLabelField.hidden = !hasExamples;
  el.exampleLabel.value = hasExamples ? part.label : '';
  el.partField.firstChild.textContent = demo ? '选择步骤' : '选择例子';
  fillOptions(el.part, parts().map((item, index) => demo ? `步骤 ${index + 1}` : item.label || '当前局面'), partIndex);
  el.addPart.textContent = demo ? '新增步骤' : '新增例子';
  el.deletePart.textContent = demo ? '删除步骤' : '删除例子';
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
  const { board, row, col } = libertyPosition(currentPart(), size);
  send({ type: 'go-editor-position', game: createGame(size, { board }), target: { row, col }, locked: busy });
  if (board[row][col] !== 'B') {
    el.boardStatus.textContent = '目标位置需要黑棋；请在保存前补回。';
    return;
  }
  const count = getGroupInfo(board, row, col).liberties.length;
  el.boardStatus.textContent = `目标黑棋串目前有 ${count} 口气。${count ? '' : '练习题须至少保留一口气。'}`;
}

function place(row, col, targetRow, targetCol, stoneColor) {
  if (busy || playing || !bank) return;
  const dr = row - targetRow;
  const dc = col - targetCol;
  const candidate = structuredClone(currentPart());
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
  status(`${size} 路局面已修改，其他尺寸不受影响；保存后生效。`);
  renderBoard();
  updateActions();
}

class ServiceUnavailableError extends Error {}

async function request(options) {
  let response;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);
  try {
    response = await fetch(api, { ...options, signal: controller.signal });
  } catch (error) {
    const detail = controller.signal.aborted ? '连接超时' : error.message;
    throw new ServiceUnavailableError(`无法连接本地题库服务（端口 8787）：${detail}`);
  } finally {
    window.clearTimeout(timeout);
  }
  connectionWarning('');
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(`本地服务返回了无效响应（HTTP ${response.status}），请刷新题库核对。`);
  }
  if (!response.ok || !result.ok) throw new Error(result.error || `本地服务错误（HTTP ${response.status}）。`);
  return validateLibertiesBank(result.bank);
}

async function load() {
  if (dirty() && !window.confirm('重新载入会丢弃未保存的修改，确定继续吗？')) return;
  setBusy(true);
  status('正在载入题库…');
  try {
    bank = await request({ cache: 'no-store' });
    saved = JSON.stringify(bank);
    entryIndex = 0;
    partIndex = 0;
    renderForm();
    connectionWarning('');
    status(`已载入题库（版本 ${bank.revision}）。`);
  } catch (error) {
    if (error instanceof ServiceUnavailableError) {
      connectionWarning('本地题库服务未连接。可在本页编辑草稿；保存前请启动 8787 服务。');
      if (!bank) {
        try {
          const url = new URL('../academy/liberties-bank.mjs', import.meta.url);
          url.searchParams.set('read', String(Date.now()));
          bank = validateLibertiesBank(structuredClone((await import(url.href)).default));
          saved = JSON.stringify(bank);
          entryIndex = 0;
          partIndex = 0;
          renderForm();
          status(`已从网页载入题库（版本 ${bank.revision}），尚未连接本地服务。`);
        } catch (fallbackError) {
          status(`${error.message}；网页题库也无法载入：${fallbackError.message}`, true);
        }
      } else {
        status(`${error.message}。当前内容仍保留在本页。`, true);
      }
    } else {
      status(error.message, true);
    }
  } finally {
    setBusy(false);
  }
}

el.kind.addEventListener('change', () => { kind = el.kind.value; entryIndex = 0; partIndex = 0; renderForm(); });
el.entry.addEventListener('change', () => { entryIndex = Number(el.entry.value); partIndex = 0; renderForm(); });
el.part.addEventListener('change', () => { partIndex = Number(el.part.value); renderForm(); });
el.label.addEventListener('input', () => {
  currentEntry().label = el.label.value;
  el.entry.options[entryIndex].textContent = el.label.value || '（未命名）';
  renderDirectory();
  updateActions();
});
el.hint.addEventListener('input', () => { currentEntry().hint = el.hint.value; updateActions(); });
el.narration.addEventListener('input', () => { currentPart().text = el.narration.value; updateActions(); });
el.exampleLabel.addEventListener('input', () => {
  currentPart().label = el.exampleLabel.value;
  el.part.options[partIndex].textContent = el.exampleLabel.value || '（未命名）';
  updateActions();
});
for (const option of ['highlight', 'diagonals']) {
  el[option].addEventListener('change', () => { currentPart()[option] = el[option].checked; updateActions(); });
}
palette.forEach(button => button.addEventListener('click', () => {
  color = button.dataset.color;
  palette.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
}));
el.addEntry.addEventListener('click', () => {
  const part = { stones: [[0, 0, 'B']] };
  bank[kind].push(kind === 'demos'
    ? { label: '新动态观察', steps: [{ ...part, text: '请填写步骤解说。' }] }
    : { label: '新找气练习', ...part, hint: '请填写练习提示。' });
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
  const entry = currentEntry();
  if (kind === 'demos') {
    entry.steps.push({ stones: [[0, 0, 'B']], text: '请填写步骤解说。' });
  } else {
    if (!entry.examples) {
      const first = { label: '例子一', stones: entry.stones };
      for (const field of ['positions', 'corner', 'edge', 'anchor']) if (entry[field] !== undefined) first[field] = entry[field];
      for (const field of ['stones', 'positions', 'corner', 'edge', 'anchor']) delete entry[field];
      entry.examples = [first];
    }
    entry.examples.push({ label: `例子 ${entry.examples.length + 1}`, stones: [[0, 0, 'B']] });
  }
  partIndex = parts().length - 1;
  renderForm();
});
el.deletePart.addEventListener('click', () => {
  if (parts().length <= 1 || !window.confirm(`删除当前${kind === 'demos' ? '步骤' : '例子'}？`)) return;
  parts().splice(partIndex, 1);
  partIndex = Math.min(partIndex, parts().length - 1);
  renderForm();
});
el.save.addEventListener('click', async () => {
  try {
    validateLibertiesBank(bank);
  } catch (error) {
    status(`无法保存：${error.message}`, true);
    return;
  }
  setBusy(true);
  status('正在保存题库…');
  try {
    bank = await request({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bank) });
    saved = JSON.stringify(bank);
    renderForm();
    connectionWarning('');
    status(`已保存版本 ${bank.revision}。请刷新教学页和对弈页以使用最新内容。`);
  } catch (error) {
    if (error instanceof ServiceUnavailableError) {
      connectionWarning('本地题库服务未连接。草稿仍在本页；保存前请启动 8787 服务。');
    }
    status(`未能确认保存：${error.message} 未保存的内容仍在本页，请核对后重试。`, true);
  } finally {
    setBusy(false);
  }
});
el.reload.addEventListener('click', load);
el.editMode.addEventListener('click', () => {
  if (playing) returnToEditing();
});
el.playMode.addEventListener('click', () => {
  if (!frameReady || !bank || busy || playing) return;
  const { board } = libertyPosition(currentPart(), size);
  const settings = loadGoSettings();
  playing = true;
  el.editMode.setAttribute('aria-pressed', 'false');
  el.playMode.setAttribute('aria-pressed', 'true');
  setBusy(false);
  el.boardStatus.textContent = '正在对弈验证；返回编辑摆子将保留原题目局面，不保存验证时的落子。';
  send({ type: 'go-play-position', game: createGame(size, { board }),
    komi: settings.size === size ? settings.komi : defaultKomi(size), mode: 'manual' });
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
  } else if (event.data?.type === 'go-play-position-error') {
    returnToEditing();
    status(`无法载入棋盘：${event.data.message}`, true);
  }
});
el.playFrame.addEventListener('error', () => {
  window.clearTimeout(frameTimer);
  status('棋盘加载失败，请刷新页面重试。', true);
});
loadCourseDirectory(el.bankTree, el.bankStatus, ({ course, lesson, level, button, list }) => {
  if (course.file !== 'basic-rules.html' || lesson.title !== '气与棋串') {
    button.disabled = true;
    button.title = '暂不支持编辑';
    button.textContent += '（暂不可编辑）';
    return;
  }
  const type = level.heading === '动态观察' ? 'demos' : 'practices';
  list.hidden = true;
  button.addEventListener('click', () => { list.hidden = !list.hidden; });
  directoryLists.set(type, { button, list });
  renderDirectory();
});
window.addEventListener('beforeunload', event => {
  if (!dirty()) return;
  event.preventDefault();
  event.returnValue = '';
});
setBusy(true);
load();
