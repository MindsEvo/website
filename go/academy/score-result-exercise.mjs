import { BLACK, WHITE, calculateAreaScore, getAreaOwnership } from '../core.mjs';

const point = (row, col) => `${row},${col}`;
const deadStones = [[0, 1], [7, 7]];
const sekiPoints = [[8, 0, WHITE], [8, 3, BLACK]];

export function createScoreResultExercise(initialBoard, komi) {
  const board = initialBoard.map(row => [...row]);
  const selectedDead = new Set();
  let stage = 0;
  let numbered = new Map();

  function targets() {
    if (stage === 0) return deadStones;
    if (stage === 1) return sekiPoints.filter(([row, col]) => board[row][col] === null);
    return [];
  }

  function fillOwnedPoints() {
    const ownership = getAreaOwnership(board, 9);
    let number = 1;
    for (let row = 0; row < 9; row += 1) {
      for (let col = 0; col < 9; col += 1) {
        if (board[row][col] || ![BLACK, WHITE].includes(ownership[row][col])) continue;
        board[row][col] = ownership[row][col];
        numbered.set(point(row, col), number++);
      }
    }
    stage = 2;
  }

  function finishCounting() {
    fillOwnedPoints();
    const score = calculateAreaScore(board, 9, new Set(), komi);
    stage = 3;
    return {
      correct: true,
      advanced: true,
      message: `双活已补完。系统按黑白归属填满空点，并为 ${numbered.size} 颗补棋标出计数编号。计算结果：黑方 ${score.blackArea} 点，白方 ${score.whiteArea} 点；白方加贴目 ${komi} 目后为 ${score.whiteScore} 点，${score.winner ? `${score.winner === BLACK ? '黑' : '白'}方胜 ${score.difference} 目` : '双方和棋'}。`
    };
  }

  function handlePoint(row, col) {
    if (stage === 0) {
      if (!deadStones.some(([r, c]) => r === row && c === col)) {
        return { correct: false, message: '现在我们简单演示一下数子过程，请点击绿色圆圈标出的两颗已确认黑方死子。' };
      }
      selectedDead.add(point(row, col));
      if (selectedDead.size < 2) return { correct: true, message: '已确认一颗死子，请点击另一颗。' };
      for (const [r, c] of deadStones) board[r][c] = null;
      stage = 1;
      return { correct: true, advanced: true,
        message: '两颗黑方死子已拿掉。接着看左下角双活，两个公共点各补一颗黑白棋。' };
    }
    if (stage === 1) {
      const target = sekiPoints.find(([r, c]) => r === row && c === col);
      if (!target || board[row][col]) return { correct: false, message: '请点击左下角橙色标出的双活公共点。' };
      board[row][col] = target[2];
      const remaining = sekiPoints.filter(([r, c]) => board[r][c] === null);
      if (remaining.length) return { correct: true, message: `已补入${target[2] === BLACK ? '黑' : '白'}子，还剩一个公共点。` };
      return finishCounting();
    }
    return { correct: false, message: '系统正在显示结果。' };
  }

  function advance() {
    if (stage === 0) {
      for (const [row, col] of deadStones) selectedDead.add(point(row, col));
      return handlePoint(...deadStones.at(-1));
    }
    if (stage === 1) {
      for (const [row, col, color] of sekiPoints) {
        if (!board[row][col]) board[row][col] = color;
      }
      return finishCounting();
    }
    const score = calculateAreaScore(board, 9, new Set(), komi);
    stage = 3;
    return { correct: true, advanced: true,
      message: `黑方 ${score.blackArea} 点，白方 ${score.whiteArea} 点；白方加贴目 ${komi} 目后为 ${score.whiteScore} 点，${score.winner ? `${score.winner === BLACK ? '黑' : '白'}方胜 ${score.difference} 目` : '双方和棋'}。` };
  }

  return {
    get board() { return board.map(row => [...row]); },
    get stage() {
      return stage === 0 ? { kind: 'dead', prompt: '请点击两颗已确认的黑方死子。' }
        : stage === 1 ? { kind: 'seki', prompt: '双活的两个公共点各补一颗黑子和白子。' }
          : stage === 2 ? { kind: 'fill', prompt: '系统按黑白归属填满空点，并标出计数编号。' }
            : { kind: 'done', prompt: '胜负计算完成。' };
    },
    get targets() { return targets(); },
    get selected() { return new Set(selectedDead); },
    get numbered() { return new Map(numbered); },
    get complete() { return stage === 3; },
    handlePoint,
    answer: advance,
    hint() { return { message: this.stage.prompt, point: targets()[0] || null }; }
  };
}
