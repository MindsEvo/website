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
import { copyEditorPosition, editorDirectoryEntries, validateEditorBank } from '../go/academy/editor-bank.mjs';
import { loadPendingDirectory, pendingDirectoryEntries } from '../go/academy/pending-directory.mjs';
import boardBank from '../go/academy/board-bank.mjs';
import captureBank from '../go/academy/capture-bank.mjs';
import lifeBank from '../go/academy/life-bank.mjs';
import scoreMetadata from '../go/academy/score-bank.mjs';
import { validateBoardBank } from '../go/academy/board-schema.mjs';
import { validateCaptureBank } from '../go/academy/capture-schema.mjs';
import { validateKoBank } from '../go/academy/ko-schema.mjs';
import { validateLibertiesBank } from '../go/academy/liberties-schema.mjs';
import { manualCountBoard } from '../go/academy/score-lesson.mjs';

const bank = await loadStoredLibertiesBank(metadata, new URL('../go/academy/liberties-bank.mjs', import.meta.url));

const scoreBank = await loadStoredLibertiesBank(scoreMetadata, new URL('../go/academy/score-bank.mjs', import.meta.url),
  value => validateEditorBank(value, 'score'));
validateEditorBank(scoreBank, 'score');
const scoreItem = editorDirectoryEntries(scoreBank, 'demos', 'score')[0];
assert.equal(scoreItem.group, 'demos:1');
assert.equal(scoreItem.label, '02. 人工手动数子');
assert.equal(libertyPosition(scoreItem.position, 9).board.flat().filter(Boolean).length, 54);
const scoreWorkspace = structuredClone(scoreBank);
scoreWorkspace.demos[0].steps[0].records = { 9: { turn: 'B', komi: 3.5, explanation: '',
  moves: [{ color: 'B', row: 0, col: 0, pass: false }] } };
validateEditorBank(scoreWorkspace, 'score');
assert.equal(pendingDirectoryEntries(scoreBank, scoreWorkspace, 'score').demos[0].group, 'demos:1');
scoreWorkspace.demos[0].steps[0].records[9].explanation = '仅修改解说';
const sameScoreRecord = structuredClone(scoreWorkspace);
sameScoreRecord.demos[0].steps[0].records[9].explanation = '';
assert.equal(pendingDirectoryEntries(sameScoreRecord, scoreWorkspace, 'score').demos.length, 1);
const invalidScoreIndex = structuredClone(scoreBank);
invalidScoreIndex.demos[0].editorLessonIndex = -1;
assert.throws(() => validateEditorBank(invalidScoreIndex, 'score'), /目录不匹配/);
const deletedScore = structuredClone(scoreBank);
deletedScore.practices[1].steps[0] = { label: '九路练习局面', stones: [], editorDeleted: true };
assert.equal(editorDirectoryEntries(deletedScore, 'practices', 'score').length, 1);
assert.deepEqual(manualCountBoard(deletedScore), manualCountBoard(null));
const missingScore = structuredClone(scoreBank);
missingScore.practices = [];
assert.throws(() => manualCountBoard(missingScore), /缺少人工手动数子/);
deletedScore.practices.push({
  label: '人工手动数子-01', editorGroup: 'practices:1', editorGroupLabel: '人工手动数子',
  editorNumber: 1, steps: [{ label: '题目局面', stones: [[0, 0, 'B']] }]
});
assert.equal(manualCountBoard(deletedScore)[4][4], 'B');
validateEditorBank(deletedScore, 'score');
const deletedPacked = packLibertiesBank(deletedScore,
  text => `go-position-${createHash('sha256').update(text).digest('hex')}.sgf`, randomUUID,
  value => validateEditorBank(value, 'score'));
assert.equal(deletedPacked.metadata.practices[1].steps[0].sgfFiles, undefined);
const deletedRoundtrip = unpackLibertiesBank(deletedPacked.metadata, deletedPacked.files, value => validateEditorBank(value, 'score'));
assert.equal(deletedRoundtrip.practices[1].steps[0].editorDeleted, true);
assert.deepEqual(editorDirectoryEntries(deletedRoundtrip, 'practices', 'score').map(item => item.number), [1, 1]);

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
  '01. 虎口 · 04. 虎口-04',
  '02. 禁入点 · 01. 中央禁入点', '02. 禁入点 · 02. 边上禁入点', '02. 禁入点 · 03. 角上禁入点',
  '03. 提子后可以落', '04. 连入有气的棋串'
]);
assert.deepEqual(suicidePractices.map(item => item.entryIndex), [5, 6, 7, 8, 0, 1, 2, 3, 4]);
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
const oldWorkspace = structuredClone(suicideBank);
const oldTiger = oldWorkspace.practices.pop();
oldWorkspace.practices.push({
  label: oldTiger.label, editorGroup: 'practices:0', editorGroupLabel: '虎口',
  editorNumber: 4, steps: [oldTiger.steps[0]]
});
validateEditorBank(oldWorkspace, 'suicide');
assert.equal(editorDirectoryEntries(oldWorkspace, 'practices', 'suicide')[3].label, '01. 虎口 · 04. 虎口-04');
const captureWorkspace = structuredClone(suicideBank);
captureWorkspace.demos.push({
  label: '提子后可以落-02', editorGroup: 'demos:2', editorGroupLabel: '提子后可以落',
  editorNumber: 2, steps: [copyEditorPosition(captureWorkspace.demos[2].steps[0])]
});
const captureDemos = editorDirectoryEntries(captureWorkspace, 'demos', 'suicide')
  .filter(item => item.group === 'demos:2');
