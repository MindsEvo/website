import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import metadata from '../go/academy/board-bank.mjs';
import { boardPoint, validateBoardBank } from '../go/academy/board-schema.mjs';
import { libertyPosition } from '../go/academy/liberties-schema.mjs';
import { loadStoredLibertiesBank } from '../go/academy/liberties-storage.mjs';
import { libertyDirectoryEntries } from '../go/academy/liberties-directory.mjs';

const bank = await loadStoredLibertiesBank(metadata, new URL('../go/academy/board-bank.mjs', import.meta.url), validateBoardBank);
assert.equal(libertyDirectoryEntries(bank, 'demos').length, 4);
assert.equal(libertyDirectoryEntries(bank, 'practices').length, 1);
for (const size of [9, 13, 19]) {
  const first = libertyPosition(bank.demos[0].steps[0], size).board;
  assert.equal(first.flat().filter(Boolean).length, 0);
  const step = libertyPosition(bank.demos[1].steps[2], size).board;
  assert.equal(step.flat().filter(Boolean).length, 2);
  for (const [name, color] of [['center', 'B'], ['top', 'W']]) {
    const [row, col] = boardPoint(name, size);
    assert.equal(step[row][col], color);
  }
  const rules = bank.demos[3].steps;
  for (const [index, points] of [
    [0, []],
    [1, [['center', 'B']]],
    [2, [['center', 'B'], ['centerUp', 'W']]],
    [3, [['center', 'B'], ['centerUp', 'W'], ['centerRight', 'B']]]
  ]) {
    const position = libertyPosition(rules[index], size).board;
    assert.equal(position.flat().filter(Boolean).length, points.length);
    for (const [name, color] of points) {
      const [row, col] = boardPoint(name, size);
      assert.ok(row > 0 && col > 0 && row < size - 1 && col < size - 1);
      assert.equal(position[row][col], color);
    }
  }
}
const invalidAnswer = structuredClone(bank);
invalidAnswer.practices[0].positions[13].push([-3, -3, 'W']);
assert.throws(() => validateBoardBank(invalidAnswer), /13 路落子区域没有足够空位/);
for (const moves of [
  [{ region: 'corner-stars', count: 5 }],
  [{ region: 'unknown', count: 1 }],
  [{ region: 'side-stars', count: 0 }],
  [{ region: 'center-star', count: 1 }, { region: 'center-star', count: 1 }],
  [{ region: 'center-star', count: 1 }, { point: 'A1' }]
]) {
  const invalid = structuredClone(bank);
  invalid.practices[0].moves = moves;
  assert.throws(() => validateBoardBank(invalid), /答案|区域/);
}
const invalidSize = structuredClone(bank);
invalidSize.demos[2].steps[0].boardSize = 10;
assert.throws(() => validateBoardBank(invalidSize), /棋盘尺寸无效/);
const invalidHighlight = structuredClone(bank);
invalidHighlight.demos[0].steps[0].highlights.intersections = ['unknown'];
assert.throws(() => validateBoardBank(invalidHighlight), /高亮坐标无效/);
const invalidAnimation = structuredClone(bank);
invalidAnimation.demos[0].steps[0].highlights.animation = 'blink-border';
assert.throws(() => validateBoardBank(invalidAnimation), /高亮动画无效/);
const missingCoordinates = structuredClone(bank);
missingCoordinates.demos[1].steps[0].highlights.coordinates = [];
assert.throws(() => validateBoardBank(missingCoordinates), /高亮动画无效/);
invalidAnimation.demos[0].steps[0].highlights.animation = ['sweep-horizontal', 'blink-intersections'];
assert.throws(() => validateBoardBank(invalidAnimation), /高亮动画无效/);
const outOfBoundsAnswer = structuredClone(bank);
outOfBoundsAnswer.practices[0].moves = [{ point: 'T19' }];
assert.throws(() => validateBoardBank(outOfBoundsAnswer), /答案坐标无效/);

const require = createRequire(import.meta.url);
const { createService } = require('../server/src/goLibertiesBankService.js');
const { createGoLibertiesBankRouter } = require('../server/src/goLibertiesBankRouter.js');
const express = createRequire(new URL('../server/package.json', import.meta.url))('express');
const directory = await mkdtemp(path.join(tmpdir(), 'mindsevo-go-board-bank-'));
const file = path.join(directory, 'board-bank.mjs');
try {
  await writeFile(file, `export default ${JSON.stringify(bank)};\n`);
  const service = createService(file, 'board');
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/v1/go/bank', createGoLibertiesBankRouter(file, 'board'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/v1/go/bank?course=board`;
    const headers = { origin: 'http://127.0.0.1:5500', 'content-type': 'application/json' };
    const original = (await (await fetch(url, { headers })).json()).bank;
    const changed = structuredClone(original);
    changed.demos[0].steps[0].positions[9].push([-4, -4, 'W']);
    changed.demos[0].steps[0].text = '修改后的步骤解说。';
    changed.demos[0].steps[0].explanations = { 9: '无棋谱的九路局面解说。' };
    const fixedPractice = structuredClone(changed.practices[0]);
    delete fixedPractice.positionRef;
    fixedPractice.moves = [{ point: 'A1' }, { point: 'right' }];
    fixedPractice.prompt = '请依次在 {A1} 和 {right} 落子。';
    fixedPractice.records = {
      9: { turn: 'B', komi: 3.5, moves: [{ color: 'B', row: 0, col: 0, pass: false }], explanation: '验证解说。' }
    };
    fixedPractice.explanations = { 9: '棋局整体解说。', 13: '十三路解说。' };
    changed.practices.push(fixedPractice);
    const response = await fetch(url, { method: 'PUT', headers, body: JSON.stringify(changed) });
    assert.equal(response.status, 200);
    const saved = (await response.json()).bank;
    assert.equal(saved.revision, original.revision + 1);
    assert.deepEqual(await service.load(), saved);
    assert.equal(libertyPosition(saved.demos[0].steps[0], 9).board[0][0], 'W');
    assert.equal(libertyPosition(saved.demos[0].steps[0], 13).board[0][0], null);
    assert.equal(saved.demos[0].steps[0].text, changed.demos[0].steps[0].text);
    assert.deepEqual(saved.demos[0].steps[0].explanations, { 9: '无棋谱的九路局面解说。' });
    assert.deepEqual(saved.practices[0].moves, changed.practices[0].moves);
    assert.deepEqual(saved.practices[1].moves, fixedPractice.moves);
    assert.deepEqual(saved.practices[1].records, fixedPractice.records);
    assert.deepEqual(saved.practices[1].explanations, fixedPractice.explanations);
    const indexSource = await readFile(file, 'utf8');
    assert.match(indexSource, /"format": "sgf-positions-v2"/);
    assert.match(indexSource, /"explanation": "验证解说。"/);
    const conflict = await fetch(url, { method: 'PUT', headers, body: JSON.stringify(changed) });
    assert.equal(conflict.status, 409);
    const invalid = structuredClone(saved);
    invalid.practices[1].moves = [{ point: 'not-a-point' }];
    const rejected = await fetch(url, { method: 'PUT', headers, body: JSON.stringify(invalid) });
    assert.equal(rejected.status, 400);
    assert.deepEqual(await service.load(), saved);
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
console.log('Go board bank passed: SGF, independent sizes, answer validation, records, HTTP saves and conflicts.');
