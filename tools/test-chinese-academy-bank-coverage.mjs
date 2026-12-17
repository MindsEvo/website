import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { selectAttackingPuzzles, ATTACKING_ROOTS } from '../chinese-chess/academy/attacking/attacking-catalog.mjs';
import { selectOpeningPuzzles, OPENING_ROOTS, OPENING_THINKING_GROUPS } from '../chinese-chess/academy/opening/opening-catalog.mjs';
import { TACTICS_GROUPS, selectTacticsPuzzles } from '../chinese-chess/academy/tactics/tactics-catalog.mjs';

const manifest = JSON.parse(await readFile(new URL('../chinese-chess/bank/manifest.json', import.meta.url), 'utf8'));
const checks = [
  ['attacking', selectAttackingPuzzles, ATTACKING_ROOTS.map(root => [root.name])],
  ['tactics', selectTacticsPuzzles, Object.entries(TACTICS_GROUPS).flatMap(([group, names]) => names.map(name => [name, group]))],
  ['opening', selectOpeningPuzzles, [
    ...OPENING_ROOTS.map(root => [root.name]),
    ...Object.entries(OPENING_THINKING_GROUPS).flatMap(([group, names]) => names.map(name => [name, group]))
  ]]
];

for (const [family, select, paths] of checks) {
  const source = manifest.categories.filter(category => category.family === family)
    .flatMap(category => category.items)
    .filter(item => !item.classifications?.length || item.classifications.some(entry => entry.family === family));
  const selected = new Set([...paths, ['待定']].flatMap(args => select(manifest, ...args).map(item => item.id)));
  const missing = source.filter(item => !selected.has(item.id)).map(item => item.id);
  assert.deepEqual(missing, [], `${family}: source puzzles missing from teaching categories`);
  console.log(`Validated ${source.length} ${family} positions in their teaching categories.`);
}
