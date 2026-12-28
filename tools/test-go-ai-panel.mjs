import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

class Element {
  constructor() {
    this.children = [];
    this.listeners = {};
    this.style = { setProperty() {} };
    this.classList = { add() {}, toggle() {} };
    this.value = '';
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this.textContent = '';
    this.attributes = {};
  }
  addEventListener(type, handler) { this.listeners[type] = handler; }
  dispatch(type) { this.listeners[type]?.({ target: this }); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  querySelector() { return this.icon ||= new Element(); }
}

const elements = new Map();
const element = id => {
  if (!elements.has(id)) elements.set(id, new Element());
  return elements.get(id);
};
const html = await readFile(new URL('../go/play/index.html', import.meta.url), 'utf8');
assert.doesNotMatch(html, /bankPrepareRecord/);
assert.match(html, /<summary>题库解说<\/summary>/);
assert.doesNotMatch(html, /bankRecordText/);
assert.doesNotMatch(html, /本地围棋引擎|学习与练习|选择题目后加载初始局面|当前版本/);
assert.doesNotMatch(html, /思考量是搜索上限而非段位/);
const management = html.match(/<section class="info-section game-management"[\s\S]*?<\/section>/)?.[0];
assert.ok(management);
for (const id of ['boardSizeSelect', 'komiSelect', 'importTurnSelect', 'turnIndicator', 'passButton', 'blackCaptures', 'whiteCaptures']) {
  assert.ok(management.includes(`id="${id}"`), `${id} should be in game management`);
}
assert.match(management, /<h2>棋局管理<\/h2>/);
assert.doesNotMatch(management, /<h2>提子<\/h2>/);
assert.ok(management.indexOf('id="passButton"') < management.indexOf('id="turnIndicator"'));
assert.match(management, /id="passButton"[^>]*>\s*<span>停着<\/span>\s*<\/button>/);
assert.doesNotMatch(html, /中国规则 · 数子法|id="scoringInstructions"/);
assert.doesNotMatch(html, /id="scoreResult"/);
for (const id of ['humanAiEffort', 'blackAiEffort', 'whiteAiEffort']) {
  const options = html.match(new RegExp(`<select id="${id}"[^>]*>(.*?)</select>`))?.[1];
  const selected = options?.match(/<option value="([^"]+)" selected>/)?.[1];
  assert.equal(selected, 'thorough', `${id} should default to the highest search setting`);
  element(id).value = selected;
}
globalThis.document = {
  body: new Element(),
  getElementById: element,
  createElement: () => new Element(),
  createElementNS: () => new Element()
};
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.Audio = class { play() { return Promise.resolve(); } };
const timers = new Map();
const timerDelays = new Map();
const windowListeners = {};
let nextTimer = 0;
globalThis.window = {
  location: { search: '', origin: 'http://localhost' },
  addEventListener(type, handler) { windowListeners[type] = handler; },
  setTimeout(callback, delay = 0) { const id = ++nextTimer; timers.set(id, callback); timerDelays.set(id, delay); return id; },
  clearTimeout(id) { timers.delete(id); timerDelays.delete(id); },
  confirm: () => true
};
window.parent = window;
const spoken = [];
globalThis.SpeechSynthesisUtterance = class {
  constructor(text) { this.text = text; }
};
window.SpeechSynthesisUtterance = globalThis.SpeechSynthesisUtterance;
window.speechSynthesis = { speak(utterance) { spoken.push(utterance.text); }, cancel() {} };

let worker;
globalThis.Worker = class {
  constructor() { worker = this; this.requests = []; }
  postMessage(message) {
    if (message.type === 'katago:init') {
      queueMicrotask(() => this.onmessage({ data: { type: 'katago:init_result', ok: true, backend: 'test' } }));
    } else if (message.type === 'katago:analyze') {
      this.requests.push(message);
    } else if (message.type === 'katago:cancel') {
      this.requests.find(request => request.id === message.id).canceled = true;
    }
  }
  respond(request, analysis, type = 'katago:analyze_result') {
    this.onmessage({ data: { type, id: request.id, ok: true, analysis } });
  }
};

