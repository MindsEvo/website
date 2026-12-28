import { createGame, playStone } from '../core.mjs';
import { starLines } from '../board-grid.mjs';
import { libertyPosition, validatePosition } from './liberties-schema.mjs';

const sizes = [9, 13, 19];
const names = ['center', 'centerUp', 'centerRight', 'top', 'corner', 'right', 'bottom', 'bottomLeft', 'bottomRight',
  'topLeftStar', 'topRightStar', 'bottomRightStar'];

export const boardRegionLabels = Object.freeze({
  'corner-stars': '角上的星',
  'side-stars': '左右的星',
  'end-stars': '上下的星',
  'center-star': '中间的星',
  'corners': '角上',
  'side-edges': '左右边',
  'end-edges': '上下边',
  'any-empty': '棋盘上任意空交叉点'
});

export function boardRegionSlots(region, size) {
  const [low, middle, high] = starLines(size);
  const last = size - 1;
  const one = (row, col) => [[row, col]];
  switch (region) {
    case 'corner-stars': return [one(low, low), one(low, high), one(high, low), one(high, high)];
    case 'side-stars': return [one(middle, low), one(middle, high)];
    case 'end-stars': return [one(low, middle), one(high, middle)];
    case 'center-star': return [one(middle, middle)];
    case 'corners': return [one(0, 0), one(0, last), one(last, 0), one(last, last)];
    case 'side-edges': return [0, last].map(col => Array.from({ length: last - 1 }, (_, i) => [i + 1, col]));
    case 'end-edges': return [0, last].map(row => Array.from({ length: last - 1 }, (_, i) => [row, i + 1]));
    case 'any-empty': return Array.from({ length: size * size }, (_, i) => one(Math.floor(i / size), i % size));
    default: throw new Error('落子区域无效。');
  }
}

export function boardPoint(name, size) {
  const middle = Math.floor(size / 2);
  const [low, , high] = starLines(size);
  const points = {
    center: [middle, middle], centerUp: [middle - 1, middle], centerRight: [middle, middle + 1],
    top: [0, middle], corner: [0, 0],
    right: [middle, size - 1], bottom: [size - 1, middle],
    bottomLeft: [size - 1, 0], bottomRight: [size - 1, size - 1],
    topLeftStar: [low, low], topRightStar: [low, high], bottomRightStar: [high, high]
  };
  if (Object.hasOwn(points, name)) return points[name];
  const match = /^([A-HJ-T])([1-9]\d?)$/.exec(name);
  if (match) {
    const col = 'ABCDEFGHJKLMNOPQRST'.indexOf(match[1]);
    const row = size - Number(match[2]);
    if (row >= 0 && col < size) return [row, col];
  }
  throw new Error(`无效的棋盘位置：${name}`);
}

function validPoint(name) {
  try {
    for (const size of sizes) boardPoint(name, size);
    return true;
  } catch {
    return false;
  }
}

function keys(value, allowed, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).some(key => !allowed.includes(key))) throw new Error(`${label}包含无效字段。`);
}

function text(value, label, maximum = 2000) {
  if (typeof value !== 'string' || !value.trim() || value.length > maximum) throw new Error(`${label}无效。`);
  for (const match of value.matchAll(/\{([^{}]+)\}/g)) {
    if (!validPoint(match[1])) throw new Error(`${label}包含无效坐标。`);
  }
}

