import { createGame, getGroupInfo, playStone } from '../core.mjs';
import { libertyPosition, validateLibertiesBank } from './liberties-schema.mjs';

const sizes = [9, 13, 19];

export function validateCaptureBank(bank) {
  const copy = structuredClone(bank);
  const parts = [
    ...(copy?.demos || []).flatMap(demo => (demo.steps || []).map(part => ({ part, practice: false }))),
    ...(copy?.practices || []).flatMap(practice => (practice.examples || [practice]).map(part => ({ part, practice: true })))
  ];
  for (const { part, practice } of parts) {
    const solutions = part.solutions;
    delete part.solutions;
    if (solutions !== undefined && (!solutions || typeof solutions !== 'object' || Array.isArray(solutions)
      || Object.keys(solutions).some(size => !sizes.includes(Number(size)) || String(Number(size)) !== size))) {
      throw new Error('提子教学配置无效。');
    }
    for (const size of sizes) {
      if (part.pendingTargets?.includes(size)) continue;
      const solution = solutions?.[size];
      const openPlay = solution?.mode === 'play';
      if (!solution || Object.keys(solution).some(key => !(openPlay ? ['mode', 'target'] : ['target', 'move', 'count']).includes(key))
        || (openPlay && !practice)
        || !(openPlay ? [solution.target] : [solution.target, solution.move]).every(point => Array.isArray(point) && point.length === 2
          && point.every(value => Number.isInteger(value) && value >= 0 && value < size))
        || (!openPlay && (!Number.isInteger(solution.count) || solution.count < 1))) {
        throw new Error(`${size} 路提子教学配置无效。`);
      }
      const { board } = libertyPosition(part, size);
      if (board[solution.target[0]][solution.target[1]] !== 'W') throw new Error(`${size} 路提子目标必须是白棋。`);
      const group = getGroupInfo(board, ...solution.target);
      if (openPlay) {
        if (!group.liberties.length) throw new Error(`${size} 路提子目标没有气。`);
        continue;
      }
      if (group.stones.length !== solution.count || group.liberties.length !== 1
        || group.liberties[0].row !== solution.move[0] || group.liberties[0].col !== solution.move[1]) {
        throw new Error(`${size} 路提子目标与答案不一致。`);
      }
      const game = createGame(size, { board });
      if (!playStone(game, ...solution.move) || game.captures.B !== solution.count) {
        throw new Error(`${size} 路提子答案不合法。`);
      }
    }
  }
  validateLibertiesBank(copy);
  return bank;
}
