import assert from 'node:assert/strict';
import metadata from '../go/academy/liberties-bank.mjs';
import { libertyDirectoryEntries, libertyExplanation } from '../go/academy/liberties-directory.mjs';
import { libertyPosition } from '../go/academy/liberties-schema.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';
import koBank from '../go/academy/ko-bank.mjs';
import suicideBank from '../go/academy/suicide-bank.mjs';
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
assert.deepEqual(levels.map(level => level.title), ['L1 动态观察', 'L2 操作练习', 'L3 问答练习']);
for (const size of [9, 13, 19]) {
  const { board, row, col } = libertyPosition(bank.demos[0].steps[0], size);
  assert.equal(board[row][col], 'B');
}
assert.deepEqual(libertyDirectoryEntries(bank, 'quizzes'), []);
const quizBank = { ...bank, quizzes: [{ label: '测试问答', steps: [
  { label: '题目局面' }, { label: '参考答案' }
] }] };
assert.deepEqual(libertyDirectoryEntries(quizBank, 'quizzes').map(item => item.label), [
  '测试问答 · 题目局面'
]);
for (const ruleBank of [koBank, suicideBank]) {
  const mappedDemos = libertyDirectoryEntries(ruleBank, 'demos');
  const mappedPractices = libertyDirectoryEntries(ruleBank, 'practices');
  const mappedQuizzes = libertyDirectoryEntries(ruleBank, 'quizzes');
  assert.equal(mappedDemos.length, ruleBank.demos.length);
  assert.equal(mappedPractices.length, ruleBank.practices.length);
  assert.equal(mappedQuizzes.length, ruleBank.quizzes.length);
  assert.ok(mappedDemos.every(item => item.partIndex === 0
    && item.position === ruleBank.demos[item.entryIndex].steps[0]));
  assert.ok(mappedPractices.every(item => item.partIndex === 0
    && item.position === ruleBank.practices[item.entryIndex].steps[0]));
  assert.ok(mappedQuizzes.every(item => item.partIndex === 0
    && item.position === ruleBank.quizzes[item.entryIndex].steps[0]));
  const editablePractices = libertyDirectoryEntries(ruleBank, 'practices', false, true);
  const editableQuizzes = libertyDirectoryEntries(ruleBank, 'quizzes', false, true);
  assert.equal(editablePractices.length, ruleBank.practices.length * 2);
  assert.equal(editableQuizzes.length, ruleBank.quizzes.length * 2);
  assert.ok(editablePractices.some(item => item.partIndex === 1));
  assert.ok(editableQuizzes.some(item => item.partIndex === 1));
}
console.log('Go liberties directory passed: play exposes initial positions; editor can expose answer layouts.');
