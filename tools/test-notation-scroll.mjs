import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../shared/notation-scroll.js', import.meta.url), 'utf8');
const context = vm.createContext({});
vm.runInContext(source, context);

test('only the notation container follows the current move', () => {
  const container = {
    scrollTop: 40, clientTop: 2, clientHeight: 100,
    getBoundingClientRect: () => ({ top: 200 })
  };
  const target = (top, bottom) => ({ getBoundingClientRect: () => ({ top, bottom }) });

  context.scrollNotationIntoView(container, target(220, 240));
  assert.equal(container.scrollTop, 40);
  context.scrollNotationIntoView(container, target(310, 330));
  assert.equal(container.scrollTop, 68);
  context.scrollNotationIntoView(container, target(190, 210));
  assert.equal(container.scrollTop, 56);
  context.scrollNotationIntoView(container, null);
  assert.equal(container.scrollTop, 56);
});

for (const path of [
  'opening/opening-basics.html',
  'tactics/tactics-basics.html',
  'mate/mate-basics.html',
  'endgame/endgame-basics.html',
  'intro/demo-games.html'
]) {
  test(`chess ${path} highlights moves without scrolling the page`, async () => {
    const html = await readFile(new URL(`../chess/academy/${path}`, import.meta.url), 'utf8');
    const start = html.indexOf('      function highlightSolutionLine(');
    const end = html.indexOf('      function showPopup(', start);
    assert.ok(start >= 0 && end > start);
    const line = {
      dataset: { line: '0' }, active: false,
      classList: { toggle(_name, active) { line.active = active; } },
      getBoundingClientRect: () => ({ top: 320, bottom: 340 })
    };
    const solutionLines = {
      scrollTop: 0, clientTop: 0, clientHeight: 100,
      getBoundingClientRect: () => ({ top: 200 }),
      querySelectorAll: () => [line],
      querySelector: () => line.active ? line : null
    };
    const page = vm.createContext({ solutionLines });
    vm.runInContext(source, page);
    vm.runInContext(html.slice(start, end), page);
    page.highlightSolutionLine(0);
    assert.equal(line.active, true);
    assert.equal(solutionLines.scrollTop, 40);
    page.highlightSolutionLine(-1);
    assert.equal(line.active, false);
  });
}

for (const family of ['opening', 'tactics']) {
  test(`Chinese chess ${family} playback follows notation without scrolling the page`, async () => {
    const lesson = await readFile(new URL('../chinese-chess/academy/endgame/endgame-page.mjs', import.meta.url), 'utf8');
    const start = lesson.indexOf('function showStep(');
    const end = lesson.indexOf('function announceMove(', start);
    assert.ok(start >= 0 && end > start);
    const button = {
      active: false, attributes: {},
      classList: { toggle(_name, active) { button.active = active; } },
      setAttribute(name, value) { this.attributes[name] = value; },
      getBoundingClientRect: () => ({ top: 320, bottom: 340 })
    };
    const notation = {
      scrollTop: 0, clientTop: 0, clientHeight: 100,
      getBoundingClientRect: () => ({ top: 200 })
    };
    const page = vm.createContext({
      course: { classificationFamily: family }, step: 0,
      playback: { moves: [{ from: {}, to: {}, notation: '车五进一' }] },
      selectedFen: '', selectedPuzzle: { id: '001', title: '棋局' },
      audio: { stop() {} }, createGameFromFen: () => ({ board: [] }),
      makeMove: () => true, renderBoard() {},
      document: { querySelectorAll: () => [button], getElementById: () => notation },
      panel: { controls: { undo: {}, redo: {} } }, status: {},
      getLessonMoveFeedback: () => ({ text: '' })
    });
    vm.runInContext(source, page);
    vm.runInContext(lesson.slice(start, end), page);
    page.showStep(1);
    assert.equal(button.active, true);
    assert.equal(button.attributes['aria-current'], 'step');
    assert.equal(notation.scrollTop, 40);
  });
}
