import { loadCourseDirectory } from './bank-directory.mjs';
import libertiesMetadata from '../academy/liberties-bank.mjs';
import boardMetadata from '../academy/board-bank.mjs';
import captureMetadata from '../academy/capture-bank.mjs';
import suicideMetadata from '../academy/suicide-bank.mjs?v=tiger-practice-1';
import koMetadata from '../academy/ko-bank.mjs';
import lifeMetadata from '../academy/life-bank.mjs';
import { validateCaptureBank } from '../academy/capture-schema.mjs';
import { validateSuicideBank } from '../academy/suicide-schema.mjs?v=tiger-practice-1';
import { validateKoBank } from '../academy/ko-schema.mjs';
import { boardPoint, validateBoardBank } from '../academy/board-schema.mjs';
import { coordinateName } from '../board-grid.mjs';
import { libertyDirectoryEntries, libertyExplanation, suicideDirectoryEntries } from '../academy/liberties-directory.mjs?v=suicide-practice-directory-1';
import { libertyPosition } from '../academy/liberties-schema.mjs';
import { loadStoredLibertiesBank } from '../academy/liberties-storage.mjs';

const embedded = ['study', 'editor'].includes(new URLSearchParams(window.location.search).get('embed')) && window.parent !== window;

if (!embedded) {
  const tree = document.getElementById('bankTree');
  const status = document.getElementById('bankStatus');
  const sizeSelect = document.getElementById('boardSizeSelect');
  const banks = new Map();
  const configs = [
    ['气与棋串', libertiesMetadata, 'liberties-bank.mjs'],
    ['棋盘与落子', boardMetadata, 'board-bank.mjs', validateBoardBank],
    ['提子', captureMetadata, 'capture-bank.mjs', validateCaptureBank],
    ['禁入点', suicideMetadata, 'suicide-bank.mjs', validateSuicideBank],
    ['打劫', koMetadata, 'ko-bank.mjs', validateKoBank],
    ['双眼与经典眼形', lifeMetadata, 'life-bank.mjs']
  ];
  await Promise.all(configs.map(async ([title, metadata, file, validate]) => {
    try {
      banks.set(title, await loadStoredLibertiesBank(metadata, new URL(`../academy/${file}`, import.meta.url), validate));
    } catch (error) {
      banks.set(title, error);
    }
  }));
  const failures = [...banks].filter(([, value]) => value instanceof Error);

  await loadCourseDirectory(tree, status, ({ course, lesson, level, button, list }) => {
    const bank = (course.file === 'basic-rules.html'
      || (course.file === 'shape-basics.html' && lesson.title === '双眼与经典眼形')) && banks.get(lesson.title);
    if (!bank || bank instanceof Error) {
      button.disabled = true;
      button.title = bank instanceof Error ? `题库加载失败：${bank.message}` : '尚未迁移为独立棋局';
      button.textContent += bank instanceof Error ? '（加载失败）' : '（尚未迁移）';
      return;
    }
    const type = level.heading === '动态观察' ? 'demos'
      : level.heading === '操作练习' ? 'practices' : 'quizzes';
    list.hidden = true;
    button.addEventListener('click', () => { list.hidden = !list.hidden; });
    const items = lesson.title === '禁入点' ? suicideDirectoryEntries(bank, type)
      : libertyDirectoryEntries(bank, type, ['气与棋串', '提子'].includes(lesson.title));
    for (const item of items) {
      const entry = document.createElement('button');
      entry.type = 'button';
      entry.className = 'bank-item';
      const label = () => item.label.replace(/\{([A-Za-z0-9]+)\}/g, (_match, name) => {
        const [row, col] = boardPoint(name, Number(sizeSelect.value));
        return `${coordinateName(col)}${Number(sizeSelect.value) - row}`;
      });
      entry.textContent = label();
      entry.setAttribute('aria-pressed', 'false');
      entry.addEventListener('click', () => {
        try {
          const size = Number(sizeSelect.value);
          const { board } = libertyPosition(item.position, size);
          const record = item.position.records?.[size];
          const detail = { board, label: label(), turn: record?.turn || item.position.turn || item.turn || 'B', komi: record?.komi,
            record, explanation: lesson.title !== '棋盘与落子' ? libertyExplanation(item.position, size)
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
      sizeSelect.addEventListener('change', () => { entry.textContent = label(); });
    }
  });
  if (failures.length) status.textContent += ` ${failures.map(([title, error]) => `${title}题库加载失败：${error.message}`).join('；')}`;
  sizeSelect.addEventListener('change', () => {
    tree.querySelectorAll('.bank-item[aria-pressed="true"]').forEach(selected => selected.setAttribute('aria-pressed', 'false'));
  });
}
