import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import koMetadata from '../go/academy/ko-bank.mjs';
import libertiesMetadata from '../go/academy/liberties-bank.mjs';
import scoreMetadata from '../go/academy/score-bank.mjs';
import lifeMetadata from '../go/academy/life-bank.mjs';
import boardMetadata from '../go/academy/board-bank.mjs';
import captureMetadata from '../go/academy/capture-bank.mjs';
import suicideMetadata from '../go/academy/suicide-bank.mjs';
import { copyEditorPosition } from '../go/academy/editor-bank.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';
import { createPendingPreview, loadEditorDirectoryBank, pendingDirectoryEntries } from '../go/academy/pending-directory.mjs';
import { editorCourseGroup, editorCourses } from '../go/academy/editor-courses.mjs';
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
    this.selectedIndex = -1;
    this.textContent = '';
  }
  addEventListener(type, handler) { this.listeners[type] = handler; }
  setAttribute(name, value) { this[name] = value; }
  append(...children) {
    for (const child of children) {
      child.parentElement = this;
      this.children.push(child);
    }
    if (this.tag === 'select' && this.selectedIndex < 0 && this.children.length) this.selectedIndex = 0;
  }
  after(child) { child.parentElement = this.parentElement; this.parentElement.append(child); }
  replaceChildren(...children) {
    this.children = [];
    this.selectedIndex = -1;
    this.append(...children);
  }
  remove() {
    const siblings = this.parentElement.children;
    siblings.splice(siblings.indexOf(this), 1);
  }
  get options() { return this.children; }
  get value() { return this.tag === 'select' ? this.children[this.selectedIndex]?.value ?? '' : this.optionValue ?? ''; }
  set value(value) {
    if (this.tag === 'select') this.selectedIndex = this.children.findIndex(child => child.value === value);
    else this.optionValue = value;
  }
  contains(child) {
    for (let node = child; node; node = node.parentElement) if (node === this) return true;
    return false;
  }
  closest(selector) {
    if (selector === '[hidden]') {
      for (let node = this; node; node = node.parentElement) if (node.hidden) return node;
    }
    if (selector === 'button[data-mode][data-index]' && this.tag === 'button'
      && this.dataset.mode !== undefined && this.dataset.index !== undefined) return this;
    if (selector.startsWith('button[id$=') && this.tag === 'button'
      && /(?:Previous|Next)Exercise$/.test(this.id || '')) return this;
    return null;
  }
  querySelector(selector) {
    if (selector === '[id$="PreviousExercise"]') return this.children.find(child => child.id?.endsWith('PreviousExercise'));
    if (selector === '[id$="NextExercise"]') return this.children.find(child => child.id?.endsWith('NextExercise'));
    const activeMode = selector.match(/^\[data-mode="(practice|quiz)"\]\[aria-pressed="true"\]$/)?.[1];
    if (activeMode) {
      return this.children.find(child => child.dataset.mode === activeMode && child['aria-pressed'] === 'true');
    }
    return null;
  }
  querySelectorAll() { return []; }
  dispatchEvent(event) {
    const wrapped = { target: this, stopped: false, stopPropagation() { this.stopped = true; } };
    for (let node = this.parentElement; node; node = node.parentElement) node.listeners[event.type]?.(wrapped);
    if (!wrapped.stopped) this.listeners[event.type]?.(wrapped);
  }
  click() { this.dispatchEvent({ type: 'click' }); }
}

globalThis.document = { createElement: tag => new Element(tag) };
globalThis.window = { addEventListener() {} };
const koBank = await loadStoredLibertiesBank(koMetadata, new URL('../go/academy/ko-bank.mjs', import.meta.url), value => value);
const lifeBank = await loadStoredLibertiesBank(lifeMetadata, new URL('../go/academy/life-bank.mjs', import.meta.url));
const boardBank = await loadStoredLibertiesBank(boardMetadata, new URL('../go/academy/board-bank.mjs', import.meta.url), value => value);
const captureBank = await loadStoredLibertiesBank(captureMetadata, new URL('../go/academy/capture-bank.mjs', import.meta.url), value => value);
const boardWorkspace = structuredClone(boardBank);
boardWorkspace.practices[0].positions[9].push([0, 1, 'W']);
let koWorkspace = structuredClone(koBank);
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

