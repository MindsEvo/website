import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { get } from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import metadata from '../go/academy/liberties-bank.mjs';
import scoreBank from '../go/academy/score-bank.mjs';
import { libertyPosition, validateLibertiesBank } from '../go/academy/liberties-schema.mjs';
import { loadStoredLibertiesBank, unpackLibertiesBank } from '../go/academy/liberties-storage.mjs';

const require = createRequire(import.meta.url);
const { createService } = require('../server/src/goLibertiesBankService.js');
const { createGoLibertiesBankRouter } = require('../server/src/goLibertiesBankRouter.js');
const express = createRequire(new URL('../server/package.json', import.meta.url))('express');
const bank = await loadStoredLibertiesBank(metadata, new URL('../go/academy/liberties-bank.mjs', import.meta.url));
const directory = await mkdtemp(path.join(tmpdir(), 'mindsevo-go-editor-'));
const file = path.join(directory, 'bank.mjs');
const scoreFile = path.join(directory, 'score-bank.mjs');
try {
  await writeFile(file, `export default ${JSON.stringify(bank)};\n`);
  const service = createService(file);
  const current = await service.load();
  assert.deepEqual(current, bank);
  const changed = structuredClone(current);
  changed.demos[0].label = '编辑后的观察';
  changed.demos[0].steps[0].text = '新的步骤解说';
  changed.demos[0].steps[0].records = {
    9: { turn: 'W', komi: 3.5, moves: [{ color: 'W', row: 0, col: 0, pass: false }, { color: 'B', pass: true }], explanation: '白先后停着。' }
  };
  changed.practices[0].explanations = { 9: '静态题解说，不依赖棋谱。' };
  const changedCorner = changed.practices[1].examples?.[0] || changed.practices[1];
  changedCorner.positions[9] = [[8, 0, 'B'], [8, 1, 'B']];
  changedCorner.targets = { 9: [8, 0] };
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
  const metadata = (await import(pathToFileURL(file).href)).default;
  assert.equal(metadata.format, 'sgf-positions-v2');
  assert.equal(metadata.demos[0].steps[0].stones, undefined);
  assert.equal(metadata.demos[0].steps[0].positions, undefined);
  assert.deepEqual(metadata.demos[0].steps[0].records[9], { explanation: '白先后停着。' });
  const fileNames = [
    ...metadata.demos.flatMap(item => item.steps),
    ...metadata.practices.flatMap(item => item.examples || [item])
  ].flatMap(part => Object.values(part.sgfFiles));
  const files = new Map(await Promise.all(fileNames.map(async name => [name, await readFile(path.join(directory, name), 'utf8')])));
  const firstName = metadata.demos[0].steps[0].sgfFiles[9];
  const sgf = files.get(firstName);
  assert.match(sgf, /^\(;FF\[4\]GM\[1\]CA\[UTF-8\]SZ\[9\]/);
  assert.match(sgf, /PL\[W\]KM\[3\.5\].*;W\[aa\];B\[\]/);
  const withFirst = content => new Map([...files, [firstName, content]]);
  assert.throws(() => unpackLibertiesBank(metadata, withFirst(sgf.replace('FF[4]', 'FF[3]'))), /不受支持/);
  assert.throws(() => unpackLibertiesBank(metadata, withFirst(sgf.replace('PL[W]', 'PL[W]C[注释]'))), /不支持/);
  const invalidFile = structuredClone(metadata);
  invalidFile.demos[0].steps[0].sgfFiles[9] = '../bad.sgf';
  assert.throws(() => unpackLibertiesBank(invalidFile, files), /文件名无效/);
  assert.throws(() => unpackLibertiesBank(metadata, withFirst(sgf.slice(0, -5))), /棋谱|缺少/);
  const imported = await loadStoredLibertiesBank(metadata, pathToFileURL(file));
  await writeFile(path.join(directory, firstName), `${sgf}\n`);
  await assert.rejects(service.load(), /校验失败/);
  await writeFile(path.join(directory, firstName), sgf);
  assert.deepEqual(await service.load(), imported);
  for (const [type, field] of [['demos', 'steps'], ['practices', 'examples']]) {
    changed[type].forEach((item, index) => {
      const before = item[field] || [item];
      const after = imported[type][index][field] || [imported[type][index]];
      before.forEach((part, partIndex) => {
        for (const size of [9, 13, 19]) {
          assert.deepEqual(libertyPosition(after[partIndex], size), libertyPosition(part, size));
        }
      });
    });
  }
  assert.equal(imported.demos[0].steps[0].text, '新的步骤解说');
  assert.deepEqual(imported.demos[0].steps[0].records[9], changed.demos[0].steps[0].records[9]);
  assert.equal(imported.practices[0].explanations[9], '静态题解说，不依赖棋谱。');
  assert.equal(imported.practices[0].records, undefined);
  const importedCorner = imported.practices[1].examples?.[0] || imported.practices[1];
  assert.equal(libertyPosition(importedCorner, 9).board[8][0], 'B');
  assert.equal(libertyPosition(importedCorner, 9).board[0][0], null);
  assert.deepEqual(importedCorner.targets, { 9: [8, 0] });
  assert.equal(imported.practices.at(-1).label, '新找气题');
  assert.equal(libertyPosition(imported.practices.at(-1), 9).board[0][0], null);
  assert.equal(libertyPosition(imported.practices.at(-1), 13).board[0][0], 'W');
  assert.equal(libertyPosition(imported.practices.at(-1), 19).board[0][0], 'W');
  await assert.rejects(service.save(changed), error => error.status === 409);

  const invalid = structuredClone(saved);
  invalid.practices.at(-1).positions[9].push([0, 8, 'B']);
  await assert.rejects(service.save(invalid), error => error.status === 400 && /超出棋盘/.test(error.message));
  const surrounded = structuredClone(saved);
  surrounded.practices.at(-1).positions[9] = [[0, 0, 'B'], [0, 1, 'W'], [0, -1, 'W'], [1, 0, 'W'], [-1, 0, 'W']];
  assert.doesNotThrow(() => validateLibertiesBank(surrounded));
  const noTarget = structuredClone(saved);
  noTarget.demos[0].steps[0].positions[9] = [];
  delete noTarget.demos[0].steps[0].records;
  assert.doesNotThrow(() => validateLibertiesBank(noTarget));
  (noTarget.practices[1].examples?.[0] || noTarget.practices[1]).pendingTargets = [9, 9];
  assert.throws(() => validateLibertiesBank(noTarget), /教学目标无效/);
  const badTarget = structuredClone(saved);
  (badTarget.practices[1].examples?.[0] || badTarget.practices[1]).targets[9] = [0, 0];
  assert.throws(() => validateLibertiesBank(badTarget), /教学目标必须是黑棋/);
  const invalidSized = structuredClone(saved);
  invalidSized.practices.at(-1).positions[13].push([-7, 0, 'W']);
  await assert.rejects(service.save(invalidSized), /超出棋盘/);
  const invalidMove = structuredClone(saved);
  invalidMove.demos[0].steps[0].records[9].moves[0].row = 4;
  invalidMove.demos[0].steps[0].records[9].moves[0].col = 4;
  await assert.rejects(service.save(invalidMove), /非法着法/);
  assert.deepEqual(await service.load(), saved);
  for (const size of [9, 13, 19]) assert.equal(libertyPosition(saved.practices.at(-1), size).board[Math.floor(size / 2)][Math.floor(size / 2)], 'B');
  assert.throws(() => validateLibertiesBank({ ...saved, unexpected: true }), /无效字段/);

  const first = structuredClone(saved);
  const second = structuredClone(saved);
  first.demos[0].label = '并发修改一';
  second.demos[0].label = '并发修改二';
  const fileCount = (await readdir(directory)).filter(name => /^go-position-/.test(name)).length;
  const results = await Promise.allSettled([service.save(first), service.save(second)]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.find(result => result.status === 'rejected').reason.status, 409);
  assert.equal((await service.load()).demos[0].label, '并发修改一');
  assert.equal((await service.load()).demos[0].steps[0].positionRef, saved.demos[0].steps[0].positionRef);
  assert.equal((await readdir(directory)).filter(name => /^go-position-/.test(name)).length, fileCount);
  assert.ok((await readFile(file, 'utf8')).startsWith('export default '));
  const app = express();
  app.use(express.json());
  app.use('/api/v1/go/bank', createGoLibertiesBankRouter(file));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/v1/go/bank?course=liberties`;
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

    const workspaceUrl = url.replace('/bank?', '/bank/workspace?');
    const publishedBefore = await readFile(file, 'utf8');
    const workspace = await (await fetch(workspaceUrl, { headers: { origin } })).json();
    assert.equal(workspace.workspace, true);
    assert.equal(workspace.capabilities.deletedGames, true);
    workspace.bank.demos[0].steps[0].positions[9] = [];
    delete workspace.bank.demos[0].steps[0].records;
    const workspaceUpdate = await fetch(workspaceUrl, {
      method: 'PUT', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(workspace.bank)
    });
    assert.equal(workspaceUpdate.status, 200);
    assert.equal((await workspaceUpdate.json()).workspace, true);
    const workspaceConflict = await fetch(workspaceUrl, {
      method: 'PUT', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(workspace.bank)
    });
    assert.equal(workspaceConflict.status, 409);
    assert.equal(await readFile(file, 'utf8'), publishedBefore);
    const reloadedWorkspace = await (await fetch(workspaceUrl, { headers: { origin } })).json();
    assert.deepEqual(reloadedWorkspace.bank.demos[0].steps[0].positions[9], []);
    assert.notDeepEqual((await service.load()).demos[0].steps[0].positions[9], []);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
  const legacyApp = express();
  legacyApp.use(express.json());
  let legacyWrites = 0;
  legacyApp.put('/api/v1/go/bank', (_req, res) => { legacyWrites += 1; res.json({ ok: true }); });
  const legacyServer = await new Promise(resolve => {
    const listener = legacyApp.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const response = await fetch(`http://127.0.0.1:${legacyServer.address().port}/api/v1/go/bank/workspace?course=liberties`, {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(bank)
    });
    assert.equal(response.status, 404);
    assert.equal(legacyWrites, 0);
  } finally {
    await new Promise((resolve, reject) => legacyServer.close(error => error ? reject(error) : resolve()));
  }

  await writeFile(scoreFile, `export default ${JSON.stringify(scoreBank)};\n`);
  const scoreApp = express();
  scoreApp.use(express.json());
  scoreApp.use('/api/v1/go/bank', createGoLibertiesBankRouter(scoreFile, 'score'));
  scoreApp.use('/api/v1/go/default-bank', createGoLibertiesBankRouter());
  const scoreServer = await new Promise(resolve => {
    const listener = scoreApp.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const url = `http://127.0.0.1:${scoreServer.address().port}/api/v1/go/bank/workspace?course=score`;
    const defaultUrl = `http://127.0.0.1:${scoreServer.address().port}/api/v1/go/default-bank?course=score`;
    assert.equal((await (await fetch(defaultUrl)).json()).bank.demos[0].label, '人工手动数子');
    const loaded = await (await fetch(url)).json();
    assert.equal(loaded.bank.demos[0].steps[0].positionRef, scoreBank.demos[0].steps[0].positionRef);
    loaded.bank.demos[0].steps[0].records = { 9: { turn: 'B', komi: 3.5, explanation: '',
      moves: [{ color: 'B', row: 0, col: 0, pass: false }, { color: 'W', pass: true }, { color: 'B', pass: true }] } };
    const response = await fetch(url, { method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(loaded.bank) });
    assert.equal(response.status, 200);
    const reloaded = (await (await fetch(url)).json()).bank;
    assert.deepEqual(reloaded.demos[0].steps[0].records[9], loaded.bank.demos[0].steps[0].records[9]);
    assert.equal(libertyPosition(reloaded.demos[0].steps[0], 9).board.flat().filter(Boolean).length, 0);
    reloaded.demos[0].steps[0].records[9].moves[0].row = 9;
    const invalid = await fetch(url, { method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(reloaded) });
    assert.equal(invalid.status, 400);
    assert.equal((await (await fetch(url)).json()).bank.demos[0].steps[0].records[9].moves[0].row, 0);
  } finally {
    await new Promise((resolve, reject) => scoreServer.close(error => error ? reject(error) : resolve()));
  }
} finally {
  await unlink(file);
  await unlink(scoreFile).catch(error => { if (error.code !== 'ENOENT') throw error; });
  await unlink(path.join(directory, 'editor-score-bank.mjs')).catch(error => { if (error.code !== 'ENOENT') throw error; });
  await unlink(path.join(directory, 'editor-bank.mjs')).catch(error => { if (error.code !== 'ENOENT') throw error; });
  for (const name of await readdir(directory)) {
    if (/^(liberties-positions-[0-9a-f-]{36}|go-position-[0-9a-f]{64})\.sgf$/.test(name)) await unlink(path.join(directory, name));
  }
  await rmdir(directory);
}
console.log('Go editor passed: saving, module loading, validation and concurrent edit protection.');
