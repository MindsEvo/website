import test from 'node:test';
import assert from 'node:assert/strict';
import { collapsePuzzleBank, groupEndgameEntries, loadPuzzleBank, pairedExplanation, renderPuzzleBank } from '../chinese-chess/shared/puzzle-bank.mjs';
import { selectCoursePuzzlesForSection } from '../chinese-chess/academy/course-puzzle-levels.mjs';
import { selectTacticsPuzzlesForSection } from '../chinese-chess/academy/tactics/tactics-catalog.mjs';

test('attack and tactics lessons follow levels despite older section overrides', () => {
  const l1 = { id: 'tac_测试_L1-001', lessonSections: ['practice'] };
  const l2 = { id: 'tac_测试_L2-001', lessonSections: ['observation'] };
  const l3 = { id: 'at_测试_L3-001', lessonSections: ['observation'] };
  for (const select of [selectCoursePuzzlesForSection, selectTacticsPuzzlesForSection]) {
    assert.deepEqual(select([l3, l1, l2], 'observation'), [l1]);
    assert.deepEqual(select([l2, l3, l1], 'practice'), [l2, l3]);
  }
});

test('comprehensive directory groups phases before levels and retains unclassified records', () => {
  class Element {
    constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.textContent = ''; }
    append(...children) { this.children.push(...children); }
    setAttribute() {}
    addEventListener(type, handler) { if (type === 'click') this.click = handler; }
    querySelector(selector) { return selector === 'summary' ? this.children.find(child => child.tagName === 'summary') : null; }
    querySelectorAll(selector) {
      return selector === 'details'
        ? this.children.flatMap(child => [...(child.tagName === 'details' ? [child] : []), ...child.querySelectorAll(selector)])
        : [];
    }
  }
  const originalDocument = globalThis.document;
  globalThis.document = { createElement: tag => new Element(tag) };
  try {
    const phase = category => ({ family: 'comprehensive', group: '综合运用', category });
    const game = { id: 'comp_组合_L2-001', title: '组合', classifications: [phase('残局'), phase('残局')] };
    const other = { id: 'tac_战术_L1-001', title: '战术', classifications: [phase('中局')] };
    const unclassified = { id: 'comp_待整理_L3-001', title: '待整理' };
    const ungraded = { id: 'comp_未分级', title: '未分级', classifications: [phase('开局')] };
    const source = { key: 'attacking/L1/rook', family: 'attacking', level: 'L1', items: [game, other] };
    const legacy = { key: 'attacking/legacy', family: 'attacking', items: [ungraded] };
    const custom = { key: 'comprehensive/L3/custom', family: 'comprehensive', level: 'L3', items: [unclassified] };
    const container = new Element('div');
    let selected;
    renderPuzzleBank(container, { categories: [source, legacy, custom] }, '', game.id, (category, item, family) => { selected = [category, item, family]; });
    const find = (element, text) => element.children.find(child => child.querySelector?.('summary')?.textContent === text);
    const family = find(container, '综合基因 (comprehensive)');
    assert.deepEqual(family.children.filter(child => child.tagName === 'details').map(child => child.querySelector('summary').textContent),
      ['开局', '中局', '残局', '待分类']);
    for (const name of ['开局', '中局', '残局']) {
      const branch = find(family, name);
      for (const level of ['L1 基础', 'L2 组合', 'L3 复杂']) assert.ok(find(branch, level));
    }
    assert.ok(find(find(family, '开局'), '未分级').children.some(child => child.dataset.puzzleId === ungraded.id));
    assert.ok(find(find(family, '中局'), 'L1 基础').children.some(child => child.dataset.puzzleId === other.id));
    const leaves = find(find(family, '残局'), 'L2 组合').children.filter(child => child.dataset.puzzleId === game.id);
    assert.equal(leaves.length, 1);
    leaves[0].click();
    assert.equal(selected[0], source);
    assert.equal(selected[1], game);
    assert.equal(selected[2], 'comprehensive');
    assert.ok(find(find(family, '待分类'), 'L3 复杂').children.some(child => child.dataset.puzzleId === unclassified.id));
    const filtered = new Element('div');
    renderPuzzleBank(filtered, { categories: [source, legacy, custom] }, 'l2', '', () => {});
    const filteredFamily = find(filtered, '综合基因 (comprehensive)');
    assert.ok(find(find(filteredFamily, '残局'), 'L2 组合').children.some(child => child.dataset.puzzleId === game.id));
    assert.equal(find(filteredFamily, '中局'), undefined);
  } finally { globalThis.document = originalDocument; }
});