function setup(course, type, groupIndex, existingSelect = false, released = []) {
  const content = new Element();
  const section = new Element();
  const container = new Element();
  const controls = new Element();
  const sizeSelect = new Element('input');
  sizeSelect.value = course === 'score' ? '13' : '9';
  const komiSelect = new Element('input');
  komiSelect.value = '4.5';
  controls.querySelector = selector => {
    if (selector === 'select[aria-label="棋盘尺寸"]') return sizeSelect;
    if (selector === 'select[data-setting="komi"]') return komiSelect;
    return null;
  };
  const button = new Element('button');
  button.dataset = { mode: type === 'demos' ? 'demo' : 'practice', index: String(groupIndex) };
  content.append(section);
  section.append(container);
  container.append(button);
  let select;
  if (existingSelect) {
    select = new Element('select');
    for (let i = 0; i < 3; i++) {
      const option = new Element('option');
      option.value = String(i);
      option.dataset.positionNumber = String(i + 1);
      select.append(option);
    }
    section.append(select);
    for (const suffix of ['PreviousExercise', 'NextExercise']) {
      const nav = new Element('button');
      nav.id = `test${suffix}`;
      section.append(nav);
    }
  }
  let originalSelections = 0;
  button.addEventListener('click', () => { originalSelections++; });
  let board;
  let feedback;
  let record;
  const recordContainer = course === 'life' ? new Element() : null;
  const preview = createPendingPreview({
    course, file: `${course}-bank.mjs`, content, controls, containers: { [type]: container },
    selectors: existingSelect ? { [type]: select } : {},
    lesson: { leave() {}, clearRecord() { record = null; }, loadRecord(value) { record = value; value.onStep(0); } },
    recordContainer, released, setBoard: value => { board = value; },
    setFeedback: value => { feedback = value; }
  });
  return { content, section, button, preview, sizeSelect, komiSelect, recordContainer,
    get select() { return select || section.children.find(child => child.tag === 'label')?.children[1]; },
    get board() { return board; }, get feedback() { return feedback; }, get record() { return record; },
    get originalSelections() { return originalSelections; } };
}

assert.deepEqual((await loadEditorDirectoryBank('life', 'life-bank.mjs')).demos[9].steps[0].records[9].moves,
  lifeWorkspace.demos[9].steps[0].records[9].moves);
assert.throws(() => createPendingPreview({ course: 'life' }), /缺少课程侧栏/);
assert.equal(pendingDirectoryEntries(lifeBank, lifeWorkspace, 'life').demos.some(item => item.group === 'demos:9'), true);
const life = setup('life', 'demos', 9);
life.button.click();
await waitFor(() => Boolean(life.record));
assert.equal(life.record.explanation, '保存的讲解');
assert.equal(life.record.record.moves.length, 2);
assert.equal(life.recordContainer.children[0].className, 'lesson-record-panel');
assert.equal(life.recordContainer.children[0].hidden, false);
assert.equal(life.section.children.includes(life.recordContainer.children[0]), false);
assert.match(life.select.options[1].textContent, /已保存棋谱/);
life.preview.leave();
assert.equal(life.record, null);
assert.equal(life.recordContainer.children[0].hidden, true);

const demo = setup('ko', 'demos', 2);
demo.button.click();
await waitFor(() => demo.select?.value === 'pending:1');
assert.equal(demo.preview.active, true);
assert.match(demo.feedback, /待配置.*暂不提供解说/);
assert.equal(demo.board.board[0][8], 'B');
demo.select.value = 'published';
demo.select.dispatchEvent(new Event('change'));
await waitFor(() => !demo.preview.active && demo.select.value === 'published');
assert.equal(demo.originalSelections, 2);
demo.select.value = 'pending:1';
demo.select.dispatchEvent(new Event('change'));
assert.equal(demo.preview.active, true);
demo.preview.leave();
assert.equal(demo.preview.active, false);

