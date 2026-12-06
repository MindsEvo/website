import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { BLACK, createGameFromFen, getLegalMoves, makeMove, RED } from '../chinese-chess/core.mjs';
import { getCoursePuzzleLevel, selectCoursePuzzlesForSection } from '../chinese-chess/academy/course-puzzle-levels.mjs';
import { TACTICS_CATEGORIES, TACTICS_GROUPS, selectTacticsPuzzles, selectTacticsPuzzlesForSection } from '../chinese-chess/academy/tactics/tactics-catalog.mjs';
import { notationContent } from '../chinese-chess/shared/notation-playback.mjs';

const bank = new URL('../chinese-chess/bank/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', bank), 'utf8'));
const categories = manifest.categories.filter(category => category.family === 'tactics');
const puzzles = categories.flatMap(category => category.items);
const namingPending = puzzles.filter(puzzle => puzzle.namingPending);
assert.equal(puzzles.length, 55);
assert.equal(new Set(puzzles.map(puzzle => puzzle.id)).size, puzzles.length);
assert.equal(new Set(puzzles.map(puzzle => puzzle.originalId)).size, puzzles.length);
assert.equal(namingPending.length, 52);
assert.deepEqual(new Set(selectTacticsPuzzles(manifest, '待定').map(puzzle => puzzle.id)),
  new Set(puzzles.filter(puzzle => puzzle.classificationPending).map(puzzle => puzzle.id)));
const pendingDoubleThreats = puzzles.filter(puzzle => puzzle.id.startsWith('tac_待定双重威胁棋局_'));
assert.deepEqual(pendingDoubleThreats.map(puzzle => puzzle.id), [
  'tac_待定双重威胁棋局_L1-003',
  'tac_待定双重威胁棋局_L1-004'
]);
for (const puzzle of pendingDoubleThreats) {
  assert.deepEqual(puzzle.lessonSections, ['practice']);
  assert.deepEqual(selectTacticsPuzzlesForSection([puzzle], 'observation'), []);
  assert.deepEqual(selectTacticsPuzzlesForSection([puzzle], 'practice'), [puzzle]);
}
for (const category of categories) {
  const key = category.key.split('/').at(-1);
  const lessons = Object.entries(TACTICS_CATEGORIES).filter(([, keys]) => keys.includes(key)).map(([name]) => name);
  if (!lessons.length) {
    assert.ok(category.items.every(puzzle => puzzle.classificationPending), `${key}: source category remains pending`);
    continue;
  }
  const selected = new Set(lessons.flatMap(name => selectTacticsPuzzles(manifest, name).map(puzzle => puzzle.id)));
  const grouped = new Set(lessons.flatMap(name => {
    const group = Object.entries(TACTICS_GROUPS).find(([, categories]) => categories.includes(name))?.[0];
    return selectTacticsPuzzles(manifest, name, group).map(puzzle => puzzle.id);
  }));
  assert.ok(category.items.every(puzzle => selected.has(puzzle.id)), `${key}: naming pending retains category`);
  assert.ok(category.items.every(puzzle => grouped.has(puzzle.id)), `${key}: grouped lessons retain category`);
}
for (const section of ['observation', 'practice']) {
  const selected = selectCoursePuzzlesForSection(namingPending, section);
  const expected = namingPending.filter(puzzle => section === 'observation'
    ? getCoursePuzzleLevel(puzzle) === 'L1' : getCoursePuzzleLevel(puzzle) !== 'L1');
  assert.deepEqual(selected, expected);
}
for (const puzzle of puzzles) {
  assert.match(puzzle.id, /^tac_[\u4e00-\u9fffA-Za-z0-9]+_L[123]-\d{3}$/u);
  assert.match(puzzle.originalId, /^(ta_[a-z]+|eg_.+)_L[123]-\d{3}$/);
  assert.equal(puzzle.id.match(/_L[123]-\d{3}$/)[0], puzzle.originalId.match(/_L[123]-\d{3}$/)[0]);
  const metadata = JSON.parse(await readFile(new URL(puzzle.metadata, bank), 'utf8'));
  assert.equal(metadata.geneId, puzzle.id);
  assert.equal(metadata.originalId, puzzle.originalId);
  assert.equal(metadata.metadata.difficulty, getCoursePuzzleLevel(puzzle));
  assert.equal(metadata.displayInfo.chineseName, puzzle.title);
  assert.equal(Boolean(metadata.namingPending), Boolean(puzzle.namingPending));
  if (puzzle.namingPending) assert.equal(metadata.displayInfo.originalName, puzzle.originalTitle);
  for (const file of [puzzle.fen, puzzle.metadata, ...puzzle.solutions, ...puzzle.explanations, ...puzzle.pgn]) {
    await access(new URL(file, bank));
    assert.ok(file.includes(puzzle.id), `${puzzle.id}: file uses current identifier`);
  }
  for (const file of puzzle.solutions) {
    assert.equal(notationContent(await readFile(new URL(file, bank), 'utf8')), '', `${puzzle.id}: placeholder is not playable`);
  }
}
const sample = puzzles.find(puzzle => puzzle.originalId === 'ta_duncuo_L2-001');
const stalemate = selectTacticsPuzzles(manifest, '待定').find(puzzle => puzzle.id === 'tac_双炮对马双士_L2-001');
assert.equal(stalemate.classificationPending, true);
assert.equal(stalemate.previousId, 'eg_待定双炮对马双士_L2-001');
assert.deepEqual(selectCoursePuzzlesForSection([stalemate], 'observation'), []);
assert.deepEqual(selectCoursePuzzlesForSection([stalemate], 'practice'), [stalemate]);
assert.equal(JSON.parse(await readFile(new URL(sample.metadata, bank), 'utf8')).metadata.originalDifficulty, 'L1');
assert.equal(selectTacticsPuzzles({ categories: [
  { key: 'tactics/qizi', family: 'tactics', items: [{ id: 'test', classificationPending: true }] }
] }, '弃子').length, 0);
assert.equal(selectTacticsPuzzles({ categories: [
  { key: 'tactics/qizi', family: 'tactics', items: [{ id: 'test', classificationPending: true }] }
] }, '待定').length, 1);
const customObservation = { id: 'tac_马捉双_L1-001', lessonSections: ['observation'] };
assert.deepEqual(selectTacticsPuzzlesForSection([customObservation], 'observation'), [customObservation]);
assert.deepEqual(selectTacticsPuzzlesForSection([customObservation], 'practice'), []);
const pendingFork = puzzles.find(puzzle => puzzle.id === 'tac_待定捉双棋局_L1-003');
assert.deepEqual(selectTacticsPuzzlesForSection([pendingFork], 'practice'), [pendingFork]);
assert.deepEqual(selectTacticsPuzzlesForSection([pendingFork], 'observation'), []);
const harderPractice = { id: 'tac_进阶捉双_L2-001', lessonSections: ['practice'] };
const easierPractice = { id: 'tac_简单捉双_L1-001', lessonSections: ['practice'] };
assert.deepEqual(selectTacticsPuzzlesForSection([harderPractice, easierPractice], 'practice'), [easierPractice, harderPractice]);
const legacyObservation = { id: 'tac_旧例_L1-001' };
assert.deepEqual(selectTacticsPuzzlesForSection([legacyObservation], 'observation'), [legacyObservation]);
const simpleForkOrder = [
  'tac_车捉双_L1-001',
  'tac_马捉双_L1-001',
  'tac_炮捉双_L1-001',
  'tac_兵捉双_L1-001',
  'tac_士捉双_L1-001',
  'tac_象捉双_L1-001',
  'tac_帅捉双_L1-001'
];
const customManifest = JSON.parse(await readFile(
  new URL('../chinese-chess/bank/endgame/L1/manifest.json', import.meta.url), 'utf8'));
