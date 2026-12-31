import assert from 'node:assert/strict';
import { BLACK, WHITE, createGame, getGroupInfo, passTurn, playStone } from '../go/core.mjs';
import { defaultKomi } from '../go/settings.mjs';
import { createEyeLesson } from '../go/academy/eye-lesson.mjs';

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
  append(...children) {
    this.children.push(...children);
    if (this.className === 'liberty-topic-menu' && this.children.length >= 2) {
      this.attributes = this.children[0].attributes;
      this.dataset = this.children[0].dataset;
      this.textContent = this.children[0].textContent;
    }
  }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  click() {
    if (this.disabled) return;
    if (this.className === 'liberty-topic-menu') {
      this.children[0].click();
      this.children[1].children[0].click();
    } else this.listeners.click?.();
  }
  focus() {}
  querySelectorAll(selector) { return selector === 'button' ? this.children.filter(child => child.type === 'button') : []; }
}

const ids = Object.fromEntries([
  'eyeContent', 'eyeControls', 'eyePrompt', 'eyeQuestion', 'eyeDemos', 'eyePractices', 'eyeQuizzes',
  'eyePracticePicker', 'eyePracticeExample', 'eyeQuizPicker', 'eyeQuizExample'
].map(id => [id, new Element()]));
const controls = ids.eyeControls;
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
  if (selector === '[data-setting="board-size"]') return sizeSelect;
  return actions[selector.match(/data-action="([^"]+)"/)?.[1]];
};
ids.eyeContent.querySelectorAll = () => [...ids.eyeDemos.children, ...ids.eyePractices.children, ...ids.eyeQuizzes.children].map(element => element.children[0]);
globalThis.document = { getElementById: id => ids[id], createElement: () => new Element(), addEventListener() {} };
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
const lesson = createEyeLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const control = action => controls.listeners.click({ target: { closest: () => actions[action] } });
const changeSize = size => { sizeSelect.value = String(size); sizeSelect.listeners.change(); };
const help = action => ids.eyeContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const practiceGroups = [[0, 1], [2, 3, 4, 5], [6], [7], [8], [9, 10, 11]];
const quizGroups = [[0, 1], [2, 3], [4], [5], [6], [7, 8, 9]];
const selectExercise = (index, groups, buttons) => {
  const group = groups.findIndex(items => items.includes(index));
  assert.notEqual(group, -1);
  const [button, menu] = buttons.children[group].children;
  assert.deepEqual(menu.children.map(option => Number(option.dataset.topicChoice)), groups[group]);
  button.click();
  menu.children.find(option => Number(option.dataset.topicChoice) === index).click();
  assert.equal(buttons.children[group].attributes['aria-pressed'], 'true');
};
const practice = index => selectExercise(index, practiceGroups, ids.eyePractices);
const quiz = index => selectExercise(index, quizGroups, ids.eyeQuizzes);
const demo = index => ids.eyeDemos.children[index].click();
const whiteGame = () => createGame(board.size, { board: board.board, turn: WHITE });

lesson.enter();
assert.equal(board.size, 9);
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.deepEqual(ids.eyeDemos.children.map(button => button.textContent),
  ['01 认识眼点', '02 边和角的眼', '03 两只独立的眼', '04 角上的两眼', '05 两块棋各有一眼', '06 认识假眼']);
assert.deepEqual(ids.eyePractices.children.map(button => button.textContent), ids.eyeDemos.children.map(button => button.textContent));
assert.deepEqual(ids.eyeQuizzes.children.map(button => button.textContent), ids.eyeDemos.children.map(button => button.textContent));
demo(0);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
control('next');
assert.equal(timers.size, 0);
spoken.at(-1).onerror();
assert.match(feedback.text, /语音播放失败/);
lesson.leave();
assert.equal(timers.size, 0);
quiz(0);
assert.ok(spoken.at(-1).text.startsWith(ids.eyeQuestion.children[0].textContent));
assert.ok(spoken.at(-1).text.includes(`选项一，${ids.eyeQuestion.children[1].textContent}`));
assert.ok(spoken.at(-1).text.includes(`选项二，${ids.eyeQuestion.children[2].textContent}`));
control('voice');

demo(0);
for (let step = 0; step < 7; step += 1) {
  assert.equal(timers.size, 1);
  const [id, callback] = timers.entries().next().value;
  timers.delete(id);
  callback();
}
assert.equal(timers.size, 0);
assert.match(feedback.text, /8 \/ 8：白棋下入最后一口气/);
assert.equal(board.board[4][4], WHITE);

