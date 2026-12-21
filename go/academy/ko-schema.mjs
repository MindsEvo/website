import { createGame, getGroupInfo, playStone } from '../core.mjs';
import { libertyPosition, validateLibertiesBank } from './liberties-schema.mjs';

const sizes = [9, 13, 19];
const demoStepCounts = [3, 9, 9];

function points(size) {
  return {
    capture: [2, 1], recapture: [1, 1],
    elsewhere: [size - 3, size - 3], response: [size - 3, size - 4],
    secondElsewhere: [size - 5, size - 3], secondResponse: [size - 5, size - 4],
    threat: [size - 1, size - 3], save: [size - 3, size - 2],
    threatened: [[size - 2, size - 4], [size - 2, size - 3], [size - 2, size - 2]],
    counterThreat: [size - 1, 2], counterSave: [size - 2, 3],
    counterGroup: [[size - 2, 1], [size - 2, 2]],
    secondThreat: [size - 4, size - 2], remainingLiberty: [size - 3, size - 1]
  };
}

function move(game, point, label) {
  if (!playStone(game, ...point)) throw new Error(`${label}包含不合法着法。`);
}

function expectLiberties(board, point, count, label) {
  if (getGroupInfo(board, ...point).liberties.length !== count) throw new Error(`${label}的棋串气数与课程步骤不匹配。`);
}

function normalStages(part, size) {
  const game = createGame(size, { board: libertyPosition(part, size).board, turn: 'B' });
  const p = points(size);
  move(game, p.capture, '单劫');
  if (game.captures.B !== 1) throw new Error('单劫提子数量不正确。');
  if (playStone(game, ...p.recapture)) throw new Error('单劫允许了立即回提。');
  move(game, p.elsewhere, '单劫');
  move(game, p.response, '单劫');
  move(game, p.recapture, '单劫');
  if (game.captures.W !== 1 || playStone(game, ...p.capture)) throw new Error('白方回提后的劫规则不正确。');
  move(game, p.secondElsewhere, '单劫');
  move(game, p.secondResponse, '单劫');
  move(game, p.capture, '单劫');
  if (game.captures.B !== 2 || playStone(game, ...p.recapture)) throw new Error('黑方再次回提后的劫规则不正确。');
}

function threatStages(part, size) {
  const game = createGame(size, { board: libertyPosition(part, size).board, turn: 'W' });
  game.captures.B = 1;
  const p = points(size);
  expectLiberties(game.board, p.threatened[0], 2, '认识劫材');
  move(game, p.threat, '认识劫材');
  expectLiberties(game.board, p.threatened[0], 1, '认识劫材');
  move(game, p.save, '认识劫材');
  if (getGroupInfo(game.board, ...p.threatened[0]).liberties.length < 2) throw new Error('劫材应对局面无效。');
  move(game, p.recapture, '认识劫材');
  if (game.captures.W !== 1) throw new Error('劫材示例中的白方回提无效。');
  move(game, p.counterThreat, '认识劫材');
  expectLiberties(game.board, p.counterGroup[0], 1, '认识劫材');
  move(game, p.counterSave, '认识劫材');
  if (getGroupInfo(game.board, ...p.counterGroup[0]).liberties.length < 2) throw new Error('劫材应对局面无效。');
  move(game, p.capture, '认识劫材');
  if (game.captures.B !== 2) throw new Error('劫材示例中的黑方回提无效。');
  move(game, p.secondThreat, '认识劫材');
  expectLiberties(game.board, p.threatened[0], 1, '认识劫材');
  move(game, p.recapture, '认识劫材');
}

export function validateKoBank(bank) {
  validateLibertiesBank(bank);
  if (bank.demos.length !== 3 || bank.demos.some((demo, index) => demo.steps.length !== demoStepCounts[index])
    || bank.practices.length !== 4 || bank.practices.some(practice => practice.steps?.length !== 2)
    || bank.quizzes?.length !== 4
    || bank.quizzes.some(quiz => quiz.steps?.length !== 2)) {
    throw new Error('打劫题库的题目结构与课程步骤不匹配。');
  }
  for (const size of sizes) {
    normalStages(bank.demos[0].steps[0], size);
    threatStages(bank.demos[2].steps[0], size);
  }
  return bank;
}