const flush = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };
const select = (id, value) => { element(id).value = value; element(id).dispatch('change'); };
const result = (x, y, rate = 0.6) => ({
  rootWinRate: rate, rootScoreLead: 1.5, rootVisits: 24,
  moves: [{ x, y, visits: 20, order: 0 }]
});
await import('../go/play/play.mjs');
assert.equal(element('gameModeTitle').textContent, '对弈练习');
assert.equal(element('turnText').textContent, '行棋');
assert.equal(element('turnIndicator').attributes['aria-label'], '黑方行棋');
assert.match(element('turnStone').className, /black-stone/);
assert.equal(element('gameStatus').textContent, '');
assert.equal(element('aiPanel').hidden, true);
assert.equal(element('aiRunButton').hidden, false);
assert.equal(element('aiRunButton').disabled, true);

element('humanAiModeButton').dispatch('click');
await flush();
const firstReview = worker.requests.at(-1);
assert.equal(element('aiEngineStatus').textContent, '');
assert.equal(element('analysisStatus').textContent, '');
assert.doesNotMatch(element('ruleNote').textContent, /小型验证模型|test/);
assert.equal(firstReview.visits, 128);
assert.equal(firstReview.maxTimeMs, 3600);
worker.respond(firstReview, result(0, 0));
await flush();
assert.equal(element('aiEngineStatus').textContent, '');
assert.equal(element('analysisStatus').textContent, '');
element('reanalyzeButton').dispatch('click');
await flush();
const secondReview = worker.requests.at(-1);
worker.onmessage({ data: { type: 'katago:analyze_result', id: secondReview.id, ok: false, error: '测试错误' } });
await flush();
assert.equal(element('analysisStatus').textContent, '分析失败：测试错误');
element('reanalyzeButton').dispatch('click');
await flush();
assert.equal(element('analysisStatus').textContent, '');
const thirdReview = worker.requests.at(-1);
select('humanAiEffort', 'quick');
await flush();
assert.equal(thirdReview.canceled, true);
select('humanColorSelect', 'W');
await flush();
const opening = worker.requests.at(-1);
assert.equal(opening.currentPlayer, 'black');
assert.equal(opening.visits, 32);
worker.respond(opening, result(0, 0));
await flush();
assert.equal(element('moveCount').textContent, '1 手');
assert.equal(element('turnText').textContent, '行棋');
assert.equal(element('turnIndicator').attributes['aria-label'], '白方行棋');
assert.match(element('turnStone').className, /white-stone/);

const review = worker.requests.at(-1);
worker.respond(review, result(1, 0, 0.55), 'katago:analyze_update');
assert.equal(element('analysisWinRate').textContent, '55.0%');
assert.equal(element('analysisCandidates').hidden, true);
element('goBoard').children[2].dispatch('click');
await flush();
assert.equal(review.canceled, true);
assert.equal(element('analysisWinRate').textContent, '—');
worker.respond(review, result(1, 0, 0.99), 'katago:analyze_update');
assert.equal(element('analysisWinRate').textContent, '—');

element('undoButton').dispatch('click');
await flush();
element('undoButton').dispatch('click');
await flush();
assert.equal(element('moveCount').textContent, '0 手');
assert.equal(element('humanAiResume').hidden, false);
element('redoButton').dispatch('click');
await flush();
assert.equal(element('moveCount').textContent, '1 手');
assert.equal(element('turnIndicator').attributes['aria-label'], '白方行棋');

select('boardSizeSelect', '13');
await flush();
assert.equal(worker.requests.at(-1).board.length, 13);
assert.equal(worker.requests.at(-1).currentPlayer, 'black');
element('resetButton').dispatch('click');
await flush();
assert.equal(worker.requests.at(-2).canceled, true);
assert.equal(worker.requests.at(-1).currentPlayer, 'black');

