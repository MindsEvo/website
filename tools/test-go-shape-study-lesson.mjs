import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { BLACK, WHITE, createEmptyBoard, createGame, getGroupInfo, getPositionKey, passTurn, playStone } from '../go/core.mjs';
import { defaultKomi } from '../go/settings.mjs';
import { createShapeStudyLesson } from '../go/academy/shape-study-lesson.mjs';
import lifeMetadata from '../go/academy/life-bank.mjs';
import { libertyPosition } from '../go/academy/liberties-schema.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';

const lifeBank = await loadStoredLibertiesBank(lifeMetadata, new URL('../go/academy/life-bank.mjs', import.meta.url));
const cornerPosition = libertyPosition(lifeBank.demos[0].steps[0], 9).board;

class Element {
  constructor() {
    this.children = [];
    this.dataset = {};
    this.attributes = {};
    this.listeners = {};
    this.value = '';
    this.textContent = '';
    const classes = new Set();
    this.classList = {
      add: (...names) => names.forEach(name => classes.add(name)),
      remove: (...names) => names.forEach(name => classes.delete(name)),
      contains: name => classes.has(name)
    };
  }
  append(child) { this.children.push(child); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  click() { if (!this.disabled) this.listeners.click?.(); }
  querySelectorAll(selector) { return selector === 'button' ? this.children.filter(child => child.type === 'button') : []; }
}

const ids = {};
const panels = {};
for (const prefix of ['pattern', 'life', 'twoEyes', 'falseEye', 'oneEye', 'makeEyes', 'eyeVital', 'atari', 'cut', 'hane', 'snapback', 'squeeze', 'attack', 'escape', 'connect', 'seal', 'sacrifice', 'invasion', 'block', 'main', 'double-hane', 'compare', 'opening', 'fourCorners', 'cornerSide', 'lineStudy', 'influenceTerritory', 'weakStudy', 'attackStudy', 'connectStudy', 'moyoStudy', 'runStudy']) {
  for (const suffix of ['Content', 'Controls', 'Prompt', 'Question', 'Demos', 'Practices', 'Quizzes']) {
    ids[`${prefix}${suffix}`] = new Element();
  }
  const controls = ids[`${prefix}Controls`];
  const actions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset'].map(action => [action, new Element()]));
  for (const [action, button] of Object.entries(actions)) button.dataset.action = action;
  const volume = { value: '80' };
  const speed = new Element();
  speed.value = '5';
  const speedValue = new Element();
  const sizeSelect = new Element();
  controls.querySelector = selector => {
    if (selector === '[data-setting="volume"]') return volume;
    if (selector === '[data-setting="speed"]') return speed;
    if (selector === '[data-speed-value]') return speedValue;
    if (selector === '[data-setting="board-size"]') return ['invasion', 'block', 'main', 'double-hane', 'compare', 'opening', 'fourCorners', 'cornerSide', 'lineStudy', 'influenceTerritory', 'weakStudy', 'attackStudy', 'connectStudy', 'moyoStudy', 'runStudy'].includes(prefix) ? null : sizeSelect;
    return actions[selector.match(/data-action="([^"]+)"/)?.[1]];
  };
  ids[`${prefix}Content`].querySelectorAll = () => [
    ...ids[`${prefix}Demos`].children, ...ids[`${prefix}Practices`].children, ...ids[`${prefix}Quizzes`].children
  ];
  panels[prefix] = { controls, actions, speed, sizeSelect };
}
globalThis.document = { getElementById: id => ids[id], createElement: () => new Element() };
const storage = new Map();
globalThis.localStorage = {
  getItem: key => storage.has(key) ? storage.get(key) : null,
  setItem: (key, value) => storage.set(key, value)
};
const spoken = [];
const timers = new Map();
let nextTimer = 0;
globalThis.window = {
  speechSynthesis: { cancel() {}, speak(utterance) { spoken.push(utterance); } },
  setTimeout(callback) { const id = ++nextTimer; timers.set(id, callback); return id; },
  clearTimeout(id) { timers.delete(id); }
};
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
window.SpeechSynthesisUtterance = globalThis.SpeechSynthesisUtterance;
let board;
let feedback;
const lessons = Object.fromEntries(['pattern', 'life', 'twoEyes', 'falseEye', 'oneEye', 'makeEyes', 'eyeVital', 'atari', 'cut', 'hane', 'snapback', 'squeeze', 'attack', 'escape', 'connect', 'seal', 'sacrifice', 'invasion', 'block', 'main', 'double-hane', 'compare', 'opening', 'fourCorners', 'cornerSide', 'lineStudy', 'influenceTerritory', 'weakStudy', 'attackStudy', 'connectStudy', 'moyoStudy', 'runStudy'].map(kind => [kind, createShapeStudyLesson({
  kind, fixedSize: ['invasion', 'block', 'main', 'double-hane', 'compare', 'opening', 'fourCorners', 'cornerSide', 'lineStudy', 'influenceTerritory', 'weakStudy', 'attackStudy', 'connectStudy', 'moyoStudy', 'runStudy'].includes(kind) ? 19 : null,
  cornerPosition,
  setBoard: state => { board = state; }, setFeedback: (text, state) => { feedback = { text, state }; }
})]));
const control = (kind, action) => panels[kind].controls.listeners.click({ target: { closest: () => panels[kind].actions[action] } });
const changeSize = (kind, size) => { panels[kind].sizeSelect.value = String(size); panels[kind].sizeSelect.listeners.change(); };
const help = (kind, action) => ids[`${kind}Content`].listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const choose = (kind, type, index) => ids[`${kind}${type}`].children[index].click();
const click = (kind, row, col) => lessons[kind].handlePoint(row, col);

lessons.pattern.enter();
choose('pattern', 'Demos', 0);
panels.pattern.speed.value = '10';
panels.pattern.speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
control('pattern', 'next');
assert.equal(timers.size, 0);
spoken.at(-1).onerror();
assert.match(feedback.text, /语音播放失败/);
lessons.pattern.leave();
assert.equal(timers.size, 0);
control('pattern', 'voice');
lessons.life.enter();
assert.equal(ids.lifeDemos.children[9].textContent, '板六：边与角');
choose('life', 'Demos', 9);
assert.match(feedback.text, /请选择已保存的棋谱/);
assert.equal(panels.life.actions.play.disabled, true);
const savedMoves = [
  { color: 'B', row: 0, col: 1, pass: false },
  { color: 'W', row: 0, col: 0, pass: false },
  { color: 'B', row: 1, col: 0, pass: false },
  { color: 'W', pass: true }
];
let recordStep = -1;
lessons.life.loadRecord({ board: createEmptyBoard(9), record: { turn: 'B', moves: savedMoves },
  explanation: '这是保存的解说。', onStep: value => { recordStep = value; } });
assert.match(spoken.at(-1).text, /这是保存的解说/);
assert.equal(recordStep, 0);
assert.equal(panels.life.actions.play.disabled, false);
control('life', 'voice');
for (let step = 1; step <= savedMoves.length; step += 1) {
  control('life', 'next');
  assert.equal(recordStep, step);
  if (step === 3) assert.equal(board.game.captures[BLACK], 1);
  if (step === 4) assert.match(feedback.text, /白棋停着/);
}
control('life', 'previous');
assert.equal(recordStep, 3);
control('life', 'reset');
assert.equal(recordStep, 0);
const boardSixBoard = '.BW...WB./.BW...WB./.BWWWWWB./..BBBBB../........./BBBB...../WWWWB..../...WB..../...WB....'
  .split('/').map(row => [...row].map(stone => stone === '.' ? null : stone));
const boardSixMoves = [[0, 4], [1, 4], [0, 3], [0, 5], [7, 1], [8, 1], [7, 0]]
  .map(([row, col], moveIndex) => ({ color: moveIndex % 2 ? WHITE : BLACK, row, col, pass: false }));
lessons.life.loadRecord({ board: boardSixBoard, record: { turn: BLACK, moves: boardSixMoves }, explanation: '板六',
  onStep: value => { recordStep = value; } });
for (let n = 0; n < 7; n += 1) {
  control('life', 'next');
  if (n === 3) {
    assert.match(feedback.text, /两只真眼/);
    assert.match(feedback.text, /不必再补D8提子/);
    assert.deepEqual(getGroupInfo(board.board, 2, 2).liberties.map(({ row, col }) => `${row},${col}`).sort(), ['1,3', '1,5']);
    assert.equal(playStone(createGame(9, { board: board.board, turn: BLACK }), 1, 3), false);
    assert.equal(board.focus.has('1,3') && board.focus.has('1,5'), true);
    assert.equal(board.selected.has('2,2'), true);
  }
}
assert.match(feedback.text, /C1和C2两口气/);
assert.deepEqual(getGroupInfo(board.board, 6, 0).liberties.map(({ row, col }) => `${row},${col}`).sort(), ['7,2', '8,2']);
assert.equal(board.focus.has('7,2') && board.focus.has('8,2'), true);
assert.equal(board.selected.has('6,0'), true);
control('life', 'next');
assert.match(feedback.text, /白棋下C2，叫吃/);
assert.equal(recordStep, 7);
assert.equal(board.board[7][2], WHITE);
assert.deepEqual(getGroupInfo(board.board, 7, 0).liberties, [{ row: 8, col: 0 }]);
control('life', 'next');
assert.match(feedback.text, /七颗白棋/);
assert.equal(board.game.captures[BLACK], 7);
assert.equal(board.board[8][1], WHITE);
assert.equal(board.board[6][0], null);
control('life', 'next');
assert.match(feedback.text, /改下A1/);
assert.equal(board.game.captures[BLACK], 0);
assert.equal(board.board[8][0], WHITE);
assert.deepEqual(getGroupInfo(board.board, 8, 0).liberties, [{ row: 8, col: 2 }]);
control('life', 'next');
assert.match(feedback.text, /只剩C2一口气/);
assert.equal(board.game.captures[BLACK], 2);
assert.equal(board.board[8][0], null);
assert.equal(board.board[8][1], null);
assert.deepEqual(getGroupInfo(board.board, 6, 0).liberties, [{ row: 7, col: 2 }]);
assert.equal(board.focus.has('7,2'), true);
assert.equal(recordStep, 7);
control('life', 'previous');
assert.equal(board.board[8][0], WHITE);
control('life', 'reset');
assert.equal(recordStep, 0);
const editedBoard = boardSixBoard.map(row => [...row]);
editedBoard[4][8] = BLACK;
lessons.life.loadRecord({ board: editedBoard, record: { turn: BLACK, moves: boardSixMoves }, explanation: '更新后的棋局' });
control('life', 'next');
assert.match(feedback.text, /第1手，黑棋下E9/);
lessons.life.clearRecord();
choose('life', 'Demos', 1);
assert.equal(panels.life.sizeSelect.disabled, false);
lessons.life.leave();
lessons.twoEyes.enter();
control('twoEyes', 'voice');
lessons.falseEye.enter();
choose('falseEye', 'Demos', 0);
assert.match(spoken.at(-1).text, /只剩中间这一口气/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.falseEye.leave();
assert.equal(timers.size, 0);
control('falseEye', 'voice');
lessons.oneEye.enter();
choose('oneEye', 'Demos', 0);
assert.match(spoken.at(-1).text, /一只眼/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.oneEye.leave();
assert.equal(timers.size, 0);
control('oneEye', 'voice');
lessons.makeEyes.enter();
choose('makeEyes', 'Demos', 0);
assert.match(spoken.at(-1).text, /一只眼/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.makeEyes.leave();
assert.equal(timers.size, 0);
control('makeEyes', 'voice');
lessons.eyeVital.enter();
choose('eyeVital', 'Demos', 0);
assert.match(spoken.at(-1).text, /三个空点/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.eyeVital.leave();
assert.equal(timers.size, 0);
control('eyeVital', 'voice');
lessons.atari.enter();
choose('atari', 'Demos', 0);
assert.match(spoken.at(-1).text, /两口气/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.atari.leave();
assert.equal(timers.size, 0);
control('atari', 'voice');
lessons.cut.enter();
choose('cut', 'Demos', 0);
assert.match(spoken.at(-1).text, /两串/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.cut.leave();
assert.equal(timers.size, 0);
control('cut', 'voice');
lessons.hane.enter();
choose('hane', 'Demos', 0);
assert.match(spoken.at(-1).text, /紧贴/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.hane.leave();
assert.equal(timers.size, 0);
control('hane', 'voice');
lessons.snapback.enter();
choose('snapback', 'Demos', 0);
assert.match(spoken.at(-1).text, /两口气/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.snapback.leave();
assert.equal(timers.size, 0);
control('snapback', 'voice');
lessons.squeeze.enter();
choose('squeeze', 'Demos', 0);
assert.match(spoken.at(-1).text, /三口气/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.squeeze.leave();
assert.equal(timers.size, 0);
control('squeeze', 'voice');
lessons.attack.enter();
choose('attack', 'Demos', 0);
assert.match(spoken.at(-1).text, /两口气/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.attack.leave();
assert.equal(timers.size, 0);
control('attack', 'voice');
lessons.escape.enter();
choose('escape', 'Demos', 0);
assert.match(spoken.at(-1).text, /一口气/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.escape.leave();
assert.equal(timers.size, 0);
control('escape', 'voice');
lessons.connect.enter();
choose('connect', 'Demos', 0);
assert.match(spoken.at(-1).text, /打吃/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.connect.leave();
assert.equal(timers.size, 0);
control('connect', 'voice');
lessons.seal.enter();
choose('seal', 'Demos', 0);
assert.match(spoken.at(-1).text, /三口气/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.seal.leave();
assert.equal(timers.size, 0);
control('seal', 'voice');
lessons.sacrifice.enter();
choose('sacrifice', 'Demos', 0);
assert.match(spoken.at(-1).text, /一口气/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.sacrifice.leave();
assert.equal(timers.size, 0);
control('sacrifice', 'voice');
lessons.invasion.enter();
choose('invasion', 'Demos', 0);
assert.match(spoken.at(-1).text, /十九路棋盘的角部星位/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.invasion.leave();
assert.equal(timers.size, 0);
control('invasion', 'voice');
lessons.block.enter();
choose('block', 'Demos', 0);
assert.match(spoken.at(-1).text, /右侧或下侧挡/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.block.leave();
assert.equal(timers.size, 0);
control('block', 'voice');
lessons.main.enter();
choose('main', 'Demos', 0);
assert.match(spoken.at(-1).text, /白棋先行/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.main.leave();
assert.equal(timers.size, 0);
control('main', 'voice');
lessons['double-hane'].enter();
choose('double-hane', 'Demos', 0);
assert.match(spoken.at(-1).text, /双扳/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons['double-hane'].leave();
assert.equal(timers.size, 0);
control('double-hane', 'voice');
lessons.compare.enter();
choose('compare', 'Demos', 0);
assert.match(spoken.at(-1).text, /同一局面/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.compare.leave();
assert.equal(timers.size, 0);
control('compare', 'voice');

for (const size of [9, 13, 19]) {
  const m = Math.floor(size / 2);
  changeSize('pattern', size);
  if (size !== 9) assert.deepEqual(JSON.parse(storage.get('mindsevo.go.settings')), { size, komi: defaultKomi(size) });
  for (const [item, moves] of [
    [0, [[0, -2], [0, 1]]],
    [1, [[-1, -1], [1, -1], [-1, 0], [1, 0]]],
    [2, [[-1, -1], [1, -1], [-1, 1], [1, 1]]]
  ]) {
    for (const [row, col] of moves) {
      choose('pattern', 'Practices', item);
      const before = board.board.map(line => [...line]);
      click('pattern', m + 3, m + 3);
      assert.equal(feedback.state, 'error');
      assert.deepEqual(board.board, before);
      click('pattern', m + row, m + col);
      assert.equal(board.board[m + row][m + col], BLACK);
      assert.equal(board.selected.size, item === 2 ? 4 : 3);
      assert.equal(board.liberties.size, getGroupInfo(board.board, m, m).liberties.length);
      assert.match(ids.patternPrompt.textContent, /练习完成/);
    }
    choose('pattern', 'Practices', item);
    help('pattern', 'answer');
    assert.equal(board.focus.size, moves.length);
    assert.match(feedback.text, /参考答案/);
  }

  for (const [item, expected] of [[3, 6], [4, 7], [5, 6]]) {
    choose('pattern', 'Practices', item);
    const info = getGroupInfo(board.board, m, m);
    assert.equal(info.liberties.length, expected);
    help('pattern', 'hint');
    assert.match(feedback.text, /提示/);
    click('pattern', m, m);
    assert.equal(feedback.state, 'error');
    for (const { row, col } of info.liberties) click('pattern', row, col);
    assert.equal(board.focus.size, expected);
    assert.match(ids.patternPrompt.textContent, /练习完成/);
    control('pattern', 'reset');
    help('pattern', 'answer');
    assert.equal(board.focus.size, expected);
  }

  for (const [item, count] of [[0, 6], [1, 8], [2, 7], [3, 9], [4, 6]]) {
    choose('pattern', 'Demos', item);
    control('pattern', 'next');
    assert.equal(board.liberties.size, count);
  }

  changeSize('life', size);
  const positions = [
    { seed: [1, 1], eyes: [[0, 0], [0, 2]], stones: 6 },
    { seed: [1, m], eyes: [[0, m - 1], [0, m + 1]], stones: 8 },
    { seed: [m - 1, m], eyes: [[m, m - 1], [m, m + 1]], stones: 13 }
  ];
  for (let item = 0; item < positions.length; item += 1) {
    const expected = positions[item];
    const demo = item === 0
      ? { seeds: [[0, 1], [1, 0]], eyes: [[0, 0], [1, 1]], stones: 3 }
      : { ...expected, seeds: [expected.seed] };
    choose('life', 'Demos', item);
    const replay = createGame(size, { board: board.board, turn: WHITE });
    for (const seed of demo.seeds) assert.equal(getGroupInfo(board.board, ...seed).stones.length, demo.stones);
    if (item === 0) {
      for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
          assert.equal(board.board[row][col], row < 9 && col < 9 ? cornerPosition[row][col] : null);
        }
      }
      assert.equal(board.selected.size, 6);
      assert.match(feedback.text, /两串/);
    }
    control('life', 'next');
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (board.board[row][col] === WHITE) {
          assert.equal(playStone(replay, row, col), true);
          assert.equal(replay.captures[WHITE], 0);
          assert.equal(passTurn(replay), true);
        }
      }
    }
    assert.deepEqual(board.board, replay.board);
    for (const seed of demo.seeds) {
      const info = getGroupInfo(board.board, ...seed);
      assert.equal(info.stones.length, demo.stones);
      assert.deepEqual(info.liberties.map(({ row, col }) => `${row},${col}`).sort(), demo.eyes.map(point => point.join(',')).sort());
    }
    for (const eye of demo.eyes) {
      const state = createGame(size, { board: board.board, turn: WHITE });
      assert.equal(playStone(state, ...eye), false);
    }
    control('life', 'next');
    assert.equal(board.focus.size, 2);
    if (item === 0) assert.match(feedback.text, /共用两眼/);
    choose('life', 'Practices', item);
    click('life', size - 1, size - 1);
    assert.equal(feedback.state, 'error');
    help('life', 'hint');
    assert.match(feedback.text, /提示/);
    click('life', ...expected.eyes[1]);
    click('life', ...expected.eyes[1]);
    assert.match(feedback.text, /已经找到/);
    click('life', ...expected.eyes[0]);
    assert.match(ids.lifePrompt.textContent, /练习完成/);
    assert.equal(board.focus.size, 2);
    control('life', 'reset');
    help('life', 'answer');
    assert.equal(board.focus.size, 2);
  }

  for (const [demo, startTurn, moves, emptyCount] of [
    [3, BLACK, [[0, 0]], 2],
    [4, WHITE, [[0, 0], [0, -1], [0, 1]], null],
    [5, BLACK, [[0, 0]], 2],
    [6, BLACK, [[0, 0], [0, -1], [1, -1]], 2],
    [7, BLACK, [[0, 0]], 3]
  ]) {
    choose('life', 'Demos', demo);
    const seed = [...board.selected][0].split(',').map(Number);
    const state = createGame(size, { board: board.board, turn: startTurn });
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (state.board[row][col]) assert.ok(getGroupInfo(state.board, row, col).liberties.length > 0);
      }
    }
    for (const [row, col] of moves) {
      assert.equal(playStone(state, m + row, m + col), true);
      control('life', 'next');
      assert.deepEqual(board.board, state.board);
    }
    if (emptyCount === null) {
      assert.equal(state.board.flat().filter(stone => stone === BLACK).length, 0);
      assert.ok(state.captures[WHITE] > 0);
    } else {
      const info = getGroupInfo(board.board, ...seed);
      assert.equal(info.liberties.length, emptyCount);
      for (const { row, col } of info.liberties) {
        const white = createGame(size, { board: state.board, turn: WHITE });
        assert.equal(playStone(white, row, col), false);
      }
      if (moves.length === 3) assert.equal(state.captures[BLACK], 1);
    }
  }

  for (const [item, moves] of [
    [3, [[0, 0]]], [4, [[0, 0]]], [5, [[0, -1], [0, 0]]],
    [6, [[0, 0]]], [7, [[0, 0]]]
  ]) {
    for (const [row, col] of moves) {
      choose('life', 'Practices', item);
      click('life', m + 3, m + 3);
      assert.equal(feedback.state, 'error');
      click('life', m + row, m + col);
      assert.equal(board.board[m + row][m + col], BLACK);
      assert.match(ids.lifePrompt.textContent, /练习完成/);
    }
    choose('life', 'Practices', item);
    help('life', 'answer');
    assert.equal(board.focus.size, moves.length);
  }

  for (const [first, invasion, reply] of [
    [[0, -1], [0, 0], [0, 1]],
    [[0, 0], [0, -1], [1, -1]]
  ]) {
    choose('life', 'Practices', 5);
    const state = createGame(size, { board: board.board, turn: BLACK });
    for (const [row, col] of [first, invasion, reply]) assert.equal(playStone(state, m + row, m + col), true);
    assert.equal(state.captures[BLACK], 1);
    const group = getGroupInfo(state.board, m - 1, m);
    assert.equal(group.liberties.length, 2);
    for (const { row, col } of group.liberties) {
      assert.equal(playStone(createGame(size, { board: state.board, turn: WHITE }), row, col), false);
    }
  }

  changeSize('twoEyes', size);
  for (const [item, expected] of [[1, positions[0]], [2, positions[1]], [0, positions[2]]]) {
    choose('twoEyes', 'Demos', item);
    control('twoEyes', 'next');
    const info = getGroupInfo(board.board, ...expected.seed);
    assert.equal(info.stones.length, expected.stones);
    assert.deepEqual(info.liberties.map(({ row, col }) => `${row},${col}`).sort(), expected.eyes.map(point => point.join(',')).sort());
    for (const eye of expected.eyes) {
      assert.equal(playStone(createGame(size, { board: board.board, turn: WHITE }), ...eye), false);
    }
    control('twoEyes', 'next');
    assert.equal(board.focus.size, 2);
  }
  choose('twoEyes', 'Demos', 3);
  const single = createGame(size, { board: board.board, turn: WHITE });
  assert.equal(getGroupInfo(single.board, m - 1, m).stones.length, 8);
  assert.equal(playStone(single, m, m), true);
  assert.equal(single.captures[WHITE], 8);
  control('twoEyes', 'next');
  assert.deepEqual(board.board, single.board);
  control('twoEyes', 'next');
  assert.equal(getGroupInfo(board.board, m - 1, m).liberties.length, 2);
  choose('twoEyes', 'Demos', 4);
  const left = getGroupInfo(board.board, m - 1, m - 2);
  const right = getGroupInfo(board.board, m - 1, m + 2);
  assert.equal(left.stones.length, 8);
  assert.equal(right.stones.length, 8);
  assert.equal(left.stones.some(({ row, col }) => row === m - 1 && col === m + 2), false);
  assert.equal(board.selected.size, 8);
  control('twoEyes', 'next');
  assert.equal(board.selected.has(`${m - 1},${m + 2}`), true);
  assert.match(feedback.text, /各有一眼/);
  const setup = createGame(size, { board: board.board, turn: WHITE });
  control('twoEyes', 'next');
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (board.board[row][col] === WHITE) {
        assert.equal(playStone(setup, row, col), true);
        assert.equal(setup.captures[WHITE], 0);
        assert.equal(passTurn(setup), true);
      }
    }
  }
  assert.deepEqual(board.board, setup.board);
  for (const [seed, eye] of [[[m - 1, m - 2], [m, m - 2]], [[m - 1, m + 2], [m, m + 2]]]) {
    const info = getGroupInfo(board.board, ...seed);
    assert.equal(info.stones.length, 8);
    assert.deepEqual(info.liberties, [{ row: eye[0], col: eye[1] }]);
  }
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (board.board[row][col]) assert.ok(getGroupInfo(board.board, row, col).liberties.length > 0);
    }
  }
  const capture = createGame(size, { board: board.board, turn: WHITE });
  assert.equal(playStone(capture, m, m - 2), true);
  assert.equal(capture.captures[WHITE], 8);
  control('twoEyes', 'next');
  assert.deepEqual(board.board, capture.board);
  assert.equal(getGroupInfo(board.board, m - 1, m + 2).stones.length, 8);
  assert.equal(passTurn(capture), true);
  control('twoEyes', 'next');
  assert.deepEqual(board.board, capture.board);
  assert.match(feedback.text, /黑方停一手/);
  assert.equal(playStone(capture, m, m + 2), true);
  assert.equal(capture.captures[WHITE], 16);
  control('twoEyes', 'next');
  assert.deepEqual(board.board, capture.board);
  assert.equal(board.board.flat().filter(stone => stone === BLACK).length, 0);
  assert.match(feedback.text, /实际对局/);
  control('twoEyes', 'previous');
  assert.equal(board.board.flat().filter(stone => stone === BLACK).length, 8);

  for (let item = 0; item < 3; item += 1) {
    choose('twoEyes', 'Practices', item);
    const expected = positions[item];
    const before = board.board.map(line => [...line]);
    click('twoEyes', ...expected.eyes[1]);
    click('twoEyes', ...expected.eyes[0]);
    assert.deepEqual(board.board, before);
    assert.equal(board.focus.size, 2);
    assert.match(ids.twoEyesPrompt.textContent, /练习完成/);
    control('twoEyes', 'reset');
    help('twoEyes', 'answer');
    assert.deepEqual([...board.focus].sort(), expected.eyes.map(point => point.join(',')).sort());
  }

  choose('twoEyes', 'Practices', 3);
  const before = board.board.map(line => [...line]);
  click('twoEyes', size - 1, size - 1);
  assert.equal(feedback.state, 'error');
  help('twoEyes', 'hint');
  assert.match(feedback.text, /提示/);
  click('twoEyes', m, m - 1);
  assert.match(feedback.text, /不能落入/);
  assert.deepEqual(board.board, before);
  click('twoEyes', m, m - 1);
  assert.match(feedback.text, /已经找到/);
  click('twoEyes', m, m + 1);
  assert.deepEqual(board.board, before);
  assert.match(ids.twoEyesPrompt.textContent, /练习完成/);
  assert.equal(board.focus.size, 2);
  control('twoEyes', 'reset');
  help('twoEyes', 'answer');
  assert.equal(board.focus.size, 2);
  assert.match(feedback.text, /不能下入/);

  changeSize('falseEye', size);
  for (const [item, point, captured] of [
    [0, [m, m], [[m - 1, m]]],
    [1, [0, m], [[1, m]]],
    [2, [0, 0], [[0, 1], [1, 0]]]
  ]) {
    choose('falseEye', 'Demos', item === 0 ? 0 : item + 1);
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (board.board[row][col]) assert.ok(getGroupInfo(board.board, row, col).liberties.length > 0);
      }
    }
    const trial = createGame(size, { board: board.board, turn: WHITE });
    assert.equal(playStone(trial, ...point), true);
    assert.equal(trial.captures[WHITE], captured.length);
    for (const [row, col] of captured) assert.equal(trial.board[row][col], null);
    control('falseEye', 'next');
    assert.deepEqual(board.board, trial.board);
    assert.equal(board.focus.has(point.join(',')), true);

    choose('falseEye', 'Practices', item);
    const before = board.board.map(line => [...line]);
    click('falseEye', size - 1, size - 1);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('falseEye', 'hint');
    assert.match(feedback.text, /提示/);
    click('falseEye', ...point);
    assert.deepEqual(board.board, trial.board);
    assert.match(feedback.text, new RegExp(`提掉 ${captured.length} 颗黑棋`));
    assert.match(ids.falseEyePrompt.textContent, /练习完成/);
    control('falseEye', 'reset');
    assert.deepEqual(board.board, before);
    help('falseEye', 'answer');
    assert.equal(board.focus.has(point.join(',')), true);
    assert.match(feedback.text, /白方下入并提子的位置/);
  }

  choose('falseEye', 'Demos', 2);
  const edgeStart = board.board.map(line => [...line]);
  const rightAtari = createGame(size, { board: edgeStart, turn: WHITE });
  control('falseEye', 'next');
  control('falseEye', 'next');
  assert.equal(playStone(rightAtari, 0, m + 2), true);
  assert.deepEqual(board.board, rightAtari.board);
  assert.equal(board.focus.has(`0,${m + 2}`), true);
  control('falseEye', 'next');
  assert.equal(playStone(rightAtari, 0, m), true);
  assert.deepEqual(board.board, rightAtari.board);
  const connected = getGroupInfo(rightAtari.board, 0, m);
  assert.equal(connected.stones.length, 4);
  assert.deepEqual(connected.liberties, [{ row: 0, col: m - 2 }]);
  control('falseEye', 'next');
  assert.equal(playStone(rightAtari, 0, m - 2), true);
  assert.equal(rightAtari.captures[WHITE], 4);
  assert.deepEqual(board.board, rightAtari.board);
  assert.equal(board.focus.has(`0,${m - 2}`), true);

  const leftAtari = createGame(size, { board: edgeStart, turn: WHITE });
  control('falseEye', 'next');
  assert.equal(playStone(leftAtari, 0, m - 2), true);
  assert.deepEqual(board.board, leftAtari.board);
  assert.equal(board.focus.has(`0,${m - 2}`), true);
  control('falseEye', 'next');
  assert.equal(passTurn(leftAtari), true);
  assert.deepEqual(board.board, leftAtari.board);
  assert.match(feedback.text, /黑方停一手/);
  control('falseEye', 'next');
  assert.equal(playStone(leftAtari, 0, m), true);
  assert.equal(leftAtari.captures[WHITE], 2);
  assert.equal(leftAtari.board[0][m + 1], BLACK);
  assert.deepEqual(board.board, leftAtari.board);
  assert.equal(board.focus.has(`0,${m}`), true);
  control('falseEye', 'previous');
  assert.equal(board.board[0][m], null);

  for (const item of [3, 4]) {
    choose('falseEye', 'Practices', item);
    const before = board.board.map(line => [...line]);
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (before[row][col]) assert.ok(getGroupInfo(before, row, col).liberties.length > 0);
      }
    }
    assert.equal(playStone(createGame(size, { board: before, turn: WHITE }), m, m), false);
    click('falseEye', m, m);
    assert.deepEqual(board.board, before);
    assert.match(feedback.text, /不能落入/);
    control('falseEye', 'reset');
    help('falseEye', 'answer');
    assert.match(feedback.text, /本例的眼点/);
    assert.equal(board.focus.has(`${m},${m}`), true);
  }
  choose('falseEye', 'Demos', 5);
  const sequence = createGame(size, { board: board.board, turn: WHITE });
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (sequence.board[row][col]) assert.ok(getGroupInfo(sequence.board, row, col).liberties.length > 0);
    }
  }
  assert.equal(playStone(createGame(size, { board: sequence.board, turn: WHITE }), m, m), false);
  assert.equal(playStone(sequence, m - 2, m), true);
  control('falseEye', 'next');
  assert.deepEqual(board.board, sequence.board);
  assert.equal(passTurn(sequence), true);
  control('falseEye', 'next');
  assert.match(feedback.text, /黑方停一手/);
  assert.equal(playStone(sequence, m, m), true);
  assert.equal(sequence.captures[WHITE], 1);
  control('falseEye', 'next');
  assert.deepEqual(board.board, sequence.board);
  control('falseEye', 'previous');
  assert.equal(board.board[m][m], null);

  changeSize('oneEye', size);
  choose('oneEye', 'Demos', 0);
  let oneEyeState = createGame(size, { board: board.board, turn: WHITE });
  let oneEyeInfo = getGroupInfo(oneEyeState.board, m - 1, m);
  assert.equal(oneEyeInfo.stones.length, 8);
  assert.ok(oneEyeInfo.liberties.length > 1);
  assert.equal(playStone(oneEyeState, m, m), false);
  control('oneEye', 'next');
  assert.equal(board.liberties.size, oneEyeInfo.liberties.length);

  choose('oneEye', 'Demos', 1);
  control('oneEye', 'next');
  oneEyeState = createGame(size, { board: board.board, turn: WHITE });
  oneEyeInfo = getGroupInfo(oneEyeState.board, m - 1, m);
  assert.deepEqual(oneEyeInfo.liberties, [{ row: m, col: m }]);
  assert.equal(playStone(oneEyeState, m, m), true);
  assert.equal(oneEyeState.captures[WHITE], 8);
  control('oneEye', 'next');
  assert.deepEqual(board.board, oneEyeState.board);
  control('oneEye', 'previous');
  assert.equal(board.board[m - 1][m], BLACK);

  choose('oneEye', 'Demos', 2);
  oneEyeState = createGame(size, { board: board.board, turn: BLACK });
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (oneEyeState.board[row][col]) assert.ok(getGroupInfo(oneEyeState.board, row, col).liberties.length > 0);
    }
  }
  assert.equal(oneEyeState.board[m][m + 2], null);
  assert.equal(playStone(oneEyeState, m, m + 2), true);
  control('oneEye', 'next');
  assert.deepEqual(board.board, oneEyeState.board);
  for (const col of [m - 1, m + 1]) {
    assert.equal(playStone(createGame(size, { board: oneEyeState.board, turn: WHITE }), m, col), false);
  }
  control('oneEye', 'next');
  oneEyeInfo = getGroupInfo(board.board, m - 1, m);
  assert.equal(oneEyeInfo.stones.length, 13);
  assert.deepEqual(oneEyeInfo.liberties.map(({ row, col }) => `${row},${col}`).sort(), [`${m},${m - 1}`, `${m},${m + 1}`].sort());

  choose('oneEye', 'Demos', 3);
  oneEyeState = createGame(size, { board: board.board, turn: BLACK });
  assert.deepEqual(getGroupInfo(oneEyeState.board, m - 2, m).liberties, [{ row: m - 3, col: m }]);
  assert.equal(playStone(oneEyeState, m - 3, m), true);
  assert.equal(oneEyeState.captures[BLACK], 1);
  control('oneEye', 'next');
  assert.deepEqual(board.board, oneEyeState.board);
  assert.equal(board.liberties.has(`${m - 2},${m}`), true);

  for (const [item, point] of [[0, [m, m]], [1, [m, m]], [2, [m, m]], [3, [m, m + 2]], [4, [m - 3, m]]]) {
    choose('oneEye', 'Practices', item);
    const before = board.board.map(line => [...line]);
    click('oneEye', size - 1, size - 1);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('oneEye', 'hint');
    assert.match(feedback.text, /提示/);
    click('oneEye', ...point);
    assert.match(ids.oneEyePrompt.textContent, /练习完成/);
    if (item === 0 || item === 1) assert.deepEqual(board.board, before);
    if (item === 2) {
      assert.equal(board.board.flat().filter(stone => stone === BLACK).length, 0);
      assert.doesNotMatch(feedback.text, /假眼/);
    }
    if (item === 3) {
      assert.equal(board.board[m][m + 2], BLACK);
      assert.deepEqual([...board.focus].sort(), [`${m},${m - 1}`, `${m},${m + 1}`].sort());
    }
    if (item === 4) assert.equal(board.board[m - 2][m], null);
    control('oneEye', 'reset');
    assert.deepEqual(board.board, before);
    help('oneEye', 'answer');
    assert.equal(board.focus.has(point.join(',')), true);
    assert.match(feedback.text, /参考答案/);
  }

  changeSize('makeEyes', size);
  const makeEyeCases = [
    { demo: 0, practice: 0, target: [m, m + 2], seed: [m - 1, m], eyes: [[m, m - 1], [m, m + 1]], stones: 13 },
    { demo: 1, practice: 1, target: [m, m], seed: [m - 1, m], eyes: [[m, m - 1], [m, m + 1]], stones: 13 },
    { demo: 4, practice: 2, target: [0, m + 2], seed: [1, m], eyes: [[0, m - 1], [0, m + 1]], stones: 8 },
    { demo: 5, practice: 3, target: [0, 3], seed: [1, 1], eyes: [[0, 0], [0, 2]], stones: 6 }
  ];
  for (const example of makeEyeCases) {
    choose('makeEyes', 'Demos', example.demo);
    const state = createGame(size, { board: board.board, turn: BLACK });
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (state.board[row][col]) assert.ok(getGroupInfo(state.board, row, col).liberties.length > 0);
      }
    }
    assert.equal(playStone(state, ...example.target), true);
    control('makeEyes', 'next');
    assert.deepEqual(board.board, state.board);
    assert.equal(getGroupInfo(state.board, ...example.seed).stones.length, example.stones);
    for (const point of example.eyes) {
      assert.equal(playStone(createGame(size, { board: state.board, turn: WHITE }), ...point), false);
    }
    if (example.demo !== 1) {
      control('makeEyes', 'next');
      const info = getGroupInfo(board.board, ...example.seed);
      assert.deepEqual(info.liberties.map(({ row, col }) => `${row},${col}`).sort(), example.eyes.map(point => point.join(',')).sort());
      for (const point of example.eyes) {
        assert.equal(playStone(createGame(size, { board: board.board, turn: WHITE }), ...point), false);
      }
    }
    choose('makeEyes', 'Practices', example.practice);
    const before = board.board.map(line => [...line]);
    click('makeEyes', size - 1, size - 1);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('makeEyes', 'hint');
    assert.match(feedback.text, /提示/);
    click('makeEyes', ...example.target);
    assert.deepEqual(board.board, state.board);
    assert.deepEqual([...board.focus].sort(), example.eyes.map(point => point.join(',')).sort());
    assert.match(ids.makeEyesPrompt.textContent, /练习完成/);
    control('makeEyes', 'reset');
    assert.deepEqual(board.board, before);
    help('makeEyes', 'answer');
    assert.equal(board.focus.has(example.target.join(',')), true);
    assert.match(feedback.text, /参考答案/);
  }

