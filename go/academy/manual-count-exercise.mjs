import { BLACK, WHITE, calculateAreaScore } from '../core.mjs';

const rows = [
  'BWW......', 'BBWWW.WBW', '.BBW.WBW.', 'B.BWWBBW.', '.BWWBBWW.',
  '.BWB.BBBW', '.WBBB.BWW', '.WB..BBWB', '.B..BWWW.'
];
const point = (row, col) => `${row},${col}`;
const deadStones = [[6, 1], [7, 1], [7, 8], [1, 7]];
const swapPoints = [[8, 5], [5, 7]];
const fillPoint = [5, 4];
const leftRemoval = [[1, 0], [1, 1], [2, 1], [3, 0], [4, 1], [5, 1], [8, 1]];
const bottomRemoval = [[6, 2], [6, 3], [6, 4], [7, 2], [7, 5], [8, 4], [8, 5]];
const pairRemoval = [[6, 6], [7, 6]];

const leftTen = [
  ...leftRemoval.filter(([row, col]) => !(row === 8 && col === 1)),
  [0, 0],
  [2, 0],
  [4, 0],
  [5, 0],
  [7, 0]
];
const bottomTwenty = [
  ...Array.from({ length: 3 }, (_, offset) => offset + 6)
    .flatMap(row => Array.from({ length: 6 }, (_, col) => [row, col])),
  ...pairRemoval
];

export function isManualCountExerciseBoard(board) {
  return Array.isArray(board) && board.length === 9 && board.every((row, index) =>
    Array.isArray(row) && row.length === 9 && row.map(value => value || '.').join('') === rows[index]);
}

