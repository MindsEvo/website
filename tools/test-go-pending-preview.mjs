import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import koMetadata from '../go/academy/ko-bank.mjs';
import libertiesMetadata from '../go/academy/liberties-bank.mjs';
import scoreMetadata from '../go/academy/score-bank.mjs';
import lifeMetadata from '../go/academy/life-bank.mjs';
import boardMetadata from '../go/academy/board-bank.mjs';
import captureMetadata from '../go/academy/capture-bank.mjs';
import suicideMetadata from '../go/academy/suicide-bank.mjs';
import passMetadata from '../go/academy/pass-bank.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';
import { createPendingPreview, loadEditorDirectoryBank, pendingDirectoryEntries } from '../go/academy/pending-directory.mjs';
import { editorCourseGroup, editorCourses } from '../go/academy/editor-courses.mjs';
import { editorDirectoryEntries, validateEditorBank } from '../go/academy/editor-bank.mjs';
import { courses } from '../go/play/bank-directory.mjs';

const academy = await readFile(new URL('../go/academy/index.html', import.meta.url), 'utf8');
const cards = [...academy.matchAll(/href="\.\/([^"]+\.html)">\s*<div class="card-topline"><span class="card-number">(\d+)<\/span>[\s\S]*?<h2>([^<]+)<\/h2>/g)];
assert.deepEqual(cards.map(([, file, , title]) => [title, file]), courses);
assert.deepEqual(cards.map(([, , number]) => number), courses.map((_, index) => String(index + 1).padStart(2, '0')));
assert.equal(courses.length, 8);
assert.equal(editorCourseGroup('life'), 'shape-basics.html');
assert.equal(editorCourseGroup('ko'), 'shape-basics.html');
assert.equal(editorCourses.life.file, 'life-bank.mjs');
const basicPage = await readFile(new URL('../go/academy/basic-rules.html', import.meta.url), 'utf8');
const shapePage = await readFile(new URL('../go/academy/shape-basics.html', import.meta.url), 'utf8');
const tesujiPage = await readFile(new URL('../go/academy/tesuji.html', import.meta.url), 'utf8');
assert.match(basicPage, /data-lesson="capture"><span>03<\/span>打吃与提子/);
assert.equal(editorCourses.capture.title, '打吃与提子');
assert.equal(editorCourseGroup('pass'), 'basic-rules.html');
assert.equal(editorCourses.pass.title, '停着与终局');
assert.equal(editorDirectoryEntries(validateEditorBank(passMetadata, 'pass'), 'demos', 'pass').length, 1);
assert.equal(editorDirectoryEntries(passMetadata, 'practices', 'pass').length, 4);
assert.equal(editorDirectoryEntries(passMetadata, 'quizzes', 'pass').length, 4);
const passWorkspace = structuredClone(passMetadata);
passWorkspace.demos[0].steps[0].records = { 9: {
  turn: 'B', komi: 0, explanation: 'AI 对弈示例',
  moves: [{ color: 'B', pass: true }, { color: 'W', pass: true }]
} };
assert.equal(pendingDirectoryEntries(passMetadata, passWorkspace, 'pass').demos.length, 1);
assert.equal(pendingDirectoryEntries(passMetadata, passWorkspace, 'pass').demos[0].changed, true);
assert.doesNotMatch(tesujiPage, /data-tesuji-lesson="atari"|id="atari(?:Content|Controls)"/);
assert.match(tesujiPage, /data-tesuji-lesson="cut"><span>01<\/span>断/);
assert.doesNotMatch(basicPage, /data-lesson="ko"|id="ko(?:Content|Controls)"/);
assert.match(basicPage, /data-lesson="pass"><span>05<\/span>/);
assert.match(basicPage, /data-lesson="practice"><span>07<\/span>/);
assert.match(shapePage, /data-shape-lesson="ko"><span>06<\/span>打劫/);
assert.match(shapePage, /data-shape-lesson="observe"><span>07<\/span>/);
assert.match(shapePage, /id="connectionContent" hidden/);
assert.doesNotMatch(shapePage, /基本棋形与坚实度|id="pattern(?:Content|Controls)"/);
for (const id of ['koContent', 'koControls', 'koReviewContent', 'koReviewControls']) {
  assert.match(shapePage, new RegExp(`id="${id}"`));
}