element('aiAiModeButton').dispatch('click');
await flush();
worker.respond(worker.requests.at(-1), result(1, 0));
await flush();
assert.equal(element('aiEngineStatus').textContent, '');
assert.equal(element('analysisStatus').textContent, '');
select('blackAiEffort', 'quick');
select('whiteAiEffort', 'thorough');
await flush();
element('aiRunButton').dispatch('click');
await flush();
const black = worker.requests.at(-1);
assert.equal(black.currentPlayer, 'black');
assert.equal(black.visits, 32);
worker.respond(black, result(0, 0));
await flush();
const continueGame = [...timers.values()].at(-1);
assert.ok(continueGame);
continueGame();
await flush();
const white = worker.requests.at(-1);
assert.equal(white.currentPlayer, 'white');
assert.equal(white.visits, 128);
element('aiRunButton').dispatch('click');
await flush();
assert.equal(white.canceled, true);
assert.equal(element('gameStatus').textContent, 'AI 对弈已暂停');
const pausedReview = worker.requests.at(-1);
worker.respond(pausedReview, result(1, 0, 0.7), 'katago:analyze_update');
assert.equal(element('analysisWinRate').textContent, '70.0%');
element('aiRunButton').dispatch('click');
await flush();
assert.equal(pausedReview.canceled, true);
assert.equal(element('analysisWinRate').textContent, '—');
const runningBeforeLoad = worker.requests.at(-1);
const aiBoard = Array.from({ length: 13 }, () => Array(13).fill(null));
aiBoard[6][6] = 'B';
const aiLoad = { board: aiBoard, label: 'AI 验证局面', loaded: false };
window.confirm = () => false;
windowListeners['go-bank-load-position']({ detail: aiLoad });
assert.equal(aiLoad.loaded, false);
assert.notEqual(runningBeforeLoad.canceled, true);
window.confirm = () => true;
windowListeners['go-bank-load-position']({ detail: aiLoad });
assert.equal(aiLoad.loaded, true);
assert.equal(runningBeforeLoad.canceled, true);
assert.equal(element('manualModeButton').attributes['aria-pressed'], 'true');
assert.equal(element('bankExplanation').textContent, '暂无解说。');

element('manualModeButton').dispatch('click');
select('boardSizeSelect', '9');
element('resetButton').dispatch('click');
const point = (row, col) => element('goBoard').children[1 + row * 9 + col];
const displayedNumber = (row, col) => point(row, col).children
  .find(child => child.className?.startsWith('stone-move-number'))?.textContent;
point(0, 1).dispatch('click');
point(0, 0).dispatch('click');
assert.equal(displayedNumber(0, 1), undefined);
element('moveNumbersButton').dispatch('click');
assert.equal(element('moveNumbersButton').attributes['aria-pressed'], 'true');
assert.equal(displayedNumber(0, 1), '1');
assert.equal(displayedNumber(0, 0), '2');
point(1, 0).dispatch('click');
assert.equal(displayedNumber(0, 0), undefined);
assert.equal(displayedNumber(1, 0), '3');
assert.equal(element('blackCaptures').textContent, 1);
assert.equal(element('whiteCaptures').textContent, 0);
element('passButton').dispatch('click');
point(0, 0).dispatch('click');
assert.equal(displayedNumber(0, 0), '5');
assert.match(point(0, 0).attributes['aria-label'], /第 5 手/);
element('undoButton').dispatch('click');
assert.equal(displayedNumber(0, 0), undefined);
element('redoButton').dispatch('click');
assert.equal(displayedNumber(0, 0), '5');
element('passButton').dispatch('click');
element('passButton').dispatch('click');
assert.equal(element('turnText').textContent, '终局数子');
assert.equal(element('turnStone').hidden, true);
assert.equal(element('turnIndicator').attributes['aria-label'], '终局数子');
point(0, 0).dispatch('click');
assert.equal(displayedNumber(0, 0), '5');
assert.ok(point(0, 0).children.some(child => child.className === 'dead-mark'));
element('moveNumbersButton').dispatch('click');
assert.equal(element('moveNumbersButton').attributes['aria-pressed'], 'false');
assert.equal(displayedNumber(0, 0), undefined);
element('moveNumbersButton').dispatch('click');
assert.equal(displayedNumber(0, 0), '5');
element('confirmScoreButton').dispatch('click');
assert.equal(element('turnText').textContent, '本局已结束');
assert.equal(element('turnIndicator').attributes['aria-label'], '本局已结束');
assert.equal(element('scorePanel').hidden, false);
assert.match(element('ruleNote').textContent, /方胜|和棋/);
element('resetButton').dispatch('click');
assert.equal(displayedNumber(0, 0), undefined);
assert.equal(element('turnText').textContent, '行棋');
assert.equal(element('turnStone').hidden, false);

