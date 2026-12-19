import { createGame, getGroupInfo, playStone } from '../core.mjs';

const key = (row, col) => `${row},${col}`;

export function findConnectionPoints(state, first, second) {
  const [firstRow, firstCol] = first;
  const [secondRow, secondCol] = second;
  const color = state.board[firstRow]?.[firstCol];
  if (!color || state.board[secondRow]?.[secondCol] !== color || state.turn !== color || state.scoring || state.finished) {
    throw new Error('连接点分析需要轮到同色的两块棋串行棋。');
  }
  const firstGroup = getGroupInfo(state.board, firstRow, firstCol);
  const secondGroup = getGroupInfo(state.board, secondRow, secondCol);
  if (firstGroup.stones.some(stone => stone.row === secondRow && stone.col === secondCol)) {
    throw new Error('连接点分析需要两块尚未连通的棋串。');
  }
  const secondLiberties = new Set(secondGroup.liberties.map(point => key(point.row, point.col)));
  return firstGroup.liberties.filter(({ row, col }) => {
    if (!secondLiberties.has(key(row, col))) return false;
    const trial = createGame(state.size, { board: state.board, turn: state.turn });
    trial.previousPositionKey = state.previousPositionKey;
    if (!playStone(trial, row, col)) return false;
    return getGroupInfo(trial.board, firstRow, firstCol).stones
      .some(stone => stone.row === secondRow && stone.col === secondCol);
  });
}
