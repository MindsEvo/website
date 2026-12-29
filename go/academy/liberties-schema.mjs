import { createEmptyBoard, createGame, getGroupInfo, passTurn, playStone } from '../core.mjs';

const sizes = [9, 13, 19];
const anchors = ['', 'top', 'top-left', 'left'];

export function libertyAnchor(item) {
  if (item.corner || item.anchor === 'top-left') return 'top-left';
  if (item.anchor === 'left') return 'left';
  if (item.edge || item.anchor === 'top') return 'top';
  return '';
}

function anchorPoint(item, size) {
  const middle = Math.floor(size / 2);
  const anchor = libertyAnchor(item);
  const row = anchor === 'top' || anchor === 'top-left' ? 0 : middle;
  const col = anchor === 'left' || anchor === 'top-left' ? 0 : middle;
  return { row, col };
}

export function libertyTarget(item, size) {
  const target = item.targets?.[size];
  return target ? { row: target[0], col: target[1] } : anchorPoint(item, size);
}

export function libertyPosition(item, size) {
  const { row, col } = anchorPoint(item, size);
  const board = createEmptyBoard(size);
  const stones = item.positions?.[size] ?? item.stones;
  for (const [dr, dc, color] of stones) {
    if (row + dr < 0 || row + dr >= size || col + dc < 0 || col + dc >= size) {
      throw new Error('棋子超出棋盘，请调整位置或锚点。');
    }
    if (board[row + dr][col + dc]) throw new Error('同一交叉点不能有两颗棋子。');
    board[row + dr][col + dc] = color;
  }
  return { board, row, col };
}

function text(value, field, limit = 2000) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) {
    throw new Error(`${field}不能为空，且不能超过 ${limit} 字。`);
  }
}

function keys(value, allowed, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).some(key => !allowed.includes(key))) throw new Error(`${label}包含无效字段。`);
}

function validateStones(stones, label, maximum) {
  if (!Array.isArray(stones) || stones.length > maximum) throw new Error(`${label}的棋子数量无效。`);
  for (const stone of stones) {
    if (!Array.isArray(stone) || stone.length !== 3 || !Number.isInteger(stone[0]) || !Number.isInteger(stone[1])
      || !['B', 'W'].includes(stone[2])) throw new Error(`${label}的棋子无效。`);
  }
}