test('classified endgames join existing level and piece groups without duplicating leaves', () => {
  const cannon = { key: 'endgame/L2/cannon', family: 'endgame', level: 'L2', label: '炮类', items: [{ id: 'eg_旧题_L2-001' }] };
  const custom = { key: 'endgame/L2/custom', family: 'endgame', level: 'L2', items: [] };
  const item = { id: 'eg_双炮臣压君_L2-001' };
  const entries = [
    { category: custom, item, entry: { family: 'endgame', group: '炮', category: '双炮杀王' } },
    { category: custom, item, entry: { family: 'endgame', group: '炮', category: '炮兵杀王' } },
    { category: custom, item, entry: { family: 'endgame', group: '马', category: '马炮杀王' } }
  ];
  const groups = groupEndgameEntries([cannon], entries, 'L2');
  assert.deepEqual(groups.map(group => [group.label, group.records.map(record => record.item.id)]), [
    ['马类', [item.id]], ['炮类', ['eg_旧题_L2-001', item.id]]
  ]);
  assert.equal(groups[1].records[1].category, custom);
  assert.deepEqual(groupEndgameEntries([cannon], entries, 'L1'), []);
  const withoutExisting = groupEndgameEntries([], entries.slice(0, 1), 'L2');
  assert.equal(withoutExisting[0].label, '炮类');
  assert.equal(withoutExisting[0].records[0].item, item);
});

test('attack classifications render in teaching group and method alongside existing puzzles', () => {
  class Element {
    constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.textContent = ''; }
    append(...children) { this.children.push(...children); }
    setAttribute() {}
    addEventListener(type, handler) { if (type === 'click') this.click = handler; }
    querySelector(selector) { return selector === 'summary' ? this.children.find(child => child.tagName === 'summary') : null; }
    querySelectorAll(selector) {
      return selector === 'details'
        ? this.children.flatMap(child => [...(child.tagName === 'details' ? [child] : []), ...child.querySelectorAll(selector)])
        : [];
    }
  }
  const originalDocument = globalThis.document;
  globalThis.document = { createElement: tag => new Element(tag) };
  try {
    const original = { id: 'at_重炮_L1-001', title: '重炮' };
    const item = { id: 'eg_新棋_L2-001', title: '新棋', classifications: [
      { family: 'attacking', group: '炮类', category: '重炮' },
      { family: 'attacking', group: '炮类', category: '马后炮' }
    ] };
    const source = { key: 'attacking/L2/cannon', family: 'attacking', level: 'L2', items: [original] };
    const custom = { key: 'endgame/L2/custom', family: 'endgame', level: 'L2', items: [item] };
    const container = new Element('div');
    let selected;
    renderPuzzleBank(container, { categories: [source, custom] }, '', '', (category, puzzle) => { selected = [category, puzzle]; });
    const find = (element, text) => element.children.find(child => child.querySelector?.('summary')?.textContent.startsWith(text));
    const family = find(container, '攻杀基因');
    const level1 = find(family, 'L1 基础');
    const level2 = find(family, 'L2 组合');
    const group = find(level2, '炮类');
    const cannon = find(group, '重炮');
    const horse = find(group, '马后炮');
    assert.ok(cannon && horse);
    const branches = container.querySelectorAll('details');
    assert.ok(branches.length > 0);
    assert.ok(branches.every(branch => !branch.open));
    branches[0].open = true;
    collapsePuzzleBank(container);
    assert.ok(branches.every(branch => !branch.open));
    assert.deepEqual(find(find(level1, '炮类'), '重炮').children.filter(child => child.dataset.puzzleId).map(child => child.dataset.puzzleId), [original.id]);
    assert.deepEqual(cannon.children.filter(child => child.dataset.puzzleId).map(child => child.dataset.puzzleId), [item.id]);
    assert.equal(horse.children.find(child => child.dataset.puzzleId).dataset.puzzleId, item.id);
    cannon.children.find(child => child.dataset.puzzleId === item.id).click();
    assert.equal(selected[1], item);
    assert.equal(selected[0].key, custom.key);
    assert.equal(family.children.some(child => child.querySelector?.('summary')?.textContent.includes('→')), false);
    const filtered = new Element('div');
    renderPuzzleBank(filtered, { categories: [source, custom] }, 'L2', '', () => {});
    const filteredFamily = find(filtered, '攻杀基因');
    assert.equal(find(filteredFamily, 'L1 基础'), undefined);
    assert.ok(find(find(find(filteredFamily, 'L2 组合'), '炮类'), '重炮')
      .children.some(child => child.dataset.puzzleId === item.id));
  } finally { globalThis.document = originalDocument; }
});

