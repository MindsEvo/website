import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildNotationPlayback, notationContent } from '../chinese-chess/shared/notation-playback.mjs';
import {
  OPENING_GROUPS, OPENING_SUBGROUPS, OPENING_ROOTS, OPENING_THINKING_GROUPS,
  selectOpeningPuzzles, selectOpeningPuzzlesForSection
} from '../chinese-chess/academy/opening/opening-catalog.mjs';

assert.deepEqual(Object.keys(OPENING_GROUPS), ['炮类', '马类', '象类', '兵类', '特色', '冷门']);
assert.equal(new Set(OPENING_ROOTS.map(root => root.id)).size, OPENING_ROOTS.length);
for (const root of OPENING_ROOTS) assert.ok(root.knowledge, root.name);
for (const types of Object.values(OPENING_SUBGROUPS)) assert.ok(types.length);
assert.deepEqual(selectOpeningPuzzles({ categories: [] }, '未知'), []);
assert.equal(notationContent('１． 炮二平五 炮８平５\n# END'), '炮二平五 炮8平5');

const bank = new URL('../chinese-chess/bank/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', bank), 'utf8'));
for (const group of Object.keys(OPENING_THINKING_GROUPS)) {
  const games = selectOpeningPuzzlesForSection(selectOpeningPuzzles(manifest, '基础思维', group), 'practice');
  assert.ok(games.length, group);
}
const sample = selectOpeningPuzzles(manifest, '中炮对屏风马')
  .find(puzzle => puzzle.id === 'oc_待定中炮对屏风马棋局_L1-003');
assert.ok(sample);
const fen = await readFile(new URL(sample.fen, bank), 'utf8');
const text = await readFile(new URL(sample.solutions[0], bank), 'utf8');
const playback = buildNotationPlayback(fen, text);
assert.equal(playback.moves.length, 38);
assert.equal(playback.positions.length, 39);
assert.deepEqual(playback.moves.slice(0, 2).map(move => move.notation), ['炮八平五', '马2进3']);
assert.equal(playback.positions[8][2][2], 'h');
assert.equal(playback.positions[8][2][6], 'h');
console.log('Validated opening categories, six thinking themes and screen-horse playback.');
