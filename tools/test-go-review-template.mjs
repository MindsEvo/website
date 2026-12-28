import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

for (const [page, prefix, active] of [
  ['shape-basics', 'shape', 'Practices'],
  ['attack-defense', 'ad', 'Practices'],
  ['endgame', 'endgame', 'Quizzes'],
  ['joseki', 'joseki', 'Quizzes'],
  ['layout', 'layout', 'Quizzes'],
  ['middlegame', 'mid', 'Quizzes'],
  ['tesuji', 'tesuji', 'Practices']
]) {
  const html = await readFile(new URL(`../go/academy/${page}.html`, import.meta.url), 'utf8');
  const start = html.indexOf(`id="${prefix}ReviewContent"`);
  assert.notEqual(start, -1, `${page}: review content missing`);
  const sections = [...html.slice(start).matchAll(/<section class="liberty-section">([\s\S]*?)<\/section>/g)].slice(0, 3);
  assert.deepEqual(sections.map(([, section]) => section.match(/<h3>(.*?)<\/h3>/)?.[1]), ['动态观察', '操作练习', '问答练习']);
  for (const [index, suffix] of ['Demos', 'Practices', 'Quizzes'].entries()) {
    assert.match(sections[index][1], new RegExp(`id="${prefix}Review${suffix}"`));
    if (suffix === active) {
      assert.match(sections[index][1], new RegExp(`<p class="board-lesson-prompt"><span id="${prefix}Task"></span></p>`));
      assert.match(sections[index][1], new RegExp(`id="${prefix}Options"`));
    } else {
      assert.match(sections[index][1], /待配置/);
    }
  }
}

console.log('Go review templates passed.');
