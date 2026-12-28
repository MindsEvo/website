import { loadCourseDirectory } from './bank-directory.mjs?v=remove-life-unit-1';
import { boardPoint } from '../academy/board-schema.mjs?v=corner-star-moves-1';
import { coordinateName } from '../board-grid.mjs';
import { libertyExplanation } from '../academy/liberties-directory.mjs?v=tiger-04-1';
import { libertyPosition } from '../academy/liberties-schema.mjs';
import { loadStoredLibertiesBank } from '../academy/liberties-storage.mjs';
import { loadEditorDirectoryBank } from '../academy/pending-directory.mjs?v=deleted-entries-1';
import { editorDirectoryEntries } from '../academy/editor-bank.mjs?v=deleted-entries-1';
import { editorCourses, editorCourseGroup } from '../academy/editor-courses.mjs?v=liberties-connection-1';

const embedded = ['study', 'editor'].includes(new URLSearchParams(window.location.search).get('embed')) && window.parent !== window;

if (!embedded) {
  const tree = document.getElementById('bankTree');
  const status = document.getElementById('bankStatus');
  const sizeSelect = document.getElementById('boardSizeSelect');
  const banks = new Map();
  const configs = Object.entries(editorCourses);
  async function loadBank([course, config]) {
    try {
      const workspace = await loadEditorDirectoryBank(course, config.file);
      const url = new URL(`../academy/${config.file}`, import.meta.url);
      if (config.version) url.searchParams.set('v', config.version);
      const bank = workspace || await loadStoredLibertiesBank((await import(url.href)).default, url, config.validate);
      return [course, bank];
    } catch (error) {
      return [course, error];
    }
  }
  for (const [course, value] of await Promise.all(configs.map(loadBank))) banks.set(course, value);
  const sections = [];
  await loadCourseDirectory(tree, status, ({ course, lesson, level, button, list }) => {
    const courseId = Object.keys(editorCourses).find(id => editorCourseGroup(id) === course.file && editorCourses[id].title === lesson.title);
    if (!courseId) {
      button.disabled = true;
      button.title = '尚未迁移为独立棋局';
      button.textContent += '（尚未迁移）';
      return;
    }
    const type = level.heading === '动态观察' ? 'demos'
      : level.heading === '操作练习' ? 'practices' : 'quizzes';
    list.hidden = true;
    button.addEventListener('click', () => { list.hidden = !list.hidden; });
    sections.push({ courseId, type, button, list });
  });

  function renderSection({ courseId, type, button, list }) {
    const value = banks.get(courseId);
    list.replaceChildren();
    button.disabled = value instanceof Error;
    button.title = value instanceof Error ? `题库加载失败：${value.message}` : '';
    if (value instanceof Error) return;
    const items = editorDirectoryEntries(value, type, courseId);
    button.disabled = !items.length;
    for (const item of items) {
      const entry = document.createElement('button');
      entry.type = 'button';
      entry.className = 'bank-item';
      const label = () => item.label.replace(/\{([A-Za-z0-9]+)\}/g, (_match, name) => {
        const [row, col] = boardPoint(name, Number(sizeSelect.value));
        return `${coordinateName(col)}${Number(sizeSelect.value) - row}`;
      });
      entry.textContent = label();
      entry.updateLabel = () => { entry.textContent = label(); };
      entry.setAttribute('aria-pressed', 'false');
      entry.addEventListener('click', () => {
        try {
          const size = Number(sizeSelect.value);
          const { board } = libertyPosition(item.position, size);
          const record = item.position.records?.[size];
          const detail = { board, label: label(), turn: record?.turn || item.position.turn || item.turn || 'B', komi: record?.komi,
            record, explanation: courseId !== 'board' ? libertyExplanation(item.position, size)
              : item.position.explanations?.[size] ?? record?.explanation ?? '', loaded: false };
          window.dispatchEvent(new CustomEvent('go-bank-load-position', { detail }));
          if (!detail.loaded) return;
          tree.querySelectorAll('.bank-item[aria-pressed="true"]').forEach(selected => selected.setAttribute('aria-pressed', 'false'));
          entry.setAttribute('aria-pressed', 'true');
        } catch (error) {
          status.textContent = `无法载入棋局：${error.message}`;
        }
      });
      list.append(entry);
    }
  }
  function reportFailures() {
    const failures = [...banks].filter(([, value]) => value instanceof Error);
    if (failures.length) status.textContent = failures.map(([id, error]) => `${editorCourses[id].title}题库加载失败：${error.message}`).join('；');
  }
  sections.forEach(renderSection);
  reportFailures();
  const refreshVersions = new Map();
  async function refresh(course) {
    const relevant = course ? configs.filter(config => config[0] === course) : configs;
    const versions = new Map(relevant.map(([id]) => {
      const version = (refreshVersions.get(id) || 0) + 1;
      refreshVersions.set(id, version);
      return [id, version];
    }));
    const results = await Promise.all(relevant.map(loadBank));
    const updated = new Set();
    for (const [id, value] of results) {
      if (versions.get(id) !== refreshVersions.get(id)) continue;
      banks.set(id, value);
      updated.add(id);
    }
    sections.filter(section => updated.has(section.courseId)).forEach(renderSection);
    status.textContent = '';
    reportFailures();
  }
  window.addEventListener('focus', () => { void refresh(); });
  if (typeof window.BroadcastChannel === 'function') {
    const channel = new window.BroadcastChannel('go-editor-bank-changes');
    channel.addEventListener('message', event => { if (event.data?.course) void refresh(event.data.course); });
  }
  sizeSelect.addEventListener('change', () => {
    tree.querySelectorAll('.bank-item').forEach(entry => {
      entry.updateLabel();
      entry.setAttribute('aria-pressed', 'false');
    });
  });
}
