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
      queueMicrotask(() => {
        if (message.reportDuringSearchEveryMs) this.onmessage({
          data: { type: 'katago:analyze_update', id: message.id, ok: true, analysis: { rootVisits: 12, moves: [] } }
        });
        this.onmessage({
          data: { type: 'katago:analyze_result', id: message.id, ok: true, analysis: { moves: [] } }
        });
      });
    }
  }
};
const { analyzePosition } = await import('../go/engine-dist/go-engine.js');
for (const [size, komi] of [[9, 0], [9, 3.5], [13, 4], [13, 4.5], [19, 7.5], [19, 10]]) {
  await analyzePosition(toEnginePosition(createGame(size), komi));
  assert.equal(worker.lastMessage.komi, komi);
  assert.equal(worker.lastMessage.rules, 'chinese');
  assert.equal(worker.lastMessage.visits, 64);
  assert.equal(worker.lastMessage.maxTimeMs, 1800);
}
for (const [visits, maxTimeMs] of [[32, 900], [64, 1800], [128, 3600]]) {
  await analyzePosition(toEnginePosition(createGame(9), 3.5), undefined, { visits, maxTimeMs });
  assert.equal(worker.lastMessage.visits, visits);
  assert.equal(worker.lastMessage.maxTimeMs, maxTimeMs);
}
let progressVisits;
await analyzePosition(toEnginePosition(createGame(9), 3.5), undefined, {
  visits: 32, maxTimeMs: 900, onProgress: analysis => { progressVisits = analysis.rootVisits; }
});
assert.equal(worker.lastMessage.reportDuringSearchEveryMs, 250);
assert.equal(progressVisits, 12);
assert.throws(() => analyzePosition(toEnginePosition(createGame(9), 3.5), undefined, { visits: NaN, maxTimeMs: 900 }), /search limits/);
console.log('Go komi passed: defaults, saved settings, zero komi and AI worker requests.');
