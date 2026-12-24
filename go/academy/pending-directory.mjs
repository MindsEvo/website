import { editorDirectoryEntries, validateEditorBank } from './editor-bank.mjs?v=tiger-04-1';
import { libertyPosition } from './liberties-schema.mjs';
import { loadStoredLibertiesBank } from './liberties-storage.mjs';

const sizes = [9, 13, 19];
const types = ['demos', 'practices', 'quizzes'];
const key = item => `${item.group}\0${item.number}`;
const loadedBanks = new Map();

function samePosition(left, right) {
  return (left.turn || 'B') === (right.turn || 'B') && sizes.every(size =>
    JSON.stringify(libertyPosition(left, size).board) === JSON.stringify(libertyPosition(right, size).board));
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
      const original = originals.get(key(item));
      const position = positionFor(workspace, item);
      const displayLabel = workspace[type][item.entryIndex].label;
      if (original && samePosition(original.position, position)
        && (original.label === undefined || original.label === displayLabel)) return [];
      return [{ ...item, position, displayLabel, changed: Boolean(original) }];
    }).sort((a, b) => a.number - b.number);
  }
  return pending;
}

export async function loadPendingDirectory(course, file, released = []) {
  const publishedUrl = new URL(file, import.meta.url);
  const workspaceUrl = new URL(`editor-${file}`, import.meta.url);
  const response = await fetch(workspaceUrl, { cache: 'no-store' });
  if (response.status === 404) return { demos: [], practices: [], quizzes: [] };
  if (!response.ok) throw new Error(`编辑题库加载失败（HTTP ${response.status}）。`);
  const source = (await response.text()).trim();
  const prefix = 'export default ';
  if (!source.startsWith(prefix) || !source.endsWith(';')) throw new Error('编辑题库文件格式无效。');
  const metadata = JSON.parse(source.slice(prefix.length, -1));
  let cached = loadedBanks.get(workspaceUrl.href);
  if (!cached || cached.source !== source) {
    const validate = bank => validateEditorBank(bank, course);
    const banks = import(publishedUrl.href).then(({ default: publishedMetadata }) => Promise.all([
      loadStoredLibertiesBank(publishedMetadata, publishedUrl, validate),
      loadStoredLibertiesBank(metadata, workspaceUrl, validate)
    ]));
    cached = { source, banks };
    loadedBanks.set(workspaceUrl.href, cached);
  }
  let published, workspace;
  try {
    [published, workspace] = await cached.banks;
  } catch (error) {
    if (loadedBanks.get(workspaceUrl.href) === cached) loadedBanks.delete(workspaceUrl.href);
    throw error;
  }
  return pendingDirectoryEntries(published, workspace, course, released);
}