const horseFork = customManifest.categories.find(category => category.key === 'custom')
  .items.find(puzzle => puzzle.id === 'tac_马捉双_L1-001');
const cannonFork = customManifest.categories.find(category => category.key === 'custom')
  .items.find(puzzle => puzzle.id === 'tac_炮捉双_L1-001');
const genericFork = customManifest.categories.find(category => category.key === 'custom')
  .items.find(puzzle => puzzle.id === 'tac_捉双战术_L1-001');
const doubleFork = customManifest.categories.find(category => category.key === 'custom')
  .items.find(puzzle => puzzle.id === 'tac_双子捉双_L2-001');
const doubleThreats = customManifest.categories.find(category => category.key === 'custom').items
  .filter(puzzle => puzzle.id.startsWith('tac_双重威胁_'));
assert.ok(horseFork);
assert.ok(genericFork);
assert.ok(doubleFork);
assert.deepEqual(doubleThreats.map(puzzle => puzzle.id), [
  'tac_双重威胁_L1-001',
  'tac_双重威胁_L1-002'
]);
for (const puzzle of doubleThreats) {
  assert.deepEqual(puzzle.lessonSections, ['practice']);
  assert.deepEqual(selectTacticsPuzzlesForSection([puzzle], 'observation'), []);
  assert.deepEqual(selectTacticsPuzzlesForSection([puzzle], 'practice'), [puzzle]);
}
assert.deepEqual(selectTacticsPuzzlesForSection([horseFork], 'observation'), [horseFork]);
assert.deepEqual(selectTacticsPuzzlesForSection([horseFork], 'practice'), []);
assert.deepEqual(selectTacticsPuzzlesForSection([cannonFork], 'observation'), [cannonFork]);
assert.deepEqual(selectTacticsPuzzlesForSection([cannonFork], 'practice'), []);
assert.deepEqual(selectTacticsPuzzlesForSection([genericFork], 'observation'), []);
assert.deepEqual(selectTacticsPuzzlesForSection([genericFork], 'practice'), [genericFork]);
const forkExamples = customManifest.categories.find(category => category.key === 'custom').items
  .filter(puzzle => puzzle.classifications?.some(entry => entry.family === 'tactics' && entry.category === '捉双'));