koWorkspace = structuredClone(koBank);
koWorkspace.demos.push({ label: 'New position', editorGroup: 'demos:2', editorGroupLabel: 'Demo',
  editorNumber: 2, steps: [copyEditorPosition(koBank.demos[2].steps[0])] });
const added = setup('ko', 'demos', 2);
added.button.click();
await waitFor(() => added.select?.options.some(option => option.value === 'pending:2'));
assert.equal(added.select.value, 'published');
assert.equal(added.preview.active, false);
added.preview.leave();

koWorkspace.practices[1].steps[0].turn = 'W';
koWorkspace.quizzes[3].steps[0].turn = 'W';
const koContent = new Element();
const koControls = new Element();
koControls.querySelector = () => null;
const koPracticeSection = new Element();
const koQuizSection = new Element();
const koPracticeContainer = new Element();
const koQuizContainer = new Element();
const koPracticeButton = new Element('button');
const koQuizButton = new Element('button');
koPracticeButton.dataset = { mode: 'practice', index: '0' };
koQuizButton.dataset = { mode: 'quiz', index: '2' };
const koPracticeSelect = new Element('select');
const koQuizSelect = new Element('select');
koContent.append(koPracticeSection, koQuizSection);
koPracticeSection.append(koPracticeContainer, koPracticeSelect);
koQuizSection.append(koQuizContainer, koQuizSelect);
koPracticeContainer.append(koPracticeButton);
koQuizContainer.append(koQuizButton);
for (const [button, select, indices] of [
  [koPracticeButton, koPracticeSelect, [0, 1]], [koQuizButton, koQuizSelect, [2, 3]]
]) {
  button.addEventListener('click', () => {
    button.setAttribute('aria-pressed', 'true');
    select.replaceChildren();
    indices.forEach((bankIndex, choice) => {
      const option = new Element('option');
      option.value = String(choice);
      option.dataset = { bankIndex: String(bankIndex), positionNumber: '1' };
      select.append(option);
    });
    select.value = '0';
  });
}
let koBoard;
const koPreview = createPendingPreview({
  course: 'ko', file: 'ko-bank.mjs', content: koContent, controls: koControls,
  containers: { practices: koPracticeContainer, quizzes: koQuizContainer },
  practiceGroupSelector: koPracticeSelect, quizGroupSelector: koQuizSelect,
  lesson: { leave() {} }, setBoard: state => { koBoard = state; }, setFeedback() {}
});
koPracticeButton.click();
await waitFor(() => koPracticeSection.children.some(child => child.tag === 'label'));
assert.equal(koPreview.active, false);
koPracticeSelect.value = '1';
koPracticeSelect.dispatchEvent(new Event('change'));
await waitFor(() => koPreview.active);
assert.equal(koBoard.turn, 'W');
const koPracticePreview = koPracticeSection.children.find(child => child.tag === 'label').children[1];
assert.match(koPracticePreview.options[1].textContent, /找出禁止立即回提的点/);
koQuizButton.click();
await waitFor(() => koQuizSection.children.some(child => child.tag === 'label'));
assert.equal(koPreview.active, false);
koQuizSelect.value = '1';
koQuizSelect.dispatchEvent(new Event('change'));
await waitFor(() => koPreview.active);
assert.equal(koBoard.turn, 'W');
const koQuizPreview = koQuizSection.children.find(child => child.tag === 'label').children[1];
assert.match(koQuizPreview.options[1].textContent, /对方一定要应劫吗/);
koPreview.leave();

