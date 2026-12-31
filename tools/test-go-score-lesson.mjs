import assert from 'node:assert/strict';
import { BLACK, WHITE, calculateAreaScore, createGame, getAreaOwnership, getGroupInfo, playStone } from '../go/core.mjs';
import { createScoreLesson, filledCountModelBoard, halfKomiLabel, minimumWinningBlackCount } from '../go/academy/score-lesson.mjs';
import scoreBank from '../go/academy/score-bank.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';
import { validateEditorBank } from '../go/academy/editor-bank.mjs';
import { pendingDirectoryEntries } from '../go/academy/pending-directory.mjs';
import { defaultKomi } from '../go/settings.mjs';
import { quizNarration } from '../go/academy/quiz-narration.mjs';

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
  'scoreContent', 'scoreControls', 'scoreQuestion', 'scorePracticePrompt',
  'scoreSummary', 'scoreDemos', 'scorePractices', 'scoreQuizzes',
  'scoreExamplePicker', 'scorePracticeExample', 'scorePracticeNavigation', 'scorePreviousExercise', 'scoreNextExercise',
  'scoreQuizPicker', 'scoreQuizExample', 'scoreManualAnswer', 'scoreManualAnswerLabel', 'scoreManualNumber', 'scoreManualWinner'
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
const lesson = createScoreLesson({
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const control = button => controls.listeners.click({ target: { closest: () => button } });
const changeSize = size => { sizeSelect.value = String(size); sizeSelect.listeners.change(); };
const changeKomi = komi => { komiSelect.value = String(komi); komiSelect.listeners.change(); };
const help = action => ids.scoreContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const demo = label => ids.scoreDemos.children.find(button => button.textContent === label).click();
const choosePractice = (group, choice = 0) => {
  const menu = ids.scorePractices.children[group];
  menu.children[0].click();
  menu.children[1].children[choice].click();
};
const chooseQuiz = (group, choice = 0) => {
  const menu = ids.scoreQuizzes.children[group];
  menu.children[0].click();
  menu.children[1].children[choice].click();
};

lesson.enter();
assert.equal(board.size, 9);
assert.equal(board.board.flat().filter(Boolean).length, 0);
assert.equal(spoken.length, 0);
assert.deepEqual(ids.scoreDemos.children.map(button => button.textContent), ['01 胜负示例', '02 人工手动数子']);
assert.equal(ids.scorePractices.children.length, 2);
assert.equal(ids.scoreQuizzes.children.length, 5);
assert.equal(ids.scoreDemos.children[0].textContent, '01 胜负示例');
assert.equal(ids.scoreDemos.children[1].textContent, '02 人工手动数子');
demo('02 人工手动数子');
assert.match(feedback.text, /双方已确认死活/);
assert.ok(!actions.play.disabled);
assert.equal(actions.previous.disabled, true);
assert.equal(sizeSelect.disabled, true);
assert.match(spoken.at(-1).text, /九路对局/);
const originalManualBoard = board.board.map(row => [...row]);
const originalManualScore = calculateAreaScore(originalManualBoard, 9, new Set(), 3.5);
assert.deepEqual([originalManualScore.blackArea, originalManualScore.whiteArea, originalManualScore.neutralPoints], [46, 35, 0]);
const blackCount = () => board.board.flat().filter(stone => stone === BLACK).length;
assert.equal(blackCount(), 29);
control(actions.next);
assert.equal(blackCount(), 30);
assert.deepEqual([...board.selected], ['5,5']);
assert.equal(board.board[5][5], BLACK);
assert.equal(board.board[2][1], null);
control(actions.next);
for (const [row, col] of [[4, 5], [4, 6]]) assert.equal(board.board[row][col], WHITE);
for (const [row, col] of [[7, 7], [6, 7]]) assert.equal(board.board[row][col], BLACK);
assert.equal(blackCount(), 30);
control(actions.next);
assert.equal(blackCount(), 31);
assert.deepEqual([...board.selected], ['2,1']);
assert.equal(board.board[2][1], BLACK);
control(actions.next);
for (const [row, col] of [[2, 2], [1, 2]]) assert.equal(board.board[row][col], WHITE);
for (const [row, col] of [[6, 8], [5, 8]]) assert.equal(board.board[row][col], BLACK);
control(actions.next);
assert.equal(blackCount(), 34);
assert.deepEqual([...board.selected], ['7,2', '6,2', '8,3']);
for (const [row, col] of [[7, 2], [6, 2], [8, 3]]) assert.equal(board.board[row][col], BLACK);
const originalOwnership = getAreaOwnership(originalManualBoard, 9);
const filled = new Set(['5,5', '2,1', '7,2', '6,2', '8,3']);
for (let row = 0; row < 9; row += 1) for (let col = 0; col < 9; col += 1) {
  if (!originalManualBoard[row][col] && originalOwnership[row][col] === BLACK && !filled.has(`${row},${col}`)) {
    assert.equal(board.board[row][col], null);
  }
}
control(actions.next);
assert.equal(board.selected.size, 16);
assert.equal(board.territory.size, 4);
for (let row = 5; row < 9; row += 1) for (let col = 4; col < 9; col += 1) {
  assert.ok(board.board[row][col] === BLACK || board.territory.get(`${row},${col}`) === BLACK);
}
control(actions.next);
assert.equal(blackCount(), 18);
control(actions.next);
assert.equal(board.selected.size, 10);
assert.equal(board.territory.size, 8);
control(actions.next);
assert.equal(blackCount(), 8);
control(actions.next);
assert.deepEqual([...board.selected], ['4,2', '5,2']);
control(actions.next);
assert.equal(blackCount(), 6);
control(actions.next);
assert.equal(board.selected.size, 6);
assert.match(feedback.text, /二十加二十再加六/);
control(actions.next);
assert.match(feedback.text, /三十五点.*3\.5.*38\.5.*46.*黑方胜 7\.5/);
assert.equal(actions.next.disabled, true);
control(actions.previous);
assert.equal(blackCount(), 6);
control(actions.reset);
assert.deepEqual(board.board, originalManualBoard);
const released = lesson.publishedPositions;
const storedScoreBank = await loadStoredLibertiesBank(scoreBank, new URL('../go/academy/score-bank.mjs', import.meta.url),
  value => validateEditorBank(value, 'score'));
const workspace = structuredClone(storedScoreBank);
workspace.demos[0].steps[0] = structuredClone(released[0].position);
assert.equal(released[0].number, 1);
assert.equal(pendingDirectoryEntries(storedScoreBank, workspace, 'score', released).demos.length, 0);
workspace.demos[0].steps[0].positions[9].pop();
assert.equal(pendingDirectoryEntries(storedScoreBank, workspace, 'score', released).demos[0].number, 1);
changeKomi(5.5);
for (let i = 0; i < 13; i += 1) control(actions.next);
assert.match(feedback.text, /5\.5.*40\.5.*黑方胜 5\.5/);
changeKomi(3.5);
demo('02 人工手动数子');
assert.equal(sizeSelect.disabled, true);
changeSize(13);
demo('02 人工手动数子');
assert.equal(board.size, 9);
assert.equal(sizeSelect.disabled, true);
demo('02 人工手动数子');
assert.match(spoken.at(-1).text, /九路对局/);
speed.value = '10';
speed.listeners.input();
assert.equal(spoken.at(-1).rate, 1.6);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
control(actions.voice);
assert.equal(timers.size, 1);
control(actions.play);
assert.equal(timers.size, 0);

demo('02 人工手动数子');
const pausedBoard = JSON.stringify(board);
const interruptedSpeech = spoken.at(-1);
controls.listeners['go-pause-lesson']();
interruptedSpeech.onend();
assert.equal(timers.size, 0);
assert.equal(JSON.stringify(board), pausedBoard);
assert.equal(actions.play.textContent, '▶ 播放');

for (const size of [9]) {
  changeSize(size);
  assert.equal(Number(komiSelect.value), defaultKomi(size));
  const middle = 4;
  choosePractice(0);
  assert.equal(board.size, 9);
  assert.equal(ids.scorePracticeNavigation.hidden, true);
  lesson.handlePoint(0, 1);
  lesson.handlePoint(7, 7);
  lesson.handlePoint(8, 0);
  lesson.handlePoint(8, 3);
  assert.match(ids.scorePracticePrompt.textContent, /胜负计算完成/);
  assert.equal(feedback.state, 'success');
  assert.match(feedback.text, /9 颗补棋.*计算结果.*白方胜/);
  assert.match(ids.scoreSummary.textContent, /白方胜/);
  choosePractice(1);
  assert.equal(board.size, 9);
  assert.match(ids.scorePracticePrompt.textContent, /B2、B3 白子和 J2、H8 黑子/);

  for (let quiz = 0; quiz < 5; quiz += 1) {
    const [group, choice] = [[1, 0], [1, 1], [2, 0], [3, 0], [0, 0]][quiz];
    chooseQuiz(group, choice);
    assert.equal(ids.scoreQuizzes.children[group].attributes['aria-pressed'], 'true');
    assert.equal(ids.scoreQuizzes.children[group].children[1].children.length, group === 1 ? 2 : 1);
    const correct = [0, 0, 1, 0, 0][quiz];
    ids.scoreQuestion.children[2 - correct].click();
    assert.equal(feedback.state, 'error');
    ids.scoreQuestion.children[1 + correct].click();
    assert.equal(feedback.state, 'success');
    assert.equal(ids.scoreQuestion.children[1 + correct].disabled, true);
    assert.equal(board.board.flat().some(stone => stone), true);
  }

  chooseQuiz(0);
  ids.scoreQuestion.children[1].click();
  assert.equal(feedback.state, 'success');

  choosePractice(0);
  assert.match(ids.scorePracticePrompt.textContent, /已确认的黑方死子/);
  lesson.handlePoint(0, 1);
  lesson.handlePoint(7, 7);
  lesson.handlePoint(8, 0);
  lesson.handlePoint(8, 3);
  help('answer');
  assert.equal(feedback.state, 'success');
  assert.match(ids.scoreSummary.textContent, /白方胜/);
  control(actions.reset);
  help('answer');
  assert.match(feedback.text, /参考答案.*白方胜/);
}

changeSize(13);
choosePractice(1);
assert.equal(board.size, 9);
assert.equal(sizeSelect.disabled, true);
assert.equal(ids.scorePracticeNavigation.hidden, true);
assert.match(ids.scorePracticePrompt.textContent, /B2、B3 白子和 J2、H8 黑子/);
assert.deepEqual(
  (({ blackArea, whiteArea, neutralPoints }) => [blackArea, whiteArea, neutralPoints])(calculateAreaScore(board.board, 9)),
  [37, 31, 13]
);
assert.equal(ids.scoreSummary.hidden, true);
assert.equal(board.highlights.horizontal, null);
assert.equal(board.highlights.vertical, null);
control(actions.reset);
assert.equal(board.highlights.intersections.size, 4);
help('hint');
assert.match(feedback.text, /死子|交换|E4|区域|G2|剩余/);
help('answer');
assert.match(feedback.text, /参考答案|死子|交换|区域/);
chooseQuiz(4, 0);
assert.equal(sizeSelect.disabled, false);
assert.equal(ids.scoreQuizzes.children[4].children[1].children.length, 2);
ids.scoreQuestion.children[1].click();
assert.equal(feedback.state, 'success');
chooseQuiz(4, 1);
assert.match(ids.scoreQuestion.children[0].textContent, /12 颗黑子/);
ids.scoreQuestion.children[1].click();
assert.equal(feedback.state, 'success');
choosePractice(1);
assert.equal(ids.scorePracticeNavigation.hidden, true);

const resultExample = ids.scoreDemos.children[0];
if (actions.voice.textContent === '语音关') control(actions.voice);
resultExample.children[0].click();
assert.deepEqual(resultExample.children[1].children.map(option => option.textContent), ['01. 9 路', '02. 13 路', '03. 19 路']);
resultExample.children[1].children[1].click();
assert.equal(board.size, 13);
assert.match(feedback.text, /169 个交叉点/);
assert.equal(feedback.text.startsWith('2 / 3'), true);
assert.match(spoken.at(-1).text, /13 路棋盘共 169 个交叉点/);
resultExample.children[0].click();
resultExample.children[1].children[0].click();
assert.equal(board.size, 9);
assert.match(feedback.text, /81 个交叉点/);
assert.equal(minimumWinningBlackCount(9, 3.5), 43);
assert.equal(filledCountModelBoard(9).flat().filter(Boolean).length, 27);
assert.equal(board.territory.size, 54);
assert.equal(halfKomiLabel(3.5), '1¾');
assert.match(feedback.text, /贴目除以二为 1¾（1\.75）.*至少要 43 子/);
control(actions.next);
assert.equal(board.size, 13);
assert.match(feedback.text, /169 个交叉点/);
assert.equal(minimumWinningBlackCount(13, 4.5), 87);
assert.equal(halfKomiLabel(4.5), '2¼');
control(actions.next);
assert.equal(board.size, 19);
assert.match(feedback.text, /361 个交叉点/);
assert.equal(minimumWinningBlackCount(19, 7.5), 185);
assert.equal(halfKomiLabel(7.5), '3¾');
assert.match(feedback.text, /贴目除以二为 3¾（3\.75）.*至少要 185 子/);
assert.match(feedback.text, /184 子不赢/);
changeSize(13);
assert.equal(board.size, 13);
assert.match(feedback.text, /169 个交叉点/);
control(actions.reset);
assert.equal(board.size, 9);
lesson.leave();
assert.equal(timers.size, 0);
changeSize(9);
changeKomi(0);
const zeroKomiExample = ids.scoreDemos.children[0];
zeroKomiExample.children[0].click();
zeroKomiExample.children[1].children[0].click();
assert.match(feedback.text, /正式贴目是 0 目/);
ids.scoreQuizzes.children[2].click();
ids.scoreQuestion.children[1].click();
assert.equal(feedback.state, 'success');
assert.match(feedback.text, /天元多一颗黑子.*黑方胜 1 目/);
changeKomi(5.5);
zeroKomiExample.children[0].click();
zeroKomiExample.children[1].children[0].click();
assert.match(feedback.text, /正式贴目是 5\.5 目/);
changeKomi(4);
assert.match(feedback.text, /正式贴目是 4 目/);
lesson.enter();
assert.equal(board.size, 9);
assert.equal(Number(komiSelect.value), 4);
lesson.leave();
for (const suffix of ['Content', 'Controls', 'Question', 'PracticePrompt', 'Summary', 'Demos', 'Practices', 'Quizzes']) {
  ids[`neutralStudy${suffix}`] = new Element();
}
const neutralControls = ids.neutralStudyControls;
const neutralActions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset']
  .map(action => [action, new Element()]));
for (const [action, button] of Object.entries(neutralActions)) button.dataset.action = action;
const neutralSize = new Element();
const neutralSpeed = new Element();
neutralSpeed.value = '5';
const neutralSpeedValue = new Element();
neutralControls.querySelector = selector => {
  if (selector === '[data-setting="volume"]') return volume;
  if (selector === '[data-setting="speed"]') return neutralSpeed;
  if (selector === '[data-speed-value]') return neutralSpeedValue;
  if (selector === '[data-setting="board-size"]') return neutralSize;
  if (selector === '[data-setting="komi"]') return null;
  return neutralActions[selector.match(/data-action="([^"]+)"/)?.[1]];
};
ids.neutralStudyContent.querySelectorAll = () => [
  ...ids.neutralStudyDemos.children, ...ids.neutralStudyPractices.children, ...ids.neutralStudyQuizzes.children
];
const neutralLesson = createScoreLesson({
  profile: 'neutralStudy',
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const neutralControl = action => neutralControls.listeners.click({ target: { closest: () => neutralActions[action] } });
const neutralHelp = action => ids.neutralStudyContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const neutralChangeSize = size => { neutralSize.value = String(size); neutralSize.listeners.change(); };
neutralLesson.enter();
assert.equal(board.size, 9);
ids.neutralStudyDemos.children[0].click();
assert.match(spoken.at(-1).text, /假设双方棋子都存活/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
neutralLesson.leave();
assert.equal(timers.size, 0);
neutralControl('voice');
for (const size of [9, 13, 19]) {
  neutralChangeSize(size);
  const middle = Math.floor(size / 2);
  ids.neutralStudyDemos.children[0].click();
  for (let step = 0; step < 3; step += 1) neutralControl('next');
  assert.equal(board.size, size);
  assert.equal(board.territory.size, size);
  assert.equal(calculateAreaScore(board.board, size).neutralPoints, size);

  ids.neutralStudyDemos.children[1].click();
  neutralControl('next');
  const wideOwnership = getAreaOwnership(board.board, size);
  assert.equal(wideOwnership[middle][middle], 'neutral');
  assert.equal(wideOwnership[middle][middle + 1], 'neutral');
  assert.equal(board.board[middle][middle - 1], BLACK);
  assert.equal(board.board[middle][middle + 1], null);
  assert.equal(board.selected.has(`${middle},${middle}`), true);
  assert.equal(board.territory.size, size * 2);
  neutralControl('next');
  assert.equal(board.selected.has(`${middle},${middle + 1}`), true);
  neutralControl('next');
  assert.match(feedback.text, new RegExp(`${size * 2} 个空点`));

  ids.neutralStudyDemos.children[2].click();
  const before = calculateAreaScore(board.board, size);
  neutralControl('next');
  const after = calculateAreaScore(board.board, size);
  assert.equal(board.board[middle][middle], BLACK);
  assert.equal(after.blackArea, before.blackArea + 1);
  assert.equal(after.whiteArea, before.whiteArea);
  assert.equal(after.neutralPoints, before.neutralPoints - 1);
  assert.match(ids.neutralStudySummary.textContent, /未计算胜负/);

  for (const [practice, point] of [[0, [0, 0]], [1, [0, size - 1]], [2, [0, middle]], [3, [0, middle]], [4, [middle, middle]]]) {
    ids.neutralStudyPractices.children[practice].click();
    neutralLesson.handlePoint(0, middle - 1);
    assert.equal(feedback.state, 'error');
    neutralHelp('hint');
    assert.ok(feedback.text);
    if (practice === 3) {
      neutralLesson.handlePoint(0, middle + 1);
      assert.equal(feedback.state, 'error');
    }
    neutralLesson.handlePoint(...point);
    assert.equal(feedback.state, 'success');
    if (practice === 4) {
      assert.equal(board.board[middle][middle], BLACK);
      assert.equal(calculateAreaScore(board.board, size).neutralPoints, size - 1);
    } else assert.equal(board.territory.get(point.join(',')), [BLACK, WHITE, 'neutral', 'neutral'][practice]);
    neutralControl('reset');
    assert.equal(ids.neutralStudySummary.hidden, true);
    neutralHelp('answer');
    assert.match(feedback.text, /参考答案/);
    if (practice === 4) assert.equal(board.board[middle][middle], BLACK);
  }
  for (let quiz = 0; quiz < 6; quiz += 1) {
    ids.neutralStudyQuizzes.children[quiz].click();
    const correct = [0, 1, 0, 1, 0, 1][quiz];
    ids.neutralStudyQuestion.children[2 - correct].click();
    assert.equal(feedback.state, 'error');
    ids.neutralStudyQuestion.children[1 + correct].click();
    assert.equal(feedback.state, 'success');
  }
}
neutralLesson.leave();
assert.equal(timers.size, 0);

for (const suffix of ['Content', 'Controls', 'Question', 'PracticePrompt', 'Summary', 'Demos', 'Practices', 'Quizzes']) {
  ids[`valueStudy${suffix}`] = new Element();
}
const valueControls = ids.valueStudyControls;
const valueActions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset']
  .map(action => [action, new Element()]));
for (const [action, button] of Object.entries(valueActions)) button.dataset.action = action;
const valueSize = new Element();
const valueSpeed = new Element();
valueSpeed.value = '5';
const valueSpeedValue = new Element();
valueControls.querySelector = selector => {
  if (selector === '[data-setting="volume"]') return volume;
  if (selector === '[data-setting="speed"]') return valueSpeed;
  if (selector === '[data-speed-value]') return valueSpeedValue;
  if (selector === '[data-setting="board-size"]') return valueSize;
  if (selector === '[data-setting="komi"]') return null;
  return valueActions[selector.match(/data-action="([^"]+)"/)?.[1]];
};
ids.valueStudyContent.querySelectorAll = () => [
  ...ids.valueStudyDemos.children, ...ids.valueStudyPractices.children, ...ids.valueStudyQuizzes.children
];
const valueLesson = createScoreLesson({
  profile: 'valueStudy',
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const valueControl = action => valueControls.listeners.click({ target: { closest: () => valueActions[action] } });
const valueHelp = action => ids.valueStudyContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const valueChangeSize = size => { valueSize.value = String(size); valueSize.listeners.change(); };
valueLesson.enter();
ids.valueStudyDemos.children[0].click();
assert.match(spoken.at(-1).text, /假设相关棋子存活/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
valueLesson.leave();
assert.equal(timers.size, 0);
valueControl('voice');
for (const size of [9, 13, 19]) {
  valueChangeSize(size);
  const middle = Math.floor(size / 2);
  ids.valueStudyDemos.children[0].click();
  const initialBoard = board.board.map(row => [...row]);
  const before = calculateAreaScore(initialBoard, size, new Set(), 0);
  assert.equal(getAreaOwnership(initialBoard, size)[middle][middle - 2], 'neutral');
  valueControl('next');
  assert.equal(board.game.turn, WHITE);
  assert.equal(board.game.history.length, 1);
  const smallBlack = calculateAreaScore(board.board, size, new Set(), 0);
  assert.equal(smallBlack.blackArea - before.blackArea, 1);
  valueControl('next');
  const smallWhite = calculateAreaScore(board.board, size, new Set(), 0);
  assert.equal((smallBlack.blackArea - smallBlack.whiteArea) - (smallWhite.blackArea - smallWhite.whiteArea), 2);

  ids.valueStudyDemos.children[1].click();
  valueControl('next');
  const keyBlack = calculateAreaScore(board.board, size, new Set(), 0);
  assert.equal(keyBlack.blackArea - before.blackArea, 3);
  assert.equal(getAreaOwnership(board.board, size)[middle][middle - 2], BLACK);
  assert.equal(getAreaOwnership(board.board, size)[middle][middle - 1], BLACK);
  valueControl('next');
  const keyWhite = calculateAreaScore(board.board, size, new Set(), 0);
  assert.equal((keyBlack.blackArea - keyBlack.whiteArea) - (keyWhite.blackArea - keyWhite.whiteArea), 4);

  const results = [];
  for (const [turn, moves] of [
    [BLACK, [[middle, middle], [0, middle]]],
    [WHITE, [[middle, middle], [middle, middle - 1]]]
  ]) {
    const game = createGame(size, { board: initialBoard, turn });
    for (const move of moves) assert.equal(playStone(game, ...move), true);
    assert.deepEqual(game.captures, { B: 0, W: 0 });
    results.push(calculateAreaScore(game.board, size, new Set(), 0));
  }
  assert.equal((results[0].blackArea - results[0].whiteArea) - (results[1].blackArea - results[1].whiteArea), 1);
  ids.valueStudyDemos.children[2].click();
  valueControl('next');
  valueControl('next');
  assert.deepEqual(calculateAreaScore(board.board, size, new Set(), 0), results[0]);
  valueControl('next');
  valueControl('next');
  assert.deepEqual(calculateAreaScore(board.board, size, new Set(), 0), results[1]);
  assert.match(ids.valueStudySummary.textContent, /未计算胜负/);

  for (const [practice, point] of [[0, [0, middle]], [1, [middle, middle]], [2, [0, middle]], [3, [middle, middle - 1]]]) {
    ids.valueStudyPractices.children[practice].click();
    valueLesson.handlePoint(size - 1, 0);
    assert.equal(feedback.state, 'error');
    valueHelp('hint');
    assert.ok(feedback.text);
    valueLesson.handlePoint(...point);
    assert.equal(feedback.state, 'success');
    assert.equal(board.board[point[0]][point[1]], practice === 2 ? WHITE : BLACK);
    valueControl('reset');
    valueHelp('answer');
    assert.match(feedback.text, /参考答案/);
    assert.equal(board.board[point[0]][point[1]], practice === 2 ? WHITE : BLACK);
  }
  for (let quiz = 0; quiz < 6; quiz += 1) {
    ids.valueStudyQuizzes.children[quiz].click();
    const correct = [0, 1, 0, 1, 0, 1][quiz];
    ids.valueStudyQuestion.children[2 - correct].click();
    assert.equal(feedback.state, 'error');
    ids.valueStudyQuestion.children[1 + correct].click();
    assert.equal(feedback.state, 'success');
  }
}
valueLesson.leave();
valueLesson.enter();
assert.equal(board.size, 19);
valueLesson.leave();
assert.equal(timers.size, 0);

for (const suffix of ['Content', 'Controls', 'Question', 'PracticePrompt', 'Summary', 'Demos', 'Practices', 'Quizzes']) {
  ids[`initiativeStudy${suffix}`] = new Element();
}
const initiativeControls = ids.initiativeStudyControls;
const initiativeActions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset']
  .map(action => [action, new Element()]));
for (const [action, button] of Object.entries(initiativeActions)) button.dataset.action = action;
const initiativeSize = new Element();
const initiativeSpeed = new Element();
initiativeSpeed.value = '5';
const initiativeSpeedValue = new Element();
initiativeControls.querySelector = selector => {
  if (selector === '[data-setting="volume"]') return volume;
  if (selector === '[data-setting="speed"]') return initiativeSpeed;
  if (selector === '[data-speed-value]') return initiativeSpeedValue;
  if (selector === '[data-setting="board-size"]') return initiativeSize;
  if (selector === '[data-setting="komi"]') return null;
  return initiativeActions[selector.match(/data-action="([^"]+)"/)?.[1]];
};
ids.initiativeStudyContent.querySelectorAll = () => [
  ...ids.initiativeStudyDemos.children, ...ids.initiativeStudyPractices.children, ...ids.initiativeStudyQuizzes.children
];
const initiativeLesson = createScoreLesson({
  profile: 'initiativeStudy',
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const initiativeControl = action => initiativeControls.listeners.click({ target: { closest: () => initiativeActions[action] } });
const initiativeHelp = action => ids.initiativeStudyContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const initiativeChangeSize = size => { initiativeSize.value = String(size); initiativeSize.listeners.change(); };
initiativeLesson.enter();
ids.initiativeStudyDemos.children[0].click();
assert.match(spoken.at(-1).text, /圈出的白子现在有/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
initiativeLesson.leave();
assert.equal(timers.size, 0);
initiativeControl('voice');
for (const size of [9, 13, 19]) {
  initiativeChangeSize(size);
  const middle = Math.floor(size / 2);
  const attack = [middle - 1, middle - 1];
  const connect = [middle, middle];
  const top = [0, middle];
  const bottom = [size - 1, middle];
  const white = [middle, middle - 1];
  ids.initiativeStudyDemos.children[0].click();
  const initial = board.board.map(row => [...row]);
  assert.equal(getGroupInfo(initial, ...white).liberties.length, 2);
  const game = createGame(size, { board: initial, turn: BLACK });
  assert.equal(playStone(game, ...attack), true);
  initiativeControl('next');
  assert.deepEqual(board.board, game.board);
  assert.equal(getGroupInfo(board.board, ...white).liberties.length, 1);
  assert.equal(board.selected.has(attack.join(',')), true);
  assert.equal(playStone(game, ...connect), true);
  initiativeControl('next');
  assert.deepEqual(board.board, game.board);
  assert.ok(getGroupInfo(board.board, ...white).liberties.length > 1);
  assert.equal(game.turn, BLACK);
  assert.equal(playStone(game, ...top), true);
  initiativeControl('next');
  assert.deepEqual(board.board, game.board);

  ids.initiativeStudyDemos.children[1].click();
  const ignored = createGame(size, { board: initial, turn: BLACK });
  assert.equal(playStone(ignored, ...attack), true);
  assert.equal(playStone(ignored, ...top), true);
  initiativeControl('next');
  assert.deepEqual(board.board, ignored.board);
  assert.equal(getGroupInfo(board.board, ...white).liberties.length, 1);
  assert.equal(playStone(ignored, ...connect), true);
  initiativeControl('next');
  assert.deepEqual(board.board, ignored.board);
  assert.equal(board.board[white[0]][white[1]], null);
  assert.equal(ignored.captures[BLACK], 1);

  ids.initiativeStudyDemos.children[2].click();
  const quiet = createGame(size, { board: board.board, turn: BLACK });
  assert.equal(playStone(quiet, ...top), true);
  initiativeControl('next');
  assert.deepEqual(board.board, quiet.board);
  assert.equal(playStone(quiet, ...bottom), true);
  initiativeControl('next');
  assert.deepEqual(board.board, quiet.board);
  assert.equal(quiet.turn, BLACK);

  for (const [practice, point, color] of [
    [0, attack, BLACK], [1, connect, WHITE], [2, connect, BLACK],
    [3, top, BLACK], [4, bottom, WHITE]
  ]) {
    ids.initiativeStudyPractices.children[practice].click();
    initiativeLesson.handlePoint(size - 1, 0);
    assert.equal(feedback.state, 'error');
    initiativeHelp('hint');
    assert.ok(feedback.text);
    initiativeLesson.handlePoint(...point);
    assert.equal(feedback.state, 'success');
    assert.equal(board.board[point[0]][point[1]], color);
    if (practice === 2) assert.equal(board.board[white[0]][white[1]], null);
    initiativeControl('reset');
    initiativeHelp('answer');
    assert.match(feedback.text, /参考答案/);
    assert.equal(board.board[point[0]][point[1]], color);
  }
  for (let quiz = 0; quiz < 7; quiz += 1) {
    ids.initiativeStudyQuizzes.children[quiz].click();
    const correct = [0, 0, 1, 1, 1, 0, 1][quiz];
    ids.initiativeStudyQuestion.children[2 - correct].click();
    assert.equal(feedback.state, 'error');
    ids.initiativeStudyQuestion.children[1 + correct].click();
    assert.equal(feedback.state, 'success');
  }
}
initiativeLesson.leave();
initiativeLesson.enter();
assert.equal(board.size, 19);
initiativeLesson.leave();
assert.equal(timers.size, 0);

for (const suffix of ['Content', 'Controls', 'Question', 'PracticePrompt', 'Summary', 'Demos', 'Practices', 'Quizzes']) {
  ids[`comparisonStudy${suffix}`] = new Element();
}
const comparisonControls = ids.comparisonStudyControls;
const comparisonActions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset']
  .map(action => [action, new Element()]));
for (const [action, button] of Object.entries(comparisonActions)) button.dataset.action = action;
const comparisonSize = new Element();
const comparisonSpeed = new Element();
comparisonSpeed.value = '5';
const comparisonSpeedValue = new Element();
comparisonControls.querySelector = selector => {
  if (selector === '[data-setting="volume"]') return volume;
  if (selector === '[data-setting="speed"]') return comparisonSpeed;
  if (selector === '[data-speed-value]') return comparisonSpeedValue;
  if (selector === '[data-setting="board-size"]') return comparisonSize;
  if (selector === '[data-setting="komi"]') return null;
  return comparisonActions[selector.match(/data-action="([^"]+)"/)?.[1]];
};
ids.comparisonStudyContent.querySelectorAll = () => [
  ...ids.comparisonStudyDemos.children, ...ids.comparisonStudyPractices.children, ...ids.comparisonStudyQuizzes.children
];
const comparisonLesson = createScoreLesson({
  profile: 'comparisonStudy',
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
const comparisonControl = action => comparisonControls.listeners.click({ target: { closest: () => comparisonActions[action] } });
const comparisonHelp = action => ids.comparisonStudyContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const comparisonChangeSize = size => { comparisonSize.value = String(size); comparisonSize.listeners.change(); };
comparisonLesson.enter();
ids.comparisonStudyDemos.children[0].click();
assert.match(spoken.at(-1).text, /假设相关棋子存活/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
comparisonLesson.leave();
assert.equal(timers.size, 0);
comparisonControl('voice');
for (const size of [9, 13, 19]) {
  comparisonChangeSize(size);
  const middle = Math.floor(size / 2);
  const upper = [middle - 2, middle];
  const lower = [middle + 2, middle];
  const upperLeft = [middle - 2, middle - 1];
  const lowerLeft = [middle + 2, middle - 1];
  const lowerRight = [middle + 2, middle + 1];
  const top = [0, middle];
  ids.comparisonStudyDemos.children[0].click();
  const initial = board.board.map(row => [...row]);
  assert.equal(board.selected.has(upper.join(',')), true);
  assert.equal(board.selected.has(lower.join(',')), true);
  const branches = [
    [BLACK, [upper, top]], [WHITE, [upper, upperLeft]],
    [BLACK, [lower, lowerRight]], [WHITE, [lower, lowerLeft]]
  ];
  const outcomes = [];
  for (const [turn, moves] of branches) {
    const game = createGame(size, { board: initial, turn });
    for (const move of moves) assert.equal(playStone(game, ...move), true);
    assert.deepEqual(game.captures, { B: 0, W: 0 });
    const score = calculateAreaScore(game.board, size, new Set(), 0);
    outcomes.push({ board: game.board, diff: score.blackArea - score.whiteArea });
  }
  assert.equal(outcomes[0].diff - outcomes[1].diff, 1);
  assert.equal(outcomes[2].diff - outcomes[3].diff, 2);
  comparisonControl('next');
  comparisonControl('next');
  assert.deepEqual(board.board, outcomes[0].board);
  comparisonControl('next');
  comparisonControl('next');
  assert.deepEqual(board.board, outcomes[1].board);
  assert.match(feedback.text, /相差 1 点/);
  ids.comparisonStudyDemos.children[1].click();
  comparisonControl('next');
  comparisonControl('next');
  assert.deepEqual(board.board, outcomes[2].board);
  comparisonControl('next');
  comparisonControl('next');
  assert.deepEqual(board.board, outcomes[3].board);
  assert.match(feedback.text, /相差 2 点/);
  assert.match(ids.comparisonStudySummary.textContent, /黑减白 = -?\d+.*不计贴目/);

  const orders = [
    [lower, upper, upperLeft, lowerRight],
    [upper, lower, lowerLeft, top]
  ];
  const orderOutcomes = orders.map(moves => {
    const game = createGame(size, { board: initial, turn: BLACK });
    for (const move of moves) assert.equal(playStone(game, ...move), true);
    assert.deepEqual(game.captures, { B: 0, W: 0 });
    const score = calculateAreaScore(game.board, size, new Set(), 0);
    return { board: game.board, diff: score.blackArea - score.whiteArea };
  });
  assert.equal(orderOutcomes[0].diff - orderOutcomes[1].diff, 1);
  ids.comparisonStudyDemos.children[3].click();
  for (let i = 0; i < 4; i += 1) comparisonControl('next');
  assert.deepEqual(board.board, orderOutcomes[0].board);
  for (let i = 0; i < 4; i += 1) comparisonControl('next');
  assert.deepEqual(board.board, orderOutcomes[1].board);
  comparisonControl('next');
  assert.match(feedback.text, /高 1 点/);
  assert.deepEqual(board.board, initial);

  for (const [practice, point, color] of [
    [0, upper, BLACK], [1, upper, WHITE], [2, upperLeft, BLACK],
    [3, lowerRight, WHITE], [4, lowerLeft, BLACK], [5, lower, BLACK]
  ]) {
    ids.comparisonStudyPractices.children[practice].click();
    comparisonLesson.handlePoint(size - 1, 0);
    assert.equal(feedback.state, 'error');
    comparisonHelp('hint');
    assert.ok(feedback.text);
    comparisonLesson.handlePoint(...point);
    assert.equal(feedback.state, 'success');
    assert.equal(board.board[point[0]][point[1]], color);
    comparisonControl('reset');
    comparisonHelp('answer');
    assert.match(feedback.text, /参考答案/);
    assert.equal(board.board[point[0]][point[1]], color);
  }
  for (let quiz = 0; quiz < 7; quiz += 1) {
    ids.comparisonStudyQuizzes.children[quiz].click();
    const correct = [0, 0, 1, 1, 0, 0, 0][quiz];
    ids.comparisonStudyQuestion.children[2 - correct].click();
    assert.equal(feedback.state, 'error');
    ids.comparisonStudyQuestion.children[1 + correct].click();
    assert.equal(feedback.state, 'success');
  }
}
comparisonLesson.leave();
comparisonLesson.enter();
assert.equal(board.size, 19);
comparisonLesson.leave();
assert.equal(timers.size, 0);

for (const suffix of ['Content', 'Controls', 'Question', 'PracticePrompt', 'Summary', 'Demos', 'Practices', 'Quizzes']) {
  ids[`closingStudy${suffix}`] = new Element();
}
const closingControls = ids.closingStudyControls;
const closingActions = Object.fromEntries(['play', 'voice', 'previous', 'next', 'reset', 'pass', 'confirm-score']
  .map(action => [action, new Element()]));
for (const [action, button] of Object.entries(closingActions)) button.dataset.action = action;
const closingSize = new Element();
const closingKomi = new Element();
const closingSpeed = new Element();
closingSpeed.value = '5';
const closingSpeedValue = new Element();
closingControls.querySelector = selector => {
  if (selector === '[data-setting="volume"]') return volume;
  if (selector === '[data-setting="speed"]') return closingSpeed;
  if (selector === '[data-speed-value]') return closingSpeedValue;
  if (selector === '[data-setting="board-size"]') return closingSize;
  if (selector === '[data-setting="komi"]') return closingKomi;
  return closingActions[selector.match(/data-action="([^"]+)"/)?.[1]];
};
ids.closingStudyContent.querySelectorAll = () => [
  ...ids.closingStudyDemos.children, ...ids.closingStudyPractices.children, ...ids.closingStudyQuizzes.children
];
const closingLesson = createScoreLesson({
  profile: 'closingStudy',
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
assert.deepEqual(ids.closingStudyQuizzes.children.map(button => button.textContent), [
  '01 一次停着', '02 两次停着', '03 死棋争议', '04 死棋标记',
  '05 双方面积', '06 中立空点', '07 贴目', '08 提子'
]);
const closingControl = action => closingControls.listeners.click({ target: { closest: () => closingActions[action] } });
const closingHelp = action => ids.closingStudyContent.listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
const closingChangeSize = size => { closingSize.value = String(size); closingSize.listeners.change(); };
const closingChangeKomi = value => { closingKomi.value = String(value); closingKomi.listeners.change(); };
closingLesson.enter();
ids.closingStudyDemos.children[0].click();
assert.match(spoken.at(-1).text, /假设双方都认为可以停着/);
spoken.at(-1).onend();
assert.equal(timers.size, 1);
closingLesson.leave();
assert.equal(timers.size, 0);
closingControl('voice');
for (const size of [9, 13, 19]) {
  closingChangeSize(size);
  const middle = Math.floor(size / 2);
  const dead = [middle, 1];
  ids.closingStudyDemos.children[0].click();
  const initial = board.board.map(row => [...row]);
  assert.deepEqual(getGroupInfo(initial, ...dead).liberties, [{ row: middle + 1, col: 1 }]);
  assert.equal(playStone(createGame(size, { board: initial, turn: WHITE }), middle + 1, 1), false);
  const capture = createGame(size, { board: initial, turn: BLACK });
  assert.equal(playStone(capture, middle + 1, 1), true);
  assert.equal(capture.captures[BLACK], 1);
  closingControl('next');
  assert.equal(board.game.turn, WHITE);
  assert.equal(board.game.consecutivePasses, 1);
  assert.match(feedback.text, /一次停着后还没有进入数子/);
  closingControl('next');
  assert.equal(board.game.scoring, true);
  assert.equal(board.game.history.length, 2);
  assert.match(feedback.text, /双方连续停着后进入数子/);
  closingControl('next');
  assert.equal(board.markedDead.has(dead.join(',')), true);
  assert.equal(ids.closingStudySummary.hidden, true);
  closingControl('next');
  const score = calculateAreaScore(initial, size, new Set([dead.join(',')]), defaultKomi(size));
  assert.match(ids.closingStudySummary.textContent, new RegExp(`白方加 ${defaultKomi(size)} 目`));
  assert.match(feedback.text, new RegExp(`黑方面积 ${score.blackArea} 点，白方面积 ${score.whiteArea} 点`));

  ids.closingStudyPractices.children[0].click();
  assert.equal(closingActions.pass.disabled, false);
  assert.equal(closingActions['confirm-score'].disabled, true);
  closingLesson.handlePoint(...dead);
  assert.equal(feedback.state, 'error');
  closingHelp('answer');
  assert.match(feedback.text, /参考答案.*停着/);
  closingControl('pass');
  assert.match(feedback.text, /黑方已停着/);
  assert.equal(closingActions['confirm-score'].disabled, true);
  closingControl('pass');
  assert.match(feedback.text, /双方连续停着/);
  assert.equal(closingActions.pass.disabled, true);
  closingLesson.handlePoint(0, 0);
  assert.equal(feedback.state, 'error');
  closingLesson.handlePoint(...dead);
  assert.equal(board.markedDead.has(dead.join(',')), true);
  assert.equal(closingActions['confirm-score'].disabled, false);
  closingLesson.handlePoint(...dead);
  assert.equal(board.markedDead.has(dead.join(',')), false);
  assert.equal(closingActions['confirm-score'].disabled, true);
  closingLesson.handlePoint(...dead);
  closingHelp('answer');
  assert.match(feedback.text, /确认数子/);
  closingControl('confirm-score');
  assert.equal(feedback.state, 'success');
  assert.equal(closingActions['confirm-score'].disabled, true);
  assert.match(ids.closingStudySummary.textContent, new RegExp(`白方加 ${defaultKomi(size)} 目`));
  assert.equal(board.markedDead.has(dead.join(',')), true);
  closingControl('reset');
  assert.equal(closingActions.pass.disabled, false);
  assert.equal(closingActions['confirm-score'].disabled, true);
  assert.equal(board.markedDead.size, 0);

  for (const [practice, point, owner] of [
    [1, dead, 'dead'], [2, [0, 0], BLACK], [3, [0, size - 1], WHITE], [4, [0, middle], 'neutral']
  ]) {
    ids.closingStudyPractices.children[practice].click();
    closingLesson.handlePoint(size - 1, middle - 1);
    assert.equal(feedback.state, 'error');
    closingHelp('hint');
    assert.ok(feedback.text);
    closingLesson.handlePoint(...point);
    assert.equal(feedback.state, 'success');
    if (owner === 'dead') assert.equal(board.markedDead.has(point.join(',')), true);
    else assert.equal(board.territory.get(point.join(',')), owner);
    closingControl('reset');
    closingHelp('answer');
    assert.match(feedback.text, /参考答案/);
  }
  for (let quiz = 0; quiz < 8; quiz += 1) {
    ids.closingStudyQuizzes.children[quiz].click();
    const correct = [0, 0, 1, 0, 0, 0, 0, 1][quiz];
    ids.closingStudyQuestion.children[2 - correct].click();
    assert.equal(feedback.state, 'error');
    ids.closingStudyQuestion.children[1 + correct].click();
    assert.equal(feedback.state, 'success');
  }
}
closingChangeKomi(0);
ids.closingStudyDemos.children[2].click();
closingControl('next');
const zeroKomi = calculateAreaScore(board.board, 19, board.markedDead, 0);
assert.match(ids.closingStudySummary.textContent, /白方加 0 目/);
assert.match(feedback.text, zeroKomi.winner ? /方胜/ : /双方和棋/);
closingChangeKomi(7.5);
closingControl('next');
assert.match(ids.closingStudySummary.textContent, /白方加 7\.5 目/);
closingControl('voice');
for (const quiz of ids.closingStudyQuizzes.children) {
  quiz.click();
  const [question, ...answers] = ids.closingStudyQuestion.children;
  assert.equal(spoken.at(-1).text, quizNarration(question.textContent, answers.map(answer => answer.textContent)));
}
closingControl('voice');
closingLesson.leave();
closingLesson.enter();
assert.equal(board.size, 19);
assert.equal(Number(closingKomi.value), 7.5);
closingLesson.leave();
assert.equal(timers.size, 0);

for (const id of ['scoreDemos', 'scorePractices', 'scoreQuizzes']) ids[id].replaceChildren();
let resolveBoard;
let nextBoard = new Promise(resolve => { resolveBoard = resolve; });
const mappedLesson = createScoreLesson({
  loadManualCountBoard: () => nextBoard,
  setBoard: state => { board = state; },
  setFeedback: (text, state) => { feedback = { text, state }; }
});
mappedLesson.enter();
ids.scorePractices.children[1].click();
assert.match(feedback.text, /正在载入/);
help('answer');
assert.match(feedback.text, /正在载入/);
const customBoard = Array.from({ length: 9 }, (_, row) => Array(9).fill(row < 4 ? BLACK : WHITE));
resolveBoard(customBoard);
await new Promise(resolve => setTimeout(resolve, 0));
assert.deepEqual(board.board, customBoard);
mappedLesson.handlePoint(8, 0);
assert.equal(feedback.state, 'error');
mappedLesson.handlePoint(0, 0);
assert.match(feedback.text, /已标记 1 个点/);
help('answer');
assert.match(feedback.text, /黑方 36 点，白方 45 点，中立 0 点/);
assert.equal(board.highlights.intersections.size, 36);
const emptyBoard = Array.from({ length: 9 }, () => Array(9).fill(null));
nextBoard = Promise.resolve(emptyBoard);
await mappedLesson.refreshManualCount();
assert.deepEqual(board.board, emptyBoard);
assert.match(feedback.text, /没有计数点/);
help('answer');
assert.match(feedback.text, /黑方 0 点，白方 0 点，中立 81 点/);
nextBoard = Promise.reject(new Error('测试读取失败'));
await mappedLesson.refreshManualCount();
assert.match(feedback.text, /载入失败.*测试读取失败/);
help('answer');
assert.match(feedback.text, /载入失败/);
nextBoard = Promise.resolve(customBoard);
await mappedLesson.refreshManualCount();
assert.deepEqual(board.board, customBoard);
nextBoard = new Promise(resolve => { resolveBoard = resolve; });
control(actions.reset);
ids.scorePractices.children[0].click();
const otherPracticeBoard = structuredClone(board.board);
resolveBoard(customBoard);
await new Promise(resolve => setTimeout(resolve, 0));
assert.deepEqual(board.board, otherPracticeBoard);
const interactiveRows = [
  'BWW......', 'BBWWW.WBW', '.BBW.WBW.', 'B.BWWBBW.', '.BWWBBWW.',
  '.BWB.BBBW', '.WBBB.BWW', '.WB..BBWB', '.B..BWWW.'
];
const interactiveBoard = interactiveRows.map(row => [...row].map(value => value === '.' ? null : value));
nextBoard = Promise.resolve(interactiveBoard);
ids.scorePractices.children[1].click();
await new Promise(resolve => setTimeout(resolve, 0));
assert.match(ids.scorePracticePrompt.textContent, /B2、B3 白子和 J2、H8 黑子/);
mappedLesson.handlePoint(0, 0);
assert.equal(feedback.state, 'error');
mappedLesson.handlePoint(6, 1);
mappedLesson.handlePoint(7, 1);
mappedLesson.handlePoint(7, 8);
mappedLesson.handlePoint(1, 7);
assert.match(ids.scorePracticePrompt.textContent, /交换 F1/);
for (let step = 0; step < 6; step += 1) help('answer');
assert.match(ids.scorePracticePrompt.textContent, /数子完成/);
help('answer');
assert.equal(ids.scorePracticePrompt.textContent, '数子完成。');
control(actions.reset);
await new Promise(resolve => setTimeout(resolve, 0));
assert.match(ids.scorePracticePrompt.textContent, /死子/);
mappedLesson.leave();
await mappedLesson.refreshManualCount();
assert.deepEqual(board.board, interactiveBoard);
const pendingScore = { group: 'practices:1', number: 2, displayLabel: '新棋局', changed: false };
let scorePreview;
mappedLesson.menuAdapter.setPreview({ restore() {}, show(type, item) { scorePreview = { type, item }; return true; } });
mappedLesson.menuAdapter.setEntries({ demos: [], practices: [pendingScore], quizzes: [] });
assert.match(ids.scorePractices.children[1].children[1].children.at(-1).textContent, /新棋局/);
assert.doesNotMatch(ids.scorePractices.children[0].children[1].children.at(-1).textContent, /新棋局/);
const scoreMenu = ids.scorePractices.children[1];
scoreMenu.children[0].click();
scoreMenu.children[1].children.at(-1).click();
assert.deepEqual(scorePreview, { type: 'practices', item: pendingScore });
console.log('Go score lesson passed: area ownership, dead stones, scoring, all board sizes, demonstrations, practice and quizzes.');
