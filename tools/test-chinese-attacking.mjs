import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createGameFromFen } from '../chinese-chess/core.mjs';
import { selectCoursePuzzlesForSection } from '../chinese-chess/academy/course-puzzle-levels.mjs';
import { buildNotationPlayback, notationContent } from '../chinese-chess/shared/notation-playback.mjs';
import {
  ATTACKING_GROUPS, ATTACKING_ROOTS, ATTACKING_UNITS, selectAttackingPuzzles
} from '../chinese-chess/academy/attacking/attacking-catalog.mjs';

const groups = Object.keys(ATTACKING_GROUPS);
assert.deepEqual(groups, ['将帅类', '车类', '马类', '炮类', '兵卒类', '综合与特殊类']);
const names = Object.values(ATTACKING_GROUPS).flat();
assert.equal(new Set(names).size, names.length);
assert.deepEqual(new Set(ATTACKING_ROOTS.map(root => root.name)), new Set(names));
assert.equal(new Set(ATTACKING_ROOTS.map(root => root.id)).size, names.length);
for (const root of ATTACKING_ROOTS) assert.ok(root.knowledge);
for (const group of groups) assert.ok(ATTACKING_UNITS[group]);
assert.deepEqual(selectAttackingPuzzles({ categories: [] }, '未知'), []);

const bank = new URL('../chinese-chess/bank/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', bank), 'utf8'));
const customManifest = JSON.parse(await readFile(new URL('endgame/L1/manifest.json', bank), 'utf8'));
const catalog = JSON.parse(await readFile(new URL('classifications.json', bank), 'utf8'));
assert.deepEqual(catalog.groups.attacking, ATTACKING_GROUPS);
assert.ok(!ATTACKING_GROUPS.马类.includes('白马现蹄'));
const whiteHorse = customManifest.categories.flatMap(category => category.items)
  .find(puzzle => puzzle.id === 'at_白马现蹄_L1-001');
assert.ok(whiteHorse);
assert.ok(selectAttackingPuzzles(customManifest, '挂角马', '马类').includes(whiteHorse));
const legacyWhiteHorse = { id: 'legacy-white-horse', title: '白马现蹄' };
assert.deepEqual(selectAttackingPuzzles({ categories: [
  { family: 'attacking', items: [legacyWhiteHorse] }
] }, '挂角马', '马类'), [legacyWhiteHorse]);
assert.ok(!ATTACKING_GROUPS.马类.includes('金钩钓玉'));
const goldenHookPuzzles = customManifest.categories.flatMap(category => category.items)
  .filter(puzzle => puzzle.title.includes('金钩钓玉'));
assert.ok(goldenHookPuzzles.length > 0);
const cornerHorsePuzzles = selectAttackingPuzzles(customManifest, '挂角马', '马类');
for (const puzzle of goldenHookPuzzles) assert.ok(cornerHorsePuzzles.includes(puzzle));
const legacyGoldenHook = { id: 'legacy-golden-hook', title: '经典金钩钓玉' };
assert.deepEqual(selectAttackingPuzzles({ categories: [
  { family: 'attacking', items: [legacyGoldenHook] }
] }, '挂角马', '马类'), [legacyGoldenHook]);
for (const category of [...manifest.categories, ...customManifest.categories]) {
  for (const puzzle of category.items) {
    for (const classification of puzzle.classifications || []) {
      if (classification.family !== 'attacking') continue;
      assert.ok(ATTACKING_GROUPS[classification.group]?.includes(classification.category),
        `${puzzle.id}: invalid attacking classification ${classification.group} → ${classification.category}`);
      const fixture = { categories: [{ family: category.family, items: [puzzle] }] };
      assert.deepEqual(selectAttackingPuzzles(fixture, classification.category, classification.group), [puzzle]);
    }
  }
}
for (const [group, methods] of Object.entries(ATTACKING_GROUPS)) {
  for (const method of methods) {
    for (const level of ['L1', 'L2', 'L3']) {
      const puzzle = { id: `at_TEST_${level}-001`, title: '测试', classifications: [
        { family: 'attacking', group, category: method }
      ] };
      const found = selectAttackingPuzzles({ categories: [{ family: 'attacking', items: [puzzle] }] }, method, group);
      assert.deepEqual(selectCoursePuzzlesForSection(found, 'observation'), level === 'L1' ? [puzzle] : []);
      assert.deepEqual(selectCoursePuzzlesForSection(found, 'practice'), level === 'L1' ? [] : [puzzle]);
    }
  }
}
const unique = new Map();
const pending = [];
for (const name of names) {
  const puzzles = selectAttackingPuzzles(manifest, name);
  if (!puzzles.length) pending.push(name);
  assert.equal(new Set(puzzles.map(puzzle => puzzle.id)).size, puzzles.length);
  for (const puzzle of puzzles) {
    assert.ok(puzzle.fen.startsWith('attacking/'));
    unique.set(puzzle.id, puzzle);
  }
}
assert.ok(unique.size > 0);
assert.ok(selectAttackingPuzzles(manifest, '大刀剜心').length > 0);
assert.equal(selectAttackingPuzzles(manifest, '待定')
  .some(puzzle => puzzle.title === '大刀剜心'), false);
assert.ok(selectAttackingPuzzles(customManifest, '空头炮').some(puzzle => puzzle.title === '空头炮'));
assert.ok(selectAttackingPuzzles(manifest, '高钓马').some(puzzle => puzzle.title === '高掉马'));
assert.ok(!ATTACKING_GROUPS.马类.includes('侧面虎'));
const sideTiger = customManifest.categories.flatMap(category => category.items)
  .find(puzzle => puzzle.id === 'at_侧面虎_L1-001');
assert.ok(sideTiger);
assert.ok(selectAttackingPuzzles(customManifest, '高钓马', '马类').includes(sideTiger));
const legacySideTiger = { id: 'legacy-side-tiger', title: '侧面虎' };
assert.deepEqual(selectAttackingPuzzles({ categories: [
  { family: 'attacking', items: [legacySideTiger] }
] }, '高钓马', '马类'), [legacySideTiger]);
assert.ok(selectAttackingPuzzles(manifest, '重炮').some(puzzle => puzzle.title === '重炮'));

let playable = 0;
let placeholders = 0;
for (const puzzle of unique.values()) {
  const fen = await readFile(new URL(puzzle.fen, bank), 'utf8');
  assert.equal(createGameFromFen(fen).board.length, 10);
  const numbered = puzzle.solutions.filter(file => file.includes(`${puzzle.id}-`));
  for (const file of numbered.length ? numbered : puzzle.solutions) {
    const text = await readFile(new URL(file, bank), 'utf8');
    if (notationContent(text)) {
      const playback = buildNotationPlayback(fen, text);
      assert.equal(playback.positions.length, playback.moves.length + 1);
      playable += 1;
    } else {
      placeholders += 1;
    }
  }
  if (puzzle.metadata) await readFile(new URL(puzzle.metadata, bank), 'utf8');
  for (const file of puzzle.explanations) await readFile(new URL(file, bank), 'utf8');
}
assert.ok(playable > 0);
console.log(`Validated ${groups.length} units, ${names.length} RootGene IDs, ${unique.size} positions, ${playable} playable solutions, ${placeholders} placeholder files and ${pending.length} pending methods.`);