const practice = setup('liberties', 'practices', 0, true);
practice.button.click();
await waitFor(() => practice.select.options.some(option => option.value === 'pending:2'));
assert.equal(practice.select.value, '0');
const next = practice.section.querySelector('[id$="NextExercise"]');
const previous = practice.section.querySelector('[id$="PreviousExercise"]');
next.click();
assert.equal(practice.select.value, 'pending:2');
assert.equal(practice.board.turn, 'W');
assert.equal(next.disabled, false);
next.click();
assert.equal(practice.select.value, '2');
previous.click();
assert.equal(practice.select.value, 'pending:2');
practice.select.value = '1';
practice.select.dispatchEvent(new Event('change'));
assert.equal(practice.preview.active, false);
assert.equal(practice.select.value, '1');
practice.preview.leave();

const boardContent = new Element();
const boardSection = new Element();
const boardContainer = new Element();
const boardControls = new Element();
boardControls.querySelector = () => null;
const boardButton = new Element('button');
boardButton.dataset = { mode: 'practice', index: '1' };
const boardGroupSelect = new Element('select');
boardContent.append(boardSection);
boardSection.append(boardContainer, boardGroupSelect);
boardContainer.append(boardButton);
boardButton.addEventListener('click', () => {
  boardButton.setAttribute('aria-pressed', 'true');
  boardGroupSelect.replaceChildren();
  for (const [value, bankIndex] of [['1', '0'], ['2', undefined]]) {
    const option = new Element('option');
    option.value = value;
    if (bankIndex !== undefined) option.dataset.bankIndex = bankIndex;
    boardGroupSelect.append(option);
  }
  boardGroupSelect.value = '1';
});
let boardPreviewState;
const boardPreview = createPendingPreview({
  course: 'board', file: 'board-bank.mjs', content: boardContent, controls: boardControls,
  containers: { practices: boardContainer }, practiceGroupSelector: boardGroupSelect,
  lesson: { leave() {} }, setBoard: state => { boardPreviewState = state; }, setFeedback() {}
});
boardButton.click();
await waitFor(() => boardPreview.active);
assert.equal(boardPreviewState.board[4][5], 'W');
const boardPreviewPicker = boardSection.children.find(child => child.tag === 'label').children[1];
assert.equal(boardPreviewPicker.value, 'pending:1');
boardPreviewPicker.value = 'published';
boardPreviewPicker.dispatchEvent(new Event('change'));
await waitFor(() => !boardPreview.active && boardPreviewPicker.value === 'published');
assert.equal(boardGroupSelect.value, '1');
await new Promise(resolve => setTimeout(resolve, 30));
assert.equal(boardPreview.active, false);
boardGroupSelect.value = '2';
boardGroupSelect.dispatchEvent(new Event('change'));
await waitFor(() => !boardPreview.active);
assert.equal(boardSection.children.find(child => child.tag === 'label').hidden, true);
boardGroupSelect.value = '1';
boardGroupSelect.dispatchEvent(new Event('change'));
await waitFor(() => boardPreview.active);
assert.equal(boardPreviewState.board[4][5], 'W');
boardPreview.leave();

