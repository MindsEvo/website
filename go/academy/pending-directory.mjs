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
        && (course !== 'score' || sameRecords(original.position, position))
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

export function createPendingPreview({ course, file, content, controls, containers, selectors = {}, practiceGroupSelector, quizGroupSelector, lesson, recordContainer, setBoard, setFeedback, released = [], menuAdapter }) {
  if (course === 'life' && !recordContainer) throw new Error('棋谱预览缺少课程侧栏。');
  let entries = { demos: [], practices: [], quizzes: [] };
  let current = null;
  let preview = null;
  let disabled = new Map();
  let promptState = null;
  let questionState = null;
  let komiState = null;
  let generation = 0;
  let selectionVersion = 0;
  let keepPublished = false;
  const generated = new Map();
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
    const record = course === 'score' ? item.position.records?.[size] : null;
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
      setFeedback(`${item.displayLabel}：已保存棋谱的${ended ? '终局' : '最后局面'}预览；人工数子讲解待配置。`);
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
    let size = sizes.includes(Number(sizeSelect?.value)) ? Number(sizeSelect.value) : (menuAdapter?.getSize?.() ?? 9);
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
      ...(menuAdapter ? content.querySelectorAll('#libertyShowMaterials, #captureShowMaterials') : []),
      ...(komiSelect ? [komiSelect] : [])
    ]) {
      disabled.set(element, element.disabled);
      element.disabled = true;
    }
    if (menuAdapter) {
      for (const element of [
        ...controls.querySelectorAll('button[data-board-size]'),
        ...(sizeSelect ? [sizeSelect] : [])
      ]) {
        disabled.set(element, element.disabled);
        element.disabled = false;
      }
    }
    show(item, size);
  }

  function selectorFor(type, container) {
    const existing = selectors[type];
    if (existing && !existing.closest('[hidden]')) return existing;
    if (!generated.has(type)) {
      const label = document.createElement('label');
      label.className = 'liberty-example-picker';
      const caption = document.createElement('span');
      caption.textContent = '选择棋局';
      const select = document.createElement('select');
      select.setAttribute('aria-label', '选择待配置棋局');
      label.append(caption, select);
      container.after(label);
      generated.set(type, { label, select });
    }
    return generated.get(type).select;
  }

  function renderChoices() {
    if (!current) return null;
    const { type, group, container } = current;
    const items = entries[type].filter(item => item.group === group);
    const select = selectorFor(type, container);
    const generatedSelector = generated.get(type);
    const created = generatedSelector?.select === select ? generatedSelector : null;
    if (generatedSelector && !created) generatedSelector.label.hidden = true;
    if (created) {
      created.label.hidden = !items.length;
      select.replaceChildren();
      const original = document.createElement('option');
      original.value = 'published';
      original.textContent = course === 'life' && group === 'demos:9' ? '待配置入口'
        : course === 'score' && group === 'demos:4'
        ? released.some(item => item.type === type && item.group === group && item.number === 1) ? '已配置棋局' : '待配置入口'
        : '原有教学内容';
      select.append(original);
    } else {
      for (const option of [...select.options]) {
        if (option.value.startsWith('pending:')) option.remove();
      }
    }
    for (const item of items) {
      const option = document.createElement('option');
      option.value = `pending:${item.number}`;
      const saved = course === 'life' && type === 'demos' && Object.keys(item.position.records || {}).length;
      option.textContent = `${String(item.number).padStart(2, '0')}. ${item.displayLabel}${saved ? '（已保存棋谱）' : item.changed ? '（修改待配置）' : '（待配置）'}`;
      select.append(option);
    }
    if (preview) select.value = `pending:${preview.item.number}`;
    updateNavigation(select);
    return select;
  }

  function updateNavigation(select) {
    if (generated.get(current.type)?.select === select) return;
    const parent = current.container.parentElement;
    const previous = parent.querySelector('[id$="PreviousExercise"]');
    const next = parent.querySelector('[id$="NextExercise"]');
    if (!previous || !next) return;
    const index = navigationIndex(select);
    previous.disabled = index <= 0;
    next.disabled = index < 0 || index >= navigationOptions(select).length - 1;
  }

  function navigationOptions(select) {
    return [...select.options].filter(option => {
      if (!option.value.startsWith('pending:')) return true;
      const number = Number(option.value.slice('pending:'.length));
      return !entries[current.type].some(item => item.group === current.group && item.number === number && item.changed);
    });
  }

  function navigationIndex(select) {
    const options = navigationOptions(select);
    if (preview?.item.changed) {
      const index = options.findIndex(option =>
        Number(option.dataset.positionNumber) === preview.item.number);
      if (index >= 0) return index;
    }
    return options.indexOf(select.options[select.selectedIndex]);
  }

  function changedForOption(select, option) {
    const number = generated.get(current.type)?.select === select
      ? current.positionNumber ?? 1 : Number(option?.dataset.positionNumber);
    return entries[current.type].find(item => item.group === current.group && item.number === number && item.changed);
  }

  async function refresh(showChanged = false) {
    const request = ++generation;
    const selection = selectionVersion;
    try {
      const result = await loadPendingDirectory(course, file, released);
      if (request !== generation || !current) return;
      entries = result;
      status.hidden = true;
      if (preview && current) {
        const item = entries[current.type].find(candidate => key(candidate) === key(preview.item));
        if (item) {
          preview.item = item;
          show(item, preview.size);
        } else {
          restore();
          current.button.click();
          return;
        }
      }
      const select = renderChoices();
      if (showChanged && !preview && selection === selectionVersion) {
        const item = changedForOption(select, select.options[select.selectedIndex]);
        if (item) {
          start(item);
          renderChoices();
        }
      }
    } catch (error) {
      if (request !== generation) return;
      status.textContent = `待配置棋局目录加载失败：${error.message}`;
      status.hidden = false;
    }
  }

  const groupSelectors = { practices: practiceGroupSelector, quizzes: quizGroupSelector };

  if (menuAdapter) {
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
        current = { type, group: latest.group, container: containers[type] };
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

  function selectGrouped(button, type) {
    const selector = groupSelectors[type];
    const option = selector.options[selector.selectedIndex];
    const bankIndex = option?.dataset.bankIndex;
    if (bankIndex === undefined) return;
    current = { type, group: `${type}:${bankIndex}`, container: containers[type], button,
      positionNumber: Number(option.dataset.positionNumber || 1) };
    const showChanged = !keepPublished;
    keepPublished = false;
    queueMicrotask(renderChoices);
    refresh(showChanged);
  }

  content.addEventListener('click', event => {
    const navigation = event.target.closest('button[id$="PreviousExercise"], button[id$="NextExercise"]');
    if (navigation && practiceGroupSelector && current?.type === 'practices') {
      restore();
      current = null;
      generation += 1;
      for (const { label } of generated.values()) label.hidden = true;
      const selection = ++selectionVersion;
      queueMicrotask(() => {
        if (selection !== selectionVersion) return;
        const button = containers.practices.querySelector('[data-mode="practice"][aria-pressed="true"]');
        if (button) selectGrouped(button, 'practices');
      });
      return;
    }
    if (navigation && current) {
      const select = selectorFor(current.type, current.container);
      const delta = navigation.id.endsWith('NextExercise') ? 1 : -1;
      const option = navigationOptions(select)[navigationIndex(select) + delta];
      if (option && (preview || option.value.startsWith('pending:') || changedForOption(select, option))) {
        event.stopPropagation();
        const changed = changedForOption(select, option);
        select.value = changed ? `pending:${changed.number}` : option.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      queueMicrotask(renderChoices);
      return;
    }
    const button = event.target.closest('button[data-mode][data-index]');
    if (!button) return;
    const type = types.find(name => containers[name]?.contains(button));
    if (!type) return;
    restore();
    for (const { label } of generated.values()) label.hidden = true;
    if (button.dataset.pendingExcluded === 'true') {
      current = null;
      generation += 1;
      selectionVersion += 1;
      return;
    }
    if (groupSelectors[type]) {
      current = null;
      generation += 1;
      const selection = ++selectionVersion;
      queueMicrotask(() => {
        if (selection === selectionVersion) selectGrouped(button, type);
      });
      return;
    }
    selectionVersion += 1;
    current = { type, group: `${type}:${button.dataset.index}`, container: containers[type], button };
    const showChanged = !keepPublished;
    keepPublished = false;
    queueMicrotask(renderChoices);
    refresh(showChanged);
  }, true);

  content.addEventListener('change', event => {
    const groupedType = ['practices', 'quizzes'].find(type => groupSelectors[type] && event.target === groupSelectors[type]);
    if (groupedType) {
      restore();
      current = null;
      generation += 1;
      for (const { label } of generated.values()) label.hidden = true;
      const selection = ++selectionVersion;
      queueMicrotask(() => {
        if (selection !== selectionVersion) return;
        const mode = groupedType === 'practices' ? 'practice' : 'quiz';
        const button = containers[groupedType].querySelector(`[data-mode="${mode}"][aria-pressed="true"]`);
        if (button) selectGrouped(button, groupedType);
      });
      return;
    }
    if (!current) return;
    const select = selectorFor(current.type, current.container);
    if (event.target !== select) return;
    selectionVersion += 1;
    const changed = !preview && !select.value.startsWith('pending:')
      ? changedForOption(select, select.options[select.selectedIndex]) : null;
    if (changed) select.value = `pending:${changed.number}`;
    if (select.value.startsWith('pending:')) {
      event.stopPropagation();
      const number = Number(select.value.slice('pending:'.length));
      const item = entries[current.type].find(candidate => candidate.group === current.group && candidate.number === number);
      if (!item) {
        setFeedback('待配置棋局已变化，请重新选择。', 'error');
        return;
      }
      start(item);
      renderChoices();
    } else {
      const wasPreview = Boolean(preview);
      restore();
      if (wasPreview && generated.get(current.type)?.select === select) {
        keepPublished = true;
        if (groupSelectors[current.type]) {
          groupSelectors[current.type].dispatchEvent(new Event('change', { bubbles: true }));
        } else current.button.click();
      }
      else queueMicrotask(renderChoices);
    }
  }, true);

  controls.addEventListener('change', event => {
    if (!preview || !event.target.matches('select[aria-label="棋盘尺寸"]')) return;
    event.stopPropagation();
    const size = Number(event.target.value);
    if (!sizes.includes(size)) return;
    preview.size = size;
    for (const button of controls.querySelectorAll('[data-board-size]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.boardSize) === size));
    }
    show(preview.item, size);
  }, true);

  window.addEventListener('focus', () => { if (!content.hidden && current) refresh(true); });
  if (typeof window.BroadcastChannel === 'function') {
    const channel = new window.BroadcastChannel('go-editor-bank-changes');
    channel.addEventListener('message', event => {
      if (event.data?.course === course && current) refresh(true);
    });
  }

  return {
    get active() { return Boolean(preview); },
    leave() {
      generation += 1;
      selectionVersion += 1;
      restore();
      current = null;
      for (const { label } of generated.values()) label.hidden = true;
    }
  };
}