element('resetButton').dispatch('click');
point(0, 0).dispatch('click');
const board = Array.from({ length: 9 }, () => Array(9).fill(null));
board[4][4] = 'B';
const bankLoad = { board, label: '一颗棋子的气', explanation: '题库解说', loaded: false,
  record: { moves: [{ color: 'B', row: 0, col: 0, pass: false }, { color: 'W', pass: true }] } };
window.confirm = () => false;
windowListeners['go-bank-load-position']({ detail: bankLoad });
assert.equal(bankLoad.loaded, false);
assert.match(point(0, 0).attributes['aria-label'], /黑棋/);
window.confirm = () => true;
windowListeners['go-bank-load-position']({ detail: bankLoad });
assert.equal(bankLoad.loaded, true);
assert.equal(element('aiRunButton').hidden, false);
assert.equal(element('aiRunButton').disabled, false);
assert.match(point(4, 4).attributes['aria-label'], /黑棋/);
assert.match(point(0, 0).attributes['aria-label'], /空位/);
assert.equal(element('moveCount').textContent, '2 手（棋谱）');
assert.equal(element('manualModeButton').attributes['aria-pressed'], 'true');
assert.equal(element('bankExplanation').textContent, '题库解说');
assert.equal(element('moveList').children[0].children[2].textContent, 'A 9');
assert.equal(element('moveList').children[1].children[2].textContent, '停着');
element('aiRunButton').dispatch('click');
assert.equal(element('moveCount').textContent, '1 手');
assert.equal(element('moveList').children[0].children[2].textContent, 'A 9');
assert.match(point(0, 0).attributes['aria-label'], /黑棋/);
assert.equal(element('aiRunButton').title, '暂停棋谱自动播放');
const playbackTimer = [...timerDelays].find(([, delay]) => delay === 700)?.[0];
assert.ok(playbackTimer);
const playNextMove = timers.get(playbackTimer);
timers.delete(playbackTimer);
timerDelays.delete(playbackTimer);
playNextMove();
assert.equal(element('moveCount').textContent, '2 手');
assert.equal(element('moveList').children[1].children[2].textContent, '停着');
assert.equal(element('aiRunButton').title, '自动播放棋谱');
assert.match(element('ruleNote').textContent, /自动播放完成/);
element('undoButton').dispatch('click');
assert.equal(element('moveCount').textContent, '1 手');
element('undoButton').dispatch('click');
assert.equal(element('moveCount').textContent, '2 手（棋谱）');
element('resetButton').dispatch('click');
assert.equal(element('moveCount').textContent, '2 手（棋谱）');
point(0, 0).dispatch('click');
assert.equal(element('moveCount').textContent, '1 手');
element('resetButton').dispatch('click');
assert.match(point(4, 4).attributes['aria-label'], /黑棋/);
assert.match(point(0, 0).attributes['aria-label'], /空位/);
select('importTurnSelect', 'W');
assert.equal(element('moveCount').textContent, '0 手');
element('resetButton').dispatch('click');
assert.equal(element('turnIndicator').attributes['aria-label'], '白方行棋');
assert.match(point(4, 4).attributes['aria-label'], /黑棋/);
select('boardSizeSelect', '13');
element('resetButton').dispatch('click');
assert.match(element('ruleNote').textContent, /黑棋先行/);

