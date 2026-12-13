import test from 'node:test';
import assert from 'node:assert/strict';
import { selectComprehensivePuzzles, selectComprehensivePuzzlesForSection } from '../chinese-chess/academy/comprehensive/comprehensive-catalog.mjs';
import { parsePuzzleName } from '../chinese-chess/rootgene/puzzle-name.mjs';

test('comprehensive entries reuse puzzles and default to level, with independent overrides', () => {
  const first = { id: 'tac_组合_L1-001', lessonSections: ['observation'], classifications: [
    { family: 'tactics', group: '位控与诱导', category: '封锁' },
    { family: 'comprehensive', group: '综合运用', category: '中局' }
  ] };
  const override = { id: 'comp_组合_L2-001', comprehensiveSections: ['observation', 'practice'], classifications: [
    { family: 'comprehensive', group: '综合运用', category: '中局' }
  ] };
  const automatic = { id: 'comp_残局_L3-001', classifications: [
    { family: 'comprehensive', group: '综合运用', category: '残局' }
  ] };
  const manifest = { categories: [{ items: [first, override, automatic] }] };
  const middle = selectComprehensivePuzzles(manifest, '中局');
  assert.deepEqual(middle, [first, override]);
  assert.deepEqual(selectComprehensivePuzzlesForSection(middle, 'observation'), [first, override]);
  assert.deepEqual(selectComprehensivePuzzlesForSection(middle, 'practice'), [override]);
  assert.deepEqual(selectComprehensivePuzzlesForSection([automatic], 'practice'), [automatic]);
  assert.deepEqual(first.lessonSections, ['observation']);
  assert.deepEqual(parsePuzzleName('comp_组合_L2-001', 'comp', 'L2'), { title: '组合', id: 'comp_组合_L2-001' });
});
