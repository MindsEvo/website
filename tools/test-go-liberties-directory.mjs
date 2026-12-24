import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import metadata from '../go/academy/liberties-bank.mjs';
import { libertyDirectoryEntries, libertyExplanation, suicideDirectoryEntries } from '../go/academy/liberties-directory.mjs';
import { libertyPosition } from '../go/academy/liberties-schema.mjs';
import { loadStoredLibertiesBank, packLibertiesBank, unpackLibertiesBank } from '../go/academy/liberties-storage.mjs';
import koBank from '../go/academy/ko-bank.mjs';
import suicideBank from '../go/academy/suicide-bank.mjs';
import { validateSuicideBank } from '../go/academy/suicide-schema.mjs';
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
  assert.ok([...mappedPractices, ...mappedQuizzes].every(item => !item.label.includes('参考答案')));
}
const suicideDemos = libertyDirectoryEntries(suicideBank, 'demos');
assert.deepEqual(suicideDemos.slice(0, 2).map(item => item.label), ['虎口', '禁入点']);
assert.deepEqual(suicideDemos.slice(0, 2).map(item => item.position.turn), ['W', 'W']);
assert.equal(libertyDirectoryEntries(suicideBank, 'quizzes')[4].turn, 'W');
const suicidePractices = suicideDirectoryEntries(suicideBank, 'practices');
assert.deepEqual(suicidePractices.map(item => item.label), [
  '01. 虎口 · 01. 盘中虎口', '01. 虎口 · 02. 边上虎口', '01. 虎口 · 03. 角上虎口',
  '02. 禁入点 · 01. 中央禁入点', '02. 禁入点 · 02. 边上禁入点', '02. 禁入点 · 03. 角上禁入点',
  '03. 提子后可以落', '04. 连入有气的棋串'
]);
assert.deepEqual(suicidePractices.map(item => item.entryIndex), [5, 6, 7, 0, 1, 2, 3, 4]);
for (const item of suicidePractices) {
  assert.equal(item.position, suicideBank.practices[item.entryIndex].steps[0]);
  assert.equal(item.partIndex, 0);
  assert.ok(!item.label.includes('参考答案'));
  for (const size of [9, 13, 19]) {
    assert.deepEqual(libertyPosition(item.position, size).board,
      libertyPosition(suicideBank.practices[item.entryIndex].steps[0], size).board);
  }
}
assert.deepEqual(suicideDirectoryEntries(suicideBank, 'demos'), suicideDemos);
assert.deepEqual(suicideDirectoryEntries(suicideBank, 'quizzes'), libertyDirectoryEntries(suicideBank, 'quizzes'));
const renamed = structuredClone(suicideBank);
renamed.practices[5].label = '新盘中虎口';
assert.match(suicideDirectoryEntries(renamed, 'practices')[0].label, /新盘中虎口/);
assert.deepEqual(suicideBank.quizzes.flatMap(quiz => quiz.steps.map(step => step.label)),
  Array(5).fill(['题目局面', '参考答案']).flat());
const packed = packLibertiesBank(suicideBank,
  text => `go-position-${createHash('sha256').update(text).digest('hex')}.sgf`, randomUUID, validateSuicideBank);
for (const demo of packed.metadata.demos.slice(0, 2)) {
  for (const size of [9, 13, 19]) assert.match(packed.files.get(demo.steps[0].sgfFiles[size]), /PL\[W\]/);
}
const restored = unpackLibertiesBank(packed.metadata, packed.files, validateSuicideBank);
assert.deepEqual(restored.demos.slice(0, 2).map(demo => demo.steps[0].turn), ['W', 'W']);
console.log('Go liberties directory passed: directories expose initial positions without answer layouts.');
