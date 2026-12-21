import assert from 'node:assert/strict';
import { mkdtemp, readdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import suicideBank from '../go/academy/suicide-bank.mjs';
import koBank from '../go/academy/ko-bank.mjs';
import { createGame, playStone } from '../go/core.mjs';
import { libertyPosition, validateLibertiesBank } from '../go/academy/liberties-schema.mjs';
import { validateSuicideBank } from '../go/academy/suicide-schema.mjs';
import { validateKoBank } from '../go/academy/ko-schema.mjs';

const require = createRequire(import.meta.url);
const { createService } = require('../server/src/goLibertiesBankService.js');
const { createGoLibertiesBankRouter } = require('../server/src/goLibertiesBankRouter.js');
const express = createRequire(new URL('../server/package.json', import.meta.url))('express');
const directory = await mkdtemp(path.join(tmpdir(), 'mindsevo-go-rule-banks-'));

function addEditableStone(part, size) {
  const { board, row, col } = libertyPosition(part, size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c]) continue;
      part.positions[size].push([r - row, c - col, 'W']);
      if (size === 9) part.stones = [...part.positions[9]];
      return [r, c];
    }
  }
  throw new Error(`No empty point found on ${size}x${size} test board.`);
}

for (const [type, bank] of [['suicide', suicideBank], ['ko', koBank]]) {
  const file = path.join(directory, `${type}-bank.mjs`);
  const endpoint = '/api/v1/go/bank';
  try {
    const validate = type === 'suicide' ? validateSuicideBank : validateKoBank;
    validate(bank);
    const invalid = structuredClone(bank);
    if (type === 'suicide') {
      invalid.practices[0].steps[0].positions = {
        9: [[9, 9, 'B']], 13: [[13, 13, 'B']], 19: [[19, 19, 'B']]
      };
      invalid.practices[0].steps[0].stones = [];
    } else {
      const start = invalid.demos[0].steps[0];
      start.positions = Object.fromEntries([9, 13, 19].map(size => [
        size, start.positions[size].filter(stone => stone[0] !== 0 || stone[1] !== 1)
      ]));
    }
    assert.throws(() => validate(invalid));
    validateLibertiesBank(bank);
    for (const size of [9, 13, 19]) {
      for (const part of [
        ...bank.demos.flatMap(demo => demo.steps),
        ...bank.practices.flatMap(practice => practice.steps || practice.examples || [practice]),
        ...(bank.quizzes || []).flatMap(quiz => quiz.steps || [quiz])
      ]) {
        assert.equal(libertyPosition(part, size).board.length, size);
      }
    }

    await writeFile(file, `export default ${JSON.stringify(bank)};\n`);
    const service = createService(file, type);
    const loaded = await service.load();
    const changed = structuredClone(loaded);
    changed.demos[0].label += '（已编辑）';
    const editableStep = changed.practices[0].steps[0];
    const editedPoints = {};
    for (const size of [9, 13, 19]) {
      editedPoints[size] = addEditableStone(editableStep, size);
    }
    const demoPoint = addEditableStone(changed.demos[0].steps[1], 9);
    const quizPoint = addEditableStone(changed.quizzes[0].steps[1], 9);
    const recordGame = createGame(9, { board: libertyPosition(editableStep, 9).board, turn: 'B' });
    let recordedMove = null;
    for (let row = 0; row < 9 && !recordedMove; row++) {
      for (let col = 0; col < 9 && !recordedMove; col++) {
        if (playStone(recordGame, row, col)) recordedMove = { color: 'B', row, col, pass: false };
      }
    }
    assert.ok(recordedMove);
    editableStep.records = { 9: {
      turn: 'B', komi: 3.5, moves: [recordedMove], explanation: '从题目初始局面继续对弈。'
    } };
    editableStep.explanations = { 9: '从题目初始局面继续对弈。' };
    const saved = await service.save(changed);
    assert.equal(saved.revision, loaded.revision + 1);
    const reloaded = await service.load();
    assert.equal(reloaded.demos[0].label, changed.demos[0].label);
    for (const size of [9, 13, 19]) {
      const { board } = libertyPosition(reloaded.practices[0].steps[0], size);
      assert.equal(board[editedPoints[size][0]][editedPoints[size][1]], 'W');
    }
    for (const [part, point] of [
      [reloaded.demos[0].steps[1], demoPoint],
      [reloaded.quizzes[0].steps[1], quizPoint]
    ]) {
      assert.equal(libertyPosition(part, 9).board[point[0]][point[1]], 'W');
    }
    assert.deepEqual(reloaded.practices[0].steps[0].records[9].moves, [recordedMove]);
    assert.equal(reloaded.practices[0].steps[0].explanations[9], '从题目初始局面继续对弈。');

    const app = express();
    app.use(express.json());
    app.use(endpoint, createGoLibertiesBankRouter(file, type));
    const server = await new Promise(resolve => {
      const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    });
    try {
      const url = `http://127.0.0.1:${server.address().port}${endpoint}?course=${type}`;
      const origin = 'http://127.0.0.1:5500';
      const response = await fetch(url, { headers: { origin } });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.bank.demos[0].label, changed.demos[0].label);
      body.bank.practices[0].hint += '（测试）';
      const update = await fetch(url, {
        method: 'PUT',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify(body.bank)
      });
      assert.equal(update.status, 200);
      assert.equal((await service.load()).practices[0].hint, body.bank.practices[0].hint);
    } finally {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  } finally {
    await unlink(file);
    for (const name of await readdir(directory)) {
      if (/^go-position-[0-9a-f]{64}\.sgf$/.test(name)) await unlink(path.join(directory, name));
    }
  }
}

const app = express();
app.use(express.json());
app.use('/api/v1/go/bank', createGoLibertiesBankRouter());
const server = await new Promise(resolve => {
  const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
});
try {
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/go/bank`;
  for (const type of ['liberties', 'board', 'capture', 'suicide', 'ko']) {
    const response = await fetch(`${baseUrl}?course=${type}`, {
      headers: { origin: 'http://127.0.0.1:5500' }
    });
    assert.equal(response.status, 200, `${type} bank should use the fixed endpoint`);
    assert.equal((await response.json()).ok, true);
  }
  const unsupported = await fetch(`${baseUrl}?course=unknown`, {
    headers: { origin: 'http://127.0.0.1:5500' }
  });
  assert.equal(unsupported.status, 400);
} finally {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

await rmdir(directory);
console.log('Go rule banks passed: validation, 9/13/19 layouts, SGF persistence and local APIs.');
