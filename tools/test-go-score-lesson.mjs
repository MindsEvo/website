import assert from 'node:assert/strict';
import { BLACK, WHITE, calculateAreaScore, createGame, getAreaOwnership, getGroupInfo, playStone } from '../go/core.mjs';
import { createScoreLesson } from '../go/academy/score-lesson.mjs';
import { defaultKomi } from '../go/settings.mjs';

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

const ids = Object.fromEntries([
  'scoreContent', 'scoreControls', 'scoreQuestion', 'scorePracticePrompt',
  'scoreSummary', 'scoreDemos', 'scorePractices', 'scoreQuizzes'
].map(id => [id, new Element()]));
const controls = ids.scoreControls;
const actions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset']
  .map(action => [action, new Element()]));
for (const [action, button] of Object.entries(actions)) button.dataset.action = action;
const volume = { value: '80' };
const speed = new Element();
speed.value = '5';
const speedValue = new Element();
const sizeSelect = new Element();
const komiSelect = new Element();
controls.querySelector = selector => {
  if (selector === '[data-setting="volume"]') return volume;
  if (selector === '[data-setting="speed"]') return speed;
  if (selector === '[data-speed-value]') return speedValue;
  if (selector === '[data-setting="board-size"]') return sizeSelect;
  if (selector === '[data-setting="komi"]') return komiSelect;
  return actions[selector.match(/data-action="([^"]+)"/)?.[1]];
};
ids.scoreContent.querySelectorAll = () => [...ids.scoreDemos.children, ...ids.scorePractices.children, ...ids.scoreQuizzes.children];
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
const lesson = createScoreLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const control = button => controls.listeners.click({ target: { closest: () => button } });
const changeSize = size => { sizeSelect.value = String(size); sizeSelect.listeners.change(); };
const changeKomi = komi => { komiSelect.value = String(komi); komiSelect.listeners.change(); };
const help = action => ids.scoreContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const demo = label => ids.scoreDemos.children.find(button => button.textContent === label).click();

lesson.enter();
assert.equal(board.size, 9);
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
assert.equal(ids.scoreDemos.children[0].textContent, '9、13、19路比较');
demo('棋子、围空与中立点');
assert.match(spoken.at(-1).text, /简化的示意图/);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
control(actions.voice);
assert.equal(timers.size, 1);
control(actions.play);
assert.equal(timers.size, 0);

