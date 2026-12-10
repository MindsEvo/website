import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, createGameFromFen, makeMove, RED, toFen, undoMove, redoMove } from '../chinese-chess/core.mjs';
import { formatRecordedNotation, formatSolutionNotation } from '../chinese-chess/shared/recorded-notation.mjs';
import { buildNotationPlayback } from '../chinese-chess/shared/notation-playback.mjs';
import { readFileSync } from 'node:fs';

test('recorded pawn, horse, elephant and cannon moves round-trip exactly', () => {
  const game = createGame();
  const fen = toFen(game);
  const moves = [[6, 0, 5, 0], [3, 0, 4, 0], [9, 1, 7, 2], [0, 1, 2, 2], [9, 2, 7, 4], [0, 2, 2, 4], [7, 1, 8, 1]];
  for (const [r1, c1, r2, c2] of moves) {
    assert.ok(makeMove(game, { row: r1, col: c1 }, { row: r2, col: c2 }));
  }
  const text = formatRecordedNotation(fen, game.history);
  assert.equal(text, '1. 兵九进一 卒一进一\n2. 马八进七 马二进三\n3. 相七进五 象三进五\n4. 炮八退一');
  assert.match(text, /马八进七/);
  assert.match(text, /相七进五/);
  const parsed = buildNotationPlayback(fen, text);
  assert.deepEqual(parsed.positions.at(-1), game.board);
  undoMove(game);
  assert.equal(buildNotationPlayback(fen, formatRecordedNotation(fen, game.history)).moves.length, 6);
  redoMove(game);
  assert.equal(formatRecordedNotation(fen, game.history), text);
});

test('black-first recording and empty recording are valid without ellipsis markers', () => {
  const game = createGameFromFen(toFen(createGame()).replace(' w ', ' b '));
  const fen = toFen(game);
  assert.equal(formatRecordedNotation(fen, []), '');
  assert.ok(makeMove(game, { row: 3, col: 0 }, { row: 4, col: 0 }));
  const text = formatRecordedNotation(fen, game.history);
  assert.equal(text, '1. 卒一进一');
  assert.deepEqual(buildNotationPlayback(fen, text).positions.at(-1), game.board);
  assert.throws(() => formatRecordedNotation(toFen(createGame()), game.history), /无法确定|不一致/);
  assert.ok(makeMove(game, { row: 6, col: 0 }, { row: 5, col: 0 }));
  assert.ok(makeMove(game, { row: 0, col: 1 }, { row: 2, col: 2 }));
  assert.equal(formatRecordedNotation(fen, game.history), '1. 卒一进一\n2. 兵九进一 马二进三');
});

test('existing per-move notation normalizes to rounds and retains comments', () => {
  const fen = toFen(createGame());
  const text = '# 起始局面\n1. 兵九进一 // 红兵\n2. 卒一进一\n3. 马八进七\n# END';
  const expected = '# 起始局面\n1. 兵九进一 卒一进一\n// 红兵\n2. 马八进七\n# END';
  assert.equal(formatSolutionNotation(fen, text), expected);
  assert.equal(formatSolutionNotation(fen, expected), expected);
  assert.deepEqual(buildNotationPlayback(fen, expected), buildNotationPlayback(fen, text));
});

test('historical counter-pawn score accepts rear horse notation', () => {
  const base = new URL('../chinese-chess/bank/opening/classic/duibing/', import.meta.url);
  const score = readFileSync(new URL('solutions/oc_duibing_elephant_003-1.txt', base), 'utf8');
  const fen = readFileSync(new URL('fen/oc_duibing_elephant_003.fen', base), 'utf8');
  const playback = buildNotationPlayback(fen, score);
  assert.equal(playback.moves.length, 24);
  assert.equal(playback.moves.at(-1).notation, '后马进9');
  assert.deepEqual(playback.moves.at(-1).to, { row: 1, col: 8 });
});

test('recorded notation disambiguates same-file rooks, horses, cannons and pawns', () => {
  const cases = [
    { piece: 'R', front: 6, rear: 8, to: { row: 8, col: 3 }, notation: '后车平六' },
    { piece: 'H', front: 5, rear: 8, to: { row: 6, col: 3 }, notation: '后马进六' },
    { piece: 'C', front: 6, rear: 8, to: { row: 8, col: 3 }, notation: '后炮平六' },
    { piece: 'P', front: 5, rear: 8, to: { row: 7, col: 4 }, notation: '后兵进一' }
  ];
  for (const { piece, front, rear, to, notation } of cases) {
    const board = Array.from({ length: 10 }, () => Array(9).fill(null));
    board[0][5] = 'k';
    board[9][3] = 'K';
    board[front][4] = piece;
    board[rear][4] = piece;
    const fen = toFen(createGame({ board, turn: RED }));
    const game = createGameFromFen(fen);
    const from = { row: rear, col: 4 };
    assert.ok(makeMove(game, from, to), `${piece}: test move is legal`);
    const text = formatRecordedNotation(fen, game.history);
    assert.equal(text, `1. ${notation}`);
    const playback = buildNotationPlayback(fen, text);
    assert.deepEqual(playback.moves[0].from, from);
    assert.deepEqual(playback.moves[0].to, to);
  }
});

test('accepts explicit rear-piece notation with or without a source file', () => {
  const fen = '5k3/4h4/9/9/4h4/9/9/9/9/3K5 b - - 0 1';
  const expectedFrom = { row: 1, col: 4 };
  const expectedTo = { row: 3, col: 3 };
  const game = createGameFromFen(fen);
  assert.ok(makeMove(game, expectedFrom, expectedTo));
  assert.equal(formatRecordedNotation(fen, game.history), '1. 后马进四');
  for (const text of ['1. 后马进四', '1. （后）马五进四']) {
    const playback = buildNotationPlayback(fen, text);
    assert.deepEqual(playback.moves[0].from, expectedFrom);
    assert.deepEqual(playback.moves[0].to, expectedTo);
  }
});

test('route-qualified pawn notation selects the intended duplicate file', () => {
  const board = Array.from({ length: 10 }, () => Array(9).fill(null));
  board[0][5] = 'k';
  board[9][3] = 'K';
  for (const col of [1, 4]) {
    board[5][col] = 'P';
    board[6][col] = 'P';
  }
  const fen = toFen(createGame({ board, turn: RED }));
  const game = createGameFromFen(fen);
  const from = { row: 5, col: 4 };
  const to = { row: 4, col: 4 };
  assert.ok(makeMove(game, from, to));
  const text = formatRecordedNotation(fen, game.history);
  assert.equal(text, '1. 五路前兵进一');
  const playback = buildNotationPlayback(fen, text);
  assert.deepEqual(playback.moves[0].from, from);
  assert.deepEqual(playback.moves[0].to, to);
  assert.throws(() => buildNotationPlayback(fen, '1. 前兵进一'), /无法唯一确定/);
});

test('solution comments remain attached to rounds with prefixed move notation', () => {
  const board = Array.from({ length: 10 }, () => Array(9).fill(null));
  board[0][5] = 'k';
  board[9][3] = 'K';
  board[6][4] = 'R';
  board[8][4] = 'R';
  board[1][0] = 'p';
  const fen = toFen(createGame({ board, turn: RED }));
  const text = '1. 前车进一 卒一进一 // both sides moved\n2. 后车平六';
  assert.equal(formatSolutionNotation(fen, text), '1. 前车进一 卒一进一\n// both sides moved\n2. 后车平六');
});
