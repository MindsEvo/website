import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CLASSIFICATION_GROUPS, validClassification } from '../chinese-chess/academy/classification.mjs';
import { ATTACKING_GROUPS, selectAttackingPuzzles } from '../chinese-chess/academy/attacking/attacking-catalog.mjs';
import { selectTacticsPuzzles } from '../chinese-chess/academy/tactics/tactics-catalog.mjs';
import { TACTICS_GROUPS, selectTacticsPuzzlesForSection } from '../chinese-chess/academy/tactics/tactics-catalog.mjs';
import { OPENING_GROUPS, OPENING_SUBGROUPS, selectOpeningPuzzles } from '../chinese-chess/academy/opening/opening-catalog.mjs';
import { selectCoursePuzzlesForSection } from '../chinese-chess/academy/course-puzzle-levels.mjs';
import { createGameFromFen, getGameStatus, makeMove } from '../chinese-chess/core.mjs';
import { buildNotationPlayback } from '../chinese-chess/shared/notation-playback.mjs';

const classifications = [
  { family: 'tactics', group: '位控与诱导', category: '困子' },
  { family: 'attacking', group: '炮类', category: '重炮' }
];
const extendedGroups = {
  ...CLASSIFICATION_GROUPS,
  tactics: { ...CLASSIFICATION_GROUPS.tactics, 自定义: ['测试分类'] }
};
assert.ok(classifications.every(classification => validClassification(classification, extendedGroups)));
assert.ok(classifications.every(classification => validClassification(classification)));
assert.equal(validClassification({ family: 'tactics', group: '自定义', category: '测试分类' }), false);
assert.equal(validClassification({ family: 'tactics', group: '错误', category: '困子' }), false);
const puzzle = { id: 'eg_test_L2-001', title: '测试', classifications, lessonSections: ['observation'] };
const manifest = { categories: [{ family: 'endgame', key: 'endgame/L2/cannon', items: [puzzle] }] };
assert.deepEqual(selectTacticsPuzzles(manifest, '困子'), [puzzle]);
assert.deepEqual(selectAttackingPuzzles(manifest, '重炮'), [puzzle]);
assert.deepEqual(selectTacticsPuzzles(manifest, '弃子'), []);
assert.deepEqual(selectCoursePuzzlesForSection([puzzle], 'observation'), []);
assert.deepEqual(selectCoursePuzzlesForSection([puzzle], 'practice'), [puzzle]);

assert.deepEqual(CLASSIFICATION_GROUPS.attacking, ATTACKING_GROUPS);
const manualManifest = JSON.parse(await readFile(new URL('../chinese-chess/bank/endgame/L1/manifest.json', import.meta.url), 'utf8'));
const manualTactics = manualManifest.categories.flatMap(category => category.items)
  .filter(item => item.type === 'tactics');