const groupedContent = new Element();
const groupedSection = new Element();
const groupedContainer = new Element();
const groupedControls = new Element();
groupedControls.querySelector = () => null;
const groupedButton = new Element('button');
groupedButton.dataset = { mode: 'practice', index: '1' };
const groupedSelect = new Element('select');
const groupedNext = new Element('button');
groupedNext.id = 'libertyNextExercise';
groupedContent.append(groupedSection);
groupedSection.append(groupedContainer, groupedSelect, groupedNext);
groupedContainer.append(groupedButton);
groupedButton.addEventListener('click', () => {
  groupedButton.setAttribute('aria-pressed', 'true');
  groupedSelect.replaceChildren();
  for (const [value, bankIndex, number] of [['0', '1', '1'], ['1', '2', '1'], ['2', '0', '2'], ['3', undefined, undefined]]) {
    const option = new Element('option');
    option.value = value;
    if (bankIndex !== undefined) option.dataset = { bankIndex, positionNumber: number };
    groupedSelect.append(option);
  }
  groupedSelect.value = '0';
});
groupedNext.addEventListener('click', () => { groupedSelect.value = '3'; });
let groupedBoard;
const groupedPreview = createPendingPreview({
  course: 'liberties', file: 'liberties-bank.mjs', content: groupedContent, controls: groupedControls,
  containers: { practices: groupedContainer }, practiceGroupSelector: groupedSelect,
  lesson: { leave() {} }, setBoard: state => { groupedBoard = state; }, setFeedback() {}
});
groupedButton.click();
await waitFor(() => groupedSection.children.some(child => child.tag === 'label'));
assert.equal(groupedPreview.active, false);
groupedSelect.value = '1';
groupedSelect.dispatchEvent(new Event('change'));
await waitFor(() => groupedPreview.active);
assert.equal(groupedBoard.turn, 'W');
const groupedPreviewPicker = groupedSection.children.find(child => child.tag === 'label').children[1];
assert.match(groupedPreviewPicker.options[1].textContent, /边上找气/);
groupedSelect.value = '2';
groupedSelect.dispatchEvent(new Event('change'));
await waitFor(() => groupedPreview.active && groupedPreviewPicker.value === 'pending:2');
assert.equal(groupedBoard.turn, 'W');
groupedNext.click();
await waitFor(() => !groupedPreview.active);
assert.equal(groupedSelect.value, '3');
assert.equal(groupedSection.children.find(child => child.tag === 'label').hidden, true);
groupedPreview.leave();

const captureContent = new Element();
const captureSection = new Element();
const captureContainer = new Element();
const captureControls = new Element();
captureControls.querySelector = () => null;
const captureButton = new Element('button');
captureButton.dataset = { mode: 'practice', index: '1' };
const captureSelect = new Element('select');
const captureNext = new Element('button');
captureNext.id = 'captureNextExercise';
captureContent.append(captureSection);
captureSection.append(captureContainer, captureSelect, captureNext);
captureContainer.append(captureButton);
captureButton.addEventListener('click', () => {
  captureButton.setAttribute('aria-pressed', 'true');
  captureSelect.replaceChildren();
  for (const [value, bankIndex, positionNumber] of [['0', '1', '1'], ['1', '1', '2'], ['2', '2', '1'], ['3', '2', '2']]) {
    const option = new Element('option');
    option.value = value;
    option.dataset = { bankIndex, positionNumber };
    captureSelect.append(option);
  }
  captureSelect.value = '0';
});
captureNext.addEventListener('click', () => { captureSelect.value = '3'; });
let captureBoard;
const capturePreview = createPendingPreview({
  course: 'capture', file: 'capture-bank.mjs', content: captureContent, controls: captureControls,
  containers: { practices: captureContainer }, practiceGroupSelector: captureSelect,
  lesson: { leave() {} }, setBoard: state => { captureBoard = state; }, setFeedback() {}
});
captureButton.click();
await waitFor(() => captureSection.children.some(child => child.tag === 'label'));
assert.equal(capturePreview.active, false);
const capturePreviewPicker = captureSection.children.find(child => child.tag === 'label').children[1];
captureSelect.value = '1';
captureSelect.dispatchEvent(new Event('change'));
await waitFor(() => capturePreview.active);
assert.equal(captureBoard.turn, 'W');
assert.match(capturePreviewPicker.options[1].textContent, /边上提一子/);
assert.equal(capturePreviewPicker.value, 'pending:2');
captureSelect.value = '2';
captureSelect.dispatchEvent(new Event('change'));
await waitFor(() => capturePreview.active && capturePreviewPicker.value === 'pending:1');
assert.equal(captureBoard.turn, 'W');
assert.match(capturePreviewPicker.options[1].textContent, /角上提一子/);
captureNext.click();
await waitFor(() => !capturePreview.active);
assert.equal(captureSelect.value, '3');
assert.equal(captureSection.children.find(child => child.tag === 'label').hidden, true);
captureSelect.value = '1';
captureSelect.dispatchEvent(new Event('change'));
await waitFor(() => capturePreview.active);
const tacticalButton = new Element('button');
tacticalButton.dataset = { mode: 'practice', index: '3', pendingExcluded: 'true' };
captureContainer.append(tacticalButton);
tacticalButton.click();
assert.equal(capturePreview.active, false);
assert.equal(captureSection.children.find(child => child.tag === 'label').hidden, true);
capturePreview.leave();

