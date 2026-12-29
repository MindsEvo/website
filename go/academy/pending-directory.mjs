import { editorDirectoryEntries, validateEditorBank } from './editor-bank.mjs?v=deleted-entries-1';
import { libertyPosition } from './liberties-schema.mjs';
import { loadStoredLibertiesBank } from './liberties-storage.mjs?v=deleted-entries-1';
import { createGame, passTurn, playStone } from '../core.mjs';
import { defaultKomi } from '../settings.mjs';

const sizes = [9, 13, 19];
const types = ['demos', 'practices', 'quizzes'];
const key = item => `${item.group}\0${item.number}`;
const loadedBanks = new Map();
const publishedBanks = new Map();

function samePosition(left, right) {
  return (left.turn || 'B') === (right.turn || 'B') && sizes.every(size =>
    JSON.stringify(libertyPosition(left, size).board) === JSON.stringify(libertyPosition(right, size).board));
}

function sameRecords(left, right, includeExplanation = false) {
  const recordFor = (position, size) => {
    const record = position.records?.[size];
    return record ? [record.turn, record.komi, record.moves, ...(includeExplanation ? [record.explanation] : [])] : null;
  };
  return sizes.every(size => JSON.stringify(recordFor(left, size)) === JSON.stringify(recordFor(right, size)));
}

export function pendingDirectoryEntries(published, workspace, course, released = []) {
  const pending = {};
  for (const type of types) {
    const positionFor = (bank, item) => ({
      ...item.position,
      turn: item.position.turn || (type === 'quizzes' ? bank[type][item.entryIndex].turn : undefined)
    });
    const originals = new Map(editorDirectoryEntries(published, type, course).map(item => [key(item), {
      position: positionFor(published, item), label: published[type][item.entryIndex].label
    }]));
    for (const item of released.filter(item => item.type === type)) {
      originals.set(key(item), { position: item.position, label: item.label });
    }
    pending[type] = editorDirectoryEntries(workspace, type, course).flatMap(item => {
      if (course === 'score' && type === 'practices' && item.group === 'practices:4' && item.number === 1) return [];
      const original = originals.get(key(item));
      const position = positionFor(workspace, item);
      const displayLabel = workspace[type][item.entryIndex].label;
      if (original && samePosition(original.position, position)
        && (!['score', 'pass'].includes(course) || sameRecords(original.position, position, course === 'score'))
        && (course !== 'life' || (sameRecords(original.position, position, true)
          && JSON.stringify(original.position.explanations || {}) === JSON.stringify(position.explanations || {})))
        && (original.label === undefined || original.label === displayLabel)) return [];
      return [{ ...item, position, displayLabel, changed: Boolean(original) }];
    }).sort((a, b) => a.number - b.number);
  }
  return pending;
}