export function validatePosition(item, label, practice = false, requireTarget = true) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`${label}格式无效。`);
  if (item.number !== undefined && (!Number.isSafeInteger(item.number) || item.number < 1)) throw new Error(`${label}序号无效。`);
  if (item.positionRef !== undefined && !/^p-[0-9a-f-]{36}$/.test(item.positionRef)) throw new Error(`${label}局面编号无效。`);
  if (item.anchor !== undefined && !anchors.includes(item.anchor)) throw new Error(`${label}锚点无效。`);
  if (item.turn !== undefined && !['B', 'W'].includes(item.turn)) throw new Error(`${label}行棋方无效。`);
  if (item.pendingTargets !== undefined && (!Array.isArray(item.pendingTargets)
    || item.pendingTargets.some(size => !sizes.includes(size))
    || new Set(item.pendingTargets).size !== item.pendingTargets.length)) {
    throw new Error(`${label}待配置的教学目标无效。`);
  }
  if (item.targets !== undefined) {
    keys(item.targets, sizes.map(String), `${label}教学目标`);
    for (const [size, target] of Object.entries(item.targets)) {
      if (!Array.isArray(target) || target.length !== 2
        || target.some(value => !Number.isInteger(value) || value < 0 || value >= Number(size))) {
        throw new Error(`${label}的 ${size} 路教学目标坐标无效。`);
      }
    }
  }
  for (const field of ['corner', 'edge', 'highlight', 'diagonals', 'emphasizeSharedLiberties']) {
    if (item[field] !== undefined && typeof item[field] !== 'boolean') throw new Error(`${label}的 ${field} 无效。`);
  }
  validateStones(item.stones, label, 81);
  if (item.explanations !== undefined) {
    keys(item.explanations, sizes.map(String), `${label}解说`);
    for (const explanation of Object.values(item.explanations)) {
      if (typeof explanation !== 'string' || explanation.length > 20000) throw new Error(`${label}解说无效。`);
    }
  }
  if (item.positions !== undefined) {
    keys(item.positions, sizes.map(String), `${label}的分尺寸局面`);
    for (const [size, stones] of Object.entries(item.positions)) {
      validateStones(stones, `${label}的 ${size} 路局面`, Number(size) ** 2);
    }
  }
  for (const size of sizes) {
    const { board, row, col } = libertyPosition(item, size);
    if (requireTarget && board[row][col] !== 'B') throw new Error(`${label}的 ${size} 路目标位置必须有一颗黑棋。`);
    if (item.targets?.[size] && !item.pendingTargets?.includes(size)) {
      const target = libertyTarget(item, size);
      if (board[target.row][target.col] !== 'B') throw new Error(`${label}的 ${size} 路教学目标必须是黑棋。`);
      if (practice && !getGroupInfo(board, target.row, target.col).liberties.length) {
        throw new Error(`${label}的 ${size} 路目标棋串至少要有一口气。`);
      }
    }
    const record = item.records?.[size];
    if (record !== undefined) {
      keys(record, ['turn', 'komi', 'moves', 'explanation'], `${label}棋谱`);
      if (!['B', 'W'].includes(record.turn) || !Number.isFinite(record.komi) || record.komi < 0
        || record.komi > 10 || record.komi * 2 !== Math.round(record.komi * 2)
        || typeof record.explanation !== 'string' || record.explanation.length > 20000
        || !Array.isArray(record.moves) || !record.moves.length || record.moves.length > 2000) {
        throw new Error(`${label}的 ${size} 路棋谱无效。`);
      }
      const game = createGame(size, { board, turn: record.turn });
      for (const move of record.moves) {
        if (!move || typeof move !== 'object' || move.color !== game.turn
          || (move.pass ? Object.keys(move).some(key => !['color', 'pass'].includes(key))
            : Object.keys(move).some(key => !['color', 'pass', 'row', 'col'].includes(key)))) {
          throw new Error(`${label}的 ${size} 路棋谱着法无效。`);
        }
        if (move.pass !== true && (move.pass !== false || !Number.isInteger(move.row) || !Number.isInteger(move.col))) {
          throw new Error(`${label}的 ${size} 路棋谱着法无效。`);
        }
        if (!(move.pass ? passTurn(game) : playStone(game, move.row, move.col))) {
          throw new Error(`${label}的 ${size} 路棋谱包含非法着法。`);
        }
      }
    }
  }
  if (item.records !== undefined) keys(item.records, sizes.map(String), `${label}棋谱`);
}

