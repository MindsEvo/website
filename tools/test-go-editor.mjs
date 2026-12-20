import assert from 'node:assert/strict';
import { mkdtemp, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { get } from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import bank from '../go/academy/liberties-bank.mjs';
import { libertyPosition, validateLibertiesBank } from '../go/academy/liberties-schema.mjs';

const require = createRequire(import.meta.url);
const { createService } = require('../server/src/goLibertiesBankService.js');
const { createGoLibertiesBankRouter } = require('../server/src/goLibertiesBankRouter.js');
const express = createRequire(new URL('../server/package.json', import.meta.url))('express');
const directory = await mkdtemp(path.join(tmpdir(), 'mindsevo-go-editor-'));
const file = path.join(directory, 'bank.mjs');
try {
  await writeFile(file, `export default ${JSON.stringify(bank)};\n`);
  const service = createService(file);
  const current = await service.load();
  assert.deepEqual(current, bank);
  const changed = structuredClone(current);
  changed.demos[0].label = '编辑后的观察';
  changed.demos[0].steps[0].text = '新的步骤解说';
  changed.practices.push({
    label: '新找气题', stones: [[0, 0, 'B'], [0, 1, 'W']], hint: '查看相邻空点。',
    positions: {
      13: [[0, 0, 'B'], [-6, -6, 'W']],
      19: [[0, 0, 'B'], [-9, -9, 'W']]
    }
  });
  const saved = await service.save(changed);
  assert.equal(saved.revision, current.revision + 1);
  assert.deepEqual(await service.load(), saved);
  const imported = (await import(pathToFileURL(file).href)).default;
  assert.equal(imported.demos[0].steps[0].text, '新的步骤解说');
  assert.equal(imported.practices.at(-1).label, '新找气题');
  assert.equal(libertyPosition(imported.practices.at(-1), 9).board[0][0], null);
  assert.equal(libertyPosition(imported.practices.at(-1), 13).board[0][0], 'W');
  assert.equal(libertyPosition(imported.practices.at(-1), 19).board[0][0], 'W');
  await assert.rejects(service.save(changed), error => error.status === 409);

  const invalid = structuredClone(saved);
  invalid.practices.at(-1).stones.push([0, 8, 'B']);
  await assert.rejects(service.save(invalid), error => error.status === 400 && /超出棋盘/.test(error.message));
  const surrounded = structuredClone(saved);
  surrounded.practices.at(-1).stones = [[0, 0, 'B'], [0, 1, 'W'], [0, -1, 'W'], [1, 0, 'W'], [-1, 0, 'W']];
  await assert.rejects(service.save(surrounded), /至少要有一口气/);
  const noTarget = structuredClone(saved);
  noTarget.demos[0].steps[0].stones = [];
  await assert.rejects(service.save(noTarget), /目标位置必须有一颗黑棋/);
  const invalidSized = structuredClone(saved);
  invalidSized.practices.at(-1).positions[13].push([-7, 0, 'W']);
  await assert.rejects(service.save(invalidSized), /超出棋盘/);
  assert.deepEqual(await service.load(), saved);
  for (const size of [9, 13, 19]) assert.equal(libertyPosition(saved.practices.at(-1), size).board[Math.floor(size / 2)][Math.floor(size / 2)], 'B');
  assert.throws(() => validateLibertiesBank({ ...saved, unexpected: true }), /无效字段/);

  const first = structuredClone(saved);
  const second = structuredClone(saved);
  first.demos[0].label = '并发修改一';
  second.demos[0].label = '并发修改二';
  const results = await Promise.allSettled([service.save(first), service.save(second)]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.find(result => result.status === 'rejected').reason.status, 409);
  assert.equal((await service.load()).demos[0].label, '并发修改一');
  assert.ok((await readFile(file, 'utf8')).startsWith('export default '));
  const app = express();
  app.use(express.json());
  app.use('/api/v1/go/liberties-bank', createGoLibertiesBankRouter(file));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/v1/go/liberties-bank`;
    const origin = 'http://127.0.0.1:5500';
    const loaded = await (await fetch(url, { headers: { origin } })).json();
    assert.equal(loaded.bank.demos[0].label, '并发修改一');
    const forbidden = await fetch(url, { headers: { origin: 'https://example.com' } });
    assert.equal(forbidden.status, 403);
    const invalidHost = await new Promise((resolve, reject) => {
      get(url, { headers: { host: 'example.com', origin } }, response => {
        response.resume();
        resolve(response.statusCode);
      }).on('error', reject);
    });
    assert.equal(invalidHost, 403);
    loaded.bank.practices.at(-1).hint = '修改后的提示';
    const update = await fetch(url, {
      method: 'PUT', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(loaded.bank)
    });
    assert.equal(update.status, 200);
    const conflict = await fetch(url, {
      method: 'PUT', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(loaded.bank)
    });
    assert.equal(conflict.status, 409);
    assert.equal((await service.load()).practices.at(-1).hint, '修改后的提示');
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
} finally {
  await unlink(file);
  await rmdir(directory);
}
console.log('Go editor passed: saving, module loading, validation and concurrent edit protection.');
