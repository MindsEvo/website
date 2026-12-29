import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { editorDirectoryEntries, validateEditorBank } from '../go/academy/editor-bank.mjs';
import passBank from '../go/academy/pass-bank.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';
import { passMoveNumbers, passRecordFrames, replayPassRecord } from '../go/academy/pass-lesson.mjs';

const require = createRequire(import.meta.url);
const { createService } = require('../server/src/goLibertiesBankService.js');
const { createGoLibertiesBankRouter } = require('../server/src/goLibertiesBankRouter.js');
const express = createRequire(new URL('../server/package.json', import.meta.url))('express');

const bank = await loadStoredLibertiesBank(passBank, new URL('../go/academy/pass-bank.mjs', import.meta.url),
  value => validateEditorBank(value, 'pass'));
assert.equal(editorDirectoryEntries(bank, 'demos', 'pass').length, 1);
assert.equal(editorDirectoryEntries(bank, 'practices', 'pass').length, 4);
assert.equal(editorDirectoryEntries(bank, 'quizzes', 'pass').length, 4);
assert.deepEqual((await createService(null, 'pass').load()).demos, bank.demos);
const savedPass = bank.demos[0].steps[0].records?.[9];
if (savedPass) {
  const state = replayPassRecord(bank.demos[0].steps[0], savedPass, 9);
  assert.equal(state.board.flat().filter(Boolean).length > 0, true);
  const frames = passRecordFrames(bank.demos[0].steps[0], savedPass, 9);
  assert.deepEqual(frames.map(frame => frame.moveNumber), [55, 56, 57, 58, 59, 60, 61]);
  assert.match(frames[1].text, /白方在 G7 落子/);
  assert.match(frames[2].text, /黑方在 H7 落子/);
  assert.match(frames[4].text, /黑方在 G6 落子/);
  assert.match(frames.at(-1).text, /进入数子阶段/);
  const finalNumbers = passMoveNumbers(savedPass, frames.at(-1).state, 6);
  assert.ok(finalNumbers.size > 7);
  assert.ok([...finalNumbers.values()].includes(54));
  assert.ok([...finalNumbers.values()].includes(57));
  assert.ok([...finalNumbers.values()].includes(59));
}
const part = { stones: [], turn: 'B' };
const record = {
  turn: 'B', komi: 0, explanation: 'AI 对弈示例',
  moves: [
    { color: 'B', row: 0, col: 0, pass: false },
    { color: 'W', row: 0, col: 1, pass: false }
  ]
};
const final = replayPassRecord(part, record, 9);
assert.equal(final.board[0][0], 'B');
assert.equal(final.board[0][1], 'W');

const app = express();
app.use('/api/v1/go/bank', createGoLibertiesBankRouter());
const server = await new Promise(resolve => {
  const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
});
try {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/go/bank?course=pass`, {
    headers: { origin: 'http://127.0.0.1:5500' }
  });
  if (response.status !== 200) throw new Error(await response.text());
  const result = await response.json();
  assert.equal(result.ok, true);
  assert.equal(result.bank.demos[0].label, '停着与终局');
  const workspace = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/go/bank/workspace?course=pass`, {
    headers: { origin: 'http://127.0.0.1:5500' }
  });
  assert.equal(workspace.status, 404);
} finally {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

console.log('Go pass bank passed: directory mapping and local API.');

const directory = await mkdtemp(path.join(tmpdir(), 'mindsevo-go-pass-'));
const file = path.join(directory, 'pass-bank.mjs');
await writeFile(file, `export default ${JSON.stringify(bank)};\n`);
const directApp = express();
directApp.use(express.json());
directApp.use('/api/v1/go/bank', createGoLibertiesBankRouter(file, 'pass'));
const directServer = await new Promise(resolve => {
  const listener = directApp.listen(0, '127.0.0.1', () => resolve(listener));
});
try {
  const url = `http://127.0.0.1:${directServer.address().port}/api/v1/go/bank?course=pass`;
  const changed = structuredClone(bank);
  changed.demos[0].steps[0].records = { 9: record };
  const response = await fetch(url, {
    method: 'PUT',
    headers: { origin: 'http://127.0.0.1:5500', 'content-type': 'application/json' },
    body: JSON.stringify(changed)
  });
  if (response.status !== 200) throw new Error(await response.text());
  const result = await response.json();
  assert.equal(result.workspace, false);
  assert.equal((await createService(file, 'pass').load()).demos[0].steps[0].records[9].moves.length, 2);
} finally {
  await new Promise((resolve, reject) => directServer.close(error => error ? reject(error) : resolve()));
  await rm(directory, { recursive: true, force: true });
}

console.log('Go direct save passed: AI record updates the formal pass bank.');