for (const size of [9, 13, 19]) {
  changeSize(size);
  assert.equal(Number(komiSelect.value), defaultKomi(size));
  const middle = Math.floor(size / 2);
  demo('棋子、围空与中立点');
  control(actions.next);
  let score = calculateAreaScore(board.board, size, new Set(), defaultKomi(size));
  const ownership = getAreaOwnership(board.board, size);
  const count = value => ownership.flat().filter(owner => owner === value).length;
  assert.equal(score.blackArea, size + count(BLACK));
  assert.equal(score.whiteArea, size + count(WHITE));
  assert.equal(score.neutralPoints, size);
  assert.equal(count('neutral'), size);
  assert.equal(board.territory.size, count(BLACK));
  assert.equal(board.selected.size, size);
  control(actions.next);
  assert.equal(board.territory.size, count(WHITE));
  control(actions.next);
  assert.equal(board.territory.size, size);
  control(actions.next);
  assert.equal(score.winner, WHITE);
  assert.equal(score.difference, defaultKomi(size));
  assert.match(ids.scoreSummary.textContent, new RegExp(`白方胜 ${defaultKomi(size)} 目`));

  demo('贴目与胜负');
  control(actions.next);
  score = calculateAreaScore(board.board, size, new Set(), defaultKomi(size));
  assert.equal(score.winner, BLACK);
  assert.match(ids.scoreSummary.textContent, /黑方胜/);

  demo('确认死棋后数子');
  const group = getGroupInfo(board.board, middle, 1);
  assert.deepEqual(group.liberties, [{ row: middle + 1, col: 1 }]);
  const original = board.board.map(row => [...row]);
  assert.equal(playStone(createGame(size, { board: original, turn: WHITE }), middle + 1, 1), false);
  const capture = createGame(size, { board: original, turn: BLACK });
  assert.equal(playStone(capture, middle + 1, 1), true);
  assert.equal(capture.captures[BLACK], 1);
  control(actions.next);
  assert.equal(board.markedDead.has(`${middle},1`), true);
  assert.deepEqual(board.board, original);
  const markedScore = calculateAreaScore(board.board, size, board.markedDead);
  assert.equal(getAreaOwnership(board.board, size, board.markedDead)[middle][1], BLACK);
  control(actions.next);
  assert.equal(board.board[middle][1], null);
  assert.deepEqual(calculateAreaScore(board.board, size), markedScore);
  assert.equal(board.territory.get(`${middle},1`), BLACK);

  for (let practice = 0; practice < 4; practice += 1) {
    ids.scorePractices.children[practice].click();
    const target = [[0, 0], [0, size - 1], [0, middle], [middle, 1]][practice];
    lesson.handlePoint(size - 1, practice === 2 ? 0 : middle);
    assert.equal(feedback.state, 'error');
    lesson.handlePoint(...target);
    assert.equal(feedback.state, 'success');
    if (practice === 3) assert.equal(board.markedDead.has(`${middle},1`), true);
    else assert.equal(board.territory.get(target.join(',')), [BLACK, WHITE, 'neutral'][practice]);
    control(actions.reset);
    assert.equal(board.markedDead.size, 0);
    assert.equal(ids.scoreSummary.hidden, true);
    help('answer');
    assert.match(feedback.text, /参考答案/);
    if (practice === 3) assert.equal(board.markedDead.has(`${middle},1`), true);
  }

  for (let quiz = 0; quiz < 5; quiz += 1) {
    ids.scoreQuizzes.children[quiz].click();
    const correct = [0, 1, 0, 1, 0][quiz];
    ids.scoreQuestion.children[2 - correct].click();
    assert.equal(feedback.state, 'error');
    ids.scoreQuestion.children[1 + correct].click();
    assert.equal(feedback.state, 'success');
    assert.equal(ids.scoreQuestion.children[1 + correct].disabled, true);
    if (quiz === 1) assert.equal(board.territory.size, size);
  }
}

demo('9、13、19路比较');
assert.equal(board.size, 9);
assert.match(feedback.text, /81 个交叉点/);
control(actions.next);
assert.equal(board.size, 13);
assert.match(feedback.text, /169 个交叉点/);
control(actions.next);
assert.equal(board.size, 19);
assert.match(feedback.text, /361 个交叉点/);
changeSize(13);
assert.equal(board.size, 13);
assert.match(feedback.text, /169 个交叉点/);
control(actions.reset);
assert.equal(board.size, 9);
lesson.leave();
assert.equal(timers.size, 0);
changeSize(9);
changeKomi(0);
demo('贴目与胜负');
assert.match(ids.scoreSummary.textContent, /白方加 0 目后：黑 36，白 36；和棋/);
assert.match(feedback.text, /双方和棋/);
ids.scoreQuizzes.children[3].click();
ids.scoreQuestion.children[3].click();
assert.equal(feedback.state, 'success');
assert.match(feedback.text, /和棋/);
changeKomi(5.5);
demo('贴目与胜负');
assert.match(ids.scoreSummary.textContent, /白方胜 5\.5 目/);
changeKomi(4);
assert.match(ids.scoreSummary.textContent, /白方胜 4 目/);
lesson.enter();
assert.equal(board.size, 9);
assert.equal(Number(komiSelect.value), 4);
lesson.leave();
console.log('Go score lesson passed: area ownership, dead stones, scoring, all board sizes, demonstrations, practice and quizzes.');