for (const page of ['basic-rules', 'shape-basics', 'attack-defense', 'endgame', 'joseki', 'layout', 'middlegame', 'tesuji']) {
  const html = await readFile(new URL(`../go/academy/${page}.html`, import.meta.url), 'utf8');
  assert.match(html, /<div class="lesson-sidebar"(?: id="[^"]+")?>\s*<nav class="lesson-nav"/, `${page} 缺少统一课程侧栏`);
  if (page === 'basic-rules') {
    const sidebarStart = html.indexOf('<div class="lesson-sidebar">');
    const boardStart = html.indexOf('<section class="board-panel lesson-board-panel"');
    for (const id of ['libertyMaterials', 'captureMaterials']) {
      const position = html.indexOf(`id="${id}"`);
      assert.ok(position > sidebarStart && position < boardStart, `${id} 应位于课程侧栏`);
    }
  }
}

class Element {
  constructor(tag = '') {
    this.tag = tag;
    this.children = [];
    this.dataset = {};
    this.listeners = {};
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
  }
  addEventListener(type, handler) { this.listeners[type] = handler; }
  setAttribute(name, value) { this[name] = value; }
  append(...children) {
    for (const child of children) {
      child.parentElement = this;
      this.children.push(child);
    }
  }
  replaceChildren(...children) {
    this.children = [];
    this.append(...children);
  }
  querySelector() { return null; }
  querySelectorAll() { return []; }
}

globalThis.document = { createElement: tag => new Element(tag) };
globalThis.window = { addEventListener() {} };
const koBank = await loadStoredLibertiesBank(koMetadata, new URL('../go/academy/ko-bank.mjs', import.meta.url), value => value);
const lifeBank = await loadStoredLibertiesBank(lifeMetadata, new URL('../go/academy/life-bank.mjs', import.meta.url));
const boardBank = await loadStoredLibertiesBank(boardMetadata, new URL('../go/academy/board-bank.mjs', import.meta.url), value => value);
const captureBank = await loadStoredLibertiesBank(captureMetadata, new URL('../go/academy/capture-bank.mjs', import.meta.url), value => value);
const boardWorkspace = structuredClone(boardBank);
boardWorkspace.practices[0].positions[9].push([0, 1, 'W']);
const koWorkspace = structuredClone(koBank);
koWorkspace.demos[2].steps[0].positions[9].push([0, 8, 'B']);
const libertiesWorkspace = structuredClone(libertiesMetadata);
libertiesWorkspace.practices[0].examples[1].turn = 'W';
libertiesWorkspace.practices[2].examples[0].turn = 'W';
const captureWorkspace = structuredClone(captureBank);
captureWorkspace.practices[1].examples[1].turn = 'W';
captureWorkspace.practices[2].examples[0].turn = 'W';
const suicideWorkspace = structuredClone(suicideMetadata);
suicideWorkspace.quizzes[0].steps[0].turn = 'W';
suicideWorkspace.quizzes[2].steps[0].turn = 'W';
const scoreWorkspace = structuredClone(scoreMetadata);
scoreWorkspace.practices[0].steps[0].positions[9].push([0, 0, 'B']);
assert.deepEqual(pendingDirectoryEntries(scoreMetadata, scoreWorkspace, 'score').practices, []);
const extraPractice = structuredClone(scoreWorkspace);
extraPractice.practices.push({
  label: '人工手动数子-02', editorGroup: 'practices:4', editorGroupLabel: '人工手动数子',
  editorNumber: 2, steps: [structuredClone(extraPractice.practices[0].steps[0])]
});
assert.equal(pendingDirectoryEntries(scoreMetadata, extraPractice, 'score').practices[0].number, 2);
const lifeWorkspace = structuredClone(lifeBank);
lifeWorkspace.demos[9].steps[0].records = { 9: { turn: 'B', komi: 3.5, explanation: '保存的讲解', moves: [
  { color: 'B', row: 0, col: 0, pass: false }, { color: 'W', pass: true }
] } };
scoreWorkspace.demos[0].steps[0].records = { 9: { turn: 'B', komi: 3.5, explanation: '', moves: [
  { color: 'B', row: 0, col: 1, pass: false },
  { color: 'W', row: 0, col: 0, pass: false },
  { color: 'B', row: 1, col: 0, pass: false },
  { color: 'W', pass: true }, { color: 'B', pass: true }
] } };
globalThis.fetch = async url => {
  const bank = String(url).includes('editor-life-bank') ? lifeWorkspace
    : String(url).includes('editor-board-bank') ? boardWorkspace
    : String(url).includes('editor-capture-bank') ? captureWorkspace
    : String(url).includes('editor-suicide-bank') ? suicideWorkspace
    : String(url).includes('editor-ko-bank') ? koWorkspace
    : String(url).includes('editor-score-bank') ? scoreWorkspace : libertiesWorkspace;
  return { status: 200, ok: true, text: async () => `export default ${JSON.stringify(bank)};` };
};

async function waitFor(predicate) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  throw new Error('Pending preview did not update.');
}

