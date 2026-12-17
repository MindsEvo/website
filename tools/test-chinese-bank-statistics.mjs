import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePuzzleLevels, summarizeBank } from '../chinese-chess/analysis/statistics.mjs';

test('statistics deduplicate IDs while preserving multiple directory memberships', () => {
  const manifest = { categories: [{ items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }] };
  const entries = [
    { id: 'a', family: '残局', category: '车' },
    { id: 'a', family: '残局', category: '车' },
    { id: 'a', family: '综合', category: '残局' },
    { id: 'b', family: '残局', category: '车' }
  ];
  const stats = summarizeBank(manifest, entries, new Map([['a', 'L1'], ['b', 'L2']]));
  assert.equal(stats.total, 3);
  assert.equal(stats.counts.get('残局'), 2);
  assert.equal(stats.counts.get('综合'), 1);
  assert.deepEqual(stats.unlisted, ['c']);
  assert.deepEqual(stats.rows.map(({ family, category, level, count }) => [family, category, level, count]), [
    ['残局', '车', 'L1', 1], ['综合', '残局', 'L1', 1], ['残局', '车', 'L2', 1]
  ]);
  assert.throws(() => summarizeBank(manifest, [{ id: 'missing', family: '残局', category: '车' }], new Map()), /未知棋局/);
});

test('levels use identifiers, existing difficulty and metadata, surfacing fetch errors', async () => {
  const manifest = { categories: [
    { level: 'classic', items: [
      { id: 'oc_示例_L2-001', difficulty: 'L1' },
      { id: 'inline', difficulty: 'L3' },
      { id: 'historical', metadata: 'historical.json' },
      { id: 'broken', metadata: 'missing.json' },
      { id: 'unknown' }
    ] }
  ] };
  const fetchFile = async url => String(url).endsWith('historical.json')
    ? { ok: true, json: async () => ({ metadata: { difficulty: 'L1' } }) }
    : { ok: false, status: 404 };
  const { levels, errors } = await resolvePuzzleLevels(manifest, new URL('http://localhost/bank/'), fetchFile);
  assert.deepEqual([...levels.entries()].sort(), [
    ['broken', '未分级'], ['historical', 'L1'], ['inline', 'L3'],
    ['oc_示例_L2-001', 'L2'], ['unknown', '未分级']
  ]);
  assert.deepEqual(errors, ['broken：HTTP 404']);
});
