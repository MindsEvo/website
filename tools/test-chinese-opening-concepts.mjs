import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { OPENING_ANNOTATIONS } from '../chinese-chess/academy/opening/opening-annotations.mjs';
import { buildNotationPlayback } from '../chinese-chess/shared/notation-playback.mjs';

const bank = new URL('../chinese-chess/bank/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', bank), 'utf8'));
const groups = Object.values(manifest).filter(Array.isArray).flat()
  .filter(group => group.key?.startsWith('opening/thinking/'));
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
assert.equal(games, 30, 'Opening Thinking course count changed');
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}
console.log(`Checked ${games} historical games and ${arrowsChecked} explanation-specific arrows; issues: ${errors.length}`);
