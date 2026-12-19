import { BLACK, WHITE, createEmptyBoard, createGame, getGroupInfo, undoMove } from '../core.mjs';
import { createShapeStudyLesson } from './shape-study-lesson.mjs';

const boardElement = document.getElementById('lifeBoard');
const turnDot = document.getElementById('lifeTurnDot');
const turnText = document.getElementById('lifeTurnText');
const boardHint = document.getElementById('lifeBoardHint');
const stateLabel = document.getElementById('lifeStateLabel');
const counter = document.getElementById('lifeCounter');
const feedback = document.getElementById('lifeFeedback');
const title = document.getElementById('lifeTitle');
const intro = document.getElementById('lifeIntro');
const focus = document.getElementById('lifeFocus');
const task = document.getElementById('lifeTask');
const options = document.getElementById('lifeOptions');
const explanation = document.getElementById('lifeExplanation');
const progress = document.getElementById('lifeProgress');
const progressFill = document.getElementById('lifeProgressFill');
const blackCaptures = document.getElementById('lifeBlackCaptures');
const whiteCaptures = document.getElementById('lifeWhiteCaptures');
const undoButton = document.getElementById('lifeUndoButton');

const LESSONS = [
  {
    id: 'two-eyes', title: '两只真眼', focus: '识别不能被一手同时填掉的眼',
    intro: '在常规围棋规则下，一块棋若确实有两个彼此分开的真眼，对方不能一手同时填掉两眼来提走整块棋。',
    task: '点击黑棋围出的两个空点，确认它们都是同一块棋的眼。',
    explanation: '这里演示的是“两个真眼”成立时的局部结论。棋盘其余部分和对杀条件不在本题讨论范围内。',
    setup: () => createGame(9)
  },
  {
    id: 'false-eye', title: '辨认假眼',
    setup: () => createGame(9)
  },
  {
    id: 'one-eye', title: '一眼能否判活',
    setup: () => createGame(9)
  },
  {
    id: 'make-eyes', title: '做眼的要点',
    setup: () => createGame(9)
  },
  {
    id: 'eye-vital', title: '眼形与关键点',
    setup: () => createGame(9)
  },
  {
    id: 'review', title: '综合判断', focus: '根据局部证据谨慎下结论',
    intro: '先确认棋块是否连接，再检查真眼、假眼、外部气与关键点，最后才讨论活棋或死棋。',
    task: '本局只有一个眼点，棋块外部仍有气。选择最严谨的判断，再点击黑棋核对气数。',
    explanation: '观察到一个眼不等于判活；观察到外部气也不等于已确认活棋。条件不足时，准确说出“还不能判断”就是正确分析。',
    options: [{ id: 'alive', label: '已经确定活棋' }, { id: 'dead', label: '已经确定死棋' }, { id: 'unknown', label: '信息不足，继续计算' }],
    answer: 'unknown',
    setup: () => createGame(9, { board: boardFrom([
      [3, 4, BLACK], [5, 4, BLACK], [4, 3, BLACK], [4, 5, BLACK],
      [3, 3, BLACK], [5, 3, BLACK]
    ]) }),
    eyes: [[4, 4]]
  }
];

let lesson = LESSONS[0];
let game = lesson.setup();
window.addEventListener('go-get-lesson-position', event => { event.detail.game = game; });
let highlightedStones = new Set();
let markedEyes = new Set();
let focusedPoints = new Set();
let highlightedLiberties = new Set();
let incorrectPoint = null;
let answered = false;

function setInteractiveBoard({ size, board, turn = BLACK, game: lessonGame, selected, liberties, focus: highlighted, incorrect }) {
  game = lessonGame || createGame(size, { board, turn });
  highlightedStones = selected || new Set();
  highlightedLiberties = liberties || new Set();
  focusedPoints = highlighted || new Set();
  incorrectPoint = incorrect || null;
  markedEyes = new Set();
  render();
}

const interactiveLessons = {
  'two-eyes': createShapeStudyLesson({ kind: 'twoEyes', setBoard: setInteractiveBoard, setFeedback: showFeedback }),
  'false-eye': createShapeStudyLesson({ kind: 'falseEye', setBoard: setInteractiveBoard, setFeedback: showFeedback }),
  'one-eye': createShapeStudyLesson({ kind: 'oneEye', setBoard: setInteractiveBoard, setFeedback: showFeedback }),
  'make-eyes': createShapeStudyLesson({ kind: 'makeEyes', setBoard: setInteractiveBoard, setFeedback: showFeedback }),
  'eye-vital': createShapeStudyLesson({ kind: 'eyeVital', setBoard: setInteractiveBoard, setFeedback: showFeedback })
};
window.addEventListener('pagehide', () => Object.values(interactiveLessons).forEach(item => item.leave()));

