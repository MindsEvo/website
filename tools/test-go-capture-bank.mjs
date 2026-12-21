import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import metadata from './fixtures/go-capture-bank.mjs';
import { validateCaptureBank } from '../go/academy/capture-schema.mjs';
import { libertyPosition } from '../go/academy/liberties-schema.mjs';
import { libertyDirectoryEntries } from '../go/academy/liberties-directory.mjs';

const require = createRequire(import.meta.url);
const { createService } = require('../server/src/goLibertiesBankService.js');
const { createGoLibertiesBankRouter } = require('../server/src/goLibertiesBankRouter.js');
const express = createRequire(new URL('../server/package.json', import.meta.url))('express');
const directory = await mkdtemp(path.join(tmpdir(), 'mindsevo-capture-'));
const file = path.join(directory, 'bank.mjs');
try {
  validateCaptureBank(metadata);
  const demoEntries = libertyDirectoryEntries(metadata, 'demos', true);
  assert.equal(demoEntries.length, metadata.demos.length);
  assert.ok(demoEntries.every(item => item.partIndex === 0
    && item.position === metadata.demos[item.entryIndex].steps[0]));
  const invalid = structuredClone(metadata);
  invalid.practices[0].examples[0].solutions[9].move = [0, 0];
  assert.throws(() => validateCaptureBank(invalid), /答案不一致/);
  invalid.practices[0].examples[0].pendingTargets = [9];
  assert.doesNotThrow(() => validateCaptureBank(invalid));
  const open = structuredClone(metadata);
  open.practices[0].examples[0].solutions[9] = { mode: 'play', target: [4, 4] };
  assert.doesNotThrow(() => validateCaptureBank(open));
  open.practices[0].examples[0].solutions[9].target = [0, 0];
  assert.throws(() => validateCaptureBank(open), /目标必须是白棋/);
  const demo = structuredClone(metadata);
  demo.demos[0].steps[0].solutions[9] = { mode: 'play', target: [4, 4] };
  assert.throws(() => validateCaptureBank(demo), /教学配置无效/);
  await writeFile(file, `export default ${JSON.stringify(metadata)};\n`);
  const service = createService(file, 'capture');
  const input = await service.load();
  const example = input.practices[0].examples[0];
  example.positions = { 9: [] };
  example.pendingTargets = [9];
  example.explanations = { 9: '新的解说' };
  input.practices[1].examples[0].solutions[9] = { mode: 'play', target: [0, 4] };
  input.demos[0].steps[0].records = {
    9: { turn: 'B', komi: 3.5, explanation: '演示棋谱', moves: [
      { color: 'B', row: 0, col: 0, pass: false }, { color: 'W', pass: true }
    ] }
  };
  const saved = await service.save(input);
  assert.equal(saved.revision, 1);
  assert.deepEqual(await service.load(), saved);
  assert.equal(libertyPosition(saved.practices[0].examples[0], 9).board.flat().filter(Boolean).length, 0);
  assert.equal(libertyPosition(saved.practices[0].examples[0], 13).board[6][6], 'W');
  assert.deepEqual(saved.practices[0].examples[0].pendingTargets, [9]);
  assert.equal(saved.practices[0].examples[0].explanations[9], '新的解说');
  assert.equal(saved.demos[0].steps[0].records[9].moves.length, 2);
  assert.deepEqual(saved.practices[1].examples[0].solutions[9], { mode: 'play', target: [0, 4] });
  const stored = JSON.parse((await readFile(file, 'utf8')).slice('export default '.length).trimEnd().slice(0, -1));
  assert.equal(stored.format, 'sgf-positions-v2');
  assert.match(stored.practices[0].examples[0].sgfFiles[9], /^go-position-[0-9a-f]{64}\.sgf$/);
  await assert.rejects(service.save(input), error => error.status === 409);

  const app = express();
  app.use(express.json());
  app.use('/api/v1/go/bank', createGoLibertiesBankRouter(file, 'capture'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/v1/go/bank?course=capture`;
    const response = await fetch(url, { headers: { origin: 'http://127.0.0.1:5500' } });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.bank.revision, 1);
    const update = await fetch(url, {
      method: 'PUT', headers: { origin: 'http://127.0.0.1:5500', 'content-type': 'application/json' },
      body: JSON.stringify(body.bank)
    });
    assert.equal(update.status, 200);
    const conflict = await fetch(url, {
      method: 'PUT', headers: { origin: 'http://127.0.0.1:5500', 'content-type': 'application/json' },
      body: JSON.stringify(body.bank)
    });
    assert.equal(conflict.status, 409);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
} finally {
  await unlink(file);
  for (const name of await readdir(directory)) {
    if (/^go-position-[0-9a-f]{64}\.sgf$/.test(name)) await unlink(path.join(directory, name));
  }
  await rmdir(directory);
}
console.log('Go capture bank passed: existing positions, pending targets, SGF, HTTP and concurrent saves.');
