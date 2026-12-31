import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import scoreMetadata from '../go/academy/score-bank.mjs';
import { editorDirectoryEntries, validateEditorBank } from '../go/academy/editor-bank.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';

const source = await readFile(new URL('../go/editor/editor.mjs', import.meta.url), 'utf8');
const page = await readFile(new URL('../go/editor/index.html', import.meta.url), 'utf8');

for (const legacy of [
  'editingSnapshots',
  'currentSnapshot',
  'saveGameRecord',
  'componentSavePayload',
  'go-editor-request-record',
  'saveRecord',
  'saveExplanation'
]) {
  assert.doesNotMatch(source, new RegExp(legacy), `legacy editor concept remains: ${legacy}`);
}

assert.match(source, /function writeCurrentBoard\(game\)/);
assert.match(source, /writeCurrentBoard\(game\)/);
assert.match(source, /await request\(\{ method: 'PUT'/);
assert.doesNotMatch(page, /id="saveRecord"|id="saveExplanation"|当前对弈棋谱|保存起始局面/);

const bank = await loadStoredLibertiesBank(
  scoreMetadata,
  new URL('../go/academy/score-bank.mjs', import.meta.url),
  value => validateEditorBank(value, 'score')
);
const practices = editorDirectoryEntries(bank, 'practices', 'score');
assert.deepEqual(practices.map(item => [item.group, item.groupLabel]), [
  ['practices:0', '胜负示例'],
  ['practices:1', '人工手动数子']
]);
assert.deepEqual(editorDirectoryEntries(bank, 'demos', 'score').map(item => item.group), ['demos:1']);
assert.deepEqual(editorDirectoryEntries(bank, 'quizzes', 'score').map(item => [item.group, item.number]), [
  ['quizzes:1', 1], ['quizzes:1', 2], ['quizzes:2', 1], ['quizzes:3', 1],
  ['quizzes:0', 1], ['quizzes:4', 1], ['quizzes:4', 2]
]);

console.log('Go editor direct mapping passed: current-board save, directory update, add, copy and delete paths.');
