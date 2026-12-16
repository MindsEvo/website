import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { OPENING_ANNOTATIONS } from '../chinese-chess/academy/opening/opening-annotations.mjs';
import { OPENING_GROUPS, OPENING_SUBGROUPS, OPENING_ROOTS, OPENING_THINKING_GROUPS, selectOpeningPuzzles, selectOpeningPuzzlesForSection } from '../chinese-chess/academy/opening/opening-catalog.mjs';
import { buildNotationPlayback } from '../chinese-chess/shared/notation-playback.mjs';

function assertAcyclicSubgroups(type, ancestors = new Set()) {
  assert.ok(!ancestors.has(type), `Recursive opening menu: ${[...ancestors, type].join(' -> ')}`);
  const children = OPENING_SUBGROUPS[type];
  if (!children) return;
  const nextAncestors = new Set([...ancestors, type]);
  for (const child of children) assertAcyclicSubgroups(child, nextAncestors);
}

for (const types of Object.values(OPENING_GROUPS)) {
  for (const type of types) assertAcyclicSubgroups(type);
}

const bank = new URL('../chinese-chess/bank/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', bank), 'utf8'));
const pawnSubgroups = [...OPENING_SUBGROUPS['仙人指路'], ...OPENING_SUBGROUPS['对兵局']];
assert.equal(pawnSubgroups.length, 10, 'Pawn opening menu must have ten subcategories');
for (const name of pawnSubgroups) {
  assert.ok(OPENING_ROOTS.some(root => root.name === name), `Missing pawn opening root: ${name}`);
}
const fairyPawnIds = ['oc_仙人指路对飞象_L1-001', 'oc_仙人指路车炮配合经典_L1-002', 'oc_仙人指路侧翼空间经典_L1-003'];
const fairyPawnItems = selectOpeningPuzzlesForSection(selectOpeningPuzzles(manifest, '仙人指路对飞象'), 'observation');
assert.deepEqual(fairyPawnItems.map(item => item.id).sort(), [...fairyPawnIds].sort(), 'Fairy Pawn lessons must contain three historical games');
const counterPawnIds = ['oc_duibing_wang_shang_001', 'oc_duibing_xie_zhang_002', 'oc_duibing_zhu_tao_003'];
assert.deepEqual(selectOpeningPuzzles(manifest, '对兵转中炮').map(item => item.id).sort(), counterPawnIds.sort(), 'Counter Pawn to Central Cannon must retain three historical games');
const counterHorseIds = ['oc_duibing_horse_001', 'oc_duibing_horse_002', 'oc_duibing_horse_003'];
const counterHorseItems = selectOpeningPuzzles(manifest, '对兵互进右马');
assert.deepEqual(counterHorseItems.map(item => item.id).sort(), [...counterHorseIds].sort(), 'Counter Pawn mutual Knight lessons must contain three historical games');
const counterPawnCannonIds = ['oc_duibing_pawncannon_001', 'oc_duibing_pawncannon_002', 'oc_duibing_pawncannon_003'];
const counterPawnCannonItems = selectOpeningPuzzles(manifest, '对兵转兵底炮');
assert.deepEqual(counterPawnCannonItems.map(item => item.id).sort(), [...counterPawnCannonIds].sort(), 'Counter Pawn to Pawn-Bottom Cannon lessons must contain three historical games');
const counterElephantIds = ['oc_duibing_elephant_001', 'oc_duibing_elephant_002', 'oc_duibing_elephant_003'];
const counterElephantItems = selectOpeningPuzzles(manifest, '对兵飞相');
assert.deepEqual(counterElephantItems.map(item => item.id).sort(), [...counterElephantIds].sort(), 'Counter Pawn Flying Elephant lessons must contain three historical games');
const pawnCannonIds = ['oc_fairypawn_pawncannon_001', 'oc_fairypawn_pawncannon_002', 'oc_fairypawn_pawncannon_003'];
const pawnCannonItems = selectOpeningPuzzles(manifest, '仙人指路对卒底炮');
assert.deepEqual(pawnCannonItems.map(item => item.id).sort(), [...pawnCannonIds].sort(), 'Pawn-bottom Cannon lessons must contain three historical games');
const horseIds = ['oc_fairypawn_horse_001', 'oc_fairypawn_horse_002', 'oc_fairypawn_horse_003'];
const horseItems = selectOpeningPuzzles(manifest, '仙人指路对进马');
assert.deepEqual(horseItems.map(item => item.id).sort(), [...horseIds].sort(), 'Fairy Pawn against Knight must contain three historical games');
const centralIds = ['oc_fairypawn_central_001', 'oc_fairypawn_central_002', 'oc_fairypawn_central_003'];
const centralItems = selectOpeningPuzzles(manifest, '仙人指路对中炮');
assert.deepEqual(centralItems.map(item => item.id).sort(), [...centralIds].sort(), 'Fairy Pawn against Central Cannon must contain three historical games');
const palaceIds = ['oc_fairypawn_palace_001', 'oc_fairypawn_palace_002', 'oc_fairypawn_palace_003'];
const palaceItems = selectOpeningPuzzles(manifest, '仙人指路对过宫炮');
assert.deepEqual(palaceItems.map(item => item.id).sort(), [...palaceIds].sort(), 'Fairy Pawn against Palace-Crossing Cannon must contain three historical games');
for (const item of fairyPawnItems) {
  const thinking = item.classifications?.some(entry => entry.family === 'opening' && entry.group in OPENING_THINKING_GROUPS);
  assert.ok(!thinking, `Fairy Pawn lesson hidden by Knowledge Base section filter: ${item.id}`);
  assert.ok(item.lessonSections?.includes('observation'), `Fairy Pawn lesson missing Knowledge Base section: ${item.id}`);
}
for (const id of fairyPawnIds) {
  const annotation = OPENING_ANNOTATIONS[id];
  assert.ok(annotation?.moves.length >= 24, `Missing Fairy Pawn move-by-move explanations: ${id}`);
  assert.ok(annotation.highlightMoves, `Missing Fairy Pawn highlights: ${id}`);
  assert.ok(Object.keys(annotation.conceptArrows || {}).length >= 2, `Missing Fairy Pawn strategy diagrams: ${id}`);
}
const thinkingGroups = Object.values(manifest).filter(Array.isArray).flat()
  .filter(group => group.key?.startsWith('opening/thinking/'));
