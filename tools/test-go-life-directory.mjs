import assert from 'node:assert/strict';
import { mkdtemp, readdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash, randomUUID } from 'node:crypto';
import metadata from '../go/academy/life-bank.mjs';
import { createLifeDirectoryBank } from '../go/academy/shape-study-lesson.mjs';
import { libertyPosition } from '../go/academy/liberties-schema.mjs';
import { loadStoredLibertiesBank, packLibertiesBank, unpackLibertiesBank } from '../go/academy/liberties-storage.mjs';
import { libertyDirectoryEntries } from '../go/academy/liberties-directory.mjs';
import { copyEditorPosition, editorDirectoryEntries } from '../go/academy/editor-bank.mjs';
import { pendingDirectoryEntries } from '../go/academy/pending-directory.mjs';
import { createGame, playStone } from '../go/core.mjs';

const published = await loadStoredLibertiesBank(metadata, new URL('../go/academy/life-bank.mjs', import.meta.url));
const boardSix = editorDirectoryEntries(published, 'demos', 'life')[9];
assert.equal(boardSix.label, '板六：边与角');
assert.equal(boardSix.group, 'demos:9');
assert.equal(boardSix.number, 1);
for (const size of [9, 13, 19]) assert.equal(libertyPosition(boardSix.position, size).board.flat().filter(Boolean).length, 0);
const original = createLifeDirectoryBank();
const packed = packLibertiesBank(original, text => `go-position-${createHash('sha256').update(text).digest('hex')}.sgf`, randomUUID);
const bank = unpackLibertiesBank(packed.metadata, packed.files);
const released = [{ type: 'demos', group: 'demos:9', number: 1, label: '板六：边与角', position: original.demos[9].steps[0] }];
assert.equal(pendingDirectoryEntries(published, bank, 'life', released).demos.some(item => item.group === 'demos:9'), false);
for (const type of ['demos', 'practices', 'quizzes']) {
  const entries = libertyDirectoryEntries(bank, type);
  assert.equal(entries.length, original[type].length);
  assert.deepEqual(bank[type].map(item => item.label), original[type].map(item => item.label));
  for (const [index, entry] of entries.entries()) {
    const source = type === 'demos' ? original.demos[index].steps[0] : original[type][index];
    for (const size of [9, 13, 19]) {
      assert.deepEqual(libertyPosition(entry.position, size).board, libertyPosition(source, size).board);
    }
  }
}

const { createService } = createRequire(import.meta.url)('../server/src/goLibertiesBankService.js');
const { createGoLibertiesBankRouter } = createRequire(import.meta.url)('../server/src/goLibertiesBankRouter.js');
const express = createRequire(new URL('../server/package.json', import.meta.url))('express');
const directory = await mkdtemp(path.join(tmpdir(), 'mindsevo-life-bank-'));
const file = path.join(directory, 'life-bank.mjs');
try {
  await writeFile(file, `export default ${JSON.stringify(bank)};\n`);
  const workingService = createService(file, 'life', true);
  const workspace = await workingService.load();
  workspace.demos[9].steps[0].positions[9].push([0, 0, 'B']);
  workspace.demos.push({
    label: '板六-02', editorGroup: 'demos:9', editorGroupLabel: '板六：边与角', editorNumber: 2,
    steps: [copyEditorPosition(workspace.demos[9].steps[0])]
  });
  await workingService.save(workspace);
  const restored = await workingService.load();
  const pending = pendingDirectoryEntries(bank, restored, 'life').demos.filter(item => item.group === 'demos:9');
  assert.deepEqual(pending.map(item => [item.number, item.changed]), [[1, true], [2, false]]);
  assert.deepEqual(pendingDirectoryEntries(published, restored, 'life', released).demos
    .filter(item => item.group === 'demos:9').map(item => [item.number, item.changed]), [[1, true], [2, false]]);
  assert.equal(libertyPosition(pending[0].position, 9).board[0][0], 'B');
  assert.equal(libertyPosition(pending[1].position, 9).board[0][0], 'B');
  const service = createService(file, 'life');
  const changed = await service.load();
  const part = changed.practices[0];
  const { board, row, col } = libertyPosition(part, 9);
  assert.equal(board[8][8], null);
  const game = createGame(9, { board, turn: 'B' });
  assert.equal(playStone(game, 8, 8), true);
  part.records = { 9: { turn: 'B', komi: 3.5, moves: [{ color: 'B', row: 8, col: 8, pass: false }], explanation: '测试棋谱' } };
  part.explanations = { 9: '测试解说' };
  part.positions[13].push([12 - row, 12 - col, 'W']);
  const saved = await service.save(changed);
  assert.equal(saved.revision, bank.revision + 1);
  const loaded = await service.load();
  assert.equal(libertyPosition(loaded.practices[0], 13).board[12][12], 'W');
  assert.deepEqual(loaded.practices[0].records[9].moves, part.records[9].moves);
  assert.equal(loaded.practices[0].explanations[9], '测试解说');
  await assert.rejects(service.save(changed), /题库已被其他编辑修改/);
  const app = express();
  app.use(express.json());
  app.use('/api/v1/go/bank', createGoLibertiesBankRouter(file, 'life'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/v1/go/bank?course=life`;
    const response = await fetch(url);
    assert.equal(response.status, 200);
    const remote = (await response.json()).bank;
    remote.practices[0].explanations[9] = '接口保存解说';
    const update = await fetch(url, {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(remote)
    });
    assert.equal(update.status, 200);
    assert.equal((await service.load()).practices[0].explanations[9], '接口保存解说');
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
} finally {
  for (const name of await readdir(directory)) {
    if (name === 'life-bank.mjs' || name === 'editor-life-bank.mjs' || /^go-position-[0-9a-f]{64}\.sgf$/.test(name)) {
      await unlink(path.join(directory, name));
    }
  }
  await rmdir(directory);
}
console.log('Go life directory passed: lesson positions, SGF persistence, records and revision protection.');
