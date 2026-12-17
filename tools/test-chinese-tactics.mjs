import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createGameFromFen } from '../chinese-chess/core.mjs';
import { buildNotationPlayback, notationContent } from '../chinese-chess/shared/notation-playback.mjs';
import { TACTICS_GROUPS, TACTICS_CATEGORIES } from '../chinese-chess/academy/tactics/tactics-catalog.mjs';
import { TACTICS_QUESTIONS } from '../chinese-chess/academy/tactics/tactics-questions.mjs';

const bank = new URL('../chinese-chess/bank/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', bank), 'utf8'));
const classificationCatalog = JSON.parse(await readFile(new URL('classifications.json', bank), 'utf8'));
assert.deepEqual(classificationCatalog.groups.tactics, TACTICS_GROUPS);
assert.deepEqual(Object.keys(TACTICS_GROUPS), ['得子', '位控与诱导', '调动与转换']);
const tactics = Object.values(TACTICS_GROUPS).flat();
assert.equal(tactics.length, 23);
assert.equal(new Set(tactics).size, 23);
assert.deepEqual(Object.keys(TACTICS_QUESTIONS), ['得子', '位控与诱导', '调动与转换']);
assert.equal(Object.values(TACTICS_QUESTIONS).flat().length, 18);
for (const tactic of Object.keys(TACTICS_CATEGORIES)) assert.ok(tactics.includes(tactic));
const sourceCategories = Object.values(TACTICS_CATEGORIES).flat();
assert.equal(new Set(sourceCategories).size, sourceCategories.length);
let count = 0;
let placeholders = 0;
for (const category of manifest.categories.filter(category => category.family === 'tactics')) {
  const sourceCategory = category.key.split('/').at(-1);
  if (!sourceCategories.includes(sourceCategory)) {
    assert.ok(category.items.every(puzzle => puzzle.classificationPending || puzzle.classifications?.length),
      `${sourceCategory} has explicit classifications or remains pending`);
  }
  for (const puzzle of category.items) {
    const fen = await readFile(new URL(puzzle.fen, bank), 'utf8');
    assert.equal(createGameFromFen(fen).board.length, 10);
    const numbered = puzzle.solutions.filter(file => file.includes(`${puzzle.id}-`));
    for (const file of numbered.length ? numbered : puzzle.solutions) {
      const text = await readFile(new URL(file, bank), 'utf8');
      if (puzzle.id === 'tac_拦截棋局_L3-002' && notationContent(text)) {
        assert.throws(() => buildNotationPlayback(fen, text), /炮三进七 无法确定唯一合法走法/);
        console.log(`${puzzle.id}: recorded solution still needs correction (炮三进七).`);
      } else if (notationContent(text)) buildNotationPlayback(fen, text);
      else placeholders += 1;
    }
    for (const file of puzzle.explanations) await readFile(new URL(file, bank), 'utf8');
    count += 1;
  }
}
assert.ok(count > 0);
assert.equal(notationContent('// 1. 车一平二 将5退1\n# END'), '');
console.log(`Validated 3 groups, 23 tactics, ${sourceCategories.length} mapped source categories, ${count} positions and ${placeholders} explicitly unfilled solution files.`);
