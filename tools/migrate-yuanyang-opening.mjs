import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const bank = path.resolve('chinese-chess/bank');
const localRoot = path.join(bank, 'endgame/L1');
const mainFile = path.join(bank, 'manifest.json');
const localFile = path.join(localRoot, 'manifest.json');
const id = 'oc_鸳鸯炮_L1-003';
const oldIds = [1, 2, 3, 4].map(n => `oc_鸳鸯炮_L1-${String(n).padStart(3, '0')}`);
const directory = path.join(bank, 'opening/冷门/鸳鸯炮');
const load = file => fs.readFile(file, 'utf8').then(JSON.parse);
const originalFile = (n, suffix) => path.join(localRoot, 'custom', oldIds[n - 1], `${oldIds[n - 1]}${suffix}`);
const normalize = text => text.replace(/\r/g, '').split('\n').filter(line => line.trim()).join('\n');
const appendCategory = (text, category) => {
  const addition = JSON.stringify(category, null, 2).split('\n').map(line => `    ${line}`).join('\n');
  assert(/\n  \]\n}\s*$/.test(text), 'Unexpected manifest formatting');
  return text.replace(/\n  \]\n}\s*$/, `,\n${addition}\n  ]\n}\n`);
};

const mainText = await fs.readFile(mainFile, 'utf8');
const main = await load(mainFile);
const local = await load(localFile);
const custom = local.categories.find(category => category.key === 'custom');
assert(custom, 'Missing custom category');
const existing = main.categories.flatMap(category => category.items).find(item => item.id === id);
if (existing) {
  assert.equal(existing.classifications?.[0]?.group, '冷门');
  assert(!custom.items.some(item => oldIds.includes(item.id)));
  console.log('鸳鸯炮已经迁移。');
  process.exit(0);
}
assert(oldIds.every(oldId => custom.items.some(item => item.id === oldId)), 'Expected four source records');
assert(!main.categories.some(category => category.items.some(item => oldIds.includes(item.id))), 'ID collision in main manifest');
await assert.rejects(fs.access(directory), { code: 'ENOENT' });
const fens = await Promise.all(oldIds.map((_, index) => fs.readFile(originalFile(index + 1, '.fen'), 'utf8')));
assert(fens.every(fen => fen.trim() === fens[0].trim()), 'Different opening positions');
const explanations = await Promise.all([1, 2, 3].map(n => fs.readFile(originalFile(n, '_exp-001.txt'), 'utf8')));
assert.equal(normalize(explanations[0]), normalize(explanations[1]), 'First two explanations differ');
assert.equal(explanations[2], await fs.readFile(path.join(localRoot, 'custom', oldIds[3], '鸳鸯炮_exp-001.txt'), 'utf8'), 'Fourth explanation differs');
const score = await fs.readFile(originalFile(3, '-001.txt'), 'utf8');
assert(score.trim(), 'Missing score');
const metadata = await load(originalFile(3, '.json'));
const base = 'opening/冷门/鸳鸯炮';
const files = {
  fen: `${base}/${id}.fen`,
  metadata: `${base}/${id}.json`,
  solutions: [`${base}/${id}-001.txt`],
  explanations: [`${base}/${id}_exp-001.txt`, `${base}/${id}_exp-002.txt`]
};
const item = {
  id, title: '鸳鸯炮', label: '鸳鸯炮', ...files,
  classifications: [{ family: 'opening', group: '冷门', category: '鸳鸯炮' }],
  lessonSections: ['observation'],
  type: 'opening', difficulty: 'L1',
  previousIds: oldIds.filter(oldId => oldId !== id)
};
const nextMain = structuredClone(main);
nextMain.categories.push({
  key: 'opening/L1/rare', family: 'opening', familyLabel: '开局基因',
  level: 'L1', label: '冷门', items: [item]
});
const nextLocal = structuredClone(local);
nextLocal.categories.find(category => category.key === 'custom').items = custom.items.filter(entry => !oldIds.includes(entry.id));
await fs.mkdir(directory, { recursive: true });
await Promise.all([
  fs.writeFile(path.join(bank, files.fen), fens[2]),
  fs.writeFile(path.join(bank, files.metadata), `${JSON.stringify({ ...metadata, classifications: item.classifications, previousIds: item.previousIds }, null, 2)}\n`),
  fs.writeFile(path.join(bank, files.solutions[0]), score),
  fs.writeFile(path.join(bank, files.explanations[0]), explanations[2]),
  fs.writeFile(path.join(bank, files.explanations[1]), explanations[0])
]);
await fs.writeFile(mainFile, appendCategory(mainText, nextMain.categories.at(-1)));
await fs.writeFile(localFile, `${JSON.stringify(nextLocal, null, 2)}\n`);
for (const oldId of oldIds) await fs.rm(path.join(localRoot, 'custom', oldId), { recursive: true });
console.log('鸳鸯炮已合并为一局，迁移到开局/冷门，保留棋谱及两份独立解说。');