export function validateBoardBank(bank) {
  keys(bank, ['revision', 'demos', 'practices'], '题库');
  if (!Number.isSafeInteger(bank.revision) || bank.revision < 0) throw new Error('题库版本无效。');
  for (const type of ['demos', 'practices']) {
    if (!Array.isArray(bank[type]) || !bank[type].length || bank[type].length > 300) throw new Error('题目数量无效。');
  }
  bank.demos.forEach((demo, i) => {
    const label = `动态观察 ${i + 1}`;
    keys(demo, ['label', 'steps'], label);
    text(demo.label, label, 120);
    if (!Array.isArray(demo.steps) || !demo.steps.length || demo.steps.length > 50) throw new Error(`${label}的步骤数量无效。`);
    demo.steps.forEach((step, j) => {
      const name = `${label}步骤 ${j + 1}`;
      keys(step, ['stones', 'positions', 'positionRef', 'records', 'explanations', 'text', 'selected', 'turn', 'highlights', 'boardSize'], name);
      text(step.text, name);
      if (step.boardSize !== undefined && !sizes.includes(step.boardSize)) throw new Error(`${name}的棋盘尺寸无效。`);
      if (step.selected !== undefined && !names.includes(step.selected)) throw new Error(`${name}的选择点无效。`);
      if (step.turn !== undefined && !['B', 'W'].includes(step.turn)) throw new Error(`${name}的行棋方无效。`);
      if (step.highlights !== undefined) {
        keys(step.highlights, ['horizontal', 'vertical', 'border', 'intersections', 'coordinates', 'animation'], `${name}高亮`);
        for (const [field, values] of [['horizontal', ['middle', 'top', 'bottom']], ['vertical', ['middle', 'left', 'right']]]) {
          if (step.highlights[field] !== undefined && !values.includes(step.highlights[field])) throw new Error(`${name}高亮无效。`);
        }
        if (step.highlights.border !== undefined && typeof step.highlights.border !== 'boolean') throw new Error(`${name}高亮无效。`);
        if (step.highlights.animation !== undefined) {
          const animationFields = {
            'sweep-horizontal': 'horizontal', 'sweep-vertical': 'vertical',
            'blink-border': 'border', 'blink-grid': null, 'blink-intersections': 'intersections',
            'blink-coordinates': 'coordinates'
          };
          const animations = Array.isArray(step.highlights.animation) ? step.highlights.animation : [step.highlights.animation];
          if (!animations.length || animations.length > 5 || animations.some(animation => {
            if (typeof animation !== 'string' || !Object.hasOwn(animationFields, animation)) return true;
            const field = animationFields[animation];
            return field && (!step.highlights[field] || (Array.isArray(step.highlights[field]) && !step.highlights[field].length));
          })) throw new Error(`${name}高亮动画无效。`);
        }
        for (const field of ['intersections', 'coordinates']) {
          const value = step.highlights[field];
          if (value !== undefined && !(field === 'intersections' && ['all', 'border', 'stars'].includes(value))
            && (!Array.isArray(value) || value.some(point => !names.includes(point)))) throw new Error(`${name}高亮坐标无效。`);
        }
      }
      validatePosition(step, name, false, false);
    });
  });
  bank.practices.forEach((practice, i) => {
    const label = `操作练习 ${i + 1}`;
    keys(practice, ['label', 'prompt', 'moves', 'stones', 'positions', 'positionRef', 'records', 'explanations'], label);
    text(practice.label, label, 120);
    text(practice.prompt, `${label}提示`);
    if (!Array.isArray(practice.moves) || !practice.moves.length || practice.moves.length > 50) throw new Error(`${label}答案无效。`);
    const regionPractice = practice.moves.some(move => move && Object.hasOwn(move, 'region'));
    const seenRegions = new Set();
    practice.moves.forEach(move => {
      if (regionPractice) {
        keys(move, ['region', 'count'], `${label}答案`);
        if (!Object.hasOwn(boardRegionLabels, move.region) || seenRegions.has(move.region)
          || !Number.isInteger(move.count) || move.count < 1 || move.count > boardRegionSlots(move.region, 9).length) {
          throw new Error(`${label}的落子区域或数量无效。`);
        }
        seenRegions.add(move.region);
      } else {
        keys(move, ['point'], `${label}答案`);
        if (!validPoint(move.point)) throw new Error(`${label}答案坐标无效。`);
      }
    });
    validatePosition(practice, label, false, false);
    for (const size of sizes) {
      const game = createGame(size, { board: libertyPosition(practice, size).board });
      for (const move of practice.moves) {
        if (regionPractice) {
          const freeSlots = boardRegionSlots(move.region, size).filter(slot => slot.some(([row, col]) => !game.board[row][col]));
          if (freeSlots.length < move.count) throw new Error(`${label}的 ${size} 路落子区域没有足够空位。`);
        } else if (!playStone(game, ...boardPoint(move.point, size))) {
          throw new Error(`${label}的 ${size} 路答案不能在当前局面落子。`);
        }
      }
    }
  });
  return bank;
}
