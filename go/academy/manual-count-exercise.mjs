import { BLACK, WHITE, calculateAreaScore } from '../core.mjs';

const rows = [
  'BWW......', 'BBWWW.W..', '.BBW.WBW.', 'B.BWWBBW.', '.BWWBBWW.',
  '.BWB.BBBW', '..BBB.BWW', '.....BBW.', '....BWWW.'
];
const point = (row, col) => `${row},${col}`;
const swapPoints = [[5, 7], [4, 6]];
const columnRemove = Array.from({ length: 9 }, (_, row) => [[row, 7], [row, 8]]).flat().concat([[8, 5], [8, 6]]);
const rowRemove = [0, 1].flatMap(row => [2, 3, 4, 5, 6].map(col => [row, col]));

export function isManualCountExerciseBoard(board) {
  return Array.isArray(board) && board.length === 9 && board.every((row, index) =>
    Array.isArray(row) && row.length === 9 && row.map(value => value || '.').join('') === rows[index]);
}

export function createManualCountExercise(initialBoard, komi) {
  if (!isManualCountExerciseBoard(initialBoard)) throw new Error('人工数子练习棋局不匹配。');
  const score = calculateAreaScore(initialBoard, 9, new Set(), komi);
  if (score.blackArea !== 42 || score.whiteArea !== 39 || score.neutralPoints !== 0) {
    throw new Error('人工数子练习棋局的面积不符合预期。');
  }
  const board = initialBoard.map(row => [...row]);
  const steps = [
    { kind: 'swap', points: swapPoints, prompt: '点击黑 H4 和白 G5，交换这两颗棋子。',
      hint: '先点击其中一颗，再点击另一颗；再次点击可取消选择。', done: '两颗棋子已交换，双方棋子数量不变。' },
    { kind: 'fill', points: [[2, 4]], prompt: '在 E7 的白空填入一颗白子。',
      hint: '找到 E 列和第 7 行的交叉点。', done: 'E7 的白空已填好。' },
    { kind: 'remove', points: columnRemove, prompt: '拿掉 H、J 两列及 F1、G1 的白子，空点也一起计数。',
      hint: '依次点击两列和 F1、G1 的白棋；两列的白空不用填子。', done: 'H、J 两列各 9 点，加 F1、G1 的 2 点，共 20 点。' },
    { kind: 'remove', points: rowRemove, prompt: '拿掉第 8、9 行 C 到 G 的白子，空点也一起计数。',
      hint: '逐颗拿掉两行 C 到 G 的白棋；每行的棋子和白空共 5 点。', done: '第 8、9 行各 5 点，共 10 点。' },
    { kind: 'number', prompt: '数一数，现在棋盘上还剩多少颗白子？', hint: '只数棋盘上剩下的白棋，每颗数一次。', value: 9,
      done: '盘上剩 9 颗白子。' },
    { kind: 'number', prompt: '白方面积一共有多少点？', hint: '把已经数过的 20、10 和剩余白子相加。', value: score.whiteArea,
      done: '白方面积是 20＋10＋9＝39 点。' },
    { kind: 'number', prompt: '没有中立点，黑方面积是多少点？', hint: '用九路棋盘总点数 81 减去白方未贴目的面积。', value: score.blackArea,
      done: '黑方面积是 81－39＝42 点。' },
    { kind: 'number', prompt: `白方面积 39 点，加 ${komi} 目贴目后是多少？`,
      hint: '在白方的 39 点上加当前贴目。', value: score.whiteScore,
      done: `白方加贴目后是 ${score.whiteScore} 点；黑方是 42 点。` },
    { kind: 'winner', prompt: '比较双方得分，谁获胜？', hint: '比较黑方 42 点与白方贴目后的得分。',
      value: score.winner || 'draw',
      done: score.winner ? `${score.winner === BLACK ? '黑' : '白'}方胜 ${score.difference} 目。` : '双方和棋。' },
    { kind: 'done', prompt: '数子完成。点击重置可以再练习一次。' }
  ];
  let index = 0;
  let removalTotal = 0;
  const selected = new Set();
  const completed = new Set();

  function advance() {
    const message = steps[index].done;
    index += 1;
    selected.clear();
    completed.clear();
    if (steps[index].kind === 'remove') {
      if (steps[index].points.some(([row, col]) => board[row][col] !== null && board[row][col] !== WHITE)) {
        throw new Error('人工数子区域包含非白方棋子。');
      }
      removalTotal = steps[index].points.filter(([row, col]) => board[row][col] === WHITE).length;
      if (!removalTotal) throw new Error('人工数子区域没有可拿掉的白棋。');
    }
    return { correct: true, advanced: true, message };
  }

  function handlePoint(row, col) {
    const step = steps[index];
    if (!step.points) return { correct: false, message: '请先完成当前的回答。' };
    const id = point(row, col);
    if (!step.points.some(([r, c]) => r === row && c === col)) {
      return { correct: false, message: '这个位置不是当前步骤要操作的点，请再试一次。' };
    }
    if (step.kind === 'swap') {
      if (selected.has(id)) {
        selected.delete(id);
        return { correct: true, message: '已取消选择，可以重新选择。' };
      }
      selected.add(id);
      if (selected.size === 2) {
        [board[5][7], board[4][6]] = [board[4][6], board[5][7]];
        return advance();
      }
      return { correct: true, message: '已选中一颗棋子，请选择另一颗。' };
    }
    if (step.kind === 'remove' && board[row][col] === null) {
      return { correct: true, message: '这个空点已计入整块；请继续拿掉白棋。' };
    }
    if (completed.has(id)) return { correct: false, message: '这个点已经处理过，请选择其他点。' };
    if ((step.kind === 'fill' && board[row][col] !== null)
      || (step.kind === 'remove' && board[row][col] !== WHITE)) {
      throw new Error('人工数子步骤与棋盘不一致。');
    }
    board[row][col] = step.kind === 'fill' ? WHITE : null;
    completed.add(id);
    const total = step.kind === 'remove' ? removalTotal : step.points.length;
    if (completed.size === total) return advance();
    return { correct: true, message: `已${step.kind === 'fill' ? '填入' : '拿掉'} ${completed.size} / ${total} 颗${step.kind === 'remove' ? '白棋，空点一同计数' : ''}。` };
  }

  function submit(value) {
    const step = steps[index];
    if (!['number', 'winner'].includes(step.kind)) return { correct: false, message: '请先完成棋盘上的操作。' };
    const text = String(value).trim();
    if (!text) return { correct: false, message: '请先选择或输入答案。' };
    const actual = step.kind === 'number' ? Number(text) : text;
    if (actual !== step.value || (step.kind === 'number' && !Number.isFinite(actual))) {
      return { correct: false, message: '答案还不对，请再想一想。' };
    }
    return advance();
  }

  return {
    get board() { return board.map(row => [...row]); },
    get stage() { return { kind: steps[index].kind, prompt: steps[index].prompt }; },
    get selected() { return new Set(selected); },
    get counted() {
      const step = steps[index];
      return new Set(step.kind === 'remove'
        ? step.points.filter(([row, col]) => board[row][col] === null).map(([row, col]) => point(row, col)) : []);
    },
    get score() { return score; },
    handlePoint,
    submit,
    hint() {
      const step = steps[index];
      const next = step.points?.find(([row, col]) => !completed.has(point(row, col)) && !selected.has(point(row, col))
        && (step.kind !== 'remove' || board[row][col] === WHITE));
      return { message: step.hint || step.prompt, point: next || null };
    },
    answer() {
      const step = steps[index];
      if (step.points) {
        const remaining = step.points.filter(([row, col]) => !completed.has(point(row, col)) && !selected.has(point(row, col))
          && (step.kind !== 'remove' || board[row][col] === WHITE));
        let result;
        for (const [row, col] of remaining) result = handlePoint(row, col);
        return result;
      }
      if (['number', 'winner'].includes(step.kind)) {
        const result = submit(step.value);
        return { ...result, message: `答案是${step.kind === 'winner'
          ? step.value === 'draw' ? '和棋' : step.value === BLACK ? '黑方胜' : '白方胜' : step.value}。${result.message}` };
      }
      return { correct: true, message: step.prompt };
    }
  };
}
