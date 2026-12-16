import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import * as core from '../chinese-chess/core.mjs';
import { buildNotationPlayback } from '../chinese-chess/shared/notation-playback.mjs';
import { getLessonMoveFeedback } from '../chinese-chess/shared/lesson-move-feedback.mjs';

const source = await readFile(new URL('../chinese-chess/rootgene/rootgene-page.mjs', import.meta.url), 'utf8');
const start = source.indexOf('function exitNotationPlayback(');
const end = source.indexOf('function syncGame(', start);

function editor(text = '1. 兵九进一 卒一进一') {
  const game = core.createGame();
  const timers = new Map();
  const view = {
    hidden: true, children: [], scrollTop: 0, clientHeight: 150,
    replaceChildren() { this.children = []; },
    append(button) { this.children.push(button); },
    querySelectorAll() { return this.children.flatMap(round => round.children.filter(node => node.tagName === 'button')); },
    getBoundingClientRect: () => ({ top: 0 })
  };
  let nextTimer = 0;
  const context = vm.createContext({
    ...core, buildNotationPlayback, game, gameOriginFen: core.toFen(game),
    materialFen: core.toFen(game), draftMaterialFen: '',
    notationPlayback: null, playbackSnapshot: null, playbackStep: 0,
    playbackTimer: undefined, running: false, solutionText: { value: text },
    bankTree: {}, collapseCalls: 0,
    collapsePuzzleBank() { context.collapseCalls += 1; },
    document: {
      getElementById: () => view,
      createElement: tagName => ({
        tagName, children: [], dataset: {},
        append(node) { this.children.push(node); },
        attributes: {}, active: false, offsetHeight: 30,
        classList: { toggle(name, active) { this.active = active; } },
        setAttribute(name, value) { this.attributes[name] = value; },
        addEventListener(event, callback) { this[event] = callback; },
        getBoundingClientRect: () => ({ top: 60 })
      })
    },
    panel: { getSpeed: () => 10 },
    audio: { stop() {}, move() {} },
    clearSelection() {}, renderBoard() {},
    syncGame() { context.board = context.game.board; context.turn = context.game.turn; },
    setStatus(message, state) { context.status = { message, state }; },
    setTimeout(callback, delay) {
      const id = ++nextTimer;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    cancelEngine() {
      timers.delete(context.playbackTimer);
      context.running = false;
    }
  });
  vm.runInContext(source.slice(start, end), context);
  return { context, game, timers, view };
}

test('current move highlights on play, step, reset and click; exiting restores the editor', () => {
  const { context, view } = editor();
  context.handleNotationControl('play');
  assert.equal(context.collapseCalls, 0);
  assert.equal(view.hidden, false);
  assert.equal(context.solutionText.hidden, true);
  const buttons = view.querySelectorAll('button');
  assert.equal(view.children.length, 1);
  assert.equal(view.children[0].children[0].textContent, '1.');
  assert.equal(buttons[0].textContent, '兵九进一');
  assert.equal(buttons[1].textContent, '卒一进一');
  assert.equal(buttons[0].dataset.side, 'red');
  assert.equal(buttons[1].dataset.side, 'black');
  assert.equal(buttons[0].attributes['aria-current'], 'step');
  assert.equal(buttons[1].attributes['aria-current'], 'false');
  context.handleNotationControl('redo');
  assert.equal(buttons[0].attributes['aria-current'], 'false');
  assert.equal(buttons[1].attributes['aria-current'], 'step');
  context.handleNotationControl('reset');
  assert.ok(buttons.every(button => button.attributes['aria-current'] === 'false'));
  buttons[0].click();
  assert.equal(context.playbackStep, 1);
  assert.equal(buttons[0].attributes['aria-current'], 'step');
  context.exitNotationPlayback();
  assert.equal(view.hidden, true);
  assert.equal(context.solutionText.hidden, false);
  assert.equal(context.solutionText.value, '1. 兵九进一 卒一进一');
});

test('play follows notation, finishes and can replay from the beginning', () => {
  const { context, timers } = editor();
  context.handleNotationControl('play');
  assert.equal(context.playbackStep, 1);
  assert.equal(context.running, true);
  assert.equal(context.game.board[5][0], 'P');
  const timer = [...timers.values()][0];
  assert.equal(timer.delay, 600);
  timer.callback();
  assert.equal(context.playbackStep, 2);
  assert.equal(context.running, false);
  assert.equal(context.game.board[4][0], 'p');
  context.handleNotationControl('play');
  assert.equal(context.playbackStep, 1);
  assert.equal(context.running, true);
});

test('pause, previous, next and reset work without engine requests', () => {
  const { context, timers } = editor();
  context.handleNotationControl('play');
  context.handleNotationControl('play');
  assert.equal(context.running, false);
  assert.equal(timers.size, 0);
  context.handleNotationControl('undo');
  assert.equal(context.playbackStep, 0);
  context.handleNotationControl('redo');
  assert.equal(context.playbackStep, 1);
  context.handleNotationControl('redo');
  assert.equal(context.playbackStep, 2);
  context.handleNotationControl('reset');
  assert.equal(context.playbackStep, 0);
});

test('exiting playback restores the exact original game and its history', () => {
  const { context, game, timers } = editor();
  core.makeMove(game, { row: 6, col: 2 }, { row: 5, col: 2 });
  const before = core.toFen(game);
  context.handleNotationControl('play');
  assert.notEqual(context.game, game);
  context.exitNotationPlayback();
  assert.equal(context.game, game);
  assert.equal(core.toFen(game), before);
  assert.equal(game.history.length, 1);
  assert.equal(context.playbackSnapshot, null);
  assert.equal(timers.size, 0);
});

test('malformed notation reports an error without altering the board', () => {
  const { context, game, timers } = editor('bad notation');
  context.handleNotationControl('play');
  assert.equal(context.game, game);
  assert.equal(context.playbackSnapshot, null);
  assert.equal(context.status.state, 'error');
  assert.match(context.status.message, /棋谱无法播放/);
  assert.equal(timers.size, 0);
});

test('recorded draft and black-first notation use their own starting FEN', () => {
  const { context } = editor('1. 卒一进一');
  context.draftMaterialFen = core.toFen(core.createGame({ turn: core.BLACK }));
  context.handleNotationControl('play');
  assert.equal(context.playbackStep, 1);
  assert.equal(context.game.board[4][0], 'p');
  assert.equal(context.game.turn, core.RED);
  assert.equal(context.running, false);
});

test('changed first mover overrides the previously loaded material FEN', () => {
  const { context, view } = editor('1. ... 卒一进一');
  context.gameOriginFen = core.toFen(core.createGame({ turn: core.BLACK }));
  context.handleNotationControl('redo');
  assert.equal(context.playbackStep, 1);
  assert.equal(context.game.board[4][0], 'p');
  assert.equal(view.children[0].children[1].textContent, '—');
  assert.equal(view.querySelectorAll('button')[0].dataset.side, 'black');
});

test('switching all editor play modes and board sides preserves the current turn', () => {
  const { context } = editor();
  const start = source.indexOf('function switchMode(');
  const end = source.indexOf('function handleControl(', start);
  vm.runInContext(source.slice(start, end), context);
  context.panel.getSide = () => 'black';
  context.panel.setMode = () => {};
  context.renderPlayStatus = () => {};
  const requestedTurns = [];
  context.continueEngine = () => requestedTurns.push(context.game.turn);
  context.game = core.createGame({ turn: core.BLACK });
  for (const mode of ['manual', 'human-ai', 'ai-ai']) {
    context.switchMode(mode);
    assert.equal(context.game.turn, core.BLACK);
  }
  context.panel.getSide = () => 'red';
  context.switchMode('human-ai');
  assert.equal(context.game.turn, core.BLACK);
  assert.deepEqual(requestedTurns, [core.BLACK, core.BLACK, core.BLACK, core.BLACK]);
});

test('switching modes after a perpetual check preserves the recording and explains the terminal position', () => {
  const { context } = editor();
  const parsed = core.parseFen('2raka3/3R3R1/4C4/9/9/2B6/4p4/6h2/1r2A4/c2K1A3 b - - 0 1');
  const game = core.createGame(parsed);
  const cycle = [
    [[8, 1], [9, 1]], [[9, 3], [8, 3]],
    [[9, 1], [8, 1]], [[8, 3], [9, 3]]
  ];
  for (let repetition = 0; repetition < 2; repetition += 1) {
    for (const [from, to] of cycle) {
      assert.equal(core.makeMove(game, { row: from[0], col: from[1] }, { row: to[0], col: to[1] }), true);
    }
  }
  assert.equal(core.makeMove(game, { row: 8, col: 1 }, { row: 9, col: 1 }), true);
  assert.equal(core.getGameStatus(game).reason, 'perpetual-check');
  context.game = game;
  context.turn = game.turn;
  context.recording = true;
  context.engineThinking = false;
  context.loadingPuzzle = false;
  context.getLessonMoveFeedback = getLessonMoveFeedback;
  context.panel.getSide = () => 'red';
  context.panel.setMode = mode => { context.activeMode = mode; };
  context.requestEngineMove = () => { throw new Error('terminal game must not request an engine move'); };
  vm.runInContext(source.slice(source.indexOf('function switchMode('), source.indexOf('function handleControl(')), context);
  vm.runInContext(source.slice(source.indexOf('function renderPlayStatus('), source.indexOf('function handlePlaySquare(')), context);
  vm.runInContext(source.slice(source.indexOf('function continueEngine('), source.indexOf('async function requestEngineMove(')), context);
  const before = core.toFen(game);
  for (const mode of ['human-ai', 'manual', 'ai-ai']) {
    context.switchMode(mode);
    assert.equal(context.activeMode, mode);
    assert.equal(context.recording, true);
    assert.equal(core.toFen(game), before);
    assert.equal(game.history.length, 9);
    assert.match(context.status.message, /黑方因长将判负，红方获胜/);
    assert.match(context.status.message, /切换模式不会继续对局；请上一步（必要时多退几步）或重置/);
    assert.doesNotMatch(context.status.message, /黑方走棋/);
  }
  assert.equal(core.undoMove(game), true);
  context.turn = game.turn;
  context.renderPlayStatus();
  assert.doesNotMatch(context.status.message, /棋局已结束/);
});