export async function loadEditorDirectoryBank(course, file) {
  const workspaceUrl = new URL(`editor-${file}`, import.meta.url);
  const response = await fetch(workspaceUrl, { cache: 'no-store' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`编辑题库加载失败（HTTP ${response.status}）。`);
  const source = (await response.text()).trim();
  const prefix = 'export default ';
  if (!source.startsWith(prefix) || !source.endsWith(';')) throw new Error('编辑题库文件格式无效。');
  const metadata = JSON.parse(source.slice(prefix.length, -1));
  let cached = loadedBanks.get(workspaceUrl.href);
  if (!cached || cached.source !== source) {
    const bank = loadStoredLibertiesBank(metadata, workspaceUrl, value => validateEditorBank(value, course));
    cached = { source, bank };
    loadedBanks.set(workspaceUrl.href, cached);
  }
  try {
    return await cached.bank;
  } catch (error) {
    if (loadedBanks.get(workspaceUrl.href) === cached) loadedBanks.delete(workspaceUrl.href);
    throw error;
  }
}

export async function loadPendingDirectory(course, file, released = []) {
  const workspace = await loadEditorDirectoryBank(course, file);
  if (!workspace) return { demos: [], practices: [], quizzes: [] };
  const publishedUrl = new URL(file, import.meta.url);
  let published = publishedBanks.get(publishedUrl.href);
  if (!published) {
    published = import(publishedUrl.href).then(({ default: metadata }) =>
      loadStoredLibertiesBank(metadata, publishedUrl, value => validateEditorBank(value, course)));
    publishedBanks.set(publishedUrl.href, published);
  }
  try {
    published = await published;
  } catch (error) {
    publishedBanks.delete(publishedUrl.href);
    throw error;
  }
  return pendingDirectoryEntries(published, workspace, course, released);
}

export function createPendingPreview({ course, file, content, controls, containers, lesson, recordContainer, setBoard, setFeedback, released = [], menuAdapter }) {
  if (course === 'life' && !recordContainer) throw new Error('棋谱预览缺少课程侧栏。');
  if (!menuAdapter) throw new Error('棋局预览缺少教学菜单适配器。');
  let entries = { demos: [], practices: [], quizzes: [] };
  let current = null;
  let preview = null;
  let disabled = new Map();
  let promptState = null;
  let questionState = null;
  let komiState = null;
  let generation = 0;
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.hidden = true;
  content.append(status);
  const recordPanel = document.createElement('section');
  recordPanel.className = 'lesson-record-panel';
  recordPanel.hidden = true;
  const recordHeading = document.createElement('h4');
  recordHeading.textContent = '已保存棋谱与解说';
  const recordExplanation = document.createElement('p');
  const recordMoves = document.createElement('ol');
  recordMoves.setAttribute('aria-label', '已保存棋谱');
  recordPanel.append(recordHeading, recordExplanation, recordMoves);
  recordContainer?.append(recordPanel);

  function restore() {
    if (!preview) return;
    if (course === 'life') lesson.clearRecord();
    recordPanel.hidden = true;
    for (const [element, value] of disabled) element.disabled = value;
    disabled = new Map();
    if (promptState) promptState.element.textContent = promptState.text;
    promptState = null;
    if (questionState) questionState.element.hidden = questionState.hidden;
    questionState = null;
    if (komiState) komiState.element.value = komiState.value;
    komiState = null;
    preview = null;
  }

  function show(item, size) {
    const position = libertyPosition(item.position, size);
    if (course === 'life' && current.type === 'demos') {
      const record = item.position.records?.[size];
      const explanation = item.position.explanations?.[size] ?? record?.explanation ?? '';
      recordPanel.hidden = !record && !explanation;
      recordExplanation.textContent = explanation || '暂无解说。';
      recordMoves.replaceChildren();
      if (record) {
        for (const move of record.moves) {
          const entry = document.createElement('li');
          const coordinate = move.pass ? '停着' : `${'ABCDEFGHJKLMNOPQRST'[move.col]}${size - move.row}`;
          entry.textContent = `${move.color === 'B' ? '黑' : '白'} ${coordinate}`;
          recordMoves.append(entry);
        }
        for (const [element, value] of disabled) element.disabled = value;
        lesson.loadRecord({
          board: position.board, record, explanation,
          onStep: step => [...recordMoves.children].forEach((entry, index) => {
            entry.setAttribute('aria-current', String(index + 1 === step));
          })
        });
        const sizeSelect = controls.querySelector('select[aria-label="棋盘尺寸"]');
        if (sizeSelect) sizeSelect.disabled = false;
        for (const button of controls.querySelectorAll('button[data-go-mode]')) button.disabled = true;
      } else {
        lesson.clearRecord(size);
        for (const element of disabled.keys()) element.disabled = true;
        const sizeSelect = controls.querySelector('select[aria-label="棋盘尺寸"]');
        if (sizeSelect) sizeSelect.disabled = false;
        setBoard({ size, board: position.board, turn: item.position.turn || 'B' });
        setFeedback(`${item.displayLabel}：当前 ${size} 路尚未保存棋谱。`);
      }
      return;
    }
    const record = ['score', 'pass'].includes(course) ? item.position.records?.[size] : null;
    if (komiState) komiState.element.value = String(record?.komi ?? defaultKomi(size));
    if (record) {
      const game = createGame(size, { board: position.board, turn: record.turn });
      for (const move of record.moves) {
        if (game.turn !== move.color || !(move.pass ? passTurn(game) : playStone(game, move.row, move.col))) {
          throw new Error('棋谱包含非法着法，无法预览终局。');
        }
      }
      setBoard({ size, board: game.board, turn: game.turn });
      const ended = record.moves.length >= 2 && record.moves.slice(-2).every(move => move.pass);
      setFeedback(course === 'pass'
        ? `${item.displayLabel}：已保存棋谱的${ended ? '终局' : '最后局面'}预览。`
        : `${item.displayLabel}：已保存棋谱的${ended ? '终局' : '最后局面'}预览；人工数子讲解待配置。`);
      return;
    }
    setBoard({ size, board: position.board, turn: item.position.turn || 'B' });
    if (course === 'score') {
      setFeedback(`${item.displayLabel}：当前 ${size} 路尚未保存棋谱；人工数子讲解待配置。`);
      return;
    }
    setFeedback(`${item.displayLabel}：棋局待配置，仅供预览；暂不提供解说、判题或参考答案。`);
  }

  function start(item) {
    restore();
    lesson.leave();
    const sizeSelect = controls.querySelector('select[aria-label="棋盘尺寸"]');
    let size = sizes.includes(Number(sizeSelect?.value)) ? Number(sizeSelect.value) : (menuAdapter.getSize?.() ?? 9);
    if (['score', 'life'].includes(course) && !item.position.records?.[size] && item.position.records?.[9]) {
      size = 9;
      if (sizeSelect) sizeSelect.value = '9';
    }
    preview = { item, size };
    const prompt = current.container.parentElement.querySelector('.board-lesson-prompt');
    if (prompt && !(course === 'life' && current.type === 'demos')) {
      promptState = { element: prompt, text: prompt.textContent };
      prompt.textContent = '棋局待配置，仅供预览。';
    }
    const question = current.type === 'quizzes' && current.container.parentElement.querySelector('.liberty-question');
    if (question) {
      questionState = { element: question, hidden: question.hidden };
      question.hidden = true;
    }
    const komiSelect = course === 'score' && controls.querySelector('select[data-setting="komi"]');
    if (komiSelect) komiState = { element: komiSelect, value: komiSelect.value };
    for (const element of [
      ...controls.querySelectorAll('button[data-action], button[data-go-mode]'),
      ...current.container.parentElement.querySelectorAll('.liberty-help button, .liberty-question button'),
      ...content.querySelectorAll('#libertyShowMaterials, #captureShowMaterials'),
      ...(komiSelect ? [komiSelect] : [])
    ]) {
      disabled.set(element, element.disabled);
      element.disabled = true;
    }
    for (const element of [
      ...controls.querySelectorAll('button[data-board-size]'),
      ...(sizeSelect ? [sizeSelect] : [])
    ]) {
      disabled.set(element, element.disabled);
      element.disabled = false;
    }
    show(item, size);
  }

  let active = true;
  async function refreshMenu() {
    const request = ++generation;
    try {
      const result = await loadPendingDirectory(course, file, released);
      if (request !== generation || !active) return;
      entries = result;
      status.hidden = true;
      menuAdapter.setEntries(entries);
      if (preview) {
        const item = entries[current.type].find(candidate => key(candidate) === key(preview.item));
        if (item) {
          preview.item = item;
          show(item, preview.size);
        } else {
          restore();
          current = null;
          menuAdapter.restoreSelection();
        }
      }
    } catch (error) {
      if (request !== generation || !active) return;
      status.textContent = `待配置棋局目录加载失败：${error.message}`;
      status.hidden = false;
    }
  }
  menuAdapter.setPreview({
    restore,
    show(type, item) {
      const latest = entries[type].find(candidate => key(candidate) === key(item));
      if (!latest) {
        setFeedback('待配置棋局已变化，请重新选择。', 'error');
        return false;
      }
      current = { type, container: containers[type] };
      start(latest);
      return true;
    }
  });
  controls.addEventListener('change', event => {
    if (!preview || !event.target.matches('select[aria-label="棋盘尺寸"]')) return;
    event.stopPropagation();
    const size = Number(event.target.value);
    if (!sizes.includes(size)) return;
    preview.size = size;
    menuAdapter.setSize(size);
    show(preview.item, size);
  }, true);
  controls.addEventListener('click', event => {
    if (!preview) return;
    const button = event.target.closest('button[data-board-size]');
    if (!button) return;
    event.stopPropagation();
    const size = Number(button.dataset.boardSize);
    if (!sizes.includes(size)) return;
    preview.size = size;
    menuAdapter.setSize(size);
    for (const sizeButton of controls.querySelectorAll('[data-board-size]')) {
      sizeButton.setAttribute('aria-pressed', String(Number(sizeButton.dataset.boardSize) === size));
    }
    show(preview.item, size);
  }, true);
  window.addEventListener('focus', () => { if (!content.hidden) void refreshMenu(); });
  if (typeof window.BroadcastChannel === 'function') {
    const channel = new window.BroadcastChannel('go-editor-bank-changes');
    channel.addEventListener('message', event => {
      if (event.data?.course === course) void refreshMenu();
    });
  }
  void refreshMenu();
  return {
    get active() { return Boolean(preview); },
    enter() { active = true; void refreshMenu(); },
    leave() {
      active = false;
      generation += 1;
      restore();
      current = null;
    }
  };
}