test('tactics with unresolved classifications appear under 待定', () => {
  class Element {
    constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.textContent = ''; }
    append(...children) { this.children.push(...children); }
    setAttribute() {}
    addEventListener() {}
    querySelector(selector) { return selector === 'summary' ? this.children.find(child => child.tagName === 'summary') : null; }
    querySelectorAll(selector) {
      return selector === 'details'
        ? this.children.flatMap(child => [...(child.tagName === 'details' ? [child] : []), ...child.querySelectorAll(selector)])
        : [];
    }
  }
  const originalDocument = globalThis.document;
  globalThis.document = { createElement: tag => new Element(tag) };
  try {
    const pendingTactic = { id: 'tac_待归类_L1-001', title: '待归类棋局', classificationPending: true };
    const advancedTactic = { id: 'tac_待归类_L3-001', title: '高级待归类棋局', classificationPending: true };
    const ungradedTactic = { id: 'tac_未分级', title: '未分级棋局', classificationPending: true };
    const container = new Element('div');
    renderPuzzleBank(container, { categories: [
      { key: 'tactics/L1/custom', family: 'tactics', level: 'L1', items: [pendingTactic, advancedTactic] },
      { key: 'tactics/custom', family: 'tactics', items: [ungradedTactic] }
    ] }, '', '', () => {});
    const family = container.children.find(child => child.querySelector('summary')?.textContent.startsWith('战术基因'));
    const level = family.children.find(child => child.querySelector('summary')?.textContent.startsWith('L1'));
    const pending = level.children.find(child => child.querySelector('summary')?.textContent.startsWith('待定'));
    assert.ok(pending?.children.some(child => child.dataset.puzzleId === pendingTactic.id));
    assert.ok(!pending.children.some(child => child.dataset.puzzleId === advancedTactic.id));
    const advanced = family.children.find(child => child.querySelector('summary')?.textContent.startsWith('L3'));
    assert.ok(advanced.children.some(child => child.children.some(leaf => leaf.dataset.puzzleId === advancedTactic.id)));
    const ungraded = family.children.find(child => child.querySelector('summary')?.textContent === '未分级');
    assert.ok(ungraded.children.some(child => child.children.some(leaf => leaf.dataset.puzzleId === ungradedTactic.id)));
  } finally { globalThis.document = originalDocument; }
});

test('tactics preserve merged flash attacks and separate deflection from attraction', () => {
  class Element {
    constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.textContent = ''; }
    append(...children) { this.children.push(...children); }
    setAttribute() {}
    addEventListener() {}
    querySelector(selector) { return selector === 'summary' ? this.children.find(child => child.tagName === 'summary') : null; }
    querySelectorAll(selector) {
      return selector === 'details'
        ? this.children.flatMap(child => [...(child.tagName === 'details' ? [child] : []), ...child.querySelectorAll(selector)])
        : [];
    }
  }
  const originalDocument = globalThis.document;
  globalThis.document = { createElement: tag => new Element(tag) };
  try {
    const classified = { id: 'tac_测试_L1-001', title: '测试', classifications: [
      { family: 'tactics', group: '得子', category: '闪击抽吃' }
    ] };
    const flash = { id: 'tac_旧闪将_L1-001', title: '旧闪将' };
    const attraction = { id: 'tac_旧吸引_L1-001', title: '旧吸引' };
    const deflection = { id: 'tac_旧引离_L1-001', title: '旧引离' };
    const editedAttraction = { id: 'tac_手工吸引_L1-001', title: '手工吸引', classifications: [
      { family: 'tactics', group: '位控与诱导', category: '吸引' }
    ] };
    const container = new Element('div');
    renderPuzzleBank(container, { categories: [
      { key: 'tactics/shanjiang', family: 'tactics', items: [flash] },
      { key: 'tactics/xiyin', family: 'tactics', items: [attraction] },
      { key: 'tactics/yinli', family: 'tactics', items: [deflection, editedAttraction] },
      { key: 'tactics/custom', family: 'tactics', items: [classified] }
    ] }, '', '', () => {});
    const find = (element, text) => element.children.find(child => child.querySelector?.('summary')?.textContent.startsWith(text));
    const family = find(container, '战术基因');
    const level = find(family, 'L1 基础');
    const merged = find(find(level, '得子'), '闪击抽吃');
    const positionControl = find(level, '位控与诱导');
    const induced = find(positionControl, '吸引');
    const deflected = find(positionControl, '引离');
    assert.deepEqual(merged.children.filter(child => child.dataset.puzzleId).map(child => child.dataset.puzzleId), [flash.id, classified.id]);
    assert.deepEqual(induced.children.filter(child => child.dataset.puzzleId).map(child => child.dataset.puzzleId), [attraction.id, editedAttraction.id]);
    assert.deepEqual(deflected.children.filter(child => child.dataset.puzzleId).map(child => child.dataset.puzzleId), [deflection.id]);
    assert.equal(find(positionControl, '引离与吸引'), undefined);
  } finally { globalThis.document = originalDocument; }
});

