import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  OPENING_THINKING_GROUPS,
  selectOpeningPuzzles, selectOpeningPuzzlesForSection
} from '../chinese-chess/academy/opening/opening-catalog.mjs';
import { OPENING_QUESTIONS, OPENING_QUESTIONS_BY_TOPIC } from '../chinese-chess/academy/opening/opening-questions.mjs';

test('opening-thinking games remain available by thinking topic, separate from the knowledge base', async () => {
  const manifest = JSON.parse(await readFile(new URL('../chinese-chess/bank/manifest.json', import.meta.url), 'utf8'));
  const catalog = JSON.parse(await readFile(new URL('../chinese-chess/bank/classifications.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(OPENING_THINKING_GROUPS), [
    '主动与先手', '中央与空间', '发展与协调', '结构与布局', '安全与风险', '效率与价值'
  ]);
  const games = manifest.categories.flatMap(category => category.items).filter(item =>
    item.classifications?.some(entry => entry.family === 'opening' && entry.group in OPENING_THINKING_GROUPS));
  assert.equal(games.length, 30);
  for (const [group, [category]] of Object.entries(OPENING_THINKING_GROUPS)) {
    assert.deepEqual(catalog.groups.opening[group], [category]);
    const selected = selectOpeningPuzzlesForSection(selectOpeningPuzzles(manifest, category, group), 'practice');
    assert.equal(selected.length, 5, group);
    for (const game of selected) {
      assert.ok(games.includes(game), game.id);
      assert.deepEqual(selectOpeningPuzzlesForSection([game], 'observation'), []);
      const metadata = JSON.parse(await readFile(new URL(`../chinese-chess/bank/${game.metadata}`, import.meta.url), 'utf8'));
      assert.ok(metadata.displayInfo.chineseName.startsWith(`${group}：`), game.id);
    }
  }
  const knowledge = { id: 'oc_knowledge_L1-001', lessonSections: ['observation'] };
  const thinking = { id: 'oc_thinking_L1-001', lessonSections: ['practice'] };
  assert.deepEqual(selectOpeningPuzzlesForSection([knowledge, thinking], 'observation'), [knowledge]);
  assert.deepEqual(selectOpeningPuzzlesForSection([knowledge, thinking], 'practice'), [thinking]);
});

test('opening questions are organized by the same six thinking topics', () => {
  const original = Object.values(OPENING_QUESTIONS_BY_TOPIC).flat();
  const classified = Object.values(OPENING_QUESTIONS).flat();
  assert.equal(classified.length, original.length);
  assert.deepEqual(new Set(classified.map(question => question.id)), new Set(original.map(question => question.id)));
  assert.deepEqual(Object.keys(OPENING_QUESTIONS), Object.keys(OPENING_THINKING_GROUPS));
  assert.equal(classified.length, 18);
  for (const group of Object.keys(OPENING_THINKING_GROUPS)) assert.equal(OPENING_QUESTIONS[group].length, 3, group);
});
