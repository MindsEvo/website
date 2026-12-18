import assert from 'node:assert/strict';
import { createGame } from '../go/core.mjs';
import { toEnginePosition } from '../go/ai-adapter.mjs';
import { defaultKomi, loadGoSettings, saveGoSettings } from '../go/settings.mjs';

const storage = new Map();
globalThis.localStorage = {
  getItem: key => storage.has(key) ? storage.get(key) : null,
  setItem: (key, value) => storage.set(key, value)
};
assert.deepEqual(loadGoSettings(), { size: 9, komi: 3.5 });
for (const [size, komi] of [[9, 3.5], [13, 4.5], [19, 7.5]]) {
  assert.equal(defaultKomi(size), komi);
  assert.equal(saveGoSettings(size, komi), true);
  assert.deepEqual(loadGoSettings(), { size, komi });
}
assert.equal(saveGoSettings(9, 0), true);
assert.deepEqual(loadGoSettings(), { size: 9, komi: 0 });
assert.equal(saveGoSettings(9, 4), true);
assert.deepEqual(loadGoSettings(), { size: 9, komi: 4 });
assert.throws(() => saveGoSettings(9, 2.25), /贴目设置无效/);

let worker;
globalThis.Worker = class {
  constructor() { worker = this; }
  postMessage(message) {
    this.lastMessage = message;
    if (message.type === 'katago:analyze') {
      queueMicrotask(() => this.onmessage({
        data: { type: 'katago:analyze_result', id: message.id, ok: true, analysis: { moves: [] } }
      }));
    }
  }
};
const { analyzePosition } = await import('../go/engine-dist/go-engine.js');
for (const [size, komi] of [[9, 0], [9, 3.5], [13, 4], [13, 4.5], [19, 7.5], [19, 10]]) {
  await analyzePosition(toEnginePosition(createGame(size), komi));
  assert.equal(worker.lastMessage.komi, komi);
  assert.equal(worker.lastMessage.rules, 'chinese');
}
console.log('Go komi passed: defaults, saved settings, zero komi and AI worker requests.');
