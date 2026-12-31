import assert from 'node:assert/strict';
import { createManualCountExercise, isManualCountExerciseBoard } from '../go/academy/manual-count-exercise.mjs';

const rows = [
  'BWW......', 'BBWWW.WBW', '.BBW.WBW.', 'B.BWWBBW.', '.BWWBBWW.',
  '.BWB.BBBW', '.WBBB.BWW', '.WB..BBWB', '.B..BWWW.'
];
const board = rows.map(row => [...row].map(value => value === '.' ? null : value));
assert.equal(isManualCountExerciseBoard(board), true);

const exercise = createManualCountExercise(board, 3.5);
assert.equal(exercise.stage.kind, 'dead');
assert.equal(exercise.handlePoint(0, 0).correct, false);
exercise.handlePoint(6, 1);
exercise.handlePoint(7, 1);
exercise.handlePoint(7, 8);
assert.equal(exercise.handlePoint(1, 7).advanced, true);
assert.equal(exercise.stage.kind, 'swap');
exercise.handlePoint(8, 5);
assert.equal(exercise.handlePoint(5, 7).advanced, true);
assert.equal(exercise.stage.kind, 'fill');
assert.equal(exercise.handlePoint(5, 4).advanced, true);
assert.equal(exercise.stage.kind, 'left');

for (const stage of ['left', 'bottom', 'pair']) {
  assert.equal(exercise.stage.kind, stage);
  while (exercise.stage.kind === stage) {
    const target = exercise.hint().point;
    assert.ok(target);
    exercise.handlePoint(...target);
  }
}
assert.equal(exercise.stage.kind, 'number');
assert.match(exercise.stage.prompt, /10 点加右下 20 点/);

const count = exercise.board.flat().filter(stone => stone === 'B').length;
assert.equal(exercise.stage.kind, 'number');
assert.equal(count, 12);
assert.equal(exercise.submit('999').correct, false);
assert.equal(exercise.answer().advanced, true);
assert.equal(exercise.stage.kind, 'done');

console.log('Go manual count exercise passed: dead stones, swap, fill, 10+20 groups and result.');