for (const item of manualTactics) {
  for (const entry of item.classifications || []) {
    if (entry.family === 'tactics') assert.ok(validClassification(entry), `${item.id}: ${entry.group} → ${entry.category}`);
  }
}
const stalemateIds = ['tac_精彩的困毙_L1-001', 'tac_困毙_L1-001', 'tac_困毙_L1-002'];
const stalemates = manualTactics.filter(item => stalemateIds.includes(item.id));
assert.equal(stalemates.length, stalemateIds.length);
for (const item of stalemates) {
  assert.equal(item.classificationPending, undefined);
  assert.deepEqual(item.classifications, [{ family: 'tactics', group: '位控与诱导', category: '困毙' }]);
}
const movedStalemate = stalemates.find(item => item.id === 'tac_困毙_L1-002');
assert.ok(movedStalemate.previousIds.includes('at_困毙_L1-001'));
assert.equal(movedStalemate.solutions.length, 1);
assert.equal(movedStalemate.explanations.length, 1);
const stalemateBank = { categories: [{ key: 'tactics/L1/custom', family: 'tactics', items: stalemates }] };
assert.deepEqual(selectTacticsPuzzles(stalemateBank, '困毙', '位控与诱导'), stalemates);
assert.deepEqual(selectTacticsPuzzlesForSection(stalemates, 'observation'), stalemates);
assert.deepEqual(selectTacticsPuzzles(stalemateBank, '待定'), []);
assert.ok(!ATTACKING_GROUPS.综合与特殊类.includes('困毙'));
const customBank = new URL('../chinese-chess/bank/endgame/L1/', import.meta.url);
const migratedFen = await readFile(new URL(movedStalemate.fen, customBank), 'utf8');
const migratedSolution = await readFile(new URL(movedStalemate.solutions[0], customBank), 'utf8');
assert.ok((await readFile(new URL(movedStalemate.explanations[0], customBank), 'utf8')).length > 0);
const playback = buildNotationPlayback(migratedFen, migratedSolution);
const migratedGame = createGameFromFen(migratedFen);
for (const move of playback.moves) makeMove(migratedGame, move.from, move.to);
assert.equal(getGameStatus(migratedGame).type, 'stalemate');
for (const id of [
  'tac_借力_L1-001',
  'tac_接力_L1-001',
  'tac_等着_L1-001',
  'tac_等着_L1-002',
  'tac_串打_L1-001',
  'tac_串打_L1-002'
]) {
  const item = manualTactics.find(puzzle => puzzle.id === id);
  assert.equal(item.classificationPending, true, `${id} is explicitly pending`);
  assert.equal(Boolean(item.classifications?.some(entry => entry.family === 'tactics')), false);
}
const pendingTactic = manualTactics.find(item => item.id === 'tac_借力_L1-001');
assert.deepEqual(selectTacticsPuzzles({ categories: [
  { key: 'tactics/L1/custom', family: 'tactics', items: [pendingTactic] }
] }, '待定'), [pendingTactic]);
const borrowedSupport = manualTactics.find(item => item.id === 'tac_弃子引离马后炮白脸将_L2-001');
assert.deepEqual(borrowedSupport.classifications.filter(entry => entry.family === 'tactics')
  .map(entry => entry.category), ['引离']);
const doubleThreat = manualTactics.find(item => item.id === 'tac_双重威胁_L1-001');
assert.deepEqual(doubleThreat.classifications.find(entry => entry.family === 'tactics'),
  { family: 'tactics', group: '得子', category: '捉双' });
for (const [group, methods] of Object.entries(ATTACKING_GROUPS)) {
  for (const method of methods) {
    const classification = { family: 'attacking', group, category: method };
    assert.ok(validClassification(classification));
    for (const level of ['L1', 'L2', 'L3']) {
      const item = { id: `at_测试_${level}-001`, title: '测试', classifications: [classification] };
      const bank = { categories: [{ family: 'attacking', items: [item] }] };
      const selected = selectAttackingPuzzles(bank, method);
      assert.deepEqual(selected, [item], `${group} → ${method} ${level}`);
      assert.deepEqual(selectCoursePuzzlesForSection(selected, 'observation'), level === 'L1' ? [item] : []);
      assert.deepEqual(selectCoursePuzzlesForSection(selected, 'practice'), level === 'L1' ? [] : [item]);
    }

    const courseGroups = {
      tactics: { groups: TACTICS_GROUPS, select: selectTacticsPuzzles },
      opening: { groups: OPENING_GROUPS, select: selectOpeningPuzzles }
    };
    for (const [family, { groups, select }] of Object.entries(courseGroups)) {
      for (const [group, names] of Object.entries(groups)) {
        const categories = group === '待定' ? ['待定'] : names.flatMap(name =>
          family === 'opening' ? OPENING_SUBGROUPS[name] || [name] : [name]);
        if (family === 'opening' && group === '炮类') categories.push('五六炮对屏风马', '五六炮对反宫马');
        assert.deepEqual(CLASSIFICATION_GROUPS[family][group], categories);
        for (const category of categories) {
          const classification = { family, group, category };
          assert.ok(validClassification(classification));
          for (const level of ['L1', 'L2', 'L3']) {
            const item = { id: `eg_测试_${level}-001`, title: '测试', classifications: [classification] };
            const originals = family === 'opening' ? [
              { id: 'oc_待定中炮对屏风马棋局_L1-003' }, { id: 'oc_弃车十三招_L1-002' }
            ] : [];
            const bank = { categories: [{ family: 'endgame', items: [item] }, { family: 'opening', items: originals }] };
            const selected = select(bank, category).filter(entry => entry === item);
            assert.deepEqual(selected, [item], `${family} ${group} → ${category} ${level}`);
            assert.deepEqual(selectCoursePuzzlesForSection(selected, 'observation'), level === 'L1' ? [item] : []);
            assert.deepEqual(selectCoursePuzzlesForSection(selected, 'practice'), level === 'L1' ? [] : [item]);
          }
        }
      }
    }
  }
}