export function validateLibertiesBank(bank) {
  keys(bank, ['revision', 'demos', 'practices', 'quizzes'], '题库');
  if (!bank || !Number.isSafeInteger(bank.revision) || bank.revision < 0) throw new Error('题库版本无效。');
  for (const type of ['demos', 'practices']) {
    if (!Array.isArray(bank[type]) || bank[type].length < 1 || bank[type].length > 300) throw new Error('题目数量无效。');
  }
  bank.demos.forEach((demo, index) => {
    const label = `动态观察 ${index + 1}`;
    keys(demo, ['label', 'steps'], label);
    text(demo.label, `${label}名称`, 120);
    if (!Array.isArray(demo.steps) || !demo.steps.length || demo.steps.length > 50) throw new Error(`${label}的步骤数量无效。`);
    demo.steps.forEach((step, stepIndex) => {
      const stepLabel = `${label}步骤 ${stepIndex + 1}`;
      keys(step, ['label', 'stones', 'positions', 'positionRef', 'records', 'explanations', 'text', 'highlight', 'diagonals', 'edge', 'corner', 'anchor', 'pendingTargets', 'targets', 'turn', 'emphasizeSharedLiberties'], stepLabel);
      text(step.text, `${stepLabel}解说`);
      if (step.label !== undefined) text(step.label, `${stepLabel}名称`, 120);
      validatePosition(step, stepLabel, false, false);
    });
  });
  bank.practices.forEach((practice, index) => {
    const label = `操作练习 ${index + 1}`;
    keys(practice, ['label', 'hint', 'stones', 'positions', 'positionRef', 'records', 'explanations', 'number', 'corner', 'edge', 'anchor', 'examples', 'steps', 'pendingTargets', 'targets'], label);
    text(practice.label, `${label}名称`, 120);
    text(practice.hint, `${label}提示`);
    if (practice.steps !== undefined) {
      if (!Array.isArray(practice.steps) || !practice.steps.length || practice.steps.length > 50) throw new Error(`${label}的局面步骤数量无效。`);
      practice.steps.forEach((step, stepIndex) => {
        const stepLabel = `${label}局面 ${stepIndex + 1}`;
        keys(step, ['label', 'text', 'stones', 'positions', 'positionRef', 'records', 'explanations', 'number',
          'corner', 'edge', 'anchor', 'pendingTargets', 'targets'], stepLabel);
        text(step.label, `${stepLabel}名称`, 120);
        if (step.text !== undefined) text(step.text, `${stepLabel}解说`);
        validatePosition(step, stepLabel, true, false);
      });
    } else if (practice.examples !== undefined) {
      if (!Array.isArray(practice.examples) || !practice.examples.length || practice.examples.length > 50) throw new Error(`${label}的例子数量无效。`);
      const numbers = new Set();
      practice.examples.forEach((example, exampleIndex) => {
        keys(example, ['label', 'stones', 'positions', 'positionRef', 'records', 'explanations', 'number', 'corner', 'edge', 'anchor', 'pendingTargets', 'targets'], `${label}例子`);
        const number = example.number ?? exampleIndex + 1;
        if (numbers.has(number)) throw new Error(`${label}例子序号重复。`);
        numbers.add(number);
        text(example.label, `${label}例子名称`, 120);
        validatePosition(example, `${label}例子 ${exampleIndex + 1}`, true, false);
      });
    } else {
      validatePosition(practice, label, true, false);
    }
  });
  if (bank.quizzes !== undefined) {
    if (!Array.isArray(bank.quizzes) || bank.quizzes.length < 1 || bank.quizzes.length > 300) {
      throw new Error('问答题目数量无效。');
    }
    bank.quizzes.forEach((quiz, index) => {
      const label = `问答练习 ${index + 1}`;
      keys(quiz, ['label', 'question', 'answers', 'correct', 'turn', 'stones', 'positions', 'positionRef',
        'records', 'explanations', 'corner', 'edge', 'anchor', 'steps'], label);
      text(quiz.label, `${label}名称`, 120);
      text(quiz.question, `${label}问题`);
      if (!Array.isArray(quiz.answers) || quiz.answers.length < 2 || quiz.answers.length > 6) {
        throw new Error(`${label}选项数量无效。`);
      }
      quiz.answers.forEach((answer, answerIndex) => text(answer, `${label}选项 ${answerIndex + 1}`, 300));
      if (!Number.isInteger(quiz.correct) || quiz.correct < 0 || quiz.correct >= quiz.answers.length) {
        throw new Error(`${label}正确答案无效。`);
      }
      if (quiz.turn !== undefined && !['B', 'W'].includes(quiz.turn)) throw new Error(`${label}行棋方无效。`);
      if (quiz.steps !== undefined) {
        if (!Array.isArray(quiz.steps) || !quiz.steps.length || quiz.steps.length > 50) throw new Error(`${label}的局面步骤数量无效。`);
        quiz.steps.forEach((step, stepIndex) => {
          const stepLabel = `${label}局面 ${stepIndex + 1}`;
          keys(step, ['label', 'text', 'stones', 'positions', 'positionRef', 'records', 'explanations', 'corner', 'edge', 'anchor'], stepLabel);
          text(step.label, `${stepLabel}名称`, 120);
          if (step.text !== undefined) text(step.text, `${stepLabel}解说`);
          validatePosition(step, stepLabel, false, false);
        });
      } else {
        validatePosition(quiz, label, false, false);
      }
    });
  }
  return bank;
}