for (const size of [9, 13, 19]) {
  changeSize(size);
  const m = Math.floor(size / 2);
  demo(1);
  assert.equal(playStone(whiteGame(), 0, m), false);
  control('next');
  assert.equal(playStone(whiteGame(), 0, 0), false);
  for (const [col, seedRow, seedCol, count] of [[m, 1, m, 5], [0, 1, 1, 3]]) {
    control('next');
    assert.equal(playStone(whiteGame(), 0, col), false);
    control('next');
    assert.deepEqual(getGroupInfo(board.board, seedRow, seedCol).liberties, [{ row: 0, col }]);
    const expected = whiteGame();
    assert.equal(playStone(expected, 0, col), true);
    assert.equal(expected.captures[WHITE], count);
    control('next');
    assert.deepEqual(board.board, expected.board);
    assert.match(feedback.text, new RegExp(`提掉整串${count === 5 ? '五' : '三'}颗黑棋`));
  }
  assert.equal(actions.next.disabled, true);
  control('previous');
  assert.deepEqual(getGroupInfo(board.board, 1, 1).liberties, [{ row: 0, col: 0 }]);

  demo(3);
  const cornerReplay = whiteGame();
  assert.equal(getGroupInfo(board.board, 1, 1).stones.length, 6);
  assert.deepEqual([...board.focus].sort(), ['0,0', '0,2']);
  assert.match(feedback.text, /六颗相连的黑棋/);
  control('next');
  for (const [row, col] of [[0, 4], [1, 4], [2, 0], [2, 1], [2, 2], [2, 3]]) {
    assert.equal(playStone(cornerReplay, row, col), true);
    assert.equal(passTurn(cornerReplay), true);
  }
  assert.deepEqual(board.board, cornerReplay.board);
  assert.deepEqual(getGroupInfo(board.board, 1, 1).liberties.map(({ row, col }) => `${row},${col}`).sort(), ['0,0', '0,2']);
  control('next');
  for (const col of [0, 2]) assert.equal(playStone(whiteGame(), 0, col), false);
  assert.match(feedback.text, /本例黑棋凭两只真眼活着/);
  assert.equal(actions.next.disabled, true);

  demo(4);
  const left = getGroupInfo(board.board, m - 1, m - 2);
  const right = getGroupInfo(board.board, m - 1, m + 2);
  assert.equal(left.stones.length, 8);
  assert.equal(right.stones.length, 8);
  assert.equal(left.stones.some(({ row, col }) => row === m - 1 && col === m + 2), false);
  assert.equal(board.selected.has(`${m - 1},${m - 2}`), true);
  control('next');
  assert.equal(board.selected.has(`${m - 1},${m + 2}`), true);
  assert.match(feedback.text, /各有一眼/);
  const setup = whiteGame();
  control('next');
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
  const capture = whiteGame();
  assert.equal(playStone(capture, m, m - 2), true);
  assert.equal(capture.captures[WHITE], 8);
  control('next');
  assert.deepEqual(board.board, capture.board);
  assert.equal(getGroupInfo(board.board, m - 1, m + 2).stones.length, 8);
  assert.equal(passTurn(capture), true);
  control('next');
  assert.deepEqual(board.board, capture.board);
  assert.match(feedback.text, /黑方停一手/);
  assert.equal(playStone(capture, m, m + 2), true);
  assert.equal(capture.captures[WHITE], 16);
  control('next');
  assert.deepEqual(board.board, capture.board);
  assert.equal(board.board.flat().filter(stone => stone === BLACK).length, 0);
  assert.match(feedback.text, /实际对局/);
  control('previous');
  assert.equal(board.board.flat().filter(stone => stone === BLACK).length, 8);

  demo(5);
  control('next');
  assert.equal(board.board[m - 1][m], null);
  assert.equal(board.board[m][m], WHITE);
  control('next');
  assert.match(feedback.text, /边上的假眼/);
  const edgeStart = board.board.map(line => [...line]);
  const edgeCapture = whiteGame();
  assert.equal(playStone(edgeCapture, 0, m), true);
  assert.equal(edgeCapture.captures[WHITE], 1);
  control('next');
  assert.deepEqual(board.board, edgeCapture.board);

  const rightAtari = createGame(size, { board: edgeStart, turn: WHITE });
  control('next');
  assert.equal(playStone(rightAtari, 0, m + 2), true);
  assert.deepEqual(board.board, rightAtari.board);
  assert.equal(board.focus.has(`0,${m + 2}`), true);
  control('next');
  assert.equal(playStone(rightAtari, 0, m), true);
  assert.deepEqual(board.board, rightAtari.board);
  const connected = getGroupInfo(rightAtari.board, 0, m);
  assert.equal(connected.stones.length, 4);
  assert.deepEqual(connected.liberties, [{ row: 0, col: m - 2 }]);
  control('next');
  assert.equal(playStone(rightAtari, 0, m - 2), true);
  assert.equal(rightAtari.captures[WHITE], 4);
  assert.deepEqual(board.board, rightAtari.board);
  assert.equal(board.focus.has(`0,${m - 2}`), true);

  const leftAtari = createGame(size, { board: edgeStart, turn: WHITE });
  control('next');
  assert.equal(playStone(leftAtari, 0, m - 2), true);
  assert.deepEqual(board.board, leftAtari.board);
  assert.equal(board.focus.has(`0,${m - 2}`), true);
  control('next');
  assert.equal(passTurn(leftAtari), true);
  assert.deepEqual(board.board, leftAtari.board);
  assert.match(feedback.text, /黑方停一手/);
  control('next');
  assert.equal(playStone(leftAtari, 0, m), true);
  assert.equal(leftAtari.captures[WHITE], 2);
  assert.equal(leftAtari.board[0][m + 1], BLACK);
  assert.deepEqual(board.board, leftAtari.board);
  assert.equal(board.focus.has(`0,${m}`), true);

  control('next');
  assert.match(feedback.text, /角上的假眼/);
  const cornerCapture = whiteGame();
  assert.equal(playStone(cornerCapture, 0, 0), true);
  assert.equal(cornerCapture.captures[WHITE], 2);
  control('next');
  assert.deepEqual(board.board, cornerCapture.board);
  assert.equal(board.focus.has('0,0'), true);
  assert.equal(actions.next.disabled, true);
  control('previous');
  assert.equal(board.board[0][0], null);
}
changeSize(9);