const fiveSixItems = manifest.categories.filter(category => category.family === 'opening')
  .flatMap(category => category.items)
  .filter(item => item.classifications?.some(entry => entry.family === 'opening' && entry.group === '五六炮'));
assert.equal(fiveSixItems.length, 6, 'Five-Six Cannon lesson count changed');
const fiveSevenItems = manifest.categories.filter(category => category.family === 'opening')
  .flatMap(category => category.items)
  .filter(item => item.classifications?.some(entry => entry.family === 'opening' && entry.group === '五七炮'));
assert.equal(fiveSevenItems.length, 6, 'Five-Seven Cannon lesson count changed');
const advisorCornerItems = manifest.categories.filter(category => category.family === 'opening')
  .flatMap(category => category.items)
  .filter(item => item.classifications?.some(entry => entry.family === 'opening' && entry.group === '士角炮'));
assert.equal(advisorCornerItems.length, 6, 'Advisor-Corner Cannon lesson count changed');
const palaceCannonItems = manifest.categories.filter(category => category.family === 'opening')
  .flatMap(category => category.items)
  .filter(item => item.classifications?.some(entry => entry.family === 'opening' && entry.group === '过宫炮'));
assert.equal(palaceCannonItems.length, 6, 'Palace-Crossing Cannon lesson count changed');
const mandarinDuckItems = manifest.categories.filter(category => category.family === 'opening')
  .flatMap(category => category.items)
  .filter(item => item.classifications?.some(entry => entry.family === 'opening' && entry.group === '冷门' && entry.category === '鸳鸯炮'));
assert.deepEqual(mandarinDuckItems.map(item => item.id).sort(), [
  'oc_yuanyang_central_001', 'oc_yuanyang_central_002', 'oc_yuanyang_central_003', 'oc_鸳鸯炮_L1-003'
].sort(), 'Mandarin Duck Cannon lessons must stay under Uncommon');
assert.deepEqual(OPENING_GROUPS['冷门'], ['鸳鸯炮', '铁滑车', '九尾龟']);
assert.ok(!OPENING_GROUPS['炮类'].includes('鸳鸯炮'), 'Mandarin Duck Cannon must not appear under Cannon');
const turtleBackItems = manifest.categories.filter(category => category.family === 'opening')
  .flatMap(category => category.items)
  .filter(item => item.classifications?.some(entry => entry.family === 'opening' && entry.group === '龟背炮'));
assert.equal(turtleBackItems.length, 3, 'Turtle-Back Cannon lesson count changed');
const screenHorseItems = selectOpeningPuzzlesForSection(manifest.categories.filter(category => category.family === 'opening')
  .flatMap(category => category.items)
  .filter(item => item.classifications?.some(entry => entry.family === 'opening' && entry.group === '屏风马')), 'observation');
