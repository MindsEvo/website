import assert from 'node:assert/strict';
import { createManualCountExercise, isManualCountExerciseBoard } from '../go/academy/manual-count-exercise.mjs';

const rows = [
  'BWW......', 'BBWWW.W..', '.BBW.WBW.', 'B.BWWBBW.', '.BWWBBWW.',
  '.BWB.BBBW', '..BBB.BWW', '.....BBW.', '....BWWW.'
];
const original = rows.map(row => [...row].map(value => value === '.' ? null : value));
const initial = structuredClone(original);
assert.equal(isManualCountExerciseBoard(original), true);
const other = structuredClone(original);
other[0][0] = null;
assert.equal(isManualCountExerciseBoard(other), false);
assert.throws(() => createManualCountExercise(other, 3.5), /不匹配/);
const exercise = createManualCountExercise(original, 3.5);
assert.deepEqual(exercise.score, {
  blackArea: 42, whiteArea: 39, neutralPoints: 0, komi: 3.5, blackScore: 42,
  whiteScore: 42.5, winner: 'W', difference: 0.5
});
assert.equal(exercise.handlePoint(0, 0).correct, false);
assert.deepEqual(exercise.board, original);
assert.equal(exercise.handlePoint(4, 6).correct, true);
assert.equal(exercise.selected.has('4,6'), true);
assert.equal(exercise.handlePoint(4, 6).correct, true);
assert.equal(exercise.selected.size, 0);
assert.equal(exercise.handlePoint(4, 6).correct, true);
assert.equal(exercise.handlePoint(5, 7).advanced, true);
assert.equal(exercise.board[4][6], 'B');
assert.equal(exercise.board[5][7], 'W');
assert.deepEqual(exercise.hint().point, [2, 4]);
assert.equal(exercise.handlePoint(2, 4).advanced, true);
assert.equal(exercise.board[2][4], 'W');

const columnRemove = Array.from({ length: 9 }, (_, row) => [[row, 7], [row, 8]]).flat().concat([[8, 5], [8, 6]]);
assert.equal(exercise.counted.size, 9);
assert.match(exercise.handlePoint(0, 7).message, /空点已计入/);
assert.equal(exercise.counted.size, 9);
assert.equal(exercise.handlePoint(0, 0).correct, false);
assert.equal(exercise.counted.size, 9);
const columnStones = columnRemove.filter(([row, col]) => exercise.board[row][col] === 'W');
assert.equal(columnStones.length, 11);
for (const [index, target] of columnStones.entries()) {
  if (index === 10) assert.equal(exercise.counted.size, 19);
  const result = exercise.handlePoint(...target);
  assert.equal(result.correct, true);
  assert.equal(Boolean(result.advanced), index === 10);
  if (index === 0) {
    assert.equal(exercise.counted.size, 10);
    assert.match(exercise.handlePoint(...target).message, /空点已计入/);
    assert.equal(exercise.counted.size, 10);
    assert.deepEqual(exercise.hint().point, columnStones[1]);
  }
  if (index === 10) assert.match(result.message, /共 20 点/);
}
assert.equal(exercise.board.flatMap(row => row.slice(7, 9)).filter(Boolean).length, 0);
assert.equal(exercise.board[8][5], null);
assert.equal(exercise.board[8][6], null);
assert.equal(exercise.counted.size, 5);
const rowStones = [0, 1].flatMap(row => [2, 3, 4, 5, 6].map(col => [row, col]))
  .filter(([row, col]) => exercise.board[row][col] === 'W');
assert.equal(rowStones.length, 5);
for (const [index, target] of rowStones.entries()) {
  if (index === 4) assert.equal(exercise.counted.size, 9);
  const result = exercise.handlePoint(...target);
  assert.equal(result.correct, true);
  if (index === 4) assert.match(result.message, /共 10 点/);
}
assert.equal(exercise.board.flat().filter(stone => stone === 'W').length, 9);
assert.equal(exercise.submit('').correct, false);
assert.equal(exercise.submit('8').correct, false);
for (const answer of ['9', '39', '42', '42.5', 'W']) assert.equal(exercise.submit(answer).advanced, true);
assert.equal(exercise.stage.kind, 'done');
assert.deepEqual(original, initial);

const partial = createManualCountExercise(original, 3.5);
partial.answer();
partial.answer();
const firstColumnStone = partial.hint().point;
partial.handlePoint(...firstColumnStone);
assert.notDeepEqual(partial.hint().point, firstColumnStone);
assert.equal(partial.answer().advanced, true);
assert.match(partial.stage.prompt, /第 8、9 行/);
const firstRowStone = partial.hint().point;
partial.handlePoint(...firstRowStone);
assert.notDeepEqual(partial.hint().point, firstRowStone);
assert.equal(partial.answer().advanced, true);
assert.equal(partial.board.flat().filter(stone => stone === 'W').length, 9);

for (const [komi, winner] of [[0, 'B'], [3, 'draw'], [3.5, 'W'], [10, 'W']]) {
  const guided = createManualCountExercise(original, komi);
  guided.handlePoint(5, 7);
  assert.equal(guided.answer().advanced, true);
  for (let stage = 1; stage < 8; stage += 1) assert.equal(guided.answer().advanced, true);
  assert.equal(guided.stage.kind, 'winner');
  assert.equal(guided.submit(winner === 'W' ? 'B' : 'W').correct, false);
  assert.equal(guided.submit(winner).advanced, true);
  assert.equal(guided.stage.kind, 'done');
}
console.log('Go manual count exercise passed: exact sequence, feedback, answers and komi.');
