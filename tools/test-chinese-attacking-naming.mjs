import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { selectAttackingPuzzles } from '../chinese-chess/academy/attacking/attacking-catalog.mjs';
import { getCoursePuzzleLevel, selectCoursePuzzlesForSection } from '../chinese-chess/academy/course-puzzle-levels.mjs';

const bank = new URL('../chinese-chess/bank/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', bank), 'utf8'));
const puzzles = manifest.categories.filter(category => category.family === 'attacking')
  .flatMap(category => category.items);
assert.ok(puzzles.length > 0);
assert.equal(new Set(puzzles.map(puzzle => puzzle.id)).size, puzzles.length);
for (const puzzle of puzzles) {
  assert.match(puzzle.id, /^(at|comp)_[\p{L}\p{N}]+_L[123]-\d{3}$/u);
  const metadata = JSON.parse(await readFile(new URL(puzzle.metadata, bank), 'utf8'));
  assert.equal(metadata.geneId, puzzle.id);
  assert.equal(metadata.displayInfo.chineseName, puzzle.title);
  for (const file of [puzzle.fen, puzzle.metadata, ...puzzle.solutions, ...puzzle.explanations, ...puzzle.pgn]) {
    await access(new URL(file, bank));
  }
}
const cannon = selectAttackingPuzzles(manifest, '重炮');
assert.ok(cannon.length > 0);
for (const section of ['observation', 'practice']) {
  for (const puzzle of selectCoursePuzzlesForSection(cannon, section)) {
    assert.equal(getCoursePuzzleLevel(puzzle) === 'L1', section === 'observation');
  }
}
console.log(`Validated names, metadata and linked files for ${puzzles.length} attack-source positions.`);