assert.equal(screenHorseItems.length, 6, 'Screen Horse lesson count changed');
const counterPalaceHorseItems = manifest.categories.filter(category => category.family === 'opening')
  .flatMap(category => category.items)
  .filter(item => item.classifications?.some(entry => entry.family === 'opening' && entry.group === '反宫马'));
assert.equal(counterPalaceHorseItems.length, 6, 'Counter-Palace Horse lesson count changed');
const startingHorseItems = manifest.categories.filter(category => category.family === 'opening')
  .flatMap(category => category.items)
  .filter(item => item.classifications?.some(entry => entry.family === 'opening' && entry.group === '起马局'));
assert.equal(startingHorseItems.length, 3, 'Starting Knight lesson count changed');
const singleHorseItems = manifest.categories.filter(category => category.family === 'opening')
  .flatMap(category => category.items)
  .filter(item => item.classifications?.some(entry => entry.family === 'opening' && entry.group === '单提马'));
assert.equal(singleHorseItems.length, 3, 'Single-Horse Defense lesson count changed');
const edgeHorseItems = manifest.categories.filter(category => category.family === 'opening')
  .flatMap(category => category.items)
  .filter(item => item.classifications?.some(entry => entry.family === 'opening' && entry.group === '边马'));
assert.equal(edgeHorseItems.length, 3, 'Edge Horse lesson count changed');
const flyingElephantItems = selectOpeningPuzzlesForSection(manifest.categories.filter(category => category.family === 'opening')
  .flatMap(category => category.items)
  .filter(item => item.classifications?.some(entry => entry.family === 'opening' && entry.group === '象类')), 'observation');
assert.equal(flyingElephantItems.length, 18, 'Flying Elephant lesson count changed');
const annotatedMandarinDuckItems = mandarinDuckItems.filter(item => item.id.startsWith('oc_yuanyang_central_'));
assert.equal(annotatedMandarinDuckItems.length, 3, 'Historical Mandarin Duck Cannon lessons changed');
const groups = [...thinkingGroups, { items: fiveSixItems }, { items: fiveSevenItems }, { items: advisorCornerItems }, { items: palaceCannonItems }, { items: annotatedMandarinDuckItems }, { items: turtleBackItems }, { items: screenHorseItems }, { items: counterPalaceHorseItems }, { items: startingHorseItems }, { items: singleHorseItems }, { items: edgeHorseItems }, { items: flyingElephantItems }];
const errors = [];
let games = 0;
let arrowsChecked = 0;

function arrowError(board, { from, to, tone }) {
  if (!Array.isArray(from) || !Array.isArray(to) || from.length !== 2 || to.length !== 2) return 'invalid coordinates';
  if ([...from, ...to].some((value, index) => !Number.isInteger(value) || value < 0 || value >= (index % 2 ? 9 : 10))) {
    return 'out-of-bounds coordinates';
  }
  const source = board[from[0]][from[1]];
  const target = board[to[0]][to[1]];
  if (!source) return 'no piece at arrow origin';
  if (tone === 'threat' && (!target || (source === source.toUpperCase()) === (target === target.toUpperCase()))) {
    return 'threat does not target an opposing piece';
  }
  if (tone === 'defense' && (!target || (source === source.toUpperCase()) !== (target === target.toUpperCase()))) {
    return 'defense does not target a friendly piece';
  }
  if (tone === 'control' && target) return 'control-line endpoint is occupied';
  if (!['threat', 'defense', 'control'].includes(tone)) return 'unknown arrow meaning';

  const dr = to[0] - from[0];
  const dc = to[1] - from[1];
  if (!dr && !dc) return 'zero-length arrow';
  const piece = source.toUpperCase();
  if (piece === 'R' || piece === 'C') {
    if (dr && dc) return 'rook/cannon line is diagonal';
    const distance = Math.max(Math.abs(dr), Math.abs(dc));
    let screens = 0;
    for (let index = 1; index < distance; index += 1) {
      if (board[from[0] + Math.sign(dr) * index][from[1] + Math.sign(dc) * index]) screens += 1;
    }
    if (piece === 'R' && screens) return 'rook line is blocked';
    if (piece === 'C' && screens !== (target ? 1 : 0)) return `incorrect cannon screen count: ${screens}`;
    return null;
  }
  if (piece === 'H') {
    const valid = (Math.abs(dr) === 2 && Math.abs(dc) === 1) || (Math.abs(dr) === 1 && Math.abs(dc) === 2);
    if (!valid) return 'invalid horse reach';
    const legRow = from[0] + (Math.abs(dr) === 2 ? Math.sign(dr) : 0);
    const legCol = from[1] + (Math.abs(dc) === 2 ? Math.sign(dc) : 0);
    return board[legRow][legCol] ? 'horse leg is blocked' : null;
  }
  if (piece === 'P') {
    const red = source === source.toUpperCase();
    const forward = red ? -1 : 1;
    const crossedRiver = red ? from[0] <= 4 : from[0] >= 5;
    return (dr === forward && !dc) || (crossedRiver && !dr && Math.abs(dc) === 1)
      ? null : 'invalid pawn reach';
  }
  return `unsupported diagram origin: ${piece}`;
}