const scoringBoard = [
  '.B...BBBW', 'B.BB.BBWW', 'BBBWBBBBW', 'BBBW.BWWW', 'B..BBBW.W',
  'BBBBWWWBW', '..BBBWWWW', '..BWWW.WW', 'BBBBW.W.W'
].map(row => [...row].map(stone => stone === '.' ? null : stone));
const scoringLoad = { board: scoringBoard, label: '死棋检查', komi: 3.5, loaded: false };
windowListeners['go-bank-load-position']({ detail: scoringLoad });
assert.equal(scoringLoad.loaded, true);
assert.doesNotMatch(point(2, 3).attributes['aria-label'], /仅剩一气/);
element('passButton').dispatch('click');
element('passButton').dispatch('click');
assert.equal(element('scoringHint').hidden, false);
assert.match(point(2, 3).attributes['aria-label'], /仅剩一气/);
assert.match(point(3, 3).attributes['aria-label'], /仅剩一气/);
assert.match(point(5, 7).attributes['aria-label'], /仅剩一气/);
assert.doesNotMatch(point(0, 5).attributes['aria-label'], /仅剩一气/);
point(5, 7).dispatch('click');
assert.match(point(5, 7).attributes['aria-label'], /标记为死棋/);
assert.doesNotMatch(point(5, 7).attributes['aria-label'], /仅剩一气/);
assert.match(point(2, 3).attributes['aria-label'], /仅剩一气/);
point(2, 3).dispatch('click');
assert.match(point(3, 3).attributes['aria-label'], /标记为死棋/);
assert.doesNotMatch(point(3, 3).attributes['aria-label'], /仅剩一气/);
assert.equal(element('scoringHint').hidden, true);
assert.equal(element('blackAreaScore').textContent, '51 目');
point(3, 3).dispatch('click');
assert.equal(element('scoringHint').hidden, false);
assert.match(point(2, 3).attributes['aria-label'], /仅剩一气/);
element('moveNumbersButton').dispatch('click');
assert.match(point(2, 3).attributes['aria-label'], /仅剩一气/);
element('confirmScoreButton').dispatch('click');
assert.equal(element('scoringHint').hidden, true);
assert.match(element('ruleNote').textContent, /黑方胜 12\.5 目/);
assert.doesNotMatch(point(2, 3).attributes['aria-label'], /仅剩一气/);
assert.match(spoken.at(-1), /如有争议或遗漏标记死棋，可以点击悔棋，继续对弈/);

for (const size of [13, 19]) {
  const largeBoard = Array.from({ length: size }, () => Array(size).fill(null));
  largeBoard[0][0] = 'W';
  largeBoard[0][1] = 'B';
  const largeLoad = { board: largeBoard, label: `${size}路死棋检查`, loaded: false };
  windowListeners['go-bank-load-position']({ detail: largeLoad });
  assert.equal(largeLoad.loaded, true);
  element('passButton').dispatch('click');
  element('passButton').dispatch('click');
  assert.match(element('goBoard').children[1].attributes['aria-label'], /仅剩一气/);
  element('resumeGameButton').dispatch('click');
  assert.doesNotMatch(element('goBoard').children[1].attributes['aria-label'], /仅剩一气/);
}

console.log('Go AI panel passed: search settings, white opening, undo, cancellation, stale analysis and AI-AI.');
console.log('Go move numbers passed: toggle, captures, replayed points, passes, undo, redo and scoring.');
console.log('Go bank position passed: confirmation, loading, reset, turn and size change.');