function setup(course) {
  const content = new Element();
  const section = new Element();
  const container = new Element();
  const controls = new Element();
  const size = new Element('input');
  size.value = course === 'score' ? '13' : '9';
  const komi = new Element('input');
  komi.value = '4.5';
  controls.querySelector = selector => {
    if (selector === 'select[aria-label="棋盘尺寸"]') return size;
    if (selector === 'select[data-setting="komi"]') return komi;
    return null;
  };
  content.append(section);
  section.append(container);
  const recordContainer = course === 'life' ? new Element() : null;
  let entries, actions, board, feedback, record;
  const preview = createPendingPreview({
    course, file: `${course}-bank.mjs`, content, controls,
    containers: { demos: container, practices: container, quizzes: container },
    lesson: {
      leave() {},
      clearRecord() { record = null; },
      loadRecord(value) { record = value; value.onStep(0); }
    },
    recordContainer,
    menuAdapter: {
      setEntries(value) { entries = value; },
      setPreview(value) { actions = value; },
      setSize() {},
      restoreSelection() {}
    },
    setBoard(value) { board = value; },
    setFeedback(value) { feedback = value; }
  });
  return {
    preview, size, komi, recordContainer,
    get entries() { return entries; },
    get board() { return board; },
    get feedback() { return feedback; },
    get record() { return record; },
    show(type, group, number = 1) {
      const item = entries[type].find(value => value.group === group && value.number === number);
      assert.ok(item, `Missing ${type} ${group} #${number}`);
      return actions.show(type, item);
    },
    restore() { actions.restore(); }
  };
}

assert.deepEqual((await loadEditorDirectoryBank('life', 'life-bank.mjs')).demos[9].steps[0].records[9].moves,
  lifeWorkspace.demos[9].steps[0].records[9].moves);
assert.throws(() => createPendingPreview({ course: 'life' }), /缺少课程侧栏/);
assert.throws(() => createPendingPreview({ course: 'board' }), /缺少教学菜单适配器/);
assert.equal(pendingDirectoryEntries(lifeBank, lifeWorkspace, 'life').demos.some(item => item.group === 'demos:9'), true);

const life = setup('life');
await waitFor(() => life.entries);
assert.equal(life.show('demos', 'demos:9'), true);
assert.equal(life.record.explanation, '保存的讲解');
assert.equal(life.record.record.moves.length, 2);
assert.equal(life.recordContainer.children[0].className, 'lesson-record-panel');
assert.equal(life.recordContainer.children[0].hidden, false);
life.restore();
assert.equal(life.preview.active, false);
assert.equal(life.record, null);
assert.equal(life.recordContainer.children[0].hidden, true);
life.preview.leave();

const demo = setup('ko');
await waitFor(() => demo.entries);
assert.equal(demo.show('demos', 'demos:2'), true);
assert.equal(demo.board.board[0][8], 'B');
assert.match(demo.feedback, /待配置.*暂不提供解说/);
demo.restore();
assert.equal(demo.preview.active, false);
demo.preview.leave();

for (const [course, type, group, number, expectedTurn] of [
  ['board', 'practices', 'practices:0', 1, 'B'],
  ['capture', 'practices', 'practices:1', 2, 'W'],
  ['capture', 'practices', 'practices:2', 1, 'W'],
  ['suicide', 'quizzes', 'quizzes:0', 1, 'W'],
  ['suicide', 'quizzes', 'quizzes:2', 1, 'W']
]) {
  const instance = setup(course);
  await waitFor(() => instance.entries);
  assert.equal(instance.show(type, group, number), true);
  assert.equal(instance.board.turn, expectedTurn);
  instance.preview.leave();
}