document.querySelectorAll('[data-life-lesson]').forEach(button => {
  button.addEventListener('click', () => selectLesson(button.dataset.lifeLesson));
});
options.addEventListener('click', event => {
  const button = event.target.closest('[data-answer]');
  if (!button || answered) return;
  answered = true;
  options.querySelectorAll('[data-answer]').forEach(option => {
    option.disabled = true;
    if (option.dataset.answer === lesson.answer) option.classList.add('answer-correct');
    else if (option === button) option.classList.add('answer-wrong');
  });
  const correct = button.dataset.answer === lesson.answer;
  showFeedback(correct ? '判断正确。请结合棋盘说明依据。' : '还不能这样下结论。再检查题目给出的眼形和外部条件。', correct ? 'success' : '');
});
undoButton.addEventListener('click', () => {
  if (!undoMove(game)) return;
  clearMarks();
  render();
  showFeedback('已撤销上一步。');
});
document.getElementById('lifeResetButton').addEventListener('click', resetLesson);

function selectLesson(id) {
  const next = LESSONS.find(item => item.id === id);
  if (!next) return;
  interactiveLessons[lesson.id]?.leave();
  lesson = next;
  resetLesson();
}

function resetLesson() {
  const interactive = interactiveLessons[lesson.id];
  const isInteractive = Boolean(interactive);
  document.getElementById('lifeLegacyContent').hidden = isInteractive;
  document.getElementById('lifeGameControls').hidden = isInteractive;
  for (const [id, prefix] of [['two-eyes', 'twoEyes'], ['false-eye', 'falseEye'], ['one-eye', 'oneEye'], ['make-eyes', 'makeEyes'], ['eye-vital', 'eyeVital']]) {
    document.getElementById(`${prefix}Content`).hidden = lesson.id !== id;
    document.getElementById(`${prefix}Controls`).hidden = lesson.id !== id;
  }
  boardElement.parentElement.classList.toggle('has-liberty-coordinates', isInteractive);
  game = lesson.setup();
  answered = false;
  clearMarks();
  renderContent();
  render();
  if (isInteractive) interactive.enter();
  else showFeedback(startMessage());
}

function clearMarks() {
  highlightedStones = new Set();
  markedEyes = new Set();
  focusedPoints = new Set();
  highlightedLiberties = new Set();
  incorrectPoint = null;
}

function renderContent() {
  const index = LESSONS.indexOf(lesson);
  title.textContent = lesson.title;
  intro.textContent = lesson.intro;
  focus.textContent = lesson.focus;
  task.textContent = lesson.task;
  explanation.innerHTML = `<strong>死活要点</strong><br>${lesson.explanation}`;
  counter.textContent = `${String(index + 1).padStart(2, '0')} / ${String(LESSONS.length).padStart(2, '0')}`;
  progress.textContent = `第 ${index + 1} 节 / 共 ${LESSONS.length} 节`;
  progressFill.style.width = `${((index + 1) / LESSONS.length) * 100}%`;
  options.replaceChildren();
  for (const option of lesson.options || []) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.answer = option.id;
    button.textContent = option.label;
    options.append(button);
  }
  document.querySelectorAll('[data-life-lesson]').forEach(button => {
    const current = button.dataset.lifeLesson === lesson.id;
    button.classList.toggle('is-current', current);
    button.setAttribute('aria-current', current ? 'step' : 'false');
  });
}

function startMessage() {
  return '先判断信息是否足够，再点击黑棋查看外部气。';
}

function handlePoint(row, col) {
  if (interactiveLessons[lesson.id]) {
    interactiveLessons[lesson.id].handlePoint(row, col);
    return;
  }
  if (lesson.eyes?.some(([eyeRow, eyeCol]) => eyeRow === row && eyeCol === col)) {
    markedEyes.add(pointKey({ row, col }));
    render();
    return;
  }

  if (game.board[row][col]) {
    const info = getGroupInfo(game.board, row, col);
    highlightedStones = new Set(info.stones.map(pointKey));
    render();
    showFeedback(`这块${colorName(game.board[row][col])}棋由 ${info.stones.length} 颗棋子组成，共有 ${info.liberties.length} 口气。气数是局部信息，不能单独代替死活判断。`);
    return;
  }

  showFeedback('请点击题目指定的眼点或棋块。');
}

function render() {
  renderBoard();
  const isInteractive = Boolean(interactiveLessons[lesson.id]);
  turnDot.hidden = isInteractive;
  turnDot.className = `turn-dot ${game.turn === BLACK ? 'black-turn' : 'white-turn'}`;
  turnText.textContent = isInteractive ? '观察与练习' : '观察局部';
  boardHint.textContent = `${game.size} 路死活练习`;
  stateLabel.textContent = game.moves.length ? '局面已变化' : '观察棋形';
  blackCaptures.textContent = game.captures[BLACK];
  whiteCaptures.textContent = game.captures[WHITE];
  undoButton.disabled = game.history.length === 0;
}

