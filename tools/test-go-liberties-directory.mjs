import assert from 'node:assert/strict';
import metadata from '../go/academy/liberties-bank.mjs';
import { libertyDirectoryEntries, libertyExplanation } from '../go/academy/liberties-directory.mjs';
import { libertyPosition } from '../go/academy/liberties-schema.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';
import { levels } from '../go/play/bank-directory.mjs';

const bank = await loadStoredLibertiesBank(metadata, new URL('../go/academy/liberties-bank.mjs', import.meta.url));

const demos = libertyDirectoryEntries(bank, 'demos');
const practices = libertyDirectoryEntries(bank, 'practices');
assert.equal(demos.length, bank.demos.length);
assert.equal(demos[0].position, bank.demos[0].steps[0]);
const withExamples = bank.practices.findIndex(entry => entry.examples?.length > 1);
const expected = bank.practices[withExamples].examples[1];
const entry = practices.find(item => item.entryIndex === withExamples && item.partIndex === 1);
assert.equal(entry.position, expected);
assert.match(entry.label, new RegExp(expected.label));
assert.equal(libertyExplanation({ label: '例子一：角部黑子' }, 9), '角部黑子');
assert.equal(libertyExplanation({ label: '例子 2' }, 9), '');
assert.equal(libertyExplanation({ ...expected, explanations: { 9: '' } }, 9), '');
assert.equal(libertyDirectoryEntries(bank, 'practices', true).find(item =>
  item.entryIndex === withExamples && item.partIndex === 1).label, `${bank.practices[withExamples].label}-02-L2`);
const renumbered = structuredClone(bank);
renumbered.practices[withExamples].examples[1].number = 8;
assert.match(libertyDirectoryEntries(renumbered, 'practices', true).find(item =>
  item.entryIndex === withExamples && item.partIndex === 1).label, /-08-L2$/);
assert.deepEqual(levels.map(level => level.title), ['L1 动态观察', 'L2 操作练习']);
for (const size of [9, 13, 19]) {
  const { board, row, col } = libertyPosition(bank.demos[0].steps[0], size);
  assert.equal(board[row][col], 'B');
}
assert.throws(() => libertyDirectoryEntries(bank, 'quizzes'), /不支持/);
console.log('Go liberties directory passed: shared demo and practice-example mappings.');