assert.deepEqual(captureDemos.map(item => item.label), ['可吃即可落', '可吃即可落-02']);
assert.deepEqual(captureDemos.map(item => item.number), [1, 2]);
assert.ok(captureDemos.every(item => item.groupLabel === '可吃即可落'));
assert.equal(editorDirectoryEntries(captureWorkspace, 'practices', 'suicide')
  .find(item => item.group === 'practices:2').label, '03. 可吃即可落');
assert.equal(captureWorkspace.demos[2].label, '提子后可以落');
assert.equal(captureWorkspace.demos.at(-1).label, '提子后可以落-02');
captureWorkspace.demos.at(-1).label = '自定义棋局';
assert.equal(editorDirectoryEntries(captureWorkspace, 'demos', 'suicide')
  .find(item => item.group === 'demos:2' && item.number === 2).label, '自定义棋局');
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
for (const [course, source, validator] of [
  ['liberties', metadata, validateLibertiesBank], ['board', boardBank, validateBoardBank],
  ['capture', captureBank, validateCaptureBank], ['suicide', suicideBank, validateSuicideBank],
  ['ko', koBank, validateKoBank], ['life', lifeBank, validateLibertiesBank]
]) {
  const loaded = await loadStoredLibertiesBank(source, new URL(`../go/academy/${course}-bank.mjs`, import.meta.url), validator);
  validateEditorBank(loaded, course);
  for (const type of ['demos', 'practices', 'quizzes']) {
    const first = editorDirectoryEntries(loaded, type, course)[0];
    if (!first) continue;
    const published = structuredClone(loaded);
    assert.equal(pendingDirectoryEntries(published, loaded, course)[type].length, 0);
    const original = structuredClone(first.position);
    const numbers = editorDirectoryEntries(loaded, type, course).filter(item => item.group === first.group).map(item => item.number);
    const number = Math.max(...numbers) + 1;
    loaded[type].push({ label: `${first.groupLabel}-${number}`, editorGroup: first.group,
      editorGroupLabel: first.groupLabel, editorNumber: number, steps: [copyEditorPosition(first.position)] });
    validateEditorBank(loaded, course);
    const items = editorDirectoryEntries(loaded, type, course);
    const added = items.find(item => item.entryIndex === loaded[type].length - 1);
    assert.equal(added.number, number);
    assert.equal(added.group, first.group);
    assert.deepEqual(first.position, original);
    assert.equal(added.position.records, undefined);
    assert.equal(added.position.explanations, undefined);
    const pending = pendingDirectoryEntries(published, loaded, course)[type];
    assert.equal(pending.length, 1);
    assert.equal(pending[0].number, number);
    assert.equal(pending[0].group, first.group);
    assert.equal(pending[0].changed, false);
    const released = [{ type, group: first.group, number, position: added.position, label: loaded[type].at(-1).label }];
    assert.equal(pendingDirectoryEntries(published, loaded, course, released)[type].length, 0);
    const edited = structuredClone(published);
    const editedItem = editorDirectoryEntries(edited, type, course)[0];
    const oldTurn = editedItem.position.turn || (type === 'quizzes' ? edited[type][editedItem.entryIndex].turn : null) || 'B';
    editedItem.position.turn = oldTurn === 'B' ? 'W' : 'B';
    const changed = pendingDirectoryEntries(published, edited, course)[type];
    assert.equal(changed.length, 1);
    assert.equal(changed[0].changed, true);
    assert.equal(changed[0].group, first.group);
    for (const size of [9, 13, 19]) assert.deepEqual(libertyPosition(added.position, size).board, libertyPosition(original, size).board);
    const duplicate = structuredClone(loaded);
    duplicate[type].at(-1).editorNumber = first.number;
    assert.throws(() => validateEditorBank(duplicate, course), /序号不能重复/);
    loaded[type].pop();
  }
}

const originalFetch = globalThis.fetch;
try {
  const workspace = structuredClone(suicideBank);
  const first = editorDirectoryEntries(workspace, 'demos', 'suicide')[0];
  workspace.demos.push({ label: '新增棋局', editorGroup: first.group,
    editorGroupLabel: first.groupLabel, editorNumber: 2, steps: [copyEditorPosition(first.position)] });
  let source = `export default ${JSON.stringify(workspace)};`;
  globalThis.fetch = async () => ({ status: 200, ok: true, text: async () => source });
  assert.equal((await loadPendingDirectory('suicide', 'suicide-bank.mjs')).demos.length, 1);
  workspace.demos.at(-1).label = '更新的棋局';
  source = `export default ${JSON.stringify(workspace)};`;
  assert.equal((await loadPendingDirectory('suicide', 'suicide-bank.mjs')).demos[0].label, '更新的棋局');
  globalThis.fetch = async () => ({ status: 404, ok: false });
  assert.equal((await loadPendingDirectory('suicide', 'suicide-bank.mjs')).demos.length, 0);
  globalThis.fetch = async () => ({ status: 500, ok: false });
  await assert.rejects(loadPendingDirectory('suicide', 'suicide-bank.mjs'), /HTTP 500/);
} finally {
  globalThis.fetch = originalFetch;
}
console.log('Go liberties directory passed: directories expose initial positions without answer layouts.');