const quizContent = new Element();
const quizSection = new Element();
const quizContainer = new Element();
const quizControls = new Element();
quizControls.querySelector = () => null;
const quizButton = new Element('button');
quizButton.dataset = { mode: 'quiz', index: '1' };
const quizSelect = new Element('select');
quizContent.append(quizSection);
quizSection.append(quizContainer, quizSelect);
quizContainer.append(quizButton);
quizButton.addEventListener('click', () => {
  quizButton.setAttribute('aria-pressed', 'true');
  quizSelect.replaceChildren();
  for (const [value, bankIndex] of [['0', '0'], ['1', '2']]) {
    const option = new Element('option');
    option.value = value;
    option.dataset = { bankIndex, positionNumber: '1' };
    quizSelect.append(option);
  }
  quizSelect.value = '0';
});
let quizBoard;
const quizPreview = createPendingPreview({
  course: 'suicide', file: 'suicide-bank.mjs', content: quizContent, controls: quizControls,
  containers: { quizzes: quizContainer }, quizGroupSelector: quizSelect,
  lesson: { leave() {} }, setBoard: state => { quizBoard = state; }, setFeedback() {}
});
quizButton.click();
await waitFor(() => quizPreview.active);
assert.equal(quizBoard.turn, 'W');
const quizPreviewPicker = quizSection.children.find(child => child.tag === 'label').children[1];
assert.match(quizPreviewPicker.options[1].textContent, /判断禁入点/);
quizSelect.value = '1';
quizSelect.dispatchEvent(new Event('change'));
await waitFor(() => quizPreview.active && quizPreviewPicker.options[1].textContent.includes('角上的禁入点'));
assert.equal(quizBoard.turn, 'W');
quizPreviewPicker.value = 'published';
quizPreviewPicker.dispatchEvent(new Event('change'));
await waitFor(() => !quizPreview.active);
assert.equal(quizSelect.value, '1');
quizPreview.leave();

const score = setup('score', 'demos', 4);
score.button.click();
await waitFor(() => score.select?.value === 'pending:1');
assert.equal(score.board.board[0][0], null);
assert.equal(score.board.board[0][1], 'B');
assert.equal(score.board.board[1][0], 'B');
assert.match(score.feedback, /终局预览.*讲解待配置/);
assert.equal(score.select.options[0].textContent, '待配置入口');
assert.equal(score.sizeSelect.value, '9');
assert.equal(score.komiSelect.value, '3.5');
assert.equal(score.komiSelect.disabled, true);
score.preview.leave();
assert.equal(score.komiSelect.value, '4.5');
assert.equal(score.komiSelect.disabled, false);
const configuredScore = setup('score', 'demos', 4, false, [{
  type: 'demos', group: 'demos:4', number: 1, position: scoreMetadata.demos[0].steps[0]
}]);
configuredScore.button.click();
await waitFor(() => configuredScore.select?.options.some(option => option.value === 'pending:1'));
assert.equal(configuredScore.select.options[0].textContent, '已配置棋局');
configuredScore.preview.leave();
scoreWorkspace.demos[0].steps[0].records[9].moves.splice(3);
const unfinishedScore = setup('score', 'demos', 4);
unfinishedScore.button.click();
await waitFor(() => unfinishedScore.select?.value === 'pending:1');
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
  setFeedback() {}
});
await waitFor(() => menuEntries?.practices.some(item => item.group === 'practices:2' && item.changed));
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

console.log('Go pending preview passed: edited positions, original content and practice navigation.');