const score = setup('score');
await waitFor(() => score.entries);
assert.equal(score.show('demos', 'demos:4'), true);
assert.equal(score.board.board[0][0], null);
assert.equal(score.board.board[0][1], 'B');
assert.equal(score.board.board[1][0], 'B');
assert.match(score.feedback, /终局预览.*讲解待配置/);
assert.equal(score.size.value, '9');
assert.equal(score.komi.value, '3.5');
assert.equal(score.komi.disabled, true);
score.preview.leave();
assert.equal(score.komi.value, '4.5');
assert.equal(score.komi.disabled, false);
scoreWorkspace.demos[0].steps[0].records[9].moves.splice(3);
const unfinishedScore = setup('score');
await waitFor(() => unfinishedScore.entries);
assert.equal(unfinishedScore.show('demos', 'demos:4'), true);
assert.match(unfinishedScore.feedback, /最后局面预览/);
unfinishedScore.preview.leave();

const menuWindowListeners = {};
globalThis.window = { addEventListener(type, handler) { menuWindowListeners[type] = handler; } };
const menuContent = new Element();
const menuSection = new Element();
const menuContainer = new Element();
const menuControls = new Element();
const menuSize = new Element('input');
menuSize.value = '9';
menuControls.querySelector = () => menuSize;
menuContent.append(menuSection);
menuSection.append(menuContainer);
let menuEntries;
let menuPreview;
let menuBoard;
let menuFeedback;
let restoredSelection = 0;
let selectedSize;
const menu = createPendingPreview({
  course: 'liberties', file: 'liberties-bank.mjs', content: menuContent, controls: menuControls,
  containers: { practices: menuContainer },
  lesson: { leave() {} },
  menuAdapter: {
    setEntries(value) { menuEntries = value; },
    setPreview(value) { menuPreview = value; },
    setSize(value) { selectedSize = value; },
    restoreSelection() { restoredSelection++; }
  },
  setBoard(value) { menuBoard = value; },
  setFeedback(value) { menuFeedback = value; }
});
await waitFor(() => menuEntries?.practices.some(item => item.group === 'practices:2' && item.changed));
assert.equal(menuPreview.show('practices', { group: 'practices:2', number: 999 }), false);
assert.match(menuFeedback, /已变化，请重新选择/);
const changedMenuItem = menuEntries.practices.find(item => item.group === 'practices:2' && item.changed);
assert.equal(menuPreview.show('practices', changedMenuItem), true);
assert.equal(menu.active, true);
menuControls.listeners.change({
  target: { matches: () => true, value: '13' },
  stopPropagation() {}
});
assert.equal(selectedSize, 13);
assert.equal(menuBoard.size, 13);
libertiesWorkspace.practices[2].examples[0].turn = undefined;
menuWindowListeners.focus();
await waitFor(() => restoredSelection === 1);
assert.equal(menu.active, false);
menu.leave();

const buttonControls = new Element();
buttonControls.querySelector = () => null;
const sizeButton = new Element('button');
sizeButton.dataset.boardSize = '19';
sizeButton.disabled = true;
sizeButton.closest = () => sizeButton;
buttonControls.querySelectorAll = selector => selector.includes('data-board-size') ? [sizeButton] : [];
let buttonPreview;
let buttonEntries;
let buttonBoard;
let buttonSize;
const buttonMenu = createPendingPreview({
  course: 'liberties', file: 'liberties-bank.mjs', content: menuContent, controls: buttonControls,
  containers: { practices: menuContainer },
  lesson: { leave() {} },
  menuAdapter: {
    setEntries(value) { buttonEntries = value; },
    setPreview(value) { buttonPreview = value; },
    getSize() { return 13; },
    setSize(value) { buttonSize = value; },
    restoreSelection() {}
  },
  setBoard(value) { buttonBoard = value; },
  setFeedback() {}
});
await waitFor(() => buttonEntries?.practices.some(item => item.group === 'practices:0'));
assert.equal(buttonPreview.show('practices', buttonEntries.practices.find(item => item.group === 'practices:0')), true);
assert.equal(buttonBoard.size, 13);
assert.equal(sizeButton.disabled, false);
let stopped = false;
buttonControls.listeners.click({ target: sizeButton, stopPropagation() { stopped = true; } });
assert.equal(stopped, true);
assert.equal(buttonSize, 19);
assert.equal(buttonBoard.size, 19);
buttonMenu.leave();
assert.equal(sizeButton.disabled, true);

console.log('Go pending preview passed: edited positions, saved records, scoring and board sizes.');