  choose('makeEyes', 'Demos', 2);
  let makeEyeState = createGame(size, { board: board.board, turn: WHITE });
  for (const point of [[m, m], [m, m - 1], [m, m + 1]]) {
    assert.equal(playStone(makeEyeState, ...point), true);
    control('makeEyes', 'next');
    assert.deepEqual(board.board, makeEyeState.board);
  }
  assert.ok(makeEyeState.captures[WHITE] > 0);
  assert.equal(board.board.flat().filter(stone => stone === BLACK).length, 0);

  choose('makeEyes', 'Demos', 3);
  makeEyeState = createGame(size, { board: board.board, turn: BLACK });
  assert.equal(playStone(makeEyeState, m, m - 1), true);
  control('makeEyes', 'next');
  assert.deepEqual(board.board, makeEyeState.board);
  assert.deepEqual(getGroupInfo(makeEyeState.board, m - 1, m).liberties, [{ row: m, col: m + 1 }]);
  assert.equal(playStone(makeEyeState, m, m + 1), true);
  assert.equal(makeEyeState.captures[WHITE], 14);
  control('makeEyes', 'next');
  assert.deepEqual(board.board, makeEyeState.board);
  control('makeEyes', 'previous');
  assert.equal(board.board[m][m - 1], BLACK);