for (const size of [9, 13, 19]) {
  changeSize(size);
  if (size !== 9) assert.deepEqual(JSON.parse(storage.get('mindsevo.go.settings')), { size, komi: defaultKomi(size) });
  const m = Math.floor(size / 2);

  for (const [item, row, col] of [[0, m, m], [2, 0, m], [3, 0, 0]]) {
    practice(item);
    const before = board.board.map(line => [...line]);
    lesson.handlePoint(size - 1, size - 1);
    assert.equal(feedback.state, 'error');
    assert.deepEqual(board.board, before);
    help('hint');
    assert.match(feedback.text, /提示/);
    const state = whiteGame();
    assert.equal(playStone(state, row, col), false);
    lesson.handlePoint(row, col);
    assert.equal(feedback.state, 'success');
    assert.deepEqual([...board.focus], [`${row},${col}`]);
    assert.deepEqual(board.board, before);
    assert.match(ids.eyePrompt.textContent, /练习完成/);
    control('reset');
    help('answer');
    assert.deepEqual([...board.focus], [`${row},${col}`]);
    assert.match(feedback.text, /参考答案/);
  }

  for (const [item, seed, points, count] of [
    [6, [m - 1, m], [[m, m - 1], [m, m + 1]], 13],
    [7, [1, 1], [[0, 0], [0, 2]], 6]
  ]) {
    practice(item);
    const group = getGroupInfo(board.board, ...seed);
    assert.equal(group.stones.length, count);
    for (const [row, col] of points) {
      assert.equal(group.liberties.some(point => point.row === row && point.col === col), true);
      assert.equal(playStone(whiteGame(), row, col), false);
    }
    lesson.handlePoint(...points[1]);
    assert.match(feedback.text, /再找另一个/);
    lesson.handlePoint(...points[1]);
    assert.match(feedback.text, /已经找到/);
    lesson.handlePoint(...points[0]);
    assert.equal(board.focus.size, 2);
    assert.match(ids.eyePrompt.textContent, /练习完成/);
    control('reset');
    lesson.handlePoint(...points[0]);
    help('answer');
    assert.deepEqual([...board.focus].sort(), points.map(point => point.join(',')).sort());
  }

  for (const [item, row, col, count] of [
    [1, m, m, 8], [4, 0, m, 5], [5, 0, 0, 3], [8, m, m - 2, 8],
    [9, m, m, 1], [10, 0, m, 1], [11, 0, 0, 2]
  ]) {
    practice(item);
    const state = whiteGame();
    if (item === 8) {
      assert.match(ids.eyePrompt.textContent, /左边/);
      lesson.handlePoint(m, m + 2);
      assert.equal(feedback.state, 'error');
      assert.equal(board.board[m][m + 2], null);
    }
    assert.equal(playStone(state, row, col), true);
    assert.equal(state.captures[WHITE], count);
    lesson.handlePoint(row, col);
    assert.deepEqual(board.board, state.board);
    assert.equal(board.board[row][col], WHITE);
    if (item === 8) assert.equal(getGroupInfo(board.board, m - 1, m + 2).stones.length, 8);
    assert.match(ids.eyePrompt.textContent, /练习完成/);
    control('reset');
    help('answer');
    assert.match(feedback.text, /白方下在/);
    assert.deepEqual([...board.focus], [`${row},${col}`]);
  }

  for (let item = 0; item < quizGroups.flat().length; item += 1) {
    quiz(item);
    const correct = [0, 0, 1, 1, 0, 1, 0, 1, 0, 1][item];
    ids.eyeQuestion.children[2 - correct].click();
    assert.equal(feedback.state, 'error');
    ids.eyeQuestion.children[1 + correct].click();
    assert.equal(feedback.state, 'success');
    assert.equal(ids.eyeQuestion.children[1 + correct].disabled, true);
  }

  demo(0);
  control('next');
  assert.equal(board.selected.size, 8);
  assert.equal(playStone(whiteGame(), m, m), false);
  control('next');
  control('next');
  const fullRing = board.board.map(row => [...row]);
  assert.equal(fullRing[m - 1][m - 1], BLACK);
  assert.deepEqual([...board.focus], [`${m - 1},${m - 1}`]);
  assert.match(feedback.text, /另一种棋形/);
  control('next');
  const reducedRing = fullRing.map(row => [...row]);
  reducedRing[m - 1][m - 1] = null;
  assert.deepEqual(board.board, reducedRing);
  assert.equal(board.selected.size, 7);
  assert.equal(getGroupInfo(board.board, m - 1, m).stones.length, 7);
  assert.equal(playStone(whiteGame(), m, m), false);
  assert.deepEqual([...board.focus], [`${m},${m}`]);
  assert.match(feedback.text, /一只眼不能保证活棋/);
  control('previous');
  assert.deepEqual(board.board, fullRing);
  control('next');
  control('next');
  assert.deepEqual(board.board, fullRing);
  assert.equal(playStone(whiteGame(), m, m), false);
  assert.match(feedback.text, /八颗黑棋/);
  control('next');
  assert.deepEqual(getGroupInfo(board.board, m - 1, m).liberties, [{ row: m, col: m }]);
  control('next');
  assert.equal(board.board.flat().filter(stone => stone === BLACK).length, 0);
  assert.equal(board.board[m][m], WHITE);
  assert.match(feedback.text, /提掉八颗黑棋.*一只眼不能保证活棋/);
  assert.equal(actions.next.disabled, true);
  control('previous');
  assert.deepEqual(getGroupInfo(board.board, m - 1, m).liberties, [{ row: m, col: m }]);
  demo(1);
  assert.equal(playStone(whiteGame(), 0, m), false);
  control('next');
  assert.equal(playStone(whiteGame(), 0, 0), false);
  demo(5);
  control('next');
  assert.equal(board.board[m - 1][m], null);
  assert.equal(board.board[m][m], WHITE);
  demo(2);
  control('next');
  assert.equal(board.selected.size, 13);
  assert.equal(board.focus.size, 2);
  const replay = whiteGame();
  for (const count of [5, 10, 16]) {
    control('next');
    let added = 0;
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (board.board[row][col] === WHITE && replay.board[row][col] === null) {
          assert.equal(playStone(replay, row, col), true);
          assert.equal(replay.captures[WHITE], 0);
          assert.equal(passTurn(replay), true);
          added += 1;
        }
      }
    }
    assert.ok(added > 0);
    assert.equal(board.board.flat().filter(stone => stone === WHITE).length, count);
    assert.deepEqual(board.board, replay.board);
  }
  const surroundedGroup = getGroupInfo(board.board, m - 1, m);
  assert.equal(surroundedGroup.stones.length, 13);
  assert.deepEqual(surroundedGroup.liberties.map(({ row, col }) => `${row},${col}`).sort(),
    [`${m},${m - 1}`, `${m},${m + 1}`].sort());
  for (const col of [m - 1, m + 1]) assert.equal(playStone(whiteGame(), m, col), false);
  control('next');
  assert.match(feedback.text, /不能一手同时填掉两只眼/);
}
control('voice');
demo(0);
for (let step = 0; step < 3; step += 1) control('next');
assert.match(spoken.at(-1).text, /另一种棋形/);
control('next');
assert.match(spoken.at(-1).text, /七颗黑棋仍连成一串/);
lesson.enter();
assert.equal(board.size, 19);
lesson.leave();
console.log('Go eye lesson passed: eye positions, captures, two eyes, quizzes and all board sizes.');