for (const group of groups) {
  for (const item of group.items) {
    games += 1;
    const annotation = OPENING_ANNOTATIONS[item.id];
    assert.ok(annotation, `Missing annotation: ${item.id}`);
    assert.equal(annotation.showMoveArrows, false, `Move arrows still enabled: ${item.id}`);
    assert.equal(annotation.moves.length, 24, `Explanation count: ${item.id}`);
    const score = await readFile(new URL(item.solutions[0], bank), 'utf8');
    const fen = await readFile(new URL(item.fen, bank), 'utf8');
    const playback = buildNotationPlayback(fen, score);
    assert.equal(playback.moves.length, 24, `Historical moves: ${item.id}`);
    assert.ok(Object.keys(annotation.conceptArrows || {}).length > 0, `No concept diagrams: ${item.id}`);
    for (const [step, arrows] of Object.entries(annotation.conceptArrows)) {
      const board = playback.positions[Number(step)];
      if (!board) {
        errors.push(`${item.id}, step ${step}: invalid step`);
        continue;
      }
      for (const arrow of arrows) {
        arrowsChecked += 1;
        const issue = arrowError(board, arrow);
        if (issue) errors.push(`${item.id}, step ${step}, ${arrow.tone} ${arrow.from} -> ${arrow.to}: ${issue}`);
      }
    }
  }
}
for (const item of [...fairyPawnItems, ...pawnCannonItems, ...horseItems, ...centralItems, ...palaceItems, ...counterHorseItems, ...counterPawnCannonItems, ...counterElephantItems]) {
  const annotation = OPENING_ANNOTATIONS[item.id];
  const score = await readFile(new URL(item.solutions[0], bank), 'utf8');
  const fen = await readFile(new URL(item.fen, bank), 'utf8');
  const metadata = JSON.parse(await readFile(new URL(item.metadata, bank), 'utf8'));
  assert.equal(metadata.geneId, item.id, `Fairy Pawn metadata mismatch: ${item.id}`);
  const playback = buildNotationPlayback(fen, score);
  assert.equal(playback.moves.length, annotation.moves.length, `Fairy Pawn explanation count mismatch: ${item.id}`);
  assert.equal(playback.moves.length, metadata.metadata.excerptRounds * 2, `Fairy Pawn recorded rounds mismatch: ${item.id}`);
  if ([...pawnCannonIds, ...horseIds, ...centralIds, ...palaceIds, ...counterHorseIds, ...counterPawnCannonIds, ...counterElephantIds].includes(item.id)) {
    assert.equal(annotation.highlightMoves, true, `Missing Fairy Pawn highlights: ${item.id}`);
    assert.ok(Object.keys(annotation.focus || {}).length >= 3, `Missing Fairy Pawn focus markers: ${item.id}`);
    for (const [step, squares] of Object.entries(annotation.focus)) {
      const board = playback.positions[Number(step)];
      assert.ok(board, `Invalid focus step ${step}: ${item.id}`);
      for (const [row, col] of squares) {
        assert.ok(board[row]?.[col], `Empty focus square ${row},${col} at step ${step}: ${item.id}`);
      }
    }
  }
  for (const [step, arrows] of Object.entries(annotation.conceptArrows || {})) {
    const board = playback.positions[Number(step)];
    if (!board) {
      errors.push(`${item.id}, step ${step}: invalid step`);
      continue;
    }
    for (const arrow of arrows) {
      arrowsChecked += 1;
      const issue = arrowError(board, arrow);
      if (issue) errors.push(`${item.id}, step ${step}, ${arrow.tone} ${arrow.from} -> ${arrow.to}: ${issue}`);
    }
  }
}
assert.equal(games, 99, 'Opening Thinking and opening knowledge course count changed');
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}
console.log(`Checked ${games} historical games and ${arrowsChecked} explanation-specific arrows; issues: ${errors.length}`);
