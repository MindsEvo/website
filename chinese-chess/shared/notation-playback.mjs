import { createGameFromFen, getLegalMoves, makeMove, RED } from '../core.mjs';

const NUMBERS = '一二三四五六七八九';
const PIECES = { 车: 'R', 馬: 'H', 马: 'H', 炮: 'C', 兵: 'P', 卒: 'P', 帅: 'K', 将: 'K', 仕: 'A', 士: 'A', 相: 'E', 象: 'E' };
const FILE_NUMBER = '[一二三四五六七八九1-9]';
const MOVE_PATTERN = new RegExp(
  `(?:(?<route>${FILE_NUMBER})路)?(?:(?<ordinal>前|中|后|${FILE_NUMBER})(?<frontPiece>[车馬马炮兵卒仕士相象])(?<frontFile>${FILE_NUMBER})?|(?<piece>[车馬马炮兵卒帅将仕士相象])(?<sourceFile>${FILE_NUMBER}))(?<direction>[进退平])(?<target>${FILE_NUMBER})`,
  'g'
);
const number = text => NUMBERS.includes(text) ? NUMBERS.indexOf(text) + 1 : Number(text);

export function notationContent(text) {
  return text.split(/\r?\n/).map(line => line.split('//')[0].split('#')[0]).join('\n')
    .replace(/[０-９]/g, digit => String(digit.charCodeAt(0) - '０'.charCodeAt(0)))
    .replace(/[（(]\s*([前中后一二三四五六七八九])\s*[）)]/g, '$1')
    .replace(/^\s*1\s*[.．、]\s*\.{3}(?=\s)/m, '')
    .replace(/\d+\s*[.．、]/g, '').trim();
}

export function notationMoveCount(text) {
  return notationContent(text).match(MOVE_PATTERN)?.length || 0;
}

export function buildNotationPlayback(fen, text) {
  const game = createGameFromFen(fen);
  if (/^\s*1\s*[.．、]\s*\.{3}(?=\s)/m.test(text) && game.turn === RED) {
    throw new Error('棋谱第一回合红方为空，但起始局面为红先；请核对并保存先手。');
  }
  const content = notationContent(text);
  const notations = [...content.matchAll(MOVE_PATTERN)];
  if (!notations.length || content.replace(MOVE_PATTERN, '').trim()) {
    throw new Error('棋谱包含无法识别的着法。');
  }
  const positions = [game.board.map(row => [...row])];
  const moves = [];
  for (const match of notations) {
    const notation = match[0];
    const { route, ordinal, frontPiece, frontFile, piece: standardPiece, sourceFile, direction, target: targetNumber } = match.groups;
    const red = game.turn === RED;
    const frontBack = ordinal !== undefined;
    const pieceName = frontBack ? frontPiece : standardPiece;
    const piece = red ? PIECES[pieceName] : PIECES[pieceName].toLowerCase();
    const routedFile = route ? number(route) : null;
    const writtenSourceFile = frontBack ? (frontFile ? number(frontFile) : null) : number(sourceFile);
    if (routedFile !== null && writtenSourceFile !== null && routedFile !== writtenSourceFile) {
      throw new Error(`${notation} 的路数标记不一致。`);
    }
    const selectedFile = writtenSourceFile ?? routedFile;
    const col = selectedFile === null ? null : red ? 9 - selectedFile : selectedFile - 1;
    const target = number(targetNumber);
    const frontBackSources = new Set();
    if (frontBack) {
      const duplicateFiles = [];
      for (let file = 0; file < 9; file += 1) {
        const rows = [];
        for (let row = 0; row < 10; row += 1) {
          if (game.board[row][file] === piece) rows.push(row);
        }
        if (rows.length < 2) continue;
        rows.sort((first, second) => red ? first - second : second - first);
        duplicateFiles.push({ file, rows });
      }
      const matchingFiles = duplicateFiles.filter(group => col === null || group.file === col);
      if (matchingFiles.length !== 1) throw new Error(`${notation} 无法唯一确定前后棋子所在的路线。`);
      const { file, rows } = matchingFiles[0];
      let index;
      if (ordinal === '前') index = 0;
      else if (ordinal === '后') index = rows.length - 1;
      else if (ordinal === '中') index = rows.length % 2 ? Math.floor(rows.length / 2) : -1;
      else index = number(ordinal) - 1;
      if (index < 0 || index >= rows.length) throw new Error(`${notation} 的前后序号与棋子数量不符。`);
      frontBackSources.add(`${rows[index]},${file}`);
    }
    const candidates = [];
    for (let row = 0; row < 10; row += 1) {
      for (let file = 0; file < 9; file += 1) {
        if (col !== null && file !== col) continue;
        if (game.board[row][file] !== piece) continue;
        if (frontBack && !frontBackSources.has(`${row},${file}`)) continue;
        const from = { row, col: file };
        for (const to of getLegalMoves(game, from)) {
          const forward = red ? to.row < row : to.row > row;
          if (direction === '平') {
            if (to.row !== row || (red ? 9 - to.col : to.col + 1) !== target) continue;
          } else {
            if (to.row === row || forward !== (direction === '进')) continue;
            const value = ['H', 'A', 'E'].includes(piece.toUpperCase())
              ? (red ? 9 - to.col : to.col + 1) : Math.abs(to.row - row);
            if (value !== target) continue;
          }
          candidates.push({ from, to });
        }
      }
    }
    if (candidates.length !== 1) throw new Error(`${notation} 无法确定唯一合法走法。`);
    const move = candidates[0];
    makeMove(game, move.from, move.to);
    moves.push({ ...move, notation });
    positions.push(game.board.map(row => [...row]));
  }
  return { positions, moves };
}