export function createManualCountExercise(initialBoard, komi) {
  if (!isManualCountExerciseBoard(initialBoard)) throw new Error('人工数子练习棋局不匹配。');
  const board = initialBoard.map(row => [...row]);
  const originalScore = calculateAreaScore(board, 9, new Set(deadStones.map(([row, col]) => point(row, col))), komi);
  const selectedDead = new Set();
  const selectedSwap = new Set();
  const counted = new Set();
  let stage = 0;
  let remainingBlack = 0;

  function mark(points) {
    for (const [row, col] of points) counted.add(point(row, col));
  }

  function remove(points) {
    for (const [row, col] of points) board[row][col] = null;
  }

  function targets() {
    if (stage === 0) return deadStones;
    if (stage === 1) return swapPoints;
    if (stage === 2) return [fillPoint];
    if (stage === 3) return leftRemoval.filter(([row, col]) => board[row][col] === BLACK);
    if (stage === 4) return bottomRemoval.filter(([row, col]) => board[row][col] === BLACK);
    if (stage === 5) return pairRemoval.filter(([row, col]) => board[row][col] === BLACK);
    return [];
  }

  function finishDead() {
    remove(deadStones);
    stage = 1;
    return { correct: true, advanced: true,
      message: 'B2、B3 两颗白子与 J2、H8 两颗黑子已提掉。下一步交换 F1 的白子和 H4 的黑子。' };
  }

  function finishSwap() {
    board[8][5] = BLACK;
    board[5][7] = WHITE;
    stage = 2;
    return { correct: true, advanced: true,
      message: 'F1 的白子和 H4 的黑子已经交换。接着在 E4 补入一颗黑子。' };
  }

  function finishFill() {
    board[5][4] = BLACK;
    stage = 3;
    return { correct: true, advanced: true,
      message: 'E4 已补入黑子。现在拿掉 A、B 两列的黑子，但保留 A9，整理出左边 10 点。' };
  }

  function finishLeft() {
    remove(leftRemoval);
    mark(leftTen);
    stage = 4;
    return { correct: true, advanced: true,
      message: 'A、B 两列指定黑子已经拿掉，并保留 A9。左边整理出 10 点，接着拿掉 A 到 F、1 到 3 区域里的黑子。' };
  }

  function finishBottom() {
    remove(bottomRemoval);
    stage = 5;
    return { correct: true, advanced: true,
      message: 'A 到 F、1 到 3 区域里的黑子已拿掉。最后再拿掉 G2、G3 两颗黑子。' };
  }

  function finishPair() {
    remove(pairRemoval);
    mark(bottomTwenty);
    stage = 6;
    remainingBlack = board.flat().filter(stone => stone === BLACK).length;
    return { correct: true, advanced: true,
      message: `G2、G3 已拿掉。右下整理出 20 点，与左边 10 点合计 30 点。盘面还剩 ${remainingBlack} 颗黑子，请加上 30 点填写黑方总数。` };
  }

  function handlePoint(row, col) {
    const id = point(row, col);
    if (stage === 0) {
      if (!deadStones.some(([r, c]) => r === row && c === col)) {
        return { correct: false, message: '这不是确认死子。请点击 B2、B3 白子和 J2、H8 黑子。' };
      }
      selectedDead.add(id);
      if (selectedDead.size === deadStones.length) return finishDead();
      return { correct: true, message: `已标记 ${selectedDead.size} 颗死子，还剩 ${deadStones.length - selectedDead.size} 颗。` };
    }
    if (stage === 1) {
      if (!swapPoints.some(([r, c]) => r === row && c === col)) {
        return { correct: false, message: '请先点击 F1 白子和 H4 黑子进行交换。' };
      }
      selectedSwap.add(id);
      if (selectedSwap.size === swapPoints.length) return finishSwap();
      return { correct: true, message: '已选中一颗交换棋子，请点击另外一颗。' };
    }
    if (stage === 2) {
      if (row !== fillPoint[0] || col !== fillPoint[1] || board[row][col]) {
        return { correct: false, message: '请点击空点 E4，补入一颗黑子。' };
      }
      return finishFill();
    }
    if (stage === 3 || stage === 4 || stage === 5) {
      const valid = targets().some(([r, c]) => r === row && c === col);
      if (!valid) return { correct: false, message: '请点击当前绿色圆圈标出的黑子。' };
      board[row][col] = null;
      if (stage === 3 && targets().length === 0) return finishLeft();
      if (stage === 4 && targets().length === 0) return finishBottom();
      if (stage === 5 && targets().length === 0) return finishPair();
      return { correct: true, message: `已拿掉一颗黑子，还剩 ${targets().length} 颗。` };
    }
    return { correct: false, message: '本题棋盘操作已经完成，请填写黑方总点数。' };
  }

  function submit(value) {
    if (stage !== 6) return { correct: false, message: '请先完成棋盘上的操作。' };
    const answer = Number(String(value).trim());
    const total = 30 + remainingBlack;
    if (answer !== total) return { correct: false, message: '黑方总数不对，请用 30 点加上盘面剩余黑子。' };
    stage = 7;
    const white = 81 - total;
    const whiteScore = white + komi;
    const winner = total === whiteScore ? null : total > whiteScore ? BLACK : WHITE;
    const difference = Math.abs(total - whiteScore);
    return { correct: true, advanced: true,
      message: `黑方为 10＋20＋${remainingBlack}＝${total} 点；白方为 81－${total}＝${white} 点；白方加贴目 ${komi} 目后为 ${whiteScore} 点。${winner ? `${winner === BLACK ? '黑' : '白'}方胜 ${difference} 目` : '双方和棋'}。` };
  }

  return {
    get board() { return board.map(row => [...row]); },
    get stage() {
      if (stage === 0) return { kind: 'dead', prompt: '请点击已确认死子：B2、B3 白子和 J2、H8 黑子。' };
      if (stage === 1) return { kind: 'swap', prompt: '请交换 F1 的白子和 H4 的黑子。' };
      if (stage === 2) return { kind: 'fill', prompt: '请在 E4 补入一颗黑子。' };
      if (stage === 3) return { kind: 'left', prompt: '拿掉 A、B 两列的黑子，保留 A9，整理左边 10 点。' };
      if (stage === 4) return { kind: 'bottom', prompt: '拿掉 A 到 F、1 到 3 区域里的黑子。' };
      if (stage === 5) return { kind: 'pair', prompt: '再拿掉 G2、G3 两颗黑子，右下整理成 20 点。' };
      if (stage === 6) return { kind: 'number', prompt: '左边 10 点加右下 20 点，请再加上盘面剩余黑子，填写黑方总数。' };
      return { kind: 'done', prompt: '数子完成。' };
    },
    get selected() {
      return new Set(stage === 0 ? selectedDead : stage === 1 ? selectedSwap : []);
    },
    get targets() { return targets(); },
    get counted() { return new Set(counted); },
    get score() { return originalScore; },
    handlePoint,
    submit,
    hint() {
      const target = targets().find(([row, col]) => {
        const id = point(row, col);
        if (stage === 0) return !selectedDead.has(id);
        if (stage === 1) return !selectedSwap.has(id);
        return true;
      }) || null;
      return { message: this.stage.prompt, point: target };
    },
    answer() {
      if (stage === 0) return finishDead();
      if (stage === 1) return finishSwap();
      if (stage === 2) return finishFill();
      if (stage === 3) return finishLeft();
      if (stage === 4) return finishBottom();
      if (stage === 5) return finishPair();
      if (stage === 6) return submit(30 + remainingBlack);
      return { correct: true, message: this.stage.prompt };
    }
  };
}
