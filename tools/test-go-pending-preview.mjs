import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import koMetadata from '../go/academy/ko-bank.mjs';
import libertiesMetadata from '../go/academy/liberties-bank.mjs';
import scoreMetadata from '../go/academy/score-bank.mjs';
import lifeMetadata from '../go/academy/life-bank.mjs';
import { copyEditorPosition } from '../go/academy/editor-bank.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';
import { createPendingPreview, loadEditorDirectoryBank, pendingDirectoryEntries } from '../go/academy/pending-directory.mjs';

for (const page of ['basic-rules', 'shape-basics', 'attack-defense', 'endgame', 'joseki', 'layout', 'life-and-death', 'middlegame', 'tesuji']) {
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
let koWorkspace = structuredClone(koBank);
koWorkspace.demos[2].steps[0].positions[9].push([0, 8, 'B']);
const libertiesWorkspace = structuredClone(libertiesMetadata);
libertiesWorkspace.practices[0].examples[1].turn = 'W';
const scoreWorkspace = structuredClone(scoreMetadata);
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
  type: 'demos', group: 'demos:4', number: 2, position: scoreMetadata.demos[0].steps[0]
}]);
configuredScore.button.click();
await waitFor(() => configuredScore.select?.options.some(option => option.value === 'pending:1'));
assert.equal(configuredScore.select.options[0].textContent, '已配置示例 02');
configuredScore.preview.leave();
scoreWorkspace.demos[0].steps[0].records[9].moves.splice(3);
const unfinishedScore = setup('score', 'demos', 4);
unfinishedScore.button.click();
await waitFor(() => unfinishedScore.select?.value === 'pending:1');
assert.match(unfinishedScore.feedback, /最后局面预览/);
unfinishedScore.preview.leave();
console.log('Go pending preview passed: edited positions, original content and practice navigation.');
