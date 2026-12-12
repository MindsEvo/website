import test from 'node:test';
import assert from 'node:assert/strict';
import { BLACK, createGame, createGameFromFen, makeMove, RED, toFen, undoMove, redoMove } from '../chinese-chess/core.mjs';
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

test('black-first recording marks an empty red slot and accepts legacy notation', () => {
  const game = createGameFromFen(toFen(createGame()).replace(' w ', ' b '));
  const fen = toFen(game);
  assert.equal(formatRecordedNotation(fen, []), '');
  assert.ok(makeMove(game, { row: 3, col: 0 }, { row: 4, col: 0 }));
  const text = formatRecordedNotation(fen, game.history);
  assert.equal(text, '1. ... 卒一进一');
  assert.deepEqual(buildNotationPlayback(fen, '1. 卒一进一').positions.at(-1), game.board);
  assert.deepEqual(buildNotationPlayback(fen, text).positions.at(-1), game.board);
  assert.throws(() => formatRecordedNotation(toFen(createGame()), game.history), /无法确定|不一致/);
  assert.ok(makeMove(game, { row: 6, col: 0 }, { row: 5, col: 0 }));
  assert.ok(makeMove(game, { row: 0, col: 1 }, { row: 2, col: 2 }));
  assert.equal(formatRecordedNotation(fen, game.history), '1. ... 卒一进一\n2. 兵九进一 马二进三');
  assert.throws(() => buildNotationPlayback(toFen(createGame()), text), /第一回合红方为空/);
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

test('black rook, horse, cannon and pawn rear moves round-trip', () => {
  const cases = [
    { piece: 'r', front: 3, rear: 1, to: { row: 1, col: 5 }, notation: '后车平六' },
    { piece: 'h', front: 4, rear: 1, to: { row: 3, col: 5 }, notation: '后马进六' },
    { piece: 'c', front: 3, rear: 1, to: { row: 1, col: 5 }, notation: '后炮平六' },
    { piece: 'p', front: 4, rear: 1, to: { row: 2, col: 4 }, notation: '后卒进一' }
  ];
  for (const { piece, front, rear, to, notation } of cases) {
    const board = Array.from({ length: 10 }, () => Array(9).fill(null));
    board[0][5] = 'k';
    board[9][3] = 'K';
    board[front][4] = piece;
    board[rear][4] = piece;
    const fen = toFen(createGame({ board, turn: BLACK }));
    const game = createGameFromFen(fen);
    const from = { row: rear, col: 4 };
    assert.ok(makeMove(game, from, to), `${notation} is legal`);
    const text = formatRecordedNotation(fen, game.history);
    assert.equal(text, `1. ... ${notation}`);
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
  assert.equal(formatRecordedNotation(fen, game.history), '1. ... 后马进四');
  for (const text of ['1. 后马进四', '1. （后）马五进四']) {
    const playback = buildNotationPlayback(fen, text);
    assert.deepEqual(playback.moves[0].from, expectedFrom);
    assert.deepEqual(playback.moves[0].to, expectedTo);
  }
});

test('front and rear advisors and elephants round-trip for both sides', () => {
  const cases = [
    { piece: 'A', turn: RED, front: 7, rear: 9, col: 3, to: { row: 8, col: 4 }, frontMove: '前仕退五', rearMove: '后仕进五' },
    { piece: 'a', turn: BLACK, front: 2, rear: 0, col: 3, to: { row: 1, col: 4 }, frontMove: '前士退五', rearMove: '后士进五' },
    { piece: 'E', turn: RED, front: 5, rear: 9, col: 2, to: { row: 7, col: 4 }, frontMove: '前相退五', rearMove: '后相进五' },
    { piece: 'e', turn: BLACK, front: 4, rear: 0, col: 2, to: { row: 2, col: 4 }, frontMove: '前象退五', rearMove: '后象进五' }
  ];
  for (const { piece, turn, front, rear, col, to, frontMove, rearMove } of cases) {
    const board = Array.from({ length: 10 }, () => Array(9).fill(null));
    board[0][4] = 'k';
    board[9][5] = 'K';
    board[front][col] = piece;
    board[rear][col] = piece;
    const fen = toFen(createGame({ board, turn }));
    for (const [row, notation] of [[front, frontMove], [rear, rearMove]]) {
      const game = createGameFromFen(fen);
      const from = { row, col };
      assert.ok(makeMove(game, from, to), `${notation} is legal`);
      assert.equal(formatRecordedNotation(fen, game.history), `1. ${turn === BLACK ? '... ' : ''}${notation}`);
      const playback = buildNotationPlayback(fen, `1. ${notation}`);
      assert.deepEqual(playback.moves[0].from, from);
      assert.deepEqual(playback.moves[0].to, to);
      assert.deepEqual(playback.positions.at(-1), game.board);
      assert.equal(formatSolutionNotation(fen, `1. ${notation} // 棋谱`), `1. ${turn === BLACK ? '... ' : ''}${notation}\n// 棋谱`);
    }
  }
});

test('a rook check followed by rear advisor interposition records and plays back', () => {
  const board = Array.from({ length: 10 }, () => Array(9).fill(null));
  board[0][4] = 'k';
  board[0][3] = 'a';
  board[2][3] = 'a';
  board[6][0] = 'R';
  board[9][4] = 'K';
  const fen = toFen(createGame({ board, turn: RED }));
  const game = createGameFromFen(fen);
  assert.ok(makeMove(game, { row: 6, col: 0 }, { row: 6, col: 4 }));
  assert.ok(makeMove(game, { row: 0, col: 3 }, { row: 1, col: 4 }));
  assert.equal(formatRecordedNotation(fen, game.history), '1. 车九平五 后士进五');
  for (const text of ['1. 车九平五 后士进五', '1. 车九平五 （后）士4进5', '1. 车九平五 士4进5']) {
    const playback = buildNotationPlayback(fen, text);
    assert.deepEqual(playback.moves[1].from, { row: 0, col: 3 });
    assert.deepEqual(playback.moves[1].to, { row: 1, col: 4 });
    assert.deepEqual(playback.positions.at(-1), game.board);
  }
  assert.throws(() => buildNotationPlayback(fen, '1. 车九平五 后士退五'), /无法确定唯一合法走法/);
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