const practiceForkOrder = [
  'tac_捉双战术_L1-001',
  'tac_双子捉双_L2-001'
];
assert.deepEqual(selectTacticsPuzzlesForSection(forkExamples, 'observation')
  .map(puzzle => puzzle.id).filter(id => simpleForkOrder.includes(id)), simpleForkOrder);
assert.deepEqual(selectTacticsPuzzlesForSection(forkExamples, 'practice')
  .map(puzzle => puzzle.id).filter(id => practiceForkOrder.includes(id)), practiceForkOrder);
assert.equal(TACTICS_CATEGORIES['双重威胁'], undefined);
assert.deepEqual(selectTacticsPuzzles(customManifest, '双重威胁'), []);
assert.deepEqual(selectTacticsPuzzles(customManifest, '捉双')
  .filter(puzzle => puzzle.id.startsWith('tac_双重威胁_')).map(puzzle => puzzle.id), [
  'tac_双重威胁_L1-001',
  'tac_双重威胁_L1-002'
]);
assert.deepEqual(selectTacticsPuzzles({ categories: [
  { key: 'custom', family: 'tactics', items: [horseFork] }
] }, '捉双'), [horseFork]);
const rookFork = customManifest.categories.find(category => category.key === 'custom')
  .items.find(puzzle => puzzle.id === 'tac_车捉双_L1-001');
assert.deepEqual(selectTacticsPuzzlesForSection([rookFork, horseFork], 'observation'), [rookFork, horseFork]);
assert.deepEqual(customManifest.categories.find(category => category.key === 'custom').items
  .filter(puzzle => simpleForkOrder.includes(puzzle.id) && puzzle.lessonSections?.includes('observation'))
  .map(puzzle => puzzle.id), simpleForkOrder);
const horseFen = await readFile(new URL(`../chinese-chess/bank/endgame/L1/${horseFork.fen}`, import.meta.url), 'utf8');
const horseGame = createGameFromFen(horseFen);
const horseFrom = { row: 6, col: 3 };
const forkSquare = { row: 4, col: 4 };
assert.ok(getLegalMoves(horseGame, horseFrom).some(move => move.row === forkSquare.row && move.col === forkSquare.col));
assert.ok(makeMove(horseGame, horseFrom, forkSquare));
assert.deepEqual([[2, 3], [2, 5]].map(([row, col]) =>
  getLegalMoves(horseGame, forkSquare, RED).some(move => move.row === row && move.col === col)), [true, true]);
const blackCapturesOfForkSquare = Array.from({ length: 10 }, (_, row) =>
  Array.from({ length: 9 }, (_, col) => getLegalMoves(horseGame, { row, col }))
    .flat()
    .filter(move => move.row === forkSquare.row && move.col === forkSquare.col))
  .flat();
assert.equal(blackCapturesOfForkSquare.length, 0);
const horseSolution = await readFile(
  new URL(`../chinese-chess/bank/endgame/L1/${horseFork.solutions[0]}`, import.meta.url), 'utf8');
assert.equal(notationContent(horseSolution), '马六进五');
const cannonFen = await readFile(new URL(`../chinese-chess/bank/endgame/L1/${cannonFork.fen}`, import.meta.url), 'utf8');
const cannonGame = createGameFromFen(cannonFen);
const cannonFrom = { row: 6, col: 4 };
const cannonForkSquare = { row: 4, col: 4 };
assert.ok(getLegalMoves(cannonGame, cannonFrom)
  .some(move => move.row === cannonForkSquare.row && move.col === cannonForkSquare.col));
assert.ok(makeMove(cannonGame, cannonFrom, cannonForkSquare));
assert.deepEqual([[2, 4], [4, 8]].map(([row, col]) =>
  getLegalMoves(cannonGame, cannonForkSquare, RED).some(move => move.row === row && move.col === col)), [true, true]);
const blackCapturesOfCannon = Array.from({ length: 10 }, (_, row) =>
  Array.from({ length: 9 }, (_, col) => getLegalMoves(cannonGame, { row, col }, BLACK))
    .flat()
    .filter(move => move.row === cannonForkSquare.row && move.col === cannonForkSquare.col))
  .flat();
assert.equal(blackCapturesOfCannon.length, 0);
const cannonSolution = await readFile(
  new URL(`../chinese-chess/bank/endgame/L1/${cannonFork.solutions[0]}`, import.meta.url), 'utf8');
assert.equal(notationContent(cannonSolution), '炮五进二');
console.log(`Validated ${puzzles.length} tactics, ${namingPending.length} pending names and preserved category routing.`);
