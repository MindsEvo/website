import assert from 'node:assert/strict';
import { BLACK, WHITE } from '../go/core.mjs';
import { createScoreResultExercise } from '../go/academy/score-result-exercise.mjs';

const rows = [
  '.BWWWWWWB',
  '.WW.WBWWB',
  'WWWWBBBBB',
  'BWBWWBWBB',
  'BBBWBBWBB',
  'BBWBBWWWW',
  '.BWBBW.WW',
  'BBWB.BWB.',
  '.WW.BBBWW'
];
const board = rows.map(row => [...row].map(value => value === 'B' ? BLACK : value === 'W' ? WHITE : null));
const exercise = createScoreResultExercise(board, 3.5);
assert.equal(exercise.stage.kind, 'dead');
assert.equal(exercise.handlePoint(0, 0).correct, false);
exercise.handlePoint(0, 1);
assert.equal(exercise.handlePoint(7, 7).advanced, true);
assert.equal(exercise.stage.kind, 'seki');
assert.equal(exercise.handlePoint(8, 0).correct, true);
assert.equal(exercise.handlePoint(8, 3).advanced, true);
assert.equal(exercise.stage.kind, 'done');
assert.equal(exercise.numbered.size, 9);
assert.equal(exercise.answer().advanced, true);
assert.equal(exercise.stage.kind, 'done');
console.log('Go score result exercise passed: dead stones, seki, fill and numbering.');