  choose('makeEyes', 'Practices', 4);
  const twoEyeBoard = board.board.map(line => [...line]);
  click('makeEyes', m, m - 1);
  click('makeEyes', m, m + 1);
  assert.deepEqual(board.board, twoEyeBoard);
  assert.match(ids.makeEyesPrompt.textContent, /练习完成/);
  control('makeEyes', 'reset');
  help('makeEyes', 'answer');
  assert.equal(board.focus.size, 2);

  changeSize('eyeVital', size);
  for (const [demo, finalPoint] of [[0, [m, m + 1]], [1, [m + 1, m]]]) {
    choose('eyeVital', 'Demos', demo);
    const original = board.board.map(line => [...line]);
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (original[row][col]) assert.ok(getGroupInfo(original, row, col).liberties.length > 0);
      }
    }
    const blackFirst = createGame(size, { board: original, turn: BLACK });
    assert.equal(playStone(blackFirst, m, m), true);
    control('eyeVital', 'next');
    assert.deepEqual(board.board, blackFirst.board);
    const eyes = getGroupInfo(blackFirst.board, m - 1, m).liberties;
    assert.equal(eyes.length, 2);
    for (const { row, col } of eyes) {
      assert.equal(playStone(createGame(size, { board: blackFirst.board, turn: WHITE }), row, col), false);
    }
    control('eyeVital', 'next');
    assert.deepEqual(board.board, original);
    const whiteFirst = createGame(size, { board: original, turn: WHITE });
    for (const point of [[m, m], [m, m - 1], finalPoint]) {
      assert.equal(playStone(whiteFirst, ...point), true);
      control('eyeVital', 'next');
      assert.deepEqual(board.board, whiteFirst.board);
      assert.equal(board.focus.has(point.join(',')), true);
    }
    assert.equal(whiteFirst.captures[WHITE], original.flat().filter(stone => stone === BLACK).length + 1);
    assert.equal(board.board.flat().filter(stone => stone === BLACK).length, 0);
    control('eyeVital', 'previous');
    assert.equal(board.board[finalPoint[0]][finalPoint[1]], null);
  }

  for (const [demo, moves, expectedEyes] of [
    [2, [[m, m], [m, m - 1], [m + 1, m - 1]], 2],
    [3, [[m, m]], 3]
  ]) {
    choose('eyeVital', 'Demos', demo);
    const state = createGame(size, { board: board.board, turn: BLACK });
    for (const point of moves) {
      assert.equal(playStone(state, ...point), true);
      control('eyeVital', 'next');
      assert.deepEqual(board.board, state.board);
    }
    if (moves.length === 3) assert.equal(state.captures[BLACK], 1);
    const eyes = getGroupInfo(state.board, m - 1, m).liberties;
    assert.equal(eyes.length, expectedEyes);
    for (const { row, col } of eyes) {
      assert.equal(playStone(createGame(size, { board: state.board, turn: WHITE }), row, col), false);
    }
  }

  for (const [kind, demo] of [['life', 8], ['eyeVital', 4]]) {
    choose(kind, 'Demos', demo);
    const original = board.board.map(line => [...line]);
    const blackFirst = createGame(size, { board: original, turn: BLACK });
    assert.equal(playStone(blackFirst, m, m), true);
    control(kind, 'next');
    assert.deepEqual(board.board, blackFirst.board);
    assert.match(feedback.text, /黑棋活了/);
    assert.equal(getGroupInfo(board.board, m - 1, m - 2).liberties.length, 4);
    assert.equal(playStone(createGame(size, { board: board.board, turn: WHITE }), m, m + 1), false);

    for (const [invasion, reply, followUp] of [
      [[0, -1], [1, -1], null],
      [[1, 0], [1, -1], null],
      [[1, -1], [0, -1], [1, 0]]
    ]) {
      const state = createGame(size, { board: blackFirst.board, turn: WHITE });
      assert.equal(playStone(state, m + invasion[0], m + invasion[1]), true);
      assert.equal(playStone(state, m + reply[0], m + reply[1]), true);
      if (followUp) {
        assert.equal(playStone(createGame(size, { board: state.board, turn: WHITE }), m + followUp[0], m + followUp[1]), false);
        assert.equal(passTurn(state), true);
        assert.equal(playStone(state, m + followUp[0], m + followUp[1]), true);
      }
      const eyes = getGroupInfo(state.board, m - 1, m - 2).liberties;
      assert.ok(eyes.length >= 2);
      for (const { row, col } of eyes) {
        assert.equal(playStone(createGame(size, { board: state.board, turn: WHITE }), row, col), false);
      }
    }

    control(kind, 'next');
    assert.deepEqual(board.board, original);
    assert.equal(board.turn, WHITE);
    const whiteFirst = createGame(size, { board: original, turn: WHITE });
    assert.equal(playStone(whiteFirst, m, m), true);
    control(kind, 'next');
    assert.deepEqual(board.board, whiteFirst.board);
    assert.equal(board.focus.has(`${m},${m}`), true);
    assert.equal(getGroupInfo(board.board, m - 1, m - 2).liberties.length, 4);
    assert.equal(whiteFirst.captures[WHITE], 0);
    assert.match(feedback.text, /死棋.*不会立即被提走/);
    assert.equal(panels[kind].actions.next.disabled, true);
    control(kind, 'previous');
    assert.deepEqual(board.board, original);
  }

  for (const [kind, demo] of [['life', 7], ['eyeVital', 3]]) {
    choose(kind, 'Demos', demo);
    const original = board.board.map(line => [...line]);
    control(kind, 'next');
    assert.equal(getGroupInfo(board.board, m - 1, m).liberties.length, 3);
    control(kind, 'next');
    assert.deepEqual(board.board, original);
    assert.match(feedback.text, /白方先走/);
    const state = createGame(size, { board: original, turn: WHITE });
    const moves = [[0, 0], [0, -1], [0, 1], [1, 0], [0, 0], [0, 1], [0, 0]];
    for (const [index, [row, col]] of moves.entries()) {
      const point = [m + row, m + col];
      assert.equal(playStone(state, ...point), true);
      control(kind, 'next');
      assert.deepEqual(board.board, state.board);
      assert.equal(board.focus.has(point.join(',')), true);
      if (index === 0) {
        assert.equal(getGroupInfo(board.board, m - 1, m).liberties.length, 3);
        assert.match(feedback.text, /点死.*不会立即被提走/);
      }
      if (index === 3) assert.equal(state.captures[BLACK], 2);
      if (index === 5) assert.equal(state.captures[BLACK], 3);
    }
    assert.equal(state.captures[WHITE], 19);
    assert.equal(board.board.flat().filter(stone => stone === BLACK).length, 0);
    assert.match(feedback.text, /提掉整串黑棋/);
    control(kind, 'previous');
    assert.equal(board.board[m][m], null);
    assert.equal(getGroupInfo(board.board, m - 1, m).liberties.length, 1);
  }

  for (const [item, point, turn] of [
    [0, [m, m], BLACK], [1, [m, m], BLACK], [2, [m, m], WHITE],
    [3, [m, m], WHITE], [4, [m, m], BLACK], [5, [m, m], BLACK], [6, [m, m], BLACK]
  ]) {
    choose('eyeVital', 'Practices', item);
    const before = board.board.map(line => [...line]);
    const trial = createGame(size, { board: before, turn });
    click('eyeVital', size - 1, size - 1);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('eyeVital', 'hint');
    assert.match(feedback.text, /提示/);
    assert.equal(playStone(trial, ...point), true);
    click('eyeVital', ...point);
    assert.equal(board.board[point[0]][point[1]], turn);
    assert.deepEqual(board.board, trial.board);
    assert.match(ids.eyeVitalPrompt.textContent, /练习完成/);
    control('eyeVital', 'reset');
    assert.deepEqual(board.board, before);
    help('eyeVital', 'answer');
    assert.equal(board.focus.has(point.join(',')), true);
    assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
  }

  changeSize('atari', size);
  for (let demo = 0; demo < 5; demo += 1) {
    choose('atari', 'Demos', demo);
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (board.board[row][col]) assert.ok(getGroupInfo(board.board, row, col).liberties.length > 0);
      }
    }
  }
  choose('atari', 'Demos', 0);
  let atariState = createGame(size, { board: board.board, turn: BLACK });
  assert.equal(getGroupInfo(atariState.board, m, m).liberties.length, 2);
  assert.equal(playStone(atariState, m + 1, m), true);
  control('atari', 'next');
  assert.deepEqual(board.board, atariState.board);
  assert.equal(atariState.captures[BLACK], 0);
  assert.deepEqual(getGroupInfo(atariState.board, m, m).liberties, [{ row: m, col: m - 1 }]);
  assert.equal(playStone(atariState, m, m - 1), true);
  control('atari', 'next');
  assert.deepEqual(board.board, atariState.board);
  assert.ok(getGroupInfo(atariState.board, m, m).liberties.length > 1);

  choose('atari', 'Demos', 1);
  atariState = createGame(size, { board: board.board, turn: WHITE });
  assert.equal(passTurn(atariState), true);
  control('atari', 'next');
  assert.match(feedback.text, /白方停一手/);
  assert.equal(playStone(atariState, m, m - 1), true);
  control('atari', 'next');
  assert.deepEqual(board.board, atariState.board);
  assert.equal(atariState.captures[BLACK], 1);

  choose('atari', 'Demos', 2);
  atariState = createGame(size, { board: board.board, turn: BLACK });
  assert.equal(playStone(atariState, 0, m - 1), true);
  control('atari', 'next');
  assert.deepEqual(board.board, atariState.board);
  assert.equal(getGroupInfo(board.board, 0, m).liberties.length, 1);
  control('atari', 'next');
  atariState = createGame(size, { board: board.board, turn: BLACK });
  assert.equal(getGroupInfo(board.board, 0, 0).liberties.length, 2);
  assert.equal(playStone(atariState, 0, 1), true);
  control('atari', 'next');
  assert.deepEqual(board.board, atariState.board);
  assert.equal(getGroupInfo(board.board, 0, 0).liberties.length, 1);

  choose('atari', 'Demos', 3);
  atariState = createGame(size, { board: board.board, turn: BLACK });
  assert.equal(getGroupInfo(atariState.board, m, m).stones.length, 2);
  for (const point of [[m, m - 1], [m, m + 2]]) {
    assert.equal(playStone(atariState, ...point), true);
    control('atari', 'next');
    assert.deepEqual(board.board, atariState.board);
  }
  assert.equal(getGroupInfo(atariState.board, m, m).stones.length, 3);
  assert.ok(getGroupInfo(atariState.board, m, m).liberties.length > 1);

  choose('atari', 'Demos', 4);
  atariState = createGame(size, { board: board.board, turn: BLACK });
  assert.equal(board.selected.size, 2);
  assert.equal(playStone(atariState, m, m), true);
  control('atari', 'next');
  assert.deepEqual(board.board, atariState.board);
  for (const row of [m - 1, m + 1]) assert.equal(getGroupInfo(board.board, row, m).liberties.length, 1);
  assert.equal(board.liberties.size, 2);
  assert.equal(playStone(atariState, m - 2, m), true);
  control('atari', 'next');
  assert.deepEqual(board.board, atariState.board);
  assert.ok(getGroupInfo(board.board, m - 1, m).liberties.length > 1);
  assert.equal(getGroupInfo(board.board, m + 1, m).liberties.length, 1);
  assert.equal(playStone(atariState, m + 2, m), true);
  control('atari', 'next');
  assert.deepEqual(board.board, atariState.board);
  assert.equal(atariState.captures[BLACK], 1);
  assert.equal(board.board[m - 1][m], WHITE);
  control('atari', 'previous');
  assert.equal(board.board[m + 1][m], WHITE);

  for (const [item, choices, seeds, turn] of [
    [0, [[m + 1, m], [m, m - 1]], [[m, m]], BLACK],
    [1, [[0, m - 1], [0, m + 1]], [[0, m]], BLACK],
    [2, [[0, 1], [1, 0]], [[0, 0]], BLACK],
    [3, [[m, m - 1], [m, m + 2]], [[m, m]], BLACK],
    [4, [[m, m - 1]], [[m, m]], WHITE],
    [5, [[m, m]], [[m - 1, m], [m + 1, m]], BLACK]
  ]) {
    for (const point of choices) {
      choose('atari', 'Practices', item);
      const before = board.board.map(line => [...line]);
      click('atari', size - 1, size - 1);
      assert.equal(feedback.state, 'error');
      assert.deepEqual(board.board, before);
      help('atari', 'hint');
      assert.match(feedback.text, /提示/);
      const trial = createGame(size, { board: before, turn });
      assert.equal(playStone(trial, ...point), true);
      click('atari', ...point);
      assert.deepEqual(board.board, trial.board);
      assert.equal(trial.captures[BLACK], 0);
      for (const seed of seeds) {
        const info = getGroupInfo(trial.board, ...seed);
        assert.ok(item === 4 ? info.liberties.length >= 2 : info.liberties.length === 1);
      }
      assert.match(ids.atariPrompt.textContent, /练习完成/);
      control('atari', 'reset');
      assert.deepEqual(board.board, before);
      help('atari', 'answer');
      assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
      assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
    }
  }

  changeSize('cut', size);
  for (const [demo, turn, points] of [
    [0, WHITE, [[m, m]]],
    [1, BLACK, [[m, m]]],
    [2, WHITE, [[m, m + 1], [m + 1, m]]],
    [3, WHITE, [[m, m], [m + 1, m]]],
    [4, WHITE, [[1, m]]]
  ]) {
    choose('cut', 'Demos', demo);
    const trial = createGame(size, { board: board.board, turn });
    for (const point of points) {
      assert.equal(playStone(trial, ...point), true);
      control('cut', 'next');
      assert.deepEqual(board.board, trial.board);
    }
    if (demo === 0 || demo === 4) {
      const row = demo === 0 ? m : 1;
      assert.equal(board.board[row][m], WHITE);
      assert.equal(getGroupInfo(board.board, row, m - 1).stones.length, 1);
      assert.equal(getGroupInfo(board.board, row, m + 1).stones.length, 1);
    }
    if (demo === 3) {
      assert.equal(trial.captures[BLACK], 1);
      assert.equal(board.board[m][m], null);
      assert.equal(getGroupInfo(board.board, m, m - 1).stones.some(({ row, col }) => row === m && col === m + 1), false);
      assert.equal(playStone(trial, m, m), false);
      assert.equal(panels.cut.actions.next.disabled, true);
      assert.match(feedback.text, /通常不必填/);
    }
    if (demo === 1 || demo === 2) {
      const seed = demo === 2 ? [m, m] : [m, m - 1];
      const other = demo === 2 ? [m + 1, m + 1] : [m, m + 1];
      assert.ok(getGroupInfo(board.board, ...seed).stones.some(({ row, col }) => row === other[0] && col === other[1]));
    }
    if (demo === 3) {
      control('cut', 'previous');
      assert.equal(board.board[m][m], WHITE);
      assert.equal(getGroupInfo(board.board, m, m).liberties.length, 1);
    }
  }
  for (const [item, choices, turn] of [
    [0, [[m, m]], WHITE], [1, [[1, m]], WHITE], [2, [[0, 1]], WHITE],
    [3, [[m, m]], BLACK], [4, [[m, m + 1], [m + 1, m]], BLACK], [5, [[m + 1, m]], BLACK]
  ]) {
    for (const point of choices) {
      choose('cut', 'Practices', item);
      const before = board.board.map(line => [...line]);
      click('cut', size - 1, size - 1);
      assert.equal(feedback.state, 'error');
      assert.deepEqual(board.board, before);
      help('cut', 'hint');
      assert.match(feedback.text, /提示/);
      const trial = createGame(size, { board: before, turn });
      assert.equal(playStone(trial, ...point), true);
      click('cut', ...point);
      assert.deepEqual(board.board, trial.board);
      assert.equal(feedback.state, 'success');
      if (item === 2) assert.equal(getGroupInfo(trial.board, ...point).liberties.length, 1);
      if (item === 5) assert.equal(trial.captures[BLACK], 1);
      if (item === 3 || item === 4) {
        const seed = item === 4 ? [m, m] : [m, m - 1];
        const other = item === 4 ? [m + 1, m + 1] : [m, m + 1];
        assert.ok(getGroupInfo(trial.board, ...seed).stones.some(({ row, col }) => row === other[0] && col === other[1]));
      }
      control('cut', 'reset');
      assert.deepEqual(board.board, before);
      help('cut', 'answer');
      assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
      assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
    }
  }

  changeSize('hane', size);
  for (const [demo, points] of [
    [0, [[m - 1, m], [m - 1, m - 1]]],
    [1, [[m + 1, m]]],
    [2, [[m - 1, m], [m, m + 1], [m - 1, m - 1]]],
    [3, [[2, m], [2, m - 1]]],
    [4, [[m - 1, m], [m - 1, m - 1]]]
  ]) {
    choose('hane', 'Demos', demo);
    const trial = createGame(size, { board: board.board, turn: BLACK });
    const seed = demo === 3 ? [1, m - 1] : [m, m - 1];
    for (const [move, point] of points.entries()) {
      assert.equal(playStone(trial, ...point), true);
      control('hane', 'next');
      assert.deepEqual(board.board, trial.board);
      if (move === 0) {
        const group = getGroupInfo(board.board, ...seed);
        assert.equal(group.stones.some(({ row, col }) => row === point[0] && col === point[1]), false);
        const white = demo === 3 ? [1, m] : [m, m];
        assert.equal(Math.abs(point[0] - white[0]) + Math.abs(point[1] - white[1]), 1);
        if (demo === 4) assert.equal(getGroupInfo(board.board, ...point).liberties.length, 1);
      }
    }
    if (demo === 2) assert.equal(getGroupInfo(board.board, ...seed).stones.length, 3);
    if (demo === 3) {
      assert.equal(getGroupInfo(board.board, 2, m).liberties.length, 2);
      assert.equal(playStone(trial, 1, m + 1), true);
      control('hane', 'next');
      assert.deepEqual(board.board, trial.board);
      assert.deepEqual(getGroupInfo(board.board, 1, m).liberties, [{ row: 0, col: m }]);
      assert.equal(playStone(trial, 0, m), true);
      control('hane', 'next');
      assert.deepEqual(board.board, trial.board);
      assert.equal(getGroupInfo(board.board, 1, m).liberties.length, 2);
      const branchBoard = trial.board.map(row => [...row]);
      for (const [direction, state] of [[-1, trial], [1, createGame(size, { board: branchBoard, turn: BLACK })]]) {
        for (const col of [m + direction, m - direction, m - 2 * direction]) {
          assert.equal(playStone(state, 0, col), true);
          control('hane', 'next');
          assert.deepEqual(board.board, state.board);
          if (state.board[1][m] === WHITE) {
            assert.equal(getGroupInfo(state.board, 1, m).liberties.length, 1);
          }
        }
        assert.equal(state.captures[BLACK], 3);
        assert.equal(board.board[1][m], null);
        assert.equal(board.board[2][m - 1], WHITE);
      }
      assert.equal(panels.hane.actions.next.disabled, true);
    }
    if (demo === 4) {
      assert.equal(trial.captures[WHITE], 1);
      assert.equal(board.board[m - 1][m], null);
      assert.equal(board.board[m][m - 1], BLACK);
      control('hane', 'previous');
      assert.equal(getGroupInfo(board.board, m - 1, m).liberties.length, 1);
    }
  }
  for (const [item, choices, turn] of [
    [0, [[m - 1, m]], BLACK], [1, [[m + 1, m]], BLACK],
    [2, [[2, m]], BLACK], [3, [[m - 1, m], [m + 1, m]], BLACK],
    [4, [[m - 1, m - 1]], WHITE], [5, [[m - 1, m - 1]], WHITE]
  ]) {
    for (const point of choices) {
      choose('hane', 'Practices', item);
      const before = board.board.map(line => [...line]);
      click('hane', size - 1, size - 1);
      assert.equal(feedback.state, 'error');
      assert.deepEqual(board.board, before);
      help('hane', 'hint');
      assert.match(feedback.text, /提示/);
      const trial = createGame(size, { board: before, turn });
      assert.equal(playStone(trial, ...point), true);
      click('hane', ...point);
      assert.deepEqual(board.board, trial.board);
      assert.equal(feedback.state, 'success');
      assert.equal(board.focus.has(point.join(',')), true);
      if (item <= 3) {
        const seed = item === 2 ? [1, m - 1] : [m, m - 1];
        assert.equal(getGroupInfo(board.board, ...seed).stones.some(({ row, col }) => row === point[0] && col === point[1]), false);
        const white = item === 2 ? [1, m] : [m, m];
        assert.equal(Math.abs(point[0] - white[0]) + Math.abs(point[1] - white[1]), 1);
      }
      if (item === 4) assert.equal(getGroupInfo(board.board, m, m - 1).stones.length, 1);
      if (item === 5) assert.equal(trial.captures[WHITE], 1);
      control('hane', 'reset');
      assert.deepEqual(board.board, before);
      help('hane', 'answer');
      assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
      assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
    }
  }

  changeSize('snapback', size);
  for (const [demo, point, seed, expected] of [
    [0, [0, 0], [1, 0], 3],
    [1, [m, m], [m - 1, m], 7]
  ]) {
    choose('snapback', 'Demos', demo);
    const trial = createGame(size, { board: board.board, turn: BLACK });
    assert.equal(getGroupInfo(trial.board, ...seed).liberties.length, 2);
    assert.equal(playStone(trial, ...point), true);
    control('snapback', 'next');
    assert.deepEqual(board.board, trial.board);
    assert.equal(getGroupInfo(board.board, ...point).liberties.length, 1);
    assert.equal(getGroupInfo(board.board, ...seed).liberties.length, 1);
    const capture = [point[0], point[1] + 1];
    assert.equal(playStone(trial, ...capture), true);
    control('snapback', 'next');
    assert.deepEqual(board.board, trial.board);
    assert.equal(trial.captures[WHITE], 1);
    assert.equal(getGroupInfo(board.board, ...seed).liberties.length, 1);
    assert.equal(playStone(trial, ...point), true);
    control('snapback', 'next');
    assert.deepEqual(board.board, trial.board);
    assert.equal(trial.captures[BLACK], expected);
    assert.equal(board.board[seed[0]][seed[1]], null);
    control('snapback', 'previous');
    assert.equal(board.board[seed[0]][seed[1]], WHITE);
  }
  choose('snapback', 'Demos', 2);
  let snapState = createGame(size, { board: board.board, turn: WHITE });
  assert.equal(passTurn(snapState), true);
  control('snapback', 'next');
  assert.deepEqual(board.board, snapState.board);
  assert.equal(playStone(snapState, 0, 1), true);
  control('snapback', 'next');
  assert.deepEqual(board.board, snapState.board);
  assert.equal(snapState.captures[BLACK], 2);
  choose('snapback', 'Demos', 3);
  snapState = createGame(size, { board: board.board, turn: BLACK });
  const original = snapState.board.map(row => [...row]);
  assert.equal(playStone(snapState, m, m + 1), true);
  control('snapback', 'next');
  assert.deepEqual(board.board, snapState.board);
  assert.equal(playStone(snapState, m, m), false);
  const noKo = createGame(size, { board: snapState.board, turn: WHITE });
  assert.equal(playStone(noKo, m, m), true);
  assert.deepEqual(noKo.board, original);
  control('snapback', 'next');
  assert.deepEqual(board.board, snapState.board);
  assert.equal(board.incorrect, `${m},${m}`);

  for (const [item, point, turn, captures] of [
    [0, [0, 0], BLACK, 0], [1, [0, 1], WHITE, 1], [2, [0, 0], BLACK, 3],
    [3, [m, m], BLACK, 0], [4, [m, m + 1], WHITE, 1], [5, [m, m], BLACK, 7]
  ]) {
    choose('snapback', 'Practices', item);
    const before = board.board.map(row => [...row]);
    click('snapback', size - 1, size - 1);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('snapback', 'hint');
    assert.match(feedback.text, /提示/);
    const trial = createGame(size, { board: before, turn });
    assert.equal(playStone(trial, ...point), true);
    click('snapback', ...point);
    assert.deepEqual(board.board, trial.board);
    assert.equal(feedback.state, 'success');
    assert.equal(trial.captures[turn], captures);
    control('snapback', 'reset');
    assert.deepEqual(board.board, before);
    help('snapback', 'answer');
    assert.deepEqual([...board.focus], [point.join(',')]);
    assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
  }
  choose('snapback', 'Quizzes', 1);
  assert.equal(board.board[0][0], BLACK);
  assert.equal(getGroupInfo(board.board, 0, 0).liberties.length, 1);
  choose('snapback', 'Quizzes', 2);
  assert.equal(board.board[0][0], null);
  assert.equal(getGroupInfo(board.board, 1, 0).stones.length, 3);
  assert.equal(getGroupInfo(board.board, 1, 0).liberties.length, 1);
  choose('snapback', 'Quizzes', 4);
  assert.equal(board.board[m][m], null);
  assert.equal(board.board[m][m + 1], BLACK);

  changeSize('squeeze', size);
  choose('squeeze', 'Demos', 0);
  let squeezeState = createGame(size, { board: board.board, turn: BLACK });
  assert.equal(getGroupInfo(board.board, m, m).liberties.length, 3);
  for (const [point, liberties] of [
    [[m - 1, m], 2], [[m, m - 2], 2], [[m, m + 1], 1], [[m + 1, m], 3]
  ]) {
    assert.equal(playStone(squeezeState, ...point), true);
    control('squeeze', 'next');
    assert.deepEqual(board.board, squeezeState.board);
    assert.equal(getGroupInfo(board.board, m, m).liberties.length, liberties);
  }
  choose('squeeze', 'Demos', 1);
  squeezeState = createGame(size, { board: board.board, turn: BLACK });
  assert.equal(playStone(squeezeState, m + 1, m), true);
  control('squeeze', 'next');
  assert.deepEqual(board.board, squeezeState.board);
  assert.equal(passTurn(squeezeState), true);
  control('squeeze', 'next');
  assert.match(feedback.text, /停一手/);
  assert.equal(playStone(squeezeState, m, m - 1), true);
  control('squeeze', 'next');
  assert.deepEqual(board.board, squeezeState.board);
  assert.equal(squeezeState.captures[BLACK], 1);
  choose('squeeze', 'Demos', 2);
  squeezeState = createGame(size, { board: board.board, turn: WHITE });
  for (const [point, liberties] of [
    [[0, m], 2], [[0, m - 1], 1], [[0, m + 1], 1], [[0, m + 2], 0]
  ]) {
    assert.equal(playStone(squeezeState, ...point), true);
    control('squeeze', 'next');
    assert.deepEqual(board.board, squeezeState.board);
    assert.equal(getGroupInfo(board.board, 1, m).liberties.length, liberties);
  }
  assert.equal(squeezeState.captures[BLACK], 3);
  assert.equal(board.board[2][m - 1], WHITE);
  for (const [demo, turn, captured, target] of [
    [3, BLACK, 1, [m - 1, m + 1]], [4, WHITE, 2, [m, m]]
  ]) {
    choose('squeeze', 'Demos', demo);
    assert.equal(board.selected.size, 3);
    assert.equal(getGroupInfo(board.board, m, m).liberties.length, 1);
    assert.equal(getGroupInfo(board.board, m - 1, m + 1).liberties.length, 1);
    const trial = createGame(size, { board: board.board, turn });
    assert.equal(playStone(trial, m, m + 1), true);
    control('squeeze', 'next');
    assert.deepEqual(board.board, trial.board);
    assert.equal(trial.captures[turn], captured);
    assert.equal(board.board[target[0]][target[1]], null);
    control('squeeze', 'previous');
    assert.equal(board.selected.size, 3);
  }
  for (const [item, choices, turn, expectedLiberties, captures] of [
    [0, [[m - 1, m], [m, m + 1], [m + 1, m]], BLACK, 2, 0],
    [1, [[m + 1, m], [m, m - 1]], BLACK, 1, 0],
    [2, [[0, m - 1], [0, m + 1]], BLACK, 1, 0],
    [3, [[0, m + 1]], WHITE, 1, 0],
    [4, [[0, m + 2]], BLACK, 0, 3],
    [5, [[m, m + 1]], BLACK, null, 1],
    [6, [[m, m + 1]], WHITE, null, 2]
  ]) {
    for (const point of choices) {
      choose('squeeze', 'Practices', item);
      const before = board.board.map(row => [...row]);
      click('squeeze', size - 1, size - 1);
      assert.equal(feedback.state, 'error');
      assert.deepEqual(board.board, before);
      help('squeeze', 'hint');
      assert.match(feedback.text, /提示/);
      const trial = createGame(size, { board: before, turn });
      assert.equal(playStone(trial, ...point), true);
      click('squeeze', ...point);
      assert.deepEqual(board.board, trial.board);
      assert.equal(feedback.state, 'success');
      assert.equal(trial.captures[turn], captures);
      if (expectedLiberties !== null) {
        const seed = item <= 1 ? [m, m] : [1, m];
        assert.equal(getGroupInfo(board.board, ...seed).liberties.length, expectedLiberties);
      }
      control('squeeze', 'reset');
      assert.deepEqual(board.board, before);
      help('squeeze', 'answer');
      assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
      assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
    }
  }
  choose('squeeze', 'Quizzes', 2);
  assert.equal(getGroupInfo(board.board, 1, m).liberties.length, 1);
  choose('squeeze', 'Quizzes', 5);
  assert.ok(getGroupInfo(board.board, m, m).liberties.length > 1);

  changeSize('attack', size);
  for (const [demo, moves, expected] of [
    [0, [[1, 0], [0, -1], [0, -2]], [1, 3, 2]],
    [1, [[1, 0], [0, -1]], [1, 5]],
    [2, [[0, -1], [1, 0]], [2, 4]],
    [3, [[0, 1]], [null]]
  ]) {
    choose('attack', 'Demos', demo);
    const trial = createGame(size, { board: board.board, turn: BLACK });
    for (const [index, [row, col]] of moves.entries()) {
      assert.equal(playStone(trial, m + row, m + col), true);
      control('attack', 'next');
      assert.deepEqual(board.board, trial.board);
      if (expected[index] !== null) assert.equal(getGroupInfo(board.board, m, m).liberties.length, expected[index]);
    }
    if (demo === 1) assert.equal(getGroupInfo(board.board, m, m).stones.length, 3);
    if (demo === 2) assert.equal(getGroupInfo(board.board, m, m).stones.length, 2);
    if (demo === 3) assert.equal(trial.captures[BLACK], 1);
  }
  for (const [item, choices, turn] of [
    [0, [[m + 1, m], [m, m - 1]], BLACK],
    [1, [[m, m - 1]], WHITE],
    [2, [[m, m - 1]], WHITE],
    [3, [[m, m - 1]], BLACK],
    [4, [[m, m - 2]], BLACK],
    [5, [[m, m + 1]], BLACK]
  ]) {
    for (const point of choices) {
      choose('attack', 'Practices', item);
      const before = board.board.map(row => [...row]);
      click('attack', size - 1, size - 1);
      assert.equal(feedback.state, 'error');
      assert.deepEqual(board.board, before);
      help('attack', 'hint');
      assert.match(feedback.text, /提示/);
      const trial = createGame(size, { board: before, turn });
      assert.equal(playStone(trial, ...point), true);
      click('attack', ...point);
      assert.equal(feedback.state, 'success');
      assert.deepEqual(board.board, trial.board);
      if (item === 2) assert.equal(getGroupInfo(board.board, m, m).stones.length, 3);
      if (item === 5) assert.equal(trial.captures[BLACK], 1);
      control('attack', 'reset');
      assert.deepEqual(board.board, before);
      help('attack', 'answer');
      assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
      assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
    }
  }

  changeSize('escape', size);
  for (const [demo, turn, seed, moves] of [
    [0, WHITE, [m, m], [[[m, m - 1], 3], [[m, m - 2], 2]]],
    [1, WHITE, [m, m], [[[m, m - 1], 5]]],
    [2, WHITE, [1, m], [[[0, m], 2], [[0, m - 1], 1], [[0, m + 1], 1], [[0, m + 2], 0]]],
    [3, WHITE, [m - 1, m + 1], [[[m, m + 1], 4]]]
  ]) {
    choose('escape', 'Demos', demo);
    assert.equal(getGroupInfo(board.board, ...seed).liberties.length, 1);
    const trial = createGame(size, { board: board.board, turn });
    for (const [point, liberties] of moves) {
      assert.equal(playStone(trial, ...point), true);
      control('escape', 'next');
      assert.deepEqual(board.board, trial.board);
      assert.equal(getGroupInfo(board.board, ...seed).liberties.length, liberties);
    }
    if (demo === 1) assert.equal(getGroupInfo(board.board, ...seed).stones.length, 3);
    if (demo === 2) {
      assert.equal(trial.captures[BLACK], 3);
      assert.equal(board.board[2][m - 1], WHITE);
    }
    if (demo === 3) assert.equal(trial.captures[WHITE], 2);
  }
  for (const [item, point, turn, seed, liberties, captures] of [
    [0, [m, m - 1], WHITE, [m, m], 3, 0],
    [1, [m, m - 1], WHITE, [m, m], 5, 0],
    [2, [0, m], WHITE, [1, m], 2, 0],
    [3, [0, m + 1], WHITE, [1, m], 1, 0],
    [4, [0, m + 2], BLACK, [1, m], 0, 3],
    [5, [m, m + 1], WHITE, [m - 1, m + 1], 4, 2]
  ]) {
    choose('escape', 'Practices', item);
    const before = board.board.map(row => [...row]);
    click('escape', size - 1, size - 1);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('escape', 'hint');
    assert.match(feedback.text, /提示/);
    const trial = createGame(size, { board: before, turn });
    assert.equal(playStone(trial, ...point), true);
    click('escape', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, trial.board);
    assert.equal(trial.captures[turn], captures);
    assert.equal(getGroupInfo(board.board, ...seed).liberties.length, liberties);
    control('escape', 'reset');
    assert.deepEqual(board.board, before);
    help('escape', 'answer');
    assert.deepEqual([...board.focus], [point.join(',')]);
    assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
  }

  changeSize('connect', size);
  for (const [demo, turn, seed, moves] of [
    [0, WHITE, [m, m], [[[m, m - 1], 3, 5], [[m - 1, m - 1], 3, 4]]],
    [1, BLACK, [m, m - 1], [[[m, m], 3, 8]]],
    [2, WHITE, [m, m - 1], [[[m, m], 1, 3]]],
    [3, WHITE, [m, m], [[[m, m + 1], 1, 3], [[m + 1, m], 3, 6]]],
    [4, WHITE, [0, m - 1], [[[0, m], 3, 1], [[0, m - 2], 0, 0]]]
  ]) {
    choose('connect', 'Demos', demo);
    const trial = createGame(size, { board: board.board, turn });
    for (const [point, stones, liberties] of moves) {
      assert.equal(playStone(trial, ...point), true);
      control('connect', 'next');
      assert.deepEqual(board.board, trial.board);
      const info = getGroupInfo(board.board, ...seed);
      assert.equal(info.stones.length, stones);
      assert.equal(info.liberties.length, liberties);
    }
    if (demo === 2) assert.equal(getGroupInfo(board.board, m, m + 1).stones.length, 1);
    if (demo === 4) assert.equal(trial.captures[BLACK], 3);
  }
  for (const [item, choices, turn, seed, stones, liberties, captures] of [
    [0, [[m, m - 1]], WHITE, [m, m], 3, 5, 0],
    [1, [[m, m]], BLACK, [m, m - 1], 3, 8, 0],
    [2, [[m, m]], WHITE, [m, m - 1], 1, 3, 0],
    [3, [[m, m + 1], [m + 1, m]], BLACK, [m, m], 3, 7, 0],
    [4, [[m + 1, m]], BLACK, [m, m], 3, 6, 0],
    [5, [[0, m]], WHITE, [0, m - 1], 3, 1, 0],
    [6, [[0, m - 2]], BLACK, [0, m - 1], 0, 0, 3]
  ]) {
    for (const point of choices) {
      choose('connect', 'Practices', item);
      const before = board.board.map(row => [...row]);
      click('connect', size - 1, size - 1);
      assert.equal(feedback.state, 'error');
      assert.deepEqual(board.board, before);
      help('connect', 'hint');
      assert.match(feedback.text, /提示/);
      const trial = createGame(size, { board: before, turn });
      assert.equal(playStone(trial, ...point), true);
      click('connect', ...point);
      assert.equal(feedback.state, 'success');
      assert.deepEqual(board.board, trial.board);
      assert.equal(trial.captures[turn], captures);
      const info = getGroupInfo(board.board, ...seed);
      assert.equal(info.stones.length, stones);
      assert.equal(info.liberties.length, liberties);
      control('connect', 'reset');
      assert.deepEqual(board.board, before);
      help('connect', 'answer');
      assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
      assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
    }
  }

  changeSize('seal', size);
  for (const [demo, turn, moves] of [
    [0, BLACK, [[[2, m], 1, 2], [[1, m + 1], 2, 4], [[2, m + 1], 2, 3], [[1, m + 2], 3, 5]]],
    [1, BLACK, [[[1, m + 1], 1, 2], [[2, m], 2, 4]]],
    [2, WHITE, [[[0, m], 2, 2], [[0, m - 1], 2, 1], [[0, m + 1], 3, 1], [[0, m + 2], 0, 0]]],
    [3, BLACK, [[[2, m], 1, 2], [[0, m], 3, 2], [[1, m + 1], 3, 1], [[0, m + 2], 4, 2]]]
  ]) {
    choose('seal', 'Demos', demo);
    const trial = createGame(size, { board: board.board, turn });
    for (const [point, stones, liberties] of moves) {
      assert.equal(playStone(trial, ...point), true);
      control('seal', 'next');
      assert.deepEqual(board.board, trial.board);
      const info = getGroupInfo(board.board, 1, m);
      assert.equal(info.stones.length, stones, `seal demo ${demo} move ${point}`);
      assert.equal(info.liberties.length, liberties, `seal demo ${demo} move ${point}`);
    }
    if (demo === 2) {
      assert.equal(trial.captures[BLACK], 3);
      assert.equal(board.board[2][m - 1], WHITE);
    } else assert.equal(trial.captures[BLACK], 0);
  }
  for (const [item, choices, turn, stones, liberties, captures] of [
    [0, [[2, m]], BLACK, 1, 2, 0],
    [1, [[1, m + 1]], WHITE, 2, 4, 0],
    [2, [[1, m + 1]], BLACK, 1, 2, 0],
    [3, [[2, m]], WHITE, 2, 4, 0],
    [4, [[0, m - 1], [0, m + 1]], BLACK, 2, 1, 0],
    [5, [[0, m + 2]], BLACK, 0, 0, 3],
    [6, [[0, m]], WHITE, 3, 2, 0]
  ]) {
    for (const point of choices) {
      choose('seal', 'Practices', item);
      const before = board.board.map(row => [...row]);
      click('seal', size - 1, size - 1);
      assert.equal(feedback.state, 'error');
      assert.deepEqual(board.board, before);
      help('seal', 'hint');
      assert.match(feedback.text, /提示/);
      const trial = createGame(size, { board: before, turn });
      assert.equal(playStone(trial, ...point), true);
      click('seal', ...point);
      assert.equal(feedback.state, 'success');
      assert.deepEqual(board.board, trial.board);
      assert.equal(trial.captures[turn], captures);
      const info = getGroupInfo(board.board, 1, m);
      assert.equal(info.stones.length, stones);
      assert.equal(info.liberties.length, liberties);
      control('seal', 'reset');
      assert.deepEqual(board.board, before);
      help('seal', 'answer');
      assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
      assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
    }
  }

  changeSize('sacrifice', size);
  for (const [demo, turn, moves, captures] of [
    [0, BLACK, [[m - 1, m + 1], [m, m - 1]], [2, 1]],
    [1, BLACK, [[m, m - 1], [m - 1, m + 1]], [0, 0]],
    [2, BLACK, [[0, 0], [0, 1], [0, 0]], [3, 1]],
    [3, WHITE, [[0, 3], [0, 1]], [2, 0]]
  ]) {
    choose('sacrifice', 'Demos', demo);
    if (demo <= 1) {
      assert.equal(getGroupInfo(board.board, m, m).liberties.length, 1);
      assert.equal(getGroupInfo(board.board, m - 2, m + 2).liberties.length, 1);
      assert.equal(getGroupInfo(board.board, m - 2, m + 2).stones.length, 2);
    }
    const trial = createGame(size, { board: board.board, turn });
    for (const point of moves) {
      assert.equal(playStone(trial, ...point), true);
      control('sacrifice', 'next');
      assert.deepEqual(board.board, trial.board);
    }
    assert.equal(trial.captures[BLACK], captures[0]);
    assert.equal(trial.captures[WHITE], captures[1]);
    if (demo === 0) {
      assert.equal(board.board[m][m], null);
      assert.equal(board.board[m - 2][m + 2], null);
    }
    if (demo === 1) {
      assert.equal(getGroupInfo(board.board, m, m).stones.length, 2);
      assert.equal(getGroupInfo(board.board, m - 2, m + 2).stones.length, 5);
    }
    if (demo === 3) assert.equal(board.board[0][0], BLACK);
  }
  for (const [item, point, turn, captures] of [
    [0, [m - 1, m + 1], BLACK, 2],
    [1, [m, m - 1], WHITE, 1],
    [2, [m, m - 1], BLACK, 0],
    [3, [m - 1, m + 1], WHITE, 0],
    [4, [0, 0], BLACK, 0],
    [5, [0, 1], WHITE, 1],
    [6, [0, 0], BLACK, 3]
  ]) {
    choose('sacrifice', 'Practices', item);
    const before = board.board.map(row => [...row]);
    click('sacrifice', size - 1, size - 1);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('sacrifice', 'hint');
    assert.match(feedback.text, /提示/);
    const trial = createGame(size, { board: before, turn });
    assert.equal(playStone(trial, ...point), true);
    click('sacrifice', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, trial.board);
    assert.equal(trial.captures[turn], captures);
    if (item === 0) assert.equal(getGroupInfo(board.board, m, m).liberties.length, 1);
    if (item === 3) assert.equal(getGroupInfo(board.board, m - 2, m + 2).stones.length, 5);
    control('sacrifice', 'reset');
    assert.deepEqual(board.board, before);
    help('sacrifice', 'answer');
    assert.deepEqual([...board.focus], [point.join(',')]);
    assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
  }

  const savedSettings = storage.get('mindsevo.go.settings');
  lessons.invasion.enter();
  assert.equal(board.size, 19);
  assert.equal(storage.get('mindsevo.go.settings'), savedSettings);
  const invasionLine = [[2, 2], [2, 3], [3, 2], [4, 2], [4, 1], [5, 2], [5, 1], [6, 2]];
  for (const [demo, moves] of [
    [0, invasionLine.slice(0, 1)],
    [1, invasionLine.slice(1, 3)],
    [2, [[3, 2], [2, 3]]],
    [3, invasionLine]
  ]) {
    choose('invasion', 'Demos', demo);
    if (demo === 1 || demo === 2) assert.equal(board.board[2][2], WHITE);
    const trial = createGame(19, { board: board.board, turn: demo === 1 || demo === 2 ? BLACK : WHITE });
    for (const point of moves) {
      assert.equal(playStone(trial, ...point), true);
      control('invasion', 'next');
      assert.deepEqual(board.board, trial.board);
      assert.deepEqual([...board.focus], [point.join(',')]);
    }
    assert.equal(trial.captures[BLACK], 0);
    assert.equal(trial.captures[WHITE], 0);
    if (demo === 3) {
      assert.equal(getGroupInfo(board.board, 2, 2).stones.length, 2);
      assert.equal(getGroupInfo(board.board, 4, 1).stones.length, 2);
      assert.equal(getGroupInfo(board.board, 3, 3).stones.length, 2);
      assert.equal(getGroupInfo(board.board, 4, 2).stones.length, 3);
    }
  }
  for (const [item, choices, turn] of [
    [0, [[2, 2]], WHITE], [1, [[2, 3], [3, 2]], BLACK],
    [2, [[3, 2]], WHITE], [3, [[4, 2]], BLACK], [4, [[4, 1]], WHITE],
    [5, [[5, 2]], BLACK], [6, [[5, 1]], WHITE], [7, [[6, 2]], BLACK],
    [8, [[2, 3]], WHITE]
  ]) {
    for (const point of choices) {
      choose('invasion', 'Practices', item);
      const before = board.board.map(row => [...row]);
      click('invasion', 18, 18);
      assert.equal(feedback.state, 'error');
      assert.deepEqual(board.board, before);
      help('invasion', 'hint');
      assert.match(feedback.text, /提示/);
      const trial = createGame(19, { board: before, turn });
      assert.equal(playStone(trial, ...point), true);
      click('invasion', ...point);
      assert.equal(feedback.state, 'success');
      assert.deepEqual(board.board, trial.board);
      control('invasion', 'reset');
      assert.deepEqual(board.board, before);
      help('invasion', 'answer');
      assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
    }
  }

  const beforeBlockSettings = storage.get('mindsevo.go.settings');
  lessons.block.enter();
  assert.equal(board.size, 19);
  assert.equal(storage.get('mindsevo.go.settings'), beforeBlockSettings);
  for (const [demo, moves, background] of [
    [0, [[2, 3], [3, 2]], []],
    [1, [[2, 3], [3, 2], [4, 2]], [[3, 9], [7, 3]]],
    [2, [[3, 2], [2, 3], [2, 4]], [[3, 9], [7, 3]]],
    [3, [[3, 2], [2, 3], [2, 4]], [[9, 3], [3, 7]]]
  ]) {
    choose('block', 'Demos', demo);
    assert.equal(board.board[3][3], BLACK);
    assert.equal(board.board[2][2], WHITE);
    for (const point of background) assert.equal(board.board[point[0]][point[1]], BLACK);
    const trial = createGame(19, { board: board.board, turn: BLACK });
    for (const point of moves) {
      assert.equal(playStone(trial, ...point), true);
      control('block', 'next');
      assert.deepEqual(board.board, trial.board);
      assert.deepEqual([...board.focus], [point.join(',')]);
    }
    assert.equal(trial.captures[BLACK], 0);
    assert.equal(trial.captures[WHITE], 0);
    if (demo === 1) {
      assert.equal(getGroupInfo(board.board, 3, 3).stones.length, 2);
      assert.equal(getGroupInfo(board.board, 4, 2).stones.length, 1);
    }
  }
  choose('block', 'Demos', 4);
  assert.equal(board.board[3][9], null);
  control('block', 'next');
  assert.equal(board.board[3][9], BLACK);
  assert.equal(board.board[7][3], BLACK);
  control('block', 'next');
  assert.equal(board.board[9][3], BLACK);
  assert.equal(board.board[3][7], BLACK);
  for (const [item, choices, turn] of [
    [0, [[2, 3], [3, 2]], BLACK], [1, [[2, 3]], BLACK], [2, [[3, 2]], BLACK],
    [3, [[3, 2]], WHITE], [4, [[4, 2]], BLACK], [5, [[2, 3]], WHITE],
    [6, [[2, 4]], BLACK], [7, [[3, 2]], BLACK]
  ]) {
    for (const point of choices) {
      choose('block', 'Practices', item);
      const before = board.board.map(row => [...row]);
      click('block', 18, 18);
      assert.equal(feedback.state, 'error');
      assert.deepEqual(board.board, before);
      help('block', 'hint');
      assert.match(feedback.text, /提示/);
      const trial = createGame(19, { board: before, turn });
      assert.equal(playStone(trial, ...point), true);
      click('block', ...point);
      assert.equal(feedback.state, 'success');
      assert.deepEqual(board.board, trial.board);
      control('block', 'reset');
      assert.deepEqual(board.board, before);
      help('block', 'answer');
      assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
    }
  }

  const beforeMainSettings = storage.get('mindsevo.go.settings');
  lessons.main.enter();
  assert.equal(board.size, 19);
  assert.equal(storage.get('mindsevo.go.settings'), beforeMainSettings);
  const mainLine = [...invasionLine, [6, 1]];
  choose('main', 'Demos', 0);
  let mainTrial = createGame(19, { board: board.board, turn: WHITE });
  for (const point of mainLine) {
    assert.equal(playStone(mainTrial, ...point), true);
    control('main', 'next');
    assert.deepEqual(board.board, mainTrial.board);
    assert.deepEqual([...board.focus], [point.join(',')]);
  }
  assert.equal(getGroupInfo(board.board, 2, 2).stones.length, 2);
  assert.equal(getGroupInfo(board.board, 4, 1).stones.length, 3);
  assert.equal(getGroupInfo(board.board, 3, 3).stones.length, 2);
  assert.equal(getGroupInfo(board.board, 4, 2).stones.length, 3);
  assert.equal(mainTrial.captures[BLACK], 0);
  assert.equal(mainTrial.captures[WHITE], 0);
  choose('main', 'Demos', 1);
  mainTrial = createGame(19, { board: board.board, turn: BLACK });
  for (const point of mainLine.slice(5)) {
    assert.equal(playStone(mainTrial, ...point), true);
    control('main', 'next');
    assert.deepEqual(board.board, mainTrial.board);
  }
  choose('main', 'Demos', 2);
  const comparedBoard = board.board.map(row => [...row]);
  mainTrial = createGame(19, { board: comparedBoard, turn: WHITE });
  assert.equal(playStone(mainTrial, 6, 1), true);
  control('main', 'next');
  assert.deepEqual(board.board, mainTrial.board);
  control('main', 'next');
  assert.deepEqual(board.board, comparedBoard);
  assert.match(feedback.text, /到别处行棋/);
  mainTrial = createGame(19, { board: comparedBoard, turn: WHITE });
  assert.equal(passTurn(mainTrial), true);
  assert.equal(playStone(mainTrial, 6, 1), true);
  control('main', 'next');
  assert.deepEqual(board.board, mainTrial.board);
  assert.equal(board.board[6][1], BLACK);
  assert.equal(mainTrial.captures[BLACK], 0);

  choose('main', 'Practices', 0);
  mainTrial = createGame(19, { board: board.board, turn: WHITE });
  for (const [index, point] of mainLine.entries()) {
    const before = board.board.map(row => [...row]);
    click('main', 18, 18);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('main', 'hint');
    assert.match(feedback.text, /提示/);
    assert.equal(playStone(mainTrial, ...point), true);
    click('main', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, mainTrial.board);
    assert.deepEqual([...board.focus], [point.join(',')]);
    if (index < mainLine.length - 1) assert.match(ids.mainPrompt.textContent, new RegExp(`已完成 ${index + 1} / 9`));
  }
  assert.match(ids.mainPrompt.textContent, /练习完成/);
  control('main', 'reset');
  click('main', ...mainLine[0]);
  help('main', 'answer');
  assert.deepEqual([...board.focus], [mainLine[1].join(',')]);
  assert.match(feedback.text, /黑方可任选一点落子 D17/);
  control('main', 'reset');
  assert.equal(board.board[2][2], null);
  for (const [index, point] of mainLine.entries()) {
    choose('main', 'Practices', index + 1);
    const before = board.board.map(row => [...row]);
    click('main', 18, 18);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('main', 'hint');
    assert.match(feedback.text, /提示/);
    const trial = createGame(19, { board: before, turn: index % 2 === 0 ? WHITE : BLACK });
    assert.equal(playStone(trial, ...point), true);
    click('main', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, trial.board);
    control('main', 'reset');
    help('main', 'answer');
    assert.deepEqual([...board.focus], [point.join(',')]);
  }

  const savedBeforeDouble = storage.get('mindsevo.go.settings');
  lessons['double-hane'].enter();
  assert.equal(board.size, 19);
  assert.equal(storage.get('mindsevo.go.settings'), savedBeforeDouble);
  const doubleMoves = [[5, 1], [5, 2], [4, 3], [6, 1], [3, 1], [5, 0], [2, 1]];
  choose('double-hane', 'Demos', 0);
  const initialDouble = board.board.map(row => [...row]);
  const setupBoard = createEmptyBoard(19);
  setupBoard[3][3] = BLACK;
  const doubleSetup = createGame(19, { board: setupBoard, turn: WHITE });
  for (const point of mainLine.slice(0, 5)) assert.equal(playStone(doubleSetup, ...point), true);
  assert.deepEqual(initialDouble, doubleSetup.board);
  const doubleTrial = createGame(19, { board: initialDouble, turn: BLACK });
  for (const [index, point] of doubleMoves.entries()) {
    assert.equal(doubleTrial.turn, index % 2 === 0 ? BLACK : WHITE);
    assert.equal(playStone(doubleTrial, ...point), true);
    control('double-hane', 'next');
    assert.deepEqual(board.board, doubleTrial.board);
    assert.deepEqual([...board.focus], [point.join(',')]);
    if (index === 1) assert.equal(getGroupInfo(board.board, 5, 1).liberties.length, 2);
    if (index === 3) assert.equal(getGroupInfo(board.board, 5, 1).liberties.length, 1);
    if (index === 4) assert.equal(getGroupInfo(board.board, 4, 1).liberties.length, 1);
    if (index === 5) {
      assert.equal(board.board[5][1], null);
      assert.equal(doubleTrial.captures[WHITE], 1);
      for (const [row, col] of [[4, 1], [5, 0], [5, 2], [6, 1]]) assert.equal(board.board[row][col], WHITE);
    }
  }
  assert.equal(doubleTrial.captures[BLACK], 0);
  assert.equal(getGroupInfo(board.board, 2, 2).stones.length, 2);
  assert.equal(getGroupInfo(board.board, 2, 2).liberties.length, 1);
  const finalDouble = board.board.map(row => [...row]);
  choose('double-hane', 'Demos', 1);
  const detailTrial = createGame(19, { board: board.board, turn: BLACK });
  for (const point of doubleMoves.slice(4)) {
    assert.equal(playStone(detailTrial, ...point), true);
    control('double-hane', 'next');
    assert.deepEqual(board.board, detailTrial.board);
  }
  assert.deepEqual(board.board, finalDouble);
  choose('double-hane', 'Demos', 2);
  const saved = createGame(19, { board: finalDouble, turn: WHITE });
  assert.equal(playStone(saved, 1, 2), true);
  control('double-hane', 'next');
  assert.deepEqual(board.board, saved.board);
  assert.equal(getGroupInfo(board.board, 2, 2).liberties.length, 3);
  control('double-hane', 'next');
  assert.deepEqual(board.board, finalDouble);
  const captured = createGame(19, { board: finalDouble, turn: WHITE });
  assert.equal(passTurn(captured), true);
  assert.equal(playStone(captured, 1, 2), true);
  control('double-hane', 'next');
  assert.deepEqual(board.board, captured.board);
  assert.equal(captured.captures[BLACK], 2);
  assert.equal(board.board[2][2], null);
  assert.equal(board.board[3][2], null);

  choose('double-hane', 'Practices', 0);
  const sequenceTrial = createGame(19, { board: board.board, turn: BLACK });
  for (const [index, point] of doubleMoves.entries()) {
    const before = board.board.map(row => [...row]);
    click('double-hane', 18, 18);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('double-hane', 'hint');
    assert.match(feedback.text, /提示/);
    assert.equal(playStone(sequenceTrial, ...point), true);
    click('double-hane', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, sequenceTrial.board);
    if (index < 6) assert.match(ids['double-hanePrompt'].textContent, new RegExp(`已完成 ${index + 1} / 7`));
  }
  assert.match(ids['double-hanePrompt'].textContent, /练习完成/);
  control('double-hane', 'reset');
  click('double-hane', ...doubleMoves[0]);
  help('double-hane', 'answer');
  assert.deepEqual([...board.focus], ['5,2']);
  assert.match(feedback.text, /白方.*C14/);
  for (const [item, point, turn] of [
    ...doubleMoves.map((point, index) => [index + 1, point, index % 2 === 0 ? BLACK : WHITE]),
    [8, [1, 2], WHITE], [9, [1, 2], BLACK]
  ]) {
    choose('double-hane', 'Practices', item);
    const before = board.board.map(row => [...row]);
    click('double-hane', 18, 18);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('double-hane', 'hint');
    assert.match(feedback.text, /提示/);
    const trial = createGame(19, { board: before, turn });
    assert.equal(playStone(trial, ...point), true);
    click('double-hane', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, trial.board);
    if (item === 6) assert.equal(trial.captures[WHITE], 1);
    if (item === 9) assert.equal(trial.captures[BLACK], 2);
    control('double-hane', 'reset');
    help('double-hane', 'answer');
    assert.deepEqual([...board.focus], [point.join(',')]);
  }

  const savedBeforeCompare = storage.get('mindsevo.go.settings');
  lessons.compare.enter();
  assert.equal(board.size, 19);
  assert.equal(storage.get('mindsevo.go.settings'), savedBeforeCompare);
  choose('compare', 'Demos', 0);
  assert.deepEqual(board.board, initialDouble);
  control('compare', 'next');
  assert.equal(board.board[5][2], BLACK);
  control('compare', 'next');
  const resultMain = createGame(19, { board: initialDouble, turn: BLACK });
  for (const point of mainLine.slice(5)) assert.equal(playStone(resultMain, ...point), true);
  assert.deepEqual(board.board, resultMain.board);
  assert.equal(resultMain.captures[BLACK], 0);
  assert.equal(resultMain.captures[WHITE], 0);
  control('compare', 'next');
  assert.deepEqual(board.board, initialDouble);
  control('compare', 'next');
  assert.equal(board.board[5][1], BLACK);
  control('compare', 'next');
  assert.deepEqual(board.board, finalDouble);
  assert.equal(getGroupInfo(board.board, 2, 2).liberties.length, 1);
  choose('compare', 'Demos', 1);
  assert.deepEqual(board.board, finalDouble);
  control('compare', 'next');
  assert.deepEqual(board.board, saved.board);
  assert.equal(getGroupInfo(board.board, 2, 2).liberties.length, 3);
  control('compare', 'next');
  assert.deepEqual(board.board, finalDouble);
  control('compare', 'next');
  assert.deepEqual(board.board, captured.board);
  assert.equal(captured.captures[BLACK], 2);
  choose('compare', 'Demos', 2);
  assert.deepEqual(board.board, resultMain.board);
  assert.equal(getGroupInfo(board.board, 4, 2).stones.length, 3);
  control('compare', 'next');
  assert.deepEqual(board.board, finalDouble);
  control('compare', 'next');
  assert.deepEqual(board.board, finalDouble);
  for (const [item, moves] of [[0, mainLine.slice(5)], [1, doubleMoves]]) {
    choose('compare', 'Practices', item);
    assert.deepEqual(board.board, initialDouble);
    const trial = createGame(19, { board: initialDouble, turn: BLACK });
    for (const [index, point] of moves.entries()) {
      const before = board.board.map(row => [...row]);
      click('compare', 18, 18);
      assert.equal(feedback.state, 'error');
      assert.deepEqual(board.board, before);
      help('compare', 'hint');
      assert.match(feedback.text, /提示/);
      assert.equal(playStone(trial, ...point), true);
      click('compare', ...point);
      assert.equal(feedback.state, 'success');
      assert.deepEqual(board.board, trial.board);
      if (index < moves.length - 1) assert.match(ids.comparePrompt.textContent, new RegExp(`已完成 ${index + 1} / ${moves.length}`));
    }
    assert.match(ids.comparePrompt.textContent, /练习完成/);
    assert.deepEqual(board.board, item === 0 ? resultMain.board : finalDouble);
    control('compare', 'reset');
    click('compare', ...moves[0]);
    help('compare', 'answer');
    assert.deepEqual([...board.focus], [moves[1].join(',')]);
  }
  for (const [item, point, turn] of [
    [2, [5, 2], BLACK], [3, [5, 1], BLACK], [4, [5, 0], WHITE],
    [5, [1, 2], WHITE], [6, [1, 2], BLACK]
  ]) {
    choose('compare', 'Practices', item);
    const before = board.board.map(row => [...row]);
    click('compare', 18, 18);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('compare', 'hint');
    assert.match(feedback.text, /提示/);
    const trial = createGame(19, { board: before, turn });
    assert.equal(playStone(trial, ...point), true);
    click('compare', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, trial.board);
    if (item === 4) assert.equal(trial.captures[WHITE], 1);
    if (item === 6) assert.equal(trial.captures[BLACK], 2);
    control('compare', 'reset');
    help('compare', 'answer');
    assert.deepEqual([...board.focus], [point.join(',')]);
  }

  for (const kind of ['pattern', 'life', 'twoEyes', 'falseEye', 'oneEye', 'makeEyes', 'eyeVital', 'atari', 'cut', 'hane', 'snapback', 'squeeze', 'attack', 'escape', 'connect', 'seal', 'sacrifice', 'invasion', 'block', 'main', 'double-hane', 'compare']) {
    for (let quiz = 0; quiz < (kind === 'compare' ? 7 : kind === 'life' || kind === 'makeEyes' || kind === 'eyeVital' || kind === 'atari' || kind === 'cut' || kind === 'hane' || kind === 'snapback' || kind === 'squeeze' || kind === 'attack' || kind === 'escape' || kind === 'connect' || kind === 'seal' || kind === 'sacrifice' || kind === 'invasion' || kind === 'block' || kind === 'main' || kind === 'double-hane' ? 6 : kind === 'falseEye' || kind === 'oneEye' ? 5 : 4); quiz += 1) {
      choose(kind, 'Quizzes', quiz);
      const correct = [0, 1, 0, 1, 0, 1, 0][quiz];
      ids[`${kind}Question`].children[2 - correct].click();
      assert.equal(feedback.state, 'error');
      ids[`${kind}Question`].children[1 + correct].click();
      assert.equal(feedback.state, 'success');
      assert.equal(ids[`${kind}Question`].children[1 + correct].disabled, true);
    }
  }
}
for (const size of [9, 13]) {
  changeSize('pattern', size);
  const savedSettings = new Map(storage);
  lessons.opening.enter();
  assert.equal(board.size, 19);
  assert.deepEqual(storage, savedSettings);
  lessons.opening.leave();
}
changeSize('pattern', 19);
const settingsBeforeOpening = new Map(storage);
lessons.opening.enter();
assert.equal(board.size, 19);
choose('opening', 'Demos', 0);
assert.match(spoken.at(-1).text, /十九路棋盘/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.opening.leave();
assert.equal(timers.size, 0);
control('opening', 'voice');
const openingDemos = [
  [[], [], [[3, 3]], [[3, 3], [15, 15]]],
  [[], [[3, 3]], [[3, 3]]],
  [[], [[2, 3]], [[3, 2]]],
  [[], [[2, 2]], [[3, 3]]],
  [[[3, 3]], [[3, 3], [15, 15]]]
];
for (const [demo, steps] of openingDemos.entries()) {
  choose('opening', 'Demos', demo);
  for (const [step, moves] of steps.entries()) {
    if (step) control('opening', 'next');
    const trial = createGame(19);
    for (const point of moves) assert.equal(playStone(trial, ...point), true);
    assert.deepEqual(board.board, trial.board, `opening demo ${demo} step ${step}`);
    assert.equal(board.size, 19);
    if ((demo === 0 && step === 1) || (demo === 1 && step === 0)) {
      assert.deepEqual([...board.focus].sort(), ['3,3', '3,15', '15,3', '15,15'].sort());
    }
    if (demo === 2 && step === 0) assert.deepEqual([...board.focus].sort(), ['2,3', '3,2'].sort());
    if (demo === 3 && step === 0) assert.deepEqual([...board.focus].sort(), ['2,2', '2,16', '16,2', '16,16'].sort());
    if (demo === 4 && step === 0) assert.deepEqual([...board.focus].sort(), ['3,15', '15,3', '15,15'].sort());
  }
  assert.equal(panels.opening.actions.next.disabled, true);
}
for (const [item, choices, turn] of [
  [0, [[3, 3], [3, 15], [15, 3], [15, 15]], BLACK],
  [1, [[2, 3], [3, 2]], BLACK],
  [2, [[2, 3], [3, 2], [2, 15], [3, 16], [15, 2], [16, 3], [15, 16], [16, 15]], BLACK],
  [3, [[2, 2], [2, 16], [16, 2], [16, 16]], BLACK],
  [4, [[3, 3]], BLACK],
  [5, [[3, 15], [15, 3], [15, 15]], WHITE],
  [6, [[2, 15], [3, 16]], BLACK]
]) {
  for (const point of choices) {
    choose('opening', 'Practices', item);
    const before = board.board.map(row => [...row]);
    click('opening', 9, 9);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('opening', 'hint');
    assert.match(feedback.text, /提示/);
    const trial = createGame(19, { board: before, turn });
    assert.equal(playStone(trial, ...point), true);
    click('opening', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, trial.board);
    assert.deepEqual([...board.focus], [point.join(',')]);
    control('opening', 'reset');
    help('opening', 'answer');
    assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
    assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
  }
}
for (let quiz = 0; quiz < 6; quiz += 1) {
  choose('opening', 'Quizzes', quiz);
  const correct = [0, 1, 0, 1, 0, 1][quiz];
  ids.openingQuestion.children[2 - correct].click();
  assert.equal(feedback.state, 'error');
  ids.openingQuestion.children[1 + correct].click();
  assert.equal(feedback.state, 'success');
}
lessons.opening.leave();
assert.deepEqual(storage, settingsBeforeOpening);
for (const size of [9, 13]) {
  changeSize('pattern', size);
  const savedSettings = new Map(storage);
  lessons.fourCorners.enter();
  assert.equal(board.size, 19);
  assert.deepEqual(storage, savedSettings);
  lessons.fourCorners.leave();
}
changeSize('pattern', 19);
const settingsBeforeFourCorners = new Map(storage);
lessons.fourCorners.enter();
choose('fourCorners', 'Demos', 0);
assert.match(spoken.at(-1).text, /十九路棋盘/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.fourCorners.leave();
assert.equal(timers.size, 0);
control('fourCorners', 'voice');
const sideLine = [[3, 3], [15, 15], [15, 3], [3, 15]];
const diagonalLine = [[3, 3], [3, 15], [15, 15], [15, 3]];
const fourCornersDemos = [
  [[], sideLine.slice(0, 1), sideLine.slice(0, 2), sideLine.slice(0, 3), sideLine],
  [sideLine.slice(0, 1), sideLine.slice(0, 2), sideLine.slice(0, 3), sideLine],
  [sideLine.slice(0, 3), sideLine, diagonalLine.slice(0, 3), diagonalLine],
  [sideLine, diagonalLine, sideLine]
];
for (const [demo, steps] of fourCornersDemos.entries()) {
  choose('fourCorners', 'Demos', demo);
  for (const [step, moves] of steps.entries()) {
    if (step) control('fourCorners', 'next');
    const trial = createGame(19);
    for (const point of moves) assert.equal(playStone(trial, ...point), true);
    assert.deepEqual(board.board, trial.board, `four corners demo ${demo} step ${step}`);
    assert.equal(board.size, 19);
    if (demo === 1 && step < 3) {
      const expected = [[[3, 15], [15, 3], [15, 15]], [[3, 15], [15, 3]], [[3, 15]]][step];
      assert.deepEqual([...board.focus].sort(), expected.map(point => point.join(',')).sort());
    }
  }
  assert.equal(panels.fourCorners.actions.next.disabled, true);
  control('fourCorners', 'previous');
  const trial = createGame(19);
  for (const point of steps.at(-2)) assert.equal(playStone(trial, ...point), true);
  assert.deepEqual(board.board, trial.board);
}
for (const [item, moves] of [[0, sideLine], [1, diagonalLine]]) {
  choose('fourCorners', 'Practices', item);
  const trial = createGame(19);
  for (const [index, point] of moves.entries()) {
    const before = board.board.map(row => [...row]);
    click('fourCorners', 9, 9);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('fourCorners', 'hint');
    assert.match(feedback.text, /提示/);
    assert.equal(playStone(trial, ...point), true);
    click('fourCorners', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, trial.board);
    assert.deepEqual([...board.focus], [point.join(',')]);
    if (index < moves.length - 1) assert.match(ids.fourCornersPrompt.textContent, new RegExp(`已完成 ${index + 1} / 4`));
  }
  assert.match(ids.fourCornersPrompt.textContent, /练习完成/);
  control('fourCorners', 'reset');
  click('fourCorners', ...moves[0]);
  help('fourCorners', 'answer');
  assert.deepEqual([...board.focus], [moves[1].join(',')]);
  assert.match(feedback.text, /白方可任选一点落子/);
}
for (const [item, choices, turn] of [
  [2, [[3, 15], [15, 3], [15, 15]], WHITE],
  [3, [[3, 15], [15, 3]], BLACK],
  [4, [[3, 15]], WHITE],
  [5, [[3, 15], [15, 3]], BLACK]
]) {
  for (const point of choices) {
    choose('fourCorners', 'Practices', item);
    const before = board.board.map(row => [...row]);
    click('fourCorners', 9, 9);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('fourCorners', 'hint');
    assert.match(feedback.text, /提示/);
    const trial = createGame(19, { board: before, turn });
    assert.equal(playStone(trial, ...point), true);
    click('fourCorners', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, trial.board);
    control('fourCorners', 'reset');
    help('fourCorners', 'answer');
    assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
    assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
  }
}
for (let quiz = 0; quiz < 7; quiz += 1) {
  choose('fourCorners', 'Quizzes', quiz);
  const correct = [0, 1, 0, 1, 0, 1, 0][quiz];
  ids.fourCornersQuestion.children[2 - correct].click();
  assert.equal(feedback.state, 'error');
  ids.fourCornersQuestion.children[1 + correct].click();
  assert.equal(feedback.state, 'success');
  assert.equal(ids.fourCornersQuestion.children[1 + correct].disabled, true);
}
lessons.fourCorners.leave();
assert.deepEqual(storage, settingsBeforeFourCorners);
for (const size of [9, 13]) {
  changeSize('pattern', size);
  const savedSettings = new Map(storage);
  lessons.cornerSide.enter();
  assert.equal(board.size, 19);
  assert.deepEqual(storage, savedSettings);
  lessons.cornerSide.leave();
}
changeSize('pattern', 19);
const settingsBeforeCornerSide = new Map(storage);
lessons.cornerSide.enter();
choose('cornerSide', 'Demos', 0);
assert.match(spoken.at(-1).text, /十九路棋盘/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.cornerSide.leave();
assert.equal(timers.size, 0);
control('cornerSide', 'voice');
const sideBase = [[3, 3], [15, 15]];
const leftExtension = [...sideBase, [6, 3]];
const topExtension = [...sideBase, [3, 6]];
const wideExtension = [...sideBase, [9, 3]];
const whiteApproach = [...leftExtension, [5, 2]];
const developmentLine = [...leftExtension, [3, 15], [3, 6]];
const cornerSideDemos = [
  [sideBase, sideBase, leftExtension, leftExtension],
  [sideBase, leftExtension, topExtension, sideBase],
  [leftExtension, wideExtension, sideBase],
  [leftExtension, whiteApproach, whiteApproach],
  [[], ...developmentLine.map((_, index) => developmentLine.slice(0, index + 1))]
];
for (const [demo, steps] of cornerSideDemos.entries()) {
  choose('cornerSide', 'Demos', demo);
  for (const [step, moves] of steps.entries()) {
    if (step) control('cornerSide', 'next');
    const trial = createGame(19);
    for (const point of moves) assert.equal(playStone(trial, ...point), true);
    assert.deepEqual(board.board, trial.board, `corner side demo ${demo} step ${step}`);
    assert.equal(board.size, 19);
    if ((demo === 0 && step === 1) || (demo === 1 && step === 0)) {
      assert.deepEqual([...board.focus].sort(), ['6,3', '3,6'].sort());
    }
  }
  assert.equal(panels.cornerSide.actions.next.disabled, true);
  control('cornerSide', 'previous');
  const trial = createGame(19);
  for (const point of steps.at(-2)) assert.equal(playStone(trial, ...point), true);
  assert.deepEqual(board.board, trial.board);
}
choose('cornerSide', 'Practices', 0);
const development = createGame(19);
for (const [index, point] of developmentLine.entries()) {
  const before = board.board.map(row => [...row]);
  click('cornerSide', 9, 9);
  assert.equal(feedback.state, 'error');
  assert.deepEqual(board.board, before);
  help('cornerSide', 'hint');
  assert.match(feedback.text, /提示/);
  assert.equal(playStone(development, ...point), true);
  click('cornerSide', ...point);
  assert.equal(feedback.state, 'success');
  assert.deepEqual(board.board, development.board);
  assert.deepEqual([...board.focus], [point.join(',')]);
  if (index < developmentLine.length - 1) assert.match(ids.cornerSidePrompt.textContent, new RegExp(`已完成 ${index + 1} / 5`));
}
assert.match(ids.cornerSidePrompt.textContent, /练习完成/);
control('cornerSide', 'reset');
click('cornerSide', ...developmentLine[0]);
help('cornerSide', 'answer');
assert.deepEqual([...board.focus], [developmentLine[1].join(',')]);
assert.match(feedback.text, /白方可任选一点落子/);
for (const [item, choices, turn] of [
  [1, [[6, 3], [3, 6]], BLACK],
  [2, [[6, 3]], BLACK],
  [3, [[3, 6]], BLACK],
  [4, [[12, 15], [15, 12]], WHITE],
  [5, [[9, 3]], BLACK],
  [6, [[5, 2]], WHITE]
]) {
  for (const point of choices) {
    choose('cornerSide', 'Practices', item);
    const before = board.board.map(row => [...row]);
    click('cornerSide', 9, 9);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('cornerSide', 'hint');
    assert.match(feedback.text, /提示/);
    const trial = createGame(19, { board: before, turn });
    assert.equal(playStone(trial, ...point), true);
    click('cornerSide', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, trial.board);
    assert.deepEqual([...board.focus], [point.join(',')]);
    control('cornerSide', 'reset');
    help('cornerSide', 'answer');
    assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
    assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
  }
}
for (let quiz = 0; quiz < 7; quiz += 1) {
  choose('cornerSide', 'Quizzes', quiz);
  const correct = [0, 1, 0, 1, 0, 1, 0][quiz];
  ids.cornerSideQuestion.children[2 - correct].click();
  assert.equal(feedback.state, 'error');
  ids.cornerSideQuestion.children[1 + correct].click();
  assert.equal(feedback.state, 'success');
  assert.equal(ids.cornerSideQuestion.children[1 + correct].disabled, true);
}
lessons.cornerSide.leave();
assert.deepEqual(storage, settingsBeforeCornerSide);
for (const size of [9, 13]) {
  changeSize('pattern', size);
  const savedSettings = new Map(storage);
  lessons.lineStudy.enter();
  assert.equal(board.size, 19);
  assert.deepEqual(storage, savedSettings);
  lessons.lineStudy.leave();
}
changeSize('pattern', 19);
const settingsBeforeLineStudy = new Map(storage);
lessons.lineStudy.enter();
choose('lineStudy', 'Demos', 0);
assert.match(spoken.at(-1).text, /十九路棋盘/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.lineStudy.leave();
assert.equal(timers.size, 0);
control('lineStudy', 'voice');
const lineBase = [[3, 3], [15, 15]];
const lineThird = [...lineBase, [9, 2]];
const lineFourth = [...lineBase, [9, 3]];
const lineApproach = [...lineFourth, [9, 2]];
const lineSequence = [...lineThird, [9, 15]];
const lineStudyDemos = [
  [[], [], [], []],
  [[], [], [], []],
  [lineBase, lineThird, lineFourth, lineBase],
  [lineFourth, lineApproach, lineApproach],
  [[], ...lineSequence.map((_, index) => lineSequence.slice(0, index + 1))]
];
for (const [demo, steps] of lineStudyDemos.entries()) {
  choose('lineStudy', 'Demos', demo);
  for (const [step, moves] of steps.entries()) {
    if (step) control('lineStudy', 'next');
    const trial = createGame(19);
    for (const point of moves) assert.equal(playStone(trial, ...point), true);
    assert.deepEqual(board.board, trial.board, `line study demo ${demo} step ${step}`);
    assert.equal(board.size, 19);
    if (demo === 0) assert.deepEqual([...board.focus], [`9,${step}`]);
    if (demo === 1 && step < 2) {
      const expected = Array.from({ length: 7 }, (_, index) => `${index + 6},${step + 2}`);
      assert.deepEqual([...board.focus].sort(), expected.sort());
    }
    if (demo === 1 && step === 2) assert.deepEqual([...board.focus].sort(), ['2,9', '3,9'].sort());
    if (demo === 1 && step === 3) assert.deepEqual([...board.focus], ['2,3']);
    if (demo === 2 && step === 0) assert.deepEqual([...board.focus].sort(), ['9,2', '9,3'].sort());
  }
  assert.equal(panels.lineStudy.actions.next.disabled, true);
  control('lineStudy', 'previous');
  const trial = createGame(19);
  for (const point of steps.at(-2)) assert.equal(playStone(trial, ...point), true);
  assert.deepEqual(board.board, trial.board);
}
choose('lineStudy', 'Practices', 0);
const lineGame = createGame(19);
for (const [index, point] of lineSequence.entries()) {
  const before = board.board.map(row => [...row]);
  click('lineStudy', 9, 9);
  assert.equal(feedback.state, 'error');
  assert.deepEqual(board.board, before);
  help('lineStudy', 'hint');
  assert.match(feedback.text, /提示/);
  assert.equal(playStone(lineGame, ...point), true);
  click('lineStudy', ...point);
  assert.equal(feedback.state, 'success');
  assert.deepEqual(board.board, lineGame.board);
  assert.deepEqual([...board.focus], [point.join(',')]);
  if (index < lineSequence.length - 1) assert.match(ids.lineStudyPrompt.textContent, new RegExp(`已完成 ${index + 1} / 4`));
}
assert.match(ids.lineStudyPrompt.textContent, /练习完成/);
control('lineStudy', 'reset');
click('lineStudy', ...lineSequence[0]);
help('lineStudy', 'answer');
assert.deepEqual([...board.focus], [lineSequence[1].join(',')]);
assert.match(feedback.text, /白方可任选一点落子/);
for (const [item, choices, turn] of [
  [1, [[9, 2]], BLACK], [2, [[9, 3]], BLACK],
  [3, [[8, 2], [9, 2], [10, 2]], BLACK], [4, [[8, 3], [9, 3], [10, 3]], BLACK],
  [5, [[2, 9]], BLACK], [6, [[3, 9]], BLACK],
  [7, [[9, 16]], WHITE], [8, [[9, 15]], WHITE]
]) {
  for (const point of choices) {
    choose('lineStudy', 'Practices', item);
    const before = board.board.map(row => [...row]);
    click('lineStudy', 9, 9);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('lineStudy', 'hint');
    assert.match(feedback.text, /提示/);
    const trial = createGame(19, { board: before, turn });
    assert.equal(playStone(trial, ...point), true);
    click('lineStudy', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, trial.board);
    assert.deepEqual([...board.focus], [point.join(',')]);
    control('lineStudy', 'reset');
    help('lineStudy', 'answer');
    assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
    assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
  }
}
for (let quiz = 0; quiz < 7; quiz += 1) {
  choose('lineStudy', 'Quizzes', quiz);
  const correct = [0, 1, 0, 1, 0, 1, 0][quiz];
  ids.lineStudyQuestion.children[2 - correct].click();
  assert.equal(feedback.state, 'error');
  ids.lineStudyQuestion.children[1 + correct].click();
  assert.equal(feedback.state, 'success');
  assert.equal(ids.lineStudyQuestion.children[1 + correct].disabled, true);
}
lessons.lineStudy.leave();
assert.deepEqual(storage, settingsBeforeLineStudy);
for (const size of [9, 13]) {
  changeSize('pattern', size);
  const savedSettings = new Map(storage);
  lessons.influenceTerritory.enter();
  assert.equal(board.size, 19);
  assert.deepEqual(storage, savedSettings);
  lessons.influenceTerritory.leave();
}
changeSize('pattern', 19);
const settingsBeforeInfluenceTerritory = new Map(storage);
lessons.influenceTerritory.enter();
choose('influenceTerritory', 'Demos', 0);
assert.match(spoken.at(-1).text, /十九路棋盘/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.influenceTerritory.leave();
assert.equal(timers.size, 0);
control('influenceTerritory', 'voice');
const closedStones = [[0, 1], [0, 3], [1, 0], [1, 1], [1, 2], [1, 3], [2, 0], [2, 1], [2, 2], [2, 3]];
const makeTeachingBoard = (black, white = []) => {
  const result = createEmptyBoard(19);
  for (const [row, col] of black) result[row][col] = BLACK;
  for (const [row, col] of white) result[row][col] = WHITE;
  return result;
};
const closedBoard = makeTeachingBoard(closedStones);
const openBoard = makeTeachingBoard(closedStones.filter(([row, col]) => row !== 0 || col !== 3));
const sideBoard = makeTeachingBoard([[3, 3], [9, 3], [15, 3]], [[3, 15], [15, 15]]);
const wallBoard = makeTeachingBoard([[5, 5], [6, 5], [7, 5], [8, 5], [9, 5]], [[3, 15], [15, 15]]);
assert.equal(getGroupInfo(closedBoard, 1, 1).stones.length, 10);
assert.equal(playStone(createGame(19, { board: openBoard, turn: WHITE }), 0, 2), true);
const closeGame = createGame(19, { board: openBoard, turn: BLACK });
assert.equal(playStone(closeGame, 0, 3), true);
assert.deepEqual(closeGame.board, closedBoard);
for (const eye of [[0, 0], [0, 2]]) {
  assert.equal(playStone(createGame(19, { board: closedBoard, turn: WHITE }), ...eye), false);
}
const wallApproach = createGame(19, { board: wallBoard, turn: WHITE });
assert.equal(playStone(wallApproach, 7, 6), true);
const sideApproach = createGame(19, { board: sideBoard, turn: WHITE });
assert.equal(playStone(sideApproach, 9, 6), true);
const influenceMoves = [[3, 3], [15, 15], [9, 3], [9, 6]];
const influenceStates = [createEmptyBoard(19)];
const influenceGame = createGame(19);
for (const point of influenceMoves) {
  assert.equal(playStone(influenceGame, ...point), true);
  influenceStates.push(influenceGame.board.map(row => [...row]));
}
const influenceDemos = [
  [closedBoard, closedBoard, closedBoard],
  [openBoard, closedBoard, closedBoard],
  [wallBoard, wallBoard, wallApproach.board],
  [sideBoard, sideBoard, sideApproach.board],
  influenceStates
];
for (const [demo, steps] of influenceDemos.entries()) {
  choose('influenceTerritory', 'Demos', demo);
  for (const [step, expected] of steps.entries()) {
    if (step) control('influenceTerritory', 'next');
    assert.deepEqual(board.board, expected, `influence demo ${demo} step ${step}`);
    assert.equal(board.size, 19);
    if (demo <= 1) assert.deepEqual([...board.focus].sort(), ['0,0', '0,2'].sort());
    if (demo === 2 && step === 1) assert.deepEqual([...board.focus], ['7,6']);
    if (demo === 3 && step === 1) assert.deepEqual([...board.focus], ['9,6']);
  }
  assert.equal(panels.influenceTerritory.actions.next.disabled, true);
  control('influenceTerritory', 'previous');
  assert.deepEqual(board.board, steps.at(-2));
}
for (const item of [0, 1]) {
  choose('influenceTerritory', 'Practices', item);
  assert.deepEqual(board.board, closedBoard);
  click('influenceTerritory', 9, 9);
  assert.equal(feedback.state, 'error');
  help('influenceTerritory', 'hint');
  assert.match(feedback.text, /提示/);
  for (const point of [[0, 0], [0, 2]]) {
    click('influenceTerritory', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, closedBoard);
  }
  assert.match(ids.influenceTerritoryPrompt.textContent, /练习完成/);
  control('influenceTerritory', 'reset');
  help('influenceTerritory', 'answer');
  assert.deepEqual([...board.focus].sort(), ['0,0', '0,2'].sort());
}
for (const [item, choices, turn] of [
  [2, [[0, 3]], BLACK], [3, [[9, 6]], WHITE], [4, [[7, 6]], WHITE],
  [5, [[9, 4], [9, 5], [9, 6]], WHITE]
]) {
  for (const point of choices) {
    choose('influenceTerritory', 'Practices', item);
    const before = board.board.map(row => [...row]);
    click('influenceTerritory', 18, 18);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('influenceTerritory', 'hint');
    assert.match(feedback.text, /提示/);
    const trial = createGame(19, { board: before, turn });
    assert.equal(playStone(trial, ...point), true);
    click('influenceTerritory', ...point);
    assert.equal(feedback.state, 'success');
    assert.deepEqual(board.board, trial.board);
    assert.deepEqual([...board.focus], [point.join(',')]);
    if (item === 2) assert.deepEqual(board.board, closedBoard);
    control('influenceTerritory', 'reset');
    help('influenceTerritory', 'answer');
    assert.deepEqual([...board.focus].sort(), choices.map(choice => choice.join(',')).sort());
    assert.match(feedback.text, turn === WHITE ? /白方可任选一点落子/ : /黑方可任选一点落子/);
  }
}
choose('influenceTerritory', 'Practices', 6);
const practiceGame = createGame(19);
for (const [index, point] of influenceMoves.entries()) {
  const before = board.board.map(row => [...row]);
  click('influenceTerritory', 18, 18);
  assert.equal(feedback.state, 'error');
  assert.deepEqual(board.board, before);
  help('influenceTerritory', 'hint');
  assert.match(feedback.text, /提示/);
  assert.equal(playStone(practiceGame, ...point), true);
  click('influenceTerritory', ...point);
  assert.equal(feedback.state, 'success');
  assert.deepEqual(board.board, practiceGame.board);
  if (index < influenceMoves.length - 1) assert.match(ids.influenceTerritoryPrompt.textContent, new RegExp(`已完成 ${index + 1} / 4`));
}
assert.match(ids.influenceTerritoryPrompt.textContent, /练习完成/);
control('influenceTerritory', 'reset');
click('influenceTerritory', ...influenceMoves[0]);
help('influenceTerritory', 'answer');
assert.deepEqual([...board.focus], [influenceMoves[1].join(',')]);
for (let quiz = 0; quiz < 7; quiz += 1) {
  choose('influenceTerritory', 'Quizzes', quiz);
  const correct = [0, 1, 0, 1, 0, 1, 0][quiz];
  ids.influenceTerritoryQuestion.children[2 - correct].click();
  assert.equal(feedback.state, 'error');
  ids.influenceTerritoryQuestion.children[1 + correct].click();
  assert.equal(feedback.state, 'success');
  assert.equal(ids.influenceTerritoryQuestion.children[1 + correct].disabled, true);
}
lessons.influenceTerritory.leave();
assert.deepEqual(storage, settingsBeforeInfluenceTerritory);
for (const size of [9, 13]) {
  changeSize('pattern', size);
  const savedSettings = new Map(storage);
  lessons.weakStudy.enter();
  assert.equal(board.size, 19);
  assert.deepEqual(storage, savedSettings);
  lessons.weakStudy.leave();
}
changeSize('pattern', 19);
const settingsBeforeWeakStudy = new Map(storage);
lessons.weakStudy.enter();
choose('weakStudy', 'Demos', 0);
assert.match(spoken.at(-1).text, /十九路真实对局/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.weakStudy.leave();
assert.equal(timers.size, 0);
control('weakStudy', 'voice');
choose('weakStudy', 'Demos', 0);
const weakBoard = board.board.map(row => [...row]);
assert.ok(weakBoard.flat().filter(Boolean).length > 100);
assert.equal(createHash('sha256').update(getPositionKey(weakBoard)).digest('hex'),
  '3ac93765813dce2298ebf157b81a9c43e813a02c33ab8e3150082f75c39bbc6e');
assert.equal(getGroupInfo(weakBoard, 13, 9).stones.length, 14);
assert.equal(getGroupInfo(weakBoard, 13, 9).liberties.length, 2);
assert.equal(getGroupInfo(weakBoard, 12, 9).stones.length, 2);
assert.equal(getGroupInfo(weakBoard, 12, 9).liberties.length, 2);
assert.equal(getGroupInfo(weakBoard, 9, 9).liberties.length, 5);
for (let demo = 0; demo < 4; demo += 1) {
  choose('weakStudy', 'Demos', demo);
  while (!panels.weakStudy.actions.next.disabled) control('weakStudy', 'next');
  control('weakStudy', 'previous');
}
choose('weakStudy', 'Demos', 2);
const threat = createGame(19, { board: weakBoard, turn: WHITE });
for (const point of [[11, 10], [13, 16]]) assert.equal(playStone(threat, ...point), true);
assert.deepEqual(board.board, threat.board);
assert.equal(getGroupInfo(board.board, 13, 9).liberties.length, 1);
assert.equal(getGroupInfo(board.board, 12, 9).liberties.length, 1);
control('weakStudy', 'next');
const saving = createGame(19, { board: threat.board, turn: WHITE });
assert.equal(playStone(saving, 11, 9), true);
assert.equal(saving.captures[WHITE], 2);
assert.deepEqual(board.board, saving.board);
assert.equal(getGroupInfo(board.board, 13, 9).liberties.length, 3);
control('weakStudy', 'next');
control('weakStudy', 'next');
const actual = createGame(19, { board: threat.board, turn: WHITE });
assert.equal(playStone(actual, 14, 16), true);
assert.equal(playStone(actual, 14, 15), true);
assert.equal(actual.captures[BLACK], 14);
assert.deepEqual(board.board, actual.board);
for (const [item, seed, sample] of [[0, [13, 9], [14, 14]], [1, [12, 9], [12, 10]]]) {
  choose('weakStudy', 'Practices', item);
  const expected = getGroupInfo(weakBoard, ...seed).stones.map(point => `${point.row},${point.col}`).sort();
  assert.equal(board.selected.size, 0);
  click('weakStudy', 18, 18);
  assert.equal(feedback.state, 'error');
  assert.equal(board.selected.size, 0);
  help('weakStudy', 'hint');
  click('weakStudy', ...sample);
  assert.equal(feedback.state, 'success');
  assert.deepEqual(board.board, weakBoard);
  assert.deepEqual([...board.selected].sort(), expected);
  control('weakStudy', 'reset');
  help('weakStudy', 'answer');
  assert.deepEqual([...board.focus].sort(), expected);
}
for (const [item, choices] of [[2, [[14, 15], [13, 16]]], [3, [[11, 9], [11, 10]]]]) {
  choose('weakStudy', 'Practices', item);
  click('weakStudy', 18, 18);
  assert.equal(feedback.state, 'error');
  for (const point of choices) click('weakStudy', ...point);
  assert.equal(feedback.state, 'success');
  assert.deepEqual(board.board, weakBoard);
  control('weakStudy', 'reset');
  help('weakStudy', 'answer');
  assert.deepEqual([...board.focus].sort(), choices.map(point => point.join(',')).sort());
}
choose('weakStudy', 'Practices', 4);
for (const point of [[11, 10], [13, 16]]) {
  click('weakStudy', ...point);
  assert.equal(feedback.state, 'success');
}
assert.deepEqual(board.board, threat.board);
control('weakStudy', 'reset');
click('weakStudy', 11, 10);
help('weakStudy', 'answer');
assert.deepEqual([...board.focus], ['13,16']);
choose('weakStudy', 'Practices', 5);
assert.deepEqual(board.board, threat.board);
click('weakStudy', 11, 9);
assert.equal(feedback.state, 'success');
assert.deepEqual(board.board, saving.board);
for (let quiz = 0; quiz < 6; quiz += 1) {
  choose('weakStudy', 'Quizzes', quiz);
  const correct = [0, 1, 0, 1, 0, 1, 0][quiz];
  ids.weakStudyQuestion.children[2 - correct].click();
  assert.equal(feedback.state, 'error');
  ids.weakStudyQuestion.children[1 + correct].click();
  assert.equal(feedback.state, 'success');
  assert.equal(ids.weakStudyQuestion.children[1 + correct].disabled, true);
}
lessons.weakStudy.leave();
assert.deepEqual(storage, settingsBeforeWeakStudy);
for (const size of [9, 13]) {
  changeSize('pattern', size);
  const savedSettings = new Map(storage);
  lessons.attackStudy.enter();
  assert.equal(board.size, 19);
  assert.deepEqual(storage, savedSettings);
  lessons.attackStudy.leave();
}
changeSize('pattern', 19);
const settingsBeforeAttackStudy = new Map(storage);
lessons.attackStudy.enter();
choose('attackStudy', 'Demos', 0);
assert.match(spoken.at(-1).text, /第160手/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.attackStudy.leave();
assert.equal(timers.size, 0);
control('attackStudy', 'voice');
choose('attackStudy', 'Demos', 0);
const attackBoard = board.board.map(row => [...row]);
assert.equal(createHash('sha256').update(getPositionKey(attackBoard)).digest('hex'),
  '4cfd281ffc3773e60b233dd72a833a3f8736f88ff3bddeda0935ad8723b7663e');
assert.equal(getGroupInfo(attackBoard, 14, 13).liberties.length, 2);
assert.equal(getGroupInfo(attackBoard, 13, 14).liberties.length, 2);
for (let demo = 0; demo < 4; demo += 1) {
  choose('attackStudy', 'Demos', demo);
  while (!panels.attackStudy.actions.next.disabled) control('attackStudy', 'next');
  control('attackStudy', 'previous');
}
const attackReplay = createGame(19, { board: attackBoard, turn: WHITE });
assert.equal(playStone(attackReplay, 14, 14), true);
assert.equal(getGroupInfo(attackReplay.board, 14, 13).liberties.length, 1);
assert.equal(getGroupInfo(attackReplay.board, 13, 14).liberties.length, 1);
assert.equal(playStone(attackReplay, 15, 14), true);
assert.equal(getGroupInfo(attackReplay.board, 14, 14).liberties.length, 1);
assert.equal(playStone(attackReplay, 15, 13), true);
assert.equal(attackReplay.captures[WHITE], 1);
assert.equal(getGroupInfo(attackReplay.board, 13, 9).liberties.length, 3);
choose('attackStudy', 'Practices', 0);
click('attackStudy', 18, 18);
assert.equal(feedback.state, 'error');
help('attackStudy', 'hint');
assert.match(feedback.text, /提示/);
click('attackStudy', 14, 14);
assert.equal(feedback.state, 'success');
assert.equal(getGroupInfo(board.board, 14, 13).liberties.length, 1);
assert.equal(getGroupInfo(board.board, 13, 14).liberties.length, 1);
control('attackStudy', 'reset');
help('attackStudy', 'answer');
assert.deepEqual([...board.focus], ['14,14']);
for (const [item, points] of [[1, [[15, 13], [14, 14]]], [2, [[14, 14], [13, 15]]]]) {
  choose('attackStudy', 'Practices', item);
  click('attackStudy', 18, 18);
  assert.equal(feedback.state, 'error');
  for (const point of points) click('attackStudy', ...point);
  assert.equal(feedback.state, 'success');
  assert.deepEqual(board.board, attackBoard);
  control('attackStudy', 'reset');
  help('attackStudy', 'answer');
  assert.deepEqual([...board.focus].sort(), points.map(point => point.join(',')).sort());
}
choose('attackStudy', 'Practices', 3);
for (const point of [[14, 14], [15, 14], [15, 13]]) {
  click('attackStudy', ...point);
  assert.equal(feedback.state, 'success');
}
assert.deepEqual(board.board, attackReplay.board);
control('attackStudy', 'reset');
click('attackStudy', 14, 14);
help('attackStudy', 'answer');
assert.deepEqual([...board.focus], ['15,14']);
choose('attackStudy', 'Practices', 4);
click('attackStudy', 15, 13);
assert.equal(feedback.state, 'success');
assert.deepEqual(board.board, attackReplay.board);
choose('attackStudy', 'Practices', 5);
assert.equal(getGroupInfo(board.board, 13, 9).liberties.length, 1);
assert.equal(getGroupInfo(board.board, 12, 9).liberties.length, 1);
click('attackStudy', 11, 9);
assert.equal(feedback.state, 'success');
assert.equal(getGroupInfo(board.board, 13, 9).liberties.length, 3);
for (let quiz = 0; quiz < 6; quiz += 1) {
  choose('attackStudy', 'Quizzes', quiz);
  const correct = [0, 1, 0, 1, 0, 1][quiz];
  ids.attackStudyQuestion.children[2 - correct].click();
  assert.equal(feedback.state, 'error');
  ids.attackStudyQuestion.children[1 + correct].click();
  assert.equal(feedback.state, 'success');
}
lessons.attackStudy.leave();
assert.deepEqual(storage, settingsBeforeAttackStudy);
for (const size of [9, 13]) {
  changeSize('pattern', size);
  const savedSettings = new Map(storage);
  lessons.connectStudy.enter();
  assert.equal(board.size, 19);
  assert.deepEqual(storage, savedSettings);
  lessons.connectStudy.leave();
}
changeSize('pattern', 19);
const settingsBeforeConnectStudy = new Map(storage);
lessons.connectStudy.enter();
choose('connectStudy', 'Demos', 0);
assert.match(spoken.at(-1).text, /第164手/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.connectStudy.leave();
assert.equal(timers.size, 0);
control('connectStudy', 'voice');
const connectionReplay = createGame(19, { board: attackBoard, turn: WHITE });
for (const point of [[14, 14], [15, 14], [15, 13], [16, 13]]) assert.equal(playStone(connectionReplay, ...point), true);
choose('connectStudy', 'Demos', 0);
assert.deepEqual(board.board, connectionReplay.board);
assert.equal(getGroupInfo(board.board, 14, 14).stones.length, 1);
assert.equal(getGroupInfo(board.board, 13, 9).stones.length, 8);
control('connectStudy', 'next');
control('connectStudy', 'next');
assert.equal(playStone(connectionReplay, 14, 13), true);
assert.deepEqual(board.board, connectionReplay.board);
assert.equal(getGroupInfo(board.board, 13, 9).stones.length, 11);
assert.equal(getGroupInfo(board.board, 13, 9).liberties.length, 3);
for (let demo = 0; demo < 4; demo += 1) {
  choose('connectStudy', 'Demos', demo);
  while (!panels.connectStudy.actions.next.disabled) control('connectStudy', 'next');
  control('connectStudy', 'previous');
}
choose('connectStudy', 'Demos', 1);
control('connectStudy', 'next');
assert.equal(board.board[13][14], null);
assert.equal(getGroupInfo(board.board, 13, 15).stones.length, 1);
control('connectStudy', 'next');
control('connectStudy', 'next');
assert.equal(getGroupInfo(board.board, 13, 9).stones.length, 14);
assert.equal(getGroupInfo(board.board, 13, 9).liberties.length, 4);
choose('connectStudy', 'Demos', 2);
for (const count of [3, 2, 1]) {
  control('connectStudy', 'next');
  assert.equal(getGroupInfo(board.board, 13, 9).liberties.length, count);
}
choose('connectStudy', 'Demos', 3);
control('connectStudy', 'next');
assert.deepEqual(board.board, saving.board);
control('connectStudy', 'next');
control('connectStudy', 'next');
assert.deepEqual(board.board, actual.board);
for (const [item, seed] of [[0, [14, 14]], [1, [13, 9]]]) {
  choose('connectStudy', 'Practices', item);
  click('connectStudy', 18, 18);
  assert.equal(feedback.state, 'error');
  help('connectStudy', 'hint');
  const expected = getGroupInfo(board.board, ...seed).stones.map(point => `${point.row},${point.col}`).sort();
  click('connectStudy', ...seed);
  assert.equal(feedback.state, 'success');
  assert.deepEqual([...board.selected].sort(), expected);
  control('connectStudy', 'reset');
  help('connectStudy', 'answer');
  assert.deepEqual([...board.focus].sort(), expected);
}
for (const [item, point] of [[2, [14, 13]], [4, [13, 15]], [5, [13, 14]], [6, [11, 9]]]) {
  choose('connectStudy', 'Practices', item);
  click('connectStudy', 18, 18);
  assert.equal(feedback.state, 'error');
  help('connectStudy', 'hint');
  click('connectStudy', ...point);
  assert.equal(feedback.state, 'success');
  control('connectStudy', 'reset');
  help('connectStudy', 'answer');
  assert.deepEqual([...board.focus], [point.join(',')]);
}
choose('connectStudy', 'Practices', 3);
click('connectStudy', 16, 13);
help('connectStudy', 'answer');
assert.deepEqual([...board.focus], ['14,13']);
control('connectStudy', 'reset');
click('connectStudy', 16, 13);
click('connectStudy', 14, 13);
assert.equal(feedback.state, 'success');
assert.deepEqual(board.board, connectionReplay.board);
for (let quiz = 0; quiz < 6; quiz += 1) {
  choose('connectStudy', 'Quizzes', quiz);
  const correct = [0, 1, 0, 1, 0, 1][quiz];
  ids.connectStudyQuestion.children[2 - correct].click();
  assert.equal(feedback.state, 'error');
  ids.connectStudyQuestion.children[1 + correct].click();
  assert.equal(feedback.state, 'success');
}
lessons.connectStudy.leave();
assert.deepEqual(storage, settingsBeforeConnectStudy);
for (const size of [9, 13]) {
  changeSize('pattern', size);
  const savedSettings = new Map(storage);
  lessons.moyoStudy.enter();
  assert.equal(board.size, 19);
  assert.deepEqual(storage, savedSettings);
  lessons.moyoStudy.leave();
}
changeSize('pattern', 19);
const settingsBeforeMoyoStudy = new Map(storage);
lessons.moyoStudy.enter();
choose('moyoStudy', 'Demos', 0);
assert.match(spoken.at(-1).text, /第101手/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.moyoStudy.leave();
assert.equal(timers.size, 0);
control('moyoStudy', 'voice');
choose('moyoStudy', 'Demos', 0);
const moyoBoard = board.board.map(row => [...row]);
assert.equal(createHash('sha256').update(getPositionKey(moyoBoard)).digest('hex'),
  '18c785fd3d54647a038b4a38d5d4520d16595e17b2899c91518f6676a15f6858');
assert.equal(moyoBoard.flat().filter(Boolean).length, 100);
for (let demo = 0; demo < 4; demo += 1) {
  choose('moyoStudy', 'Demos', demo);
  while (!panels.moyoStudy.actions.next.disabled) control('moyoStudy', 'next');
  control('moyoStudy', 'previous');
}
const moyoActualMoves = [[9,15],[7,15],[6,15],[7,17],[5,16],[5,17],[4,16],[4,17],[4,15]];
const moyoVariationMoves = [[7,16],[7,15],[8,16],[7,17],[8,17],[8,18]];
const moyoActualReplay = createGame(19, { board: moyoBoard, turn: WHITE });
for (const point of moyoActualMoves) assert.equal(playStone(moyoActualReplay, ...point), true);
assert.equal(createHash('sha256').update(getPositionKey(moyoActualReplay.board)).digest('hex'),
  'e603d4ce976316df9a133fc3c9d9688b0e3f21cb4e362f981aec07d526636663');
choose('moyoStudy', 'Demos', 1);
while (!panels.moyoStudy.actions.next.disabled) control('moyoStudy', 'next');
assert.deepEqual(board.board, moyoActualReplay.board);
assert.equal(getGroupInfo(board.board, 5, 16).stones.length, 3);
const moyoVariationReplay = createGame(19, { board: moyoBoard, turn: WHITE });
choose('moyoStudy', 'Demos', 2);
for (const [step, expectedLiberties] of [[1, 3], [2, 2]]) {
  assert.equal(playStone(moyoVariationReplay, ...moyoVariationMoves[step - 1]), true);
  control('moyoStudy', 'next');
  assert.deepEqual(board.board, moyoVariationReplay.board);
  assert.equal(getGroupInfo(board.board, 7, 16).liberties.length, expectedLiberties);
}
for (const point of moyoVariationMoves.slice(2, 4)) assert.equal(playStone(moyoVariationReplay, ...point), true);
control('moyoStudy', 'next');
assert.deepEqual(board.board, moyoVariationReplay.board);
assert.equal(getGroupInfo(board.board, 7, 16).stones.length, 2);
assert.equal(getGroupInfo(board.board, 7, 16).liberties.length, 1);
assert.equal(playStone(moyoVariationReplay, ...moyoVariationMoves[4]), true);
control('moyoStudy', 'next');
assert.equal(getGroupInfo(board.board, 7, 16).stones.length, 3);
assert.equal(getGroupInfo(board.board, 7, 16).liberties.length, 1);
assert.equal(playStone(moyoVariationReplay, ...moyoVariationMoves[5]), true);
control('moyoStudy', 'next');
assert.deepEqual(board.board, moyoVariationReplay.board);
assert.equal(moyoVariationReplay.captures[BLACK], 3);
choose('moyoStudy', 'Practices', 0);
click('moyoStudy', 18, 18);
assert.equal(feedback.state, 'error');
help('moyoStudy', 'hint');
click('moyoStudy', 6, 16);
assert.equal(feedback.state, 'success');
control('moyoStudy', 'reset');
help('moyoStudy', 'answer');
assert.deepEqual([...board.focus], ['6,16']);
for (const [item, point] of [[1, [9,15]], [2, [6,15]], [3, [5,16]], [4, [4,15]], [6, [8,18]]]) {
  choose('moyoStudy', 'Practices', item);
  click('moyoStudy', 18, 18);
  assert.equal(feedback.state, 'error');
  help('moyoStudy', 'hint');
  click('moyoStudy', ...point);
  assert.equal(feedback.state, 'success');
  control('moyoStudy', 'reset');
  help('moyoStudy', 'answer');
  assert.deepEqual([...board.focus], [point.join(',')]);
}
choose('moyoStudy', 'Practices', 5);
click('moyoStudy', ...moyoActualMoves[0]);
help('moyoStudy', 'answer');
assert.deepEqual([...board.focus], ['7,15']);
control('moyoStudy', 'reset');
for (const point of moyoActualMoves) {
  click('moyoStudy', ...point);
  assert.equal(feedback.state, 'success');
}
assert.deepEqual(board.board, moyoActualReplay.board);
for (let quiz = 0; quiz < 6; quiz += 1) {
  choose('moyoStudy', 'Quizzes', quiz);
  const correct = [0, 1, 0, 1, 0, 1][quiz];
  ids.moyoStudyQuestion.children[2 - correct].click();
  assert.equal(feedback.state, 'error');
  ids.moyoStudyQuestion.children[1 + correct].click();
  assert.equal(feedback.state, 'success');
}
lessons.moyoStudy.leave();
assert.deepEqual(storage, settingsBeforeMoyoStudy);
for (const size of [9, 13]) {
  changeSize('pattern', size);
  const savedSettings = new Map(storage);
  lessons.runStudy.enter();
  assert.equal(board.size, 19);
  assert.deepEqual(storage, savedSettings);
  lessons.runStudy.leave();
}
changeSize('pattern', 19);
const settingsBeforeRunStudy = new Map(storage);
lessons.runStudy.enter();
choose('runStudy', 'Demos', 0);
assert.match(spoken.at(-1).text, /第164手/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
lessons.runStudy.leave();
assert.equal(timers.size, 0);
control('runStudy', 'voice');
choose('runStudy', 'Demos', 0);
const runBoard = board.board.map(row => [...row]);
assert.equal(createHash('sha256').update(getPositionKey(runBoard)).digest('hex'),
  '6dc9792cf2388c4fa4b136e50b5242ce48aa747a884da42370ba53af7048de49');
assert.ok(runBoard.flat().filter(Boolean).length > 150);
assert.equal(getGroupInfo(board.board, 9, 8).liberties.length, 3);
for (const count of [2, 2, 1]) {
  control('runStudy', 'next');
  assert.equal(getGroupInfo(board.board, 9, 8).liberties.length, count);
}
const runActualMoves = [[8,8],[7,7],[9,7],[3,1],[10,8],[11,9],[2,6],[2,7],[6,6],[5,5],[7,6],[4,6],[1,7],[3,9],[2,10]];
const runReplay = createGame(19, { board: runBoard, turn: BLACK });
for (const point of runActualMoves.slice(0, 3)) assert.equal(playStone(runReplay, ...point), true);
assert.equal(createHash('sha256').update(getPositionKey(runReplay.board)).digest('hex'),
  '56da702db03aaeb629e0bbbecb8d60004dcee83e469cb27d4a4a7f23ae20e619');
const runAlternative = createGame(19, { board: runReplay.board, turn: WHITE });
assert.equal(playStone(runAlternative, 10, 8), true);
choose('runStudy', 'Demos', 1);
control('runStudy', 'next');
assert.deepEqual(board.board, runAlternative.board);
assert.equal(getGroupInfo(board.board, 9, 8).stones.length, 5);
assert.equal(getGroupInfo(board.board, 9, 8).liberties.length, 4);
control('runStudy', 'next');
control('runStudy', 'next');
for (const point of runActualMoves.slice(3, 5)) assert.equal(playStone(runReplay, ...point), true);
assert.deepEqual(board.board, runReplay.board);
assert.equal(board.board[9][8], null);
assert.equal(runReplay.captures[BLACK], 1);
for (let demo = 0; demo < 4; demo += 1) {
  choose('runStudy', 'Demos', demo);
  while (!panels.runStudy.actions.next.disabled) control('runStudy', 'next');
  control('runStudy', 'previous');
}
choose('runStudy', 'Demos', 2);
assert.equal(createHash('sha256').update(getPositionKey(board.board)).digest('hex'),
  '96b2d7e58b1bb4ef30166d65ad11c568d2761409b9db7e087efd326e64b7daa2');
assert.equal(getGroupInfo(board.board, 6, 5).liberties.length, 3);
control('runStudy', 'next');
assert.equal(getGroupInfo(board.board, 6, 5).liberties.length, 2);
control('runStudy', 'next');
assert.equal(getGroupInfo(board.board, 6, 5).stones.length, 2);
assert.equal(getGroupInfo(board.board, 6, 5).liberties.length, 4);
control('runStudy', 'next');
control('runStudy', 'next');
assert.equal(createHash('sha256').update(getPositionKey(board.board)).digest('hex'),
  'eb6f8a4efa736baa321006c9e9034e0489f281b96772d2956a1cc4eba6707442');
assert.equal(getGroupInfo(board.board, 4, 6).stones.length, 1);
assert.equal(getGroupInfo(board.board, 6, 5).stones.length, 2);
choose('runStudy', 'Demos', 3);
control('runStudy', 'next');
control('runStudy', 'next');
assert.ok(getGroupInfo(board.board, 2, 7).stones.some(point => point.row === 3 && point.col === 10));
assert.ok(!getGroupInfo(board.board, 2, 7).stones.some(point => point.row === 5 && point.col === 5));
control('runStudy', 'next');
assert.equal(createHash('sha256').update(getPositionKey(board.board)).digest('hex'),
  '2eef38d0b4acaaf615cf47570f840a03542359d7bf1e15abd2a5f8ed77261af4');
choose('runStudy', 'Practices', 0);
click('runStudy', 18, 18);
assert.equal(feedback.state, 'error');
help('runStudy', 'hint');
click('runStudy', 9, 8);
assert.equal(feedback.state, 'success');
control('runStudy', 'reset');
help('runStudy', 'answer');
assert.deepEqual([...board.focus], ['9,8']);
for (const [item, point] of [[1, [8,8]], [2, [9,7]], [3, [10,8]], [4, [10,8]], [5, [5,5]], [6, [4,6]], [8, [3,9]]]) {
  choose('runStudy', 'Practices', item);
  click('runStudy', 18, 18);
  assert.equal(feedback.state, 'error');
  help('runStudy', 'hint');
  click('runStudy', ...point);
  assert.equal(feedback.state, 'success');
  control('runStudy', 'reset');
  help('runStudy', 'answer');
  assert.deepEqual([...board.focus], [point.join(',')]);
}
choose('runStudy', 'Practices', 7);
click('runStudy', ...runActualMoves[8]);
help('runStudy', 'answer');
assert.deepEqual([...board.focus], ['5,5']);
control('runStudy', 'reset');
for (const point of runActualMoves.slice(8, 12)) {
  click('runStudy', ...point);
  assert.equal(feedback.state, 'success');
}
assert.equal(createHash('sha256').update(getPositionKey(board.board)).digest('hex'),
  'eb6f8a4efa736baa321006c9e9034e0489f281b96772d2956a1cc4eba6707442');
for (let quiz = 0; quiz < 7; quiz += 1) {
  choose('runStudy', 'Quizzes', quiz);
  const correct = [0, 1, 0, 1, 0, 1, 0][quiz];
  ids.runStudyQuestion.children[2 - correct].click();
  assert.equal(feedback.state, 'error');
  ids.runStudyQuestion.children[1 + correct].click();
  assert.equal(feedback.state, 'success');
}
lessons.runStudy.leave();
assert.deepEqual(storage, settingsBeforeRunStudy);
for (const [kind, currentLesson] of Object.entries(lessons)) {
  if (panels[kind].actions.voice.attributes['aria-pressed'] === 'false') control(kind, 'voice');
  currentLesson.enter();
  if (kind === 'life') {
    choose(kind, 'Demos', 7);
    for (let step = 0; step < 3; step += 1) {
      spoken.at(-1).onend();
      const [id, callback] = [...timers][0];
      timers.delete(id);
      callback();
    }
    assert.match(spoken.at(-1).text, /点死了黑棋/);
    choose(kind, 'Demos', 8);
    control(kind, 'next');
    assert.match(spoken.at(-1).text, /黑棋活了/);
    control(kind, 'next');
    control(kind, 'next');
    assert.match(spoken.at(-1).text, /死棋.*不会立即被提走/);
  }
  for (const quiz of ids[`${kind}Quizzes`].children) {
    quiz.click();
    const [question, ...answers] = ids[`${kind}Question`].children;
    assert.equal(spoken.at(-1).text, `${question.textContent} ${answers.map((answer, index) => `选项${index + 1}：${answer.textContent}。`).join('')}`);
  }
  const speechCount = spoken.length;
  control(kind, 'voice');
  choose(kind, 'Quizzes', 0);
  assert.equal(spoken.length, speechCount);
  currentLesson.leave();
}
const modifiedCorner = cornerPosition.map(line => [...line]);
modifiedCorner[8][8] = WHITE;
let demoOffset = ids.lifeDemos.children.length;
const loadedCornerLesson = createShapeStudyLesson({
  kind: 'life', cornerPosition: modifiedCorner,
  setBoard: state => { board = state; }, setFeedback: (text, state) => { feedback = { text, state }; }
});
loadedCornerLesson.enter();
ids.lifeDemos.children[demoOffset].click();
assert.equal(board.board[8][8], WHITE);
assert.match(spoken.at(-1).text, /两串/);
control('life', 'next');
assert.match(spoken.at(-1).text, /共同拥有/);
loadedCornerLesson.leave();

demoOffset = ids.lifeDemos.children.length;
const missingCornerLesson = createShapeStudyLesson({
  kind: 'life', cornerError: '题库加载失败：棋谱不存在。',
  setBoard: state => { board = state; }, setFeedback: (text, state) => { feedback = { text, state }; }
});
missingCornerLesson.enter();
const speechCount = spoken.length;
ids.lifeDemos.children[demoOffset].click();
assert.equal(feedback.state, 'error');
assert.match(feedback.text, /棋谱不存在/);
assert.equal(spoken.length, speechCount);
missingCornerLesson.leave();

lessons.pattern.enter();
assert.equal(board.size, 19);
lessons.pattern.leave();
lessons.life.leave();
lessons.twoEyes.leave();
lessons.falseEye.leave();
lessons.oneEye.leave();
lessons.makeEyes.leave();
lessons.eyeVital.leave();
lessons.atari.leave();
lessons.cut.leave();
lessons.hane.leave();
lessons.snapback.leave();
lessons.squeeze.leave();
lessons.attack.leave();
lessons.escape.leave();
lessons.connect.leave();
lessons.seal.leave();
lessons.sacrifice.leave();
lessons.invasion.leave();
lessons.block.leave();
lessons.main.leave();
lessons['double-hane'].leave();
lessons.compare.leave();
console.log('Go shape study passed: connected shapes, liberties, eyes and false-eye examples on all board sizes.');