function renderBoard() {
  boardElement.replaceChildren();
  boardElement.style.setProperty('--size', game.size);
  boardElement.setAttribute('aria-label', `${game.size} 路死活练习棋盘`);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('go-grid');
  svg.setAttribute('viewBox', '0 0 1000 1000');
  svg.setAttribute('aria-hidden', 'true');
  const margin = 40;
  const step = (1000 - margin * 2) / (game.size - 1);
  for (let index = 0; index < game.size; index += 1) {
    const offset = margin + index * step;
    addLine(svg, margin, offset, 1000 - margin, offset);
    addLine(svg, offset, margin, offset, 1000 - margin);
  }
  const isInteractive = Boolean(interactiveLessons[lesson.id]);
  const starPoints = game.size === 9 ? [2, 4, 6] : game.size === 13 ? [3, 6, 9] : [3, 9, 15];
  const stars = isInteractive ? starPoints.flatMap(row => starPoints.map(col => [row, col])) : starPoints.map(point => [point, point]);
  for (const [row, col] of stars) {
    const star = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    star.setAttribute('cx', margin + col * step);
    star.setAttribute('cy', margin + row * step);
    star.setAttribute('r', '8');
    star.setAttribute('fill', '#3d3324');
    svg.append(star);
  }
  boardElement.append(svg);
  for (let index = 0; index < game.size; index += 1) {
    const position = `${4 + (92 * index / (game.size - 1))}%`;
    if (isInteractive) {
      addCoordinate(coordinateName(index), position, '-10px', '');
      addCoordinate(coordinateName(index), position, 'calc(100% + 10px)', '');
      addCoordinate(String(game.size - index), '-10px', position, '');
      addCoordinate(String(game.size - index), 'calc(100% + 10px)', position, '');
    } else {
      addCoordinate(coordinateName(index), position, '1.2%', 'file-coordinate');
      addCoordinate(String(game.size - index), '1.2%', position, 'rank-coordinate');
    }
  }

  for (let row = 0; row < game.size; row += 1) {
    for (let col = 0; col < game.size; col += 1) {
      const key = `${row},${col}`;
      const stone = game.board[row][col];
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'intersection lesson-intersection';
      button.style.left = `${4 + (92 * col / (game.size - 1))}%`;
      button.style.top = `${4 + (92 * row / (game.size - 1))}%`;
      button.setAttribute('aria-label', `${coordinateName(col)} ${game.size - row}${stone ? `，${colorName(stone)}棋` : '，空位'}${focusedPoints.has(key) ? '，重点位置' : ''}${highlightedStones.has(key) ? '，已圈出' : ''}${highlightedLiberties.has(key) ? '，气' : ''}${incorrectPoint === key ? '，选择错误' : ''}`);
      if (highlightedStones.has(key)) button.classList.add('life-selected');
      if (focusedPoints.has(key)) button.classList.add('life-focus-point');
      button.addEventListener('click', () => handlePoint(row, col));
      if (stone) {
        const stoneElement = document.createElement('span');
        stoneElement.className = `stone ${stone === BLACK ? 'black-stone' : 'white-stone'}`;
        button.append(stoneElement);
      }
      if (highlightedLiberties.has(key) && !stone) {
        const marker = document.createElement('span');
        marker.className = 'liberty-mark';
        button.append(marker);
      }
      if (incorrectPoint === key) {
        const marker = document.createElement('span');
        marker.className = 'liberty-wrong-mark';
        marker.textContent = '×';
        marker.setAttribute('aria-hidden', 'true');
        button.append(marker);
      }
      if (markedEyes.has(key) && !stone) {
        const marker = document.createElement('span');
        marker.className = 'life-eye-mark';
        marker.textContent = '眼';
        button.append(marker);
      }
      boardElement.append(button);
    }
  }
}

function addCoordinate(text, left, top, className) {
  const label = document.createElement('span');
  label.className = `board-coordinate ${className}`;
  label.textContent = text;
  label.style.left = left;
  label.style.top = top;
  label.setAttribute('aria-hidden', 'true');
  boardElement.append(label);
}

function addLine(svg, x1, y1, x2, y2) {
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  line.setAttribute('x1', x1);
  line.setAttribute('y1', y1);
  line.setAttribute('x2', x2);
  line.setAttribute('y2', y2);
  line.setAttribute('stroke', '#59492f');
  line.setAttribute('stroke-width', '2.2');
  svg.append(line);
}

function showFeedback(text, state = '') {
  feedback.textContent = text;
  feedback.className = `rule-note${state ? ` ${state}` : ''}`;
}

function boardFrom(stones) {
  const board = createEmptyBoard(9);
  for (const [row, col, color] of stones) board[row][col] = color;
  return board;
}

function pointKey(point) {
  return `${point.row},${point.col}`;
}

function coordinateName(col) {
  return String.fromCharCode(65 + col + (col >= 8 ? 1 : 0));
}

function colorName(color) {
  return color === BLACK ? '黑' : '白';
}

resetLesson();