test('classified endgame, tactics and opening use their teaching categories', () => {
  class Element {
    constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.textContent = ''; }
    append(...children) { this.children.push(...children); }
    setAttribute() {}
    addEventListener() {}
    querySelector(selector) { return selector === 'summary' ? this.children.find(child => child.tagName === 'summary') : null; }
    querySelectorAll(selector) {
      return selector === 'details'
        ? this.children.flatMap(child => [...(child.tagName === 'details' ? [child] : []), ...child.querySelectorAll(selector)])
        : [];
    }
  }
  const originalDocument = globalThis.document;
  globalThis.document = { createElement: tag => new Element(tag) };
  try {
    const item = { id: 'eg_新棋_L2-001', title: '新棋', classifications: [
      { family: 'endgame', group: '炮', category: '双炮杀王' },
      { family: 'tactics', group: '位控与诱导', category: '困子' },
      { family: 'opening', group: '炮类', category: '中炮对屏风马' }
    ] };
    const pendingTactic = { id: 'tac_待归类_L1-001', title: '待归类棋局', classificationPending: true };
    const manifest = { categories: [
      { key: 'endgame/L2/custom', family: 'endgame', level: 'L2', items: [item] },
      { key: 'tactics/L1/custom', family: 'tactics', level: 'L1', items: [pendingTactic] },
      { key: 'opening/L1/other', family: 'opening', level: 'L1', items: [
        { id: 'oc_待定中炮对屏风马棋局_L1-003', title: '原题' }
      ] }
    ] };
    const container = new Element('div');
    renderPuzzleBank(container, manifest, '', '', () => {});
    const find = (element, text) => element.children.find(child => child.querySelector?.('summary')?.textContent.startsWith(text));
    const paths = [
      ['残局基因', 'L2 组合', '炮类', '双炮杀王'],
      ['战术基因', 'L2 组合', '位控与诱导', '困子'],
      ['开局基因', '炮类', '中炮', '中炮对屏风马']
    ];
    for (const path of paths) {
      const branch = path.reduce((parent, name) => find(parent, name), container);
      assert.ok(branch?.children.some(child => child.dataset.puzzleId === item.id), path.join(' → '));
    }
    const tactics = find(container, '战术基因');
    const pending = find(find(tactics, 'L1 基础'), '待定');
    assert.ok(pending?.children.some(child => child.dataset.puzzleId === pendingTactic.id));
  } finally { globalThis.document = originalDocument; }
});

test('manual explanation versions match solution versions, not array offsets', () => {
  const puzzle = { rootGene: 'manual', solutions: ['custom/id/id-001.txt', 'custom/id/id-003.txt'], explanations: ['custom/id/id_exp-003.txt'] };
  assert.equal(pairedExplanation(puzzle, 0), undefined);
  assert.equal(pairedExplanation(puzzle, 1), 'custom/id/id_exp-003.txt');
  assert.equal(pairedExplanation({ solutions: ['source.txt'], explanations: ['source_exp.txt'] }, 0), 'source_exp.txt');
});

test('merges legacy custom storage into the correct family and level with resolvable paths', async () => {
  const originalFetch = globalThis.fetch;
  const categories = [{ key: 'endgame/L1/rook', family: 'endgame', level: 'L1', items: [{ id: 'source' }] }];
  const items = ['eg_CUSTOM_L1-001', 'at_CUSTOM_L2-001', 'tac_CUSTOM_L3-001', 'comp_CUSTOM_L2-001'].map(id => ({
    id, rootGene: 'manual', fen: `custom/${id}/${id}.fen`, metadata: `custom/${id}/${id}.json`,
    solutions: [`custom/${id}/${id}-001.txt`], explanations: [`custom/${id}/${id}_exp-001.txt`]
  }));
  try {
    globalThis.fetch = async url => ({
      ok: true,
      json: async () => String(url).endsWith('endgame/L1/manifest.json')
        ? { categories: [{ key: 'custom', items }] }
        : { categories: structuredClone(categories) }
    });
    const bank = await loadPuzzleBank();
    assert.equal(bank.categories[0].items[0].id, 'source');
    for (const [index, family, level] of [[0, 'endgame', 'L1'], [1, 'attacking', 'L2'], [2, 'tactics', 'L3'], [3, 'comprehensive', 'L2']]) {
      const category = bank.categories.find(category => category.key === `${family}/${level}/custom`);
      assert.equal(category.family, family);
      assert.equal(category.level, level);
      for (const key of ['fen', 'metadata']) assert.equal(category.items[0][key], `endgame/L1/${items[index][key]}`);
      for (const key of ['solutions', 'explanations']) assert.deepEqual(category.items[0][key], items[index][key].map(file => `endgame/L1/${file}`));
      assert.equal(category.items[0].rootGene, 'manual');
    }
    globalThis.fetch = async () => ({ ok: false, status: 503 });
    await assert.rejects(loadPuzzleBank, /题库清单载入失败/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
