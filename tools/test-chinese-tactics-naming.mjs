import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { BLACK, createGameFromFen, getLegalMoves, makeMove, RED } from '../chinese-chess/core.mjs';
import { selectTacticsPuzzles, selectTacticsPuzzlesForSection } from '../chinese-chess/academy/tactics/tactics-catalog.mjs';
import { notationContent } from '../chinese-chess/shared/notation-playback.mjs';

const bank = new URL('../chinese-chess/bank/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', bank), 'utf8'));
const puzzles = manifest.categories.filter(category => category.family === 'tactics')
  .flatMap(category => category.items);
assert.ok(puzzles.length > 0);
assert.equal(new Set(puzzles.map(puzzle => puzzle.id)).size, puzzles.length);
for (const puzzle of puzzles) {
  assert.match(puzzle.id, /^(tac|comp)_[\p{L}\p{N}]+_L[123]-\d{3}$/u);
  const metadata = JSON.parse(await readFile(new URL(puzzle.metadata, bank), 'utf8'));
  assert.equal(metadata.geneId, puzzle.id);
  assert.equal(metadata.displayInfo.chineseName, puzzle.title);
  for (const file of [puzzle.fen, puzzle.metadata, ...puzzle.solutions, ...puzzle.explanations, ...puzzle.pgn]) {
    await access(new URL(file, bank));
  }
}
const stalemate = selectTacticsPuzzles(manifest, '困毙', '位控与诱导')
  .find(puzzle => puzzle.id === 'tac_双炮对马双士_L2-001');
assert.ok(stalemate);
assert.deepEqual(selectTacticsPuzzlesForSection([stalemate], 'observation'), []);
assert.deepEqual(selectTacticsPuzzlesForSection([stalemate], 'practice'), [stalemate]);
const pending = { id: 'tac_待整理_L1-001', classificationPending: true };
const pendingManifest = { categories: [{ key: 'tactics/qizi', family: 'tactics', items: [pending] }] };
assert.deepEqual(selectTacticsPuzzles(pendingManifest, '弃子'), []);
assert.deepEqual(selectTacticsPuzzles(pendingManifest, '待定'), [pending]);

const custom = JSON.parse(await readFile(new URL('endgame/L1/manifest.json', bank), 'utf8'))
  .categories.find(category => category.key === 'custom').items;
const cannonFork = custom.find(item => item.id === 'tac_炮捉双_L1-001');
assert.ok(cannonFork);
assert.deepEqual(selectTacticsPuzzlesForSection([cannonFork], 'observation'), [cannonFork]);
for (const [id, from, to, targets, notation] of [
  ['tac_马捉双_L1-001', [6, 3], [4, 4], [[2, 3], [2, 5]], '马六进五']
]) {
  const puzzle = custom.find(item => item.id === id);
  assert.ok(puzzle, id);
  assert.deepEqual(selectTacticsPuzzlesForSection([puzzle], 'observation'), [puzzle]);
  const game = createGameFromFen(await readFile(new URL(`endgame/L1/${puzzle.fen}`, bank), 'utf8'));
  const origin = { row: from[0], col: from[1] };
  const destination = { row: to[0], col: to[1] };
  assert.ok(getLegalMoves(game, origin).some(move => move.row === to[0] && move.col === to[1]), id);
  assert.ok(makeMove(game, origin, destination));
  for (const [row, col] of targets) {
    assert.ok(getLegalMoves(game, destination, RED).some(move => move.row === row && move.col === col), id);
  }
  const blackCanCapture = game.board.some((row, rowIndex) => row.some((_, colIndex) =>
    getLegalMoves(game, { row: rowIndex, col: colIndex }, BLACK)
      .some(move => move.row === destination.row && move.col === destination.col)));
  assert.equal(blackCanCapture, false, id);
  assert.equal(notationContent(await readFile(new URL(`endgame/L1/${puzzle.solutions[0]}`, bank), 'utf8')), notation);
}
console.log(`Validated names, linked files, routing and fork examples for ${puzzles.length} tactics-source positions.`);