export function createPendingPreview({ course, file, content, controls, containers, selectors = {}, lesson, setBoard, setFeedback, released = [] }) {
  let entries = { demos: [], practices: [], quizzes: [] };
  let current = null;
  let preview = null;
  let disabled = new Map();
  let promptState = null;
  let questionState = null;
  let generation = 0;
  const generated = new Map();
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.hidden = true;
  content.append(status);

  function restore() {
    if (!preview) return;
    for (const [element, value] of disabled) element.disabled = value;
    disabled = new Map();
    if (promptState) promptState.element.textContent = promptState.text;
    promptState = null;
    if (questionState) questionState.element.hidden = questionState.hidden;
    questionState = null;
    preview = null;
  }

  function show(item, size) {
    const position = libertyPosition(item.position, size);
    setBoard({ size, board: position.board, turn: item.position.turn || 'B' });
    setFeedback(`${item.displayLabel}：棋局待配置，仅供预览；暂不提供解说、判题或参考答案。`);
  }

  function start(item) {
    restore();
    lesson.leave();
    const sizeSelect = controls.querySelector('select[aria-label="棋盘尺寸"]');
    const size = sizes.includes(Number(sizeSelect?.value)) ? Number(sizeSelect.value) : 9;
    preview = { item, size };
    const prompt = current.container.parentElement.querySelector('.board-lesson-prompt');
    if (prompt) {
      promptState = { element: prompt, text: prompt.textContent };
      prompt.textContent = '棋局待配置，仅供预览。';
    }
    const question = current.type === 'quizzes' && current.container.parentElement.querySelector('.liberty-question');
    if (question) {
      questionState = { element: question, hidden: question.hidden };
      question.hidden = true;
    }
    for (const element of [
      ...controls.querySelectorAll('button[data-action], button[data-go-mode]'),
      ...current.container.parentElement.querySelectorAll('.liberty-help button, .liberty-question button')
    ]) {
      disabled.set(element, element.disabled);
      element.disabled = true;
    }
    show(item, size);
  }

  function selectorFor(type, container) {
    const existing = selectors[type];
    if (existing) return existing;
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
    if (!current) return;
    const { type, group, container } = current;
    const items = entries[type].filter(item => item.group === group);
    const select = selectorFor(type, container);
    const created = generated.get(type);
    if (created) {
      created.label.hidden = !items.length;
      select.replaceChildren();
      const original = document.createElement('option');
      original.value = 'published';
      original.textContent = '原有教学内容';
      select.append(original);
    } else {
      for (const option of [...select.options]) {
        if (option.value.startsWith('pending:')) option.remove();
      }
    }
    for (const item of items) {
      const option = document.createElement('option');
      option.value = `pending:${item.number}`;
      option.textContent = `${String(item.number).padStart(2, '0')}. ${item.displayLabel}${item.changed ? '（修改待配置）' : '（待配置）'}`;
      select.append(option);
    }
    if (preview) select.value = `pending:${preview.item.number}`;
    updateNavigation(select);
  }

  function updateNavigation(select) {
    if (generated.has(current.type)) return;
    const parent = current.container.parentElement;
    const previous = parent.querySelector('[id$="PreviousExercise"]');
    const next = parent.querySelector('[id$="NextExercise"]');
    if (!previous || !next) return;
    const index = select.selectedIndex;
    previous.disabled = index <= 0;
    next.disabled = index < 0 || index >= select.options.length - 1;
  }

  async function refresh() {
    const request = ++generation;
    try {
      const result = await loadPendingDirectory(course, file, released);
      if (request !== generation) return;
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
      renderChoices();
    } catch (error) {
      if (request !== generation) return;
      status.textContent = `待配置棋局目录加载失败：${error.message}`;
      status.hidden = false;
    }
  }

  content.addEventListener('click', event => {
    const navigation = event.target.closest('button[id$="PreviousExercise"], button[id$="NextExercise"]');
    if (navigation && current) {
      const select = selectorFor(current.type, current.container);
      const delta = navigation.id.endsWith('NextExercise') ? 1 : -1;
      const option = select.options[select.selectedIndex + delta];
      if (option && (preview || option.value.startsWith('pending:'))) {
        event.stopPropagation();
        select.value = option.value;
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
    current = { type, group: `${type}:${button.dataset.index}`, container: containers[type], button };
    queueMicrotask(renderChoices);
    refresh();
  }, true);

  content.addEventListener('change', event => {
    if (!current) return;
    const select = selectorFor(current.type, current.container);
    if (event.target !== select) return;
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
      if (wasPreview && generated.get(current.type)?.select === select) current.button.click();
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

  window.addEventListener('focus', () => { if (!content.hidden && current) refresh(); });
  if (typeof window.BroadcastChannel === 'function') {
    const channel = new window.BroadcastChannel('go-editor-bank-changes');
    channel.addEventListener('message', event => {
      if (event.data?.course === course && current) refresh();
    });
  }

  return {
    get active() { return Boolean(preview); },
    leave() {
      restore();
      current = null;
      for (const { label } of generated.values()) label.hidden = true;
    }
  };
}
