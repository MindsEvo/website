import { createInitialBoard, createGame, createGameFromFen, getEngineHistory, getGameStatus, isTerminalGameStatus, getLegalMoves, getPieceLabel, makeMove, parseFen, undoMove, redoMove, toFen, RED } from '../../core.mjs';
import {
  appendStandardPositionMark,
  createStandardBoardArtwork,
  createStandardPieceElement,
  isCannonStartPosition,
  isPawnStartPosition,
  placeStandardIntersection
} from '../../board-standard.mjs';
import { applyBoardStyle, onBoardStyleChange } from '../../board-style.mjs';
import { mountBoardControlPanel } from '../../shared/board-control-panel.mjs';
import { buildNotationPlayback, notationContent } from '../../shared/notation-playback.mjs';
import { getLessonMoveFeedback } from '../../shared/lesson-move-feedback.mjs';
import { createBoardAudio } from '../../shared/board-audio.mjs';
import { getCoursePuzzleLevel, selectCoursePuzzlesForSection } from '../course-puzzle-levels.mjs';
import { loadPuzzleBank } from '../../shared/puzzle-bank.mjs';
import { loadEngineSettings } from '../../shared/engine-settings.mjs';
import { CLASSIFICATION_GROUPS, ENDGAME_GROUPS } from '../classification.mjs';
import { fetchClassificationGroups } from '../../shared/classification-catalog.mjs';
import { ENDGAME_QUESTIONS } from './endgame-questions.mjs';

const ENDGAME_TYPES = ENDGAME_GROUPS;
const SECTION_LABELS = { observation: '动态观察', practice: '操作练习', quiz: '问答练习' };
const status = document.getElementById('boardLessonStatus');
const menus = [];
const BANK_URL = new URL('../../bank/', import.meta.url);
let panel;
let audio;
let selectedPuzzle;
let selectedFen;
let playback;
let step = 0;
let timer;
let loadToken = 0;
let displayedBoard = createInitialBoard();
let game = createGame();
let mode = 'manual';
let live = false;
let humanSide = RED;
let selectedSquare;
let legalTargets = [];
let engineAbort;
let engineToken = 0;
let engineThinking = false;
let duelRunning = false;
let engineTimer;
const variantSelect = document.getElementById('endgameSolutionVariant');
let course;
let quizQuestions;
let activeClassificationGroups = ENDGAME_GROUPS;

applyBoardStyle();
onBoardStyleChange(() => {});

export function initEndgamePage(config) {
  course = config;
  quizQuestions = config?.quizQuestions || (!config ? ENDGAME_QUESTIONS : null);
  activeClassificationGroups = config?.groups || ENDGAME_GROUPS;
  renderBoard();
  for (const row of document.querySelectorAll('.endgame-menus')) renderMenus(row);
  if (quizQuestions) {
    const firstGroup = Object.keys(quizQuestions)[0];
    if (firstGroup) renderCourseQuiz(firstGroup);
  }
  panel = mountBoardControlPanel(document.getElementById('boardToolbar'), {
    mode: 'manual',
    onModeChange: switchMode,
    hrefs: {
      manual: '../../play/index.html',
      'human-ai': '../../play/human-ai.html',
      'ai-ai': '../../play/ai-ai.html'
    },
    onAction(action) {
      if (action === 'reset') {
        cancelEngine();
        if (live) {
          game = selectedFen ? createGameFromFen(selectedFen) : createGame();
          displayedBoard = game.board;
          step = 0;
          selectedSquare = null;
          legalTargets = [];
          renderLive();
          continueEngine();
          return;
        }
        if (selectedPuzzle) {
          stopPlayback();
          showStep(0);
          return;
        }
        document.querySelectorAll('.endgame-menu input').forEach(input => { input.checked = false; });
        closeMenus();
        if (quizQuestions) {
          const firstGroup = Object.keys(quizQuestions)[0];
          if (firstGroup) renderCourseQuiz(firstGroup);
        } else {
          document.getElementById('endgameQuestionList').textContent = course ? '问答题目将在后续单独接入' : '请选择残局类别查看问答题';
          document.getElementById('endgameAnswerArea').textContent = '请选择问题开始答题';
        }
        status.textContent = course ? `请选择${course.label || '战术'}类别和棋局。` : '请选择残局类别；本页暂未连接题库题目。';
        panel.setSide('red');
        renderBoard();
      }
      if (action === 'play') {
        if (live) {
          duelRunning = !duelRunning;
          panel.setPlaying(duelRunning);
          if (duelRunning) continueEngine();
          else cancelEngine();
          return;
        }
        if (timer) stopPlayback();
        else startPlayback();
      }
      if (action === 'undo' || action === 'redo') {
        if (live) {
          cancelEngine();
          let replayed = false;
          if (action === 'undo') undoMove(game);
          else replayed = redoMove(game);
          selectedSquare = null;
          legalTargets = [];
          renderLive();
          if (replayed) announceMove();
          return;
        }
        stopPlayback();
        showStep(step + (action === 'redo' ? 1 : -1), true);
      }
      if (action === 'speed' && timer) {
        stopPlayback();
        startPlayback();
      }
      if (action === 'side' && live) {
        humanSide = panel.getSide() === 'red' ? RED : 'black';
        cancelEngine();
        duelRunning = mode === 'human-ai';
        renderLive();
        continueEngine();
      }
    }
  });
  audio = createBoardAudio(panel, {
    explanation: document.getElementById('endgameExplanation'),
    onPause() { stopPlayback(); cancelEngine(); },
    onStatus(message) { status.textContent = message; }
  });
  panel.controls.play.disabled = true;
  panel.controls.play.title = '暂未连接题库棋谱，无法播放';
  panel.controls.play.setAttribute('aria-label', panel.controls.play.title);
  document.addEventListener('click', event => {
    if (!event.target.closest('.endgame-menu')) closeMenus();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const open = menus.find(menu => menu.open);
    if (open) {
      event.preventDefault();
      open.open = false;
      open.querySelector('summary').focus();
    }
  });
  for (const audience of ['student', 'parent']) {
    document.querySelector(`.audience-${audience}`).addEventListener('click', () => {
      document.getElementById('endgameAudienceTitle').textContent = audience === 'student' ? '致学生' : '致家长';
      document.getElementById('endgameAudienceText').textContent = course?.audience?.[audience] || (course
        ? (audience === 'student' ? '选择战术棋局，观察子力配合，尝试走法并与题库解法比较。' : '鼓励孩子先说明战术目标，再尝试走棋并复盘。题库缺失的材料会明确提示。')
        : audience === 'student'
        ? '通过动态观察、操作练习和问答练习认识残局。动态观察已接入 L1 车、马、炮、兵类棋局，操作练习的炮菜单可选择两个实战局面。'
        : '鼓励孩子观察棋子配合、尝试不同思路并说明理由。可从动态观察的车、马、炮、兵卒按钮播放解法，或选择操作练习的炮类局面。');
      document.getElementById('endgameAudienceDialog').showModal();
    });
  }
  fetchClassificationGroups().then(groups => {
    const family = config?.classificationFamily || 'endgame';
    activeClassificationGroups = groups[family] || CLASSIFICATION_GROUPS[family];
    if (config) {
      course = { ...config, groups: activeClassificationGroups };
      if (config.sectionGroups) {
        course.sectionGroups = Object.fromEntries(Object.entries(config.sectionGroups).map(([section, templates]) => [
          section, Object.fromEntries(Object.entries(templates).map(([group, types]) => {
            if (section === 'quiz' && config.quizQuestions) return [group, types];
            const known = new Set();
            const visit = type => {
              if (known.has(type)) return;
              known.add(type);
              for (const child of config.sectionSubgroups?.[section]?.[type] || []) visit(child);
            };
            types.forEach(visit);
            const assigned = new Set(Object.values(templates).flatMap(items => items));
            const additions = (activeClassificationGroups[group] || []).filter(name => !known.has(name)
              && !assigned.has(name)
              && !(family === 'opening' && name === '鸳鸯炮对中炮'));
            return [group, [...types, ...additions.filter(name => !types.includes(name))]];
          }))
        ]));
      }
    }
    for (const row of document.querySelectorAll('.endgame-menus')) row.replaceChildren();
    menus.length = 0;
    for (const row of document.querySelectorAll('.endgame-menus')) renderMenus(row);
  }).catch(error => {
    status.textContent = `扩展分类载入失败：${error.message}`;
  });
  variantSelect.addEventListener('change', () => loadVariant(Number(variantSelect.value)));
}

function renderMenus(row) {
  row.replaceChildren();
  const section = row.dataset.section;
  const groups = (section === 'quiz' && quizQuestions)
    ? Object.fromEntries(Object.keys(quizQuestions).map(group => [group, []]))
    : course?.sectionGroups?.[section] || course?.groups || course?.categories || activeClassificationGroups || ENDGAME_TYPES;
  for (const [piece, types] of Object.entries(groups)) {
    if (section === 'quiz' && ((!course && piece === '待定') || piece === course?.pendingGroup)) continue;
    const menu = document.createElement('details');
    menu.className = 'endgame-menu';
    const summary = document.createElement('summary');
    summary.textContent = piece;
    summary.setAttribute('aria-label', `${course?.sectionLabels?.[section] || SECTION_LABELS[section]}：${piece}`);
    const options = document.createElement('div');
    options.className = 'endgame-menu-options';
    if (section === 'quiz' && quizQuestions?.[piece]?.length) {
      const selectGroup = () => {
        renderCourseQuiz(piece);
        closeMenus();
      };
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `查看${quizQuestions[piece].length}道题`;
      button.addEventListener('click', selectGroup);
      options.append(button);
      summary.addEventListener('click', event => {
        event.preventDefault();
        selectGroup();
      });
    } else if (['observation', 'practice'].includes(section) && course?.flatGroups) {
      options.textContent = '载入棋局中…';
      const loadOptions = () => {
        if (!options.dataset.loaded) loadCoursePuzzles(options, piece, section);
      };
      menu.addEventListener('toggle', () => { if (menu.open) loadOptions(); });
      menu.addEventListener('pointerenter', loadOptions);
    } else if (section === 'practice' && course?.classificationFamily === 'opening'
      && course.sectionGroups?.practice?.[piece]?.length) {
      options.textContent = '载入棋局中…';
      const loadOptions = () => {
        if (!options.dataset.loaded) loadCoursePuzzles(options, types[0], section, piece);
      };
      menu.addEventListener('toggle', () => { if (menu.open) loadOptions(); });
      menu.addEventListener('pointerenter', loadOptions);
    } else if (course?.groups && piece !== course.pendingGroup) {
      if (course.classificationFamily === 'opening' && !types.length) {
        options.textContent = '该系列暂无开局';
      } else {
        renderCourseOptions(options, types, section, piece);
      }
    } else if (['observation', 'practice'].includes(section)
      && (course || ['车', '马', '炮', '兵卒', '组合', '待定'].includes(piece))) {
      options.textContent = '载入棋局中…';
      const loadOptions = () => {
        if (!options.dataset.loaded) loadCoursePuzzles(options, piece, section);
      };
      menu.addEventListener('toggle', () => { if (menu.open) loadOptions(); });
      menu.addEventListener('pointerenter', loadOptions);
    } else if (section === 'quiz') {
      const option = document.createElement('button');
      option.type = 'button';
      option.textContent = `${piece}类残局问答`;
      option.addEventListener('click', () => {
        document.getElementById('endgameQuestionList').textContent = `${piece}类残局问答暂未连接题库。`;
        document.getElementById('endgameAnswerArea').textContent = '题目接入后，可在此选择问题并开始答题。';
        status.textContent = `问答练习：${piece}类残局问答，暂未连接题库题目。`;
        menu.open = false;
        summary.focus();
      });
      options.append(option);
    } else {
      for (const type of types) {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.addEventListener('change', () => {
          status.textContent = `${SECTION_LABELS[section]}：${input.checked ? '已选择' : '已取消'}${type}；暂未连接题库题目。`;
        });
        label.append(input, document.createTextNode(type));
        options.append(label);
      }
    }
    menu.append(summary, options);
    if (!(section === 'quiz' && quizQuestions?.[piece]?.length)) {
      summary.addEventListener('click', event => {
        event.preventDefault();
        menu.open = true;
      });
      menu.addEventListener('pointerenter', () => {
        closeMenus(menu);
        menu.open = true;
      });
    }
    menu.addEventListener('toggle', () => {
      if (menu.open) closeMenus(menu);
    });
    menus.push(menu);
    row.append(menu);
  }
}

function renderCourseOptions(options, types, section, groupName) {
  for (const type of types) {
    const children = (course.sectionSubgroups?.[section] || course.subgroups)?.[type];
    const submenu = document.createElement('details');
    submenu.className = `endgame-puzzle-submenu ${children ? 'course-category-submenu' : 'tactics-submenu'}`;
    if (course.roots?.[type]) submenu.dataset.rootGeneId = course.roots[type];
    const heading = document.createElement('summary');
    heading.textContent = type;
    const content = document.createElement('div');
    content.className = 'endgame-puzzle-list';
    if (children) {
      renderCourseOptions(content, children, section, groupName);
    } else if (['observation', 'practice'].includes(section) && (course.selectPuzzles || course.categories[type]?.length)) {
      content.textContent = '载入棋局中…';
      const loadOptions = () => {
        if (!content.dataset.loaded) loadCoursePuzzles(content, type, section, groupName);
      };
      submenu.addEventListener('toggle', () => { if (submenu.open) loadOptions(); });
      submenu.addEventListener('pointerenter', loadOptions);
    } else if (section === 'quiz' && course.quizQuestions?.[groupName]?.length) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `开始练习（${course.quizQuestions[groupName].length}题）`;
      button.addEventListener('click', () => {
        renderCourseQuiz(groupName);
        closeMenus();
      });
      content.append(button);
    } else if (section === 'quiz' && course.sectionGroups?.quiz) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '问答题目待录入';
      button.addEventListener('click', () => {
        document.getElementById('endgameQuestionList').textContent = `${groupName}：问答题目待录入`;
        document.getElementById('endgameAnswerArea').textContent = '此分类暂未录入问答题目。';
        status.textContent = `${groupName}：问答题目待录入`;
      });
      content.append(button);
    }
    submenu.append(heading);
    submenu.append(content);
    heading.addEventListener('click', event => {
      event.preventDefault();
      submenu.open = true;
    });
    submenu.addEventListener('pointerenter', () => {
      submenu.open = true;
    });
    submenu.addEventListener('toggle', () => {
      if (submenu.open) {
        for (const sibling of options.querySelectorAll(':scope > details')) {
          if (sibling !== submenu) sibling.open = false;
        }
      }
    });
    options.append(submenu);
  }
}

function renderCourseQuiz(groupName) {
  const questions = quizQuestions?.[groupName] || [];
  const list = document.getElementById('endgameQuestionList');
  const area = document.getElementById('endgameAnswerArea');
  const answers = new Map();
  let selectedIndex = 0;
  list.classList.add('endgame-quiz-questions');
  area.classList.add('endgame-quiz-answer');
  status.textContent = `问答练习：${groupName}，共${questions.length}题。`;
  function showQuestion(index) {
    selectedIndex = index;
    const question = questions[index];
    const selected = answers.get(question.id);
    area.replaceChildren();
    const title = document.createElement('h3');
    title.textContent = `${index + 1}. ${question.text}`;
    const options = document.createElement('div');
    options.className = 'endgame-quiz-options';
    question.options.forEach((option, optionIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = option;
      if (selected !== undefined) {
        button.disabled = true;
        if (optionIndex === question.answer) button.classList.add('correct');
        else if (optionIndex === selected) button.classList.add('wrong');
      } else {
        button.addEventListener('click', () => {
          answers.set(question.id, optionIndex);
          showQuestion(index);
        });
      }
      options.append(button);
    });
    area.append(title, options);
    if (selected !== undefined) {
      const feedback = document.createElement('p');
      feedback.className = selected === question.answer ? 'endgame-quiz-feedback correct' : 'endgame-quiz-feedback wrong';
      feedback.textContent = selected === question.answer ? '回答正确' : `回答有误，正确答案：${question.options[question.answer]}`;
      const explanation = document.createElement('p');
      explanation.textContent = question.explanation;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'endgame-quiz-retry';
      retry.textContent = '重新作答';
      retry.addEventListener('click', () => {
        answers.delete(question.id);
        showQuestion(index);
      });
      area.append(feedback, explanation, retry);
    }
    for (const [i, button] of [...list.querySelectorAll('button')].entries()) {
      button.classList.toggle('active', i === selectedIndex);
      button.classList.toggle('answered', answers.has(questions[i].id));
      button.setAttribute('aria-current', i === selectedIndex ? 'true' : 'false');
    }
  }
  list.replaceChildren();
  questions.forEach((question, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `第${index + 1}题`;
    button.addEventListener('click', () => showQuestion(index));
    list.append(button);
  });
  if (questions.length) showQuestion(0);
}

function closeMenus(except) {
  for (const menu of menus) {
    if (menu === except) continue;
    menu.open = false;
    menu.querySelectorAll('details').forEach(submenu => { submenu.open = false; });
  }
}

function appendOpeningArrow(board, from, to, tone, concept = false) {
  if (!from || !to || !['threat', 'defense', 'plan', 'control'].includes(tone)) return;
  const dx = to.col - from.col;
  const dy = to.row - from.row;
  const length = Math.hypot(dx, dy);
  if (!length) return;
  const ux = dx / length;
  const uy = dy / length;
  const start = { x: from.col + ux * .28, y: from.row + uy * .28 };
  const tip = { x: to.col - ux * .28, y: to.row - uy * .28 };
  const base = { x: tip.x - ux * .24, y: tip.y - uy * .24 };
  const svgNS = 'http://www.w3.org/2000/svg';
  const overlay = document.createElementNS(svgNS, 'svg');
  overlay.setAttribute('class', `opening-move-arrow opening-move-arrow-${tone}${concept ? ' opening-concept-arrow' : ''}`);
  overlay.setAttribute('viewBox', '0 0 8 9');
  overlay.setAttribute('preserveAspectRatio', 'none');
  overlay.setAttribute('aria-hidden', 'true');
  const shaft = document.createElementNS(svgNS, 'line');
  for (const [name, value] of Object.entries({ x1: start.x, y1: start.y, x2: base.x, y2: base.y })) {
    shaft.setAttribute(name, String(value));
  }
  const head = document.createElementNS(svgNS, 'polygon');
  head.setAttribute('points', `${tip.x},${tip.y} ${base.x - uy * .13},${base.y + ux * .13} ${base.x + uy * .13},${base.y - ux * .13}`);
  overlay.append(shaft, head);
  board.append(overlay);
}

function renderBoard() {
  const board = document.getElementById('teachingBoard');
  const position = displayedBoard;
  const feedback = getLessonMoveFeedback(game);
  const finished = live && isTerminalGameStatus(feedback.state);
  const lessonAnnotation = course?.annotations?.[selectedPuzzle?.id];
  const matchingAnnotation = !lessonAnnotation?.expectedFen || selectedFen?.trim() === lessonAnnotation.expectedFen;
  const annotation = !live && matchingAnnotation && (playback || lessonAnnotation?.staticPreview) ? lessonAnnotation : null;
  const move = annotation && step ? playback.moves[step - 1] : null;
  const focusSquares = [...(annotation?.focus?.[step] || [])];
  if (annotation?.highlightMoves && move && !focusSquares.some(([row, col]) => row === move.to.row && col === move.to.col)) {
    focusSquares.push([move.to.row, move.to.col]);
  }
  const note = document.getElementById('openingPlaybackNote');
  if (note) {
    const explanation = annotation && (step ? annotation.moves[step - 1] : annotation.intro);
    note.hidden = !explanation;
    if (explanation) {
      document.getElementById('openingPlaybackMove').textContent = step && move
        ? `第 ${Math.ceil(step / 2)} 回合 · ${move.notation}` : annotation.title || '开局观察';
      document.getElementById('openingPlaybackText').textContent = explanation;
    }
  }
  board.replaceChildren(createStandardBoardArtwork());
  const conceptArrows = annotation?.conceptArrows?.[step] || [];
  if (conceptArrows.length) {
    for (const { from, to, tone } of conceptArrows) {
      appendOpeningArrow(board, { row: from[0], col: from[1] }, { row: to[0], col: to[1] }, tone, true);
    }
  } else if (annotation?.showMoveArrows !== false) {
    appendOpeningArrow(board, move?.from, move?.to, annotation?.arrows?.[step]);
  }
  for (let row = 0; row < position.length; row += 1) {
    for (let col = 0; col < position[row].length; col += 1) {
      const piece = position[row][col];
      const square = document.createElement('button');
      square.type = 'button';
      square.className = 'teaching-square';
      placeStandardIntersection(square, row, col);
      const move = playback?.moves[step - 1];
      const lastMove = live ? game.history.at(-1) : move;
      if (lastMove && [lastMove.from, lastMove.to].some(point => point.row === row && point.col === col)) {
        square.classList.add('endgame-last-move');
      }
      if (feedback.capture?.row === row && feedback.capture?.col === col) square.classList.add('endgame-capture');
      if (piece && piece === feedback.checkedKing) square.classList.add('endgame-check');
      if (piece && piece === feedback.losingKing) square.classList.add('endgame-defeated');
      if (feedback.state.winner && piece === (feedback.state.winner === RED ? 'K' : 'k')) square.classList.add('endgame-winner');
      square.setAttribute('role', 'gridcell');
      square.setAttribute('aria-label', piece
        ? `${piece === piece.toUpperCase() ? '红方' : '黑方'}${getPieceLabel(piece)}，第 ${row + 1} 行第 ${col + 1} 路`
        : `空位，第 ${row + 1} 行第 ${col + 1} 路`);
      if (square.classList.contains('endgame-check')) square.setAttribute('aria-label', `${square.getAttribute('aria-label')}，被将军`);
      if (square.classList.contains('endgame-defeated')) square.setAttribute('aria-label', `${square.getAttribute('aria-label')}，负方`);
      if (square.classList.contains('endgame-winner')) square.setAttribute('aria-label', `${square.getAttribute('aria-label')}，胜方`);
      if (isCannonStartPosition(row, col) || isPawnStartPosition(row, col)) {
        appendStandardPositionMark(square, row, col);
      }
      if (piece) square.append(createStandardPieceElement(piece, getPieceLabel(piece)));
      if (annotation) {
        if (move?.to.row === row && move.to.col === col) square.classList.add('opening-annotated-move');
        if (focusSquares.some(point => point[0] === row && point[1] === col)) {
          square.classList.add('opening-focus-square');
          square.setAttribute('aria-label', `${square.getAttribute('aria-label')}，讲解重点`);
          const marker = document.createElement('span');
          marker.className = 'opening-focus-marker';
          marker.textContent = '!';
          marker.setAttribute('aria-hidden', 'true');
          square.append(marker);
        }
      }
      if (selectedSquare?.row === row && selectedSquare?.col === col) square.classList.add('endgame-selected');
      if (legalTargets.some(target => target.row === row && target.col === col)) square.classList.add('endgame-target');
      square.disabled = !live || finished || engineThinking || mode === 'ai-ai' || (mode === 'human-ai' && game.turn !== humanSide);
      square.addEventListener('click', () => handleSquare({ row, col }));
      board.append(square);
    }
  }
}

async function fetchText(file) {
  const response = await fetch(new URL(file, BANK_URL), { cache: 'no-store' });
  if (!response.ok) throw new Error(`文件载入失败 (${response.status})：${file}`);
  return response.text();
}

async function loadCoursePuzzles(list, piece, section, groupName) {
  list.dataset.loaded = 'loading';
  try {
    const manifest = await loadPuzzleBank(BANK_URL.href);
    let entries;
    if (course) {
      const categories = course.selectPuzzles ? [] : (course.categories[piece] || []).map(name => {
        return manifest.categories.find(category => category.key.split('/').at(-1) === name);
      });
      if (categories.some(category => !category)) throw new Error(`题库缺少${piece}分类`);
      const items = course.selectPuzzles
        ? course.selectPuzzles(manifest, piece, groupName)
        : categories.flatMap(category => category.items);
      entries = (course.filterSectionPuzzles || selectCoursePuzzlesForSection)(items, section)
        .map(puzzle => ({ puzzle, category: null }));
    } else {
      const families = { 车: 'rook', 马: 'horse', 炮: 'cannon', 兵卒: 'pawn' };
      const categories = manifest.categories.filter(category => {
        if (category.items.some(puzzle => puzzle.classifications?.some(entry => entry.family === 'endgame' && entry.group === piece))) return true;
        if (category.family !== 'endgame') return false;
        if (piece === '待定') return true;
        const keyFamily = category.key.split('/').at(-1);
        const categoryFamily = ['rook', 'horse', 'cannon', 'pawn'].includes(keyFamily) ? keyFamily : 'others';
        return piece === '组合' ? categoryFamily === 'others' : categoryFamily === families[piece];
      });
      entries = categories.flatMap(category => selectCoursePuzzlesForSection(
        category.items.filter(puzzle => puzzle.classifications
          ? puzzle.classifications.some(entry => entry.family === 'endgame' && entry.group === piece)
          : category.family === 'endgame' && (piece === '待定'
            ? puzzle.classificationPending
            : !puzzle.classificationPending && (piece === '组合'
              ? !['rook', 'horse', 'cannon', 'pawn'].includes(category.key.split('/').at(-1))
              : category.key.split('/').at(-1) === families[piece]))),
        section, category.level
      ).map(puzzle => ({ puzzle, category })));
    }
    if (!entries.length) {
      list.textContent = '此分类暂无棋局';
      list.dataset.loaded = 'true';
      return;
    }
    list.closest('details')?.removeAttribute('hidden');
    const groups = new Map();
    for (const entry of entries) {
      const { puzzle, category } = entry;
      const title = puzzle.title === '单车胜光将' ? '单车杀王' : puzzle.title;
      const explicitCategories = !course && puzzle.classifications?.filter(entry =>
        entry.family === 'endgame' && entry.group === piece).map(entry => entry.category);
      const groupLabel = !course && section === 'practice'
        ? `${getCoursePuzzleLevel(puzzle, category.level)} · ${category.label}`
        : title;
      for (const label of explicitCategories?.length ? new Set(explicitCategories) : [groupLabel]) {
        if (!groups.has(label)) groups.set(label, []);
        groups.get(label).push(puzzle);
      }
    }
    list.replaceChildren();
    const ordered = [...groups].sort(([first], [second]) => (
      first === '单车杀王' ? -1 : second === '单车杀王' ? 1 : 0
    ));
    let displaySequence = 0;
    for (const [title, puzzles] of ordered) {
      const submenu = document.createElement('details');
      submenu.className = 'endgame-puzzle-submenu';
      const heading = document.createElement('summary');
      heading.textContent = title;
      const buttons = document.createElement('div');
      buttons.className = 'endgame-puzzle-list';
      for (const originalPuzzle of puzzles) {
        const puzzle = course?.classificationFamily === 'tactics' && piece === '闪击抽吃' && section === 'practice'
          ? { ...originalPuzzle, courseDisplaySequence: String(++displaySequence).padStart(3, '0') }
          : originalPuzzle;
        const button = document.createElement('button');
        button.type = 'button';
        const sequence = puzzle.courseDisplaySequence ?? puzzle.id.slice(-3);
        button.textContent = `${!course && section === 'practice' ? puzzle.title : title === '单车杀王' ? '车杀光将' : puzzle.title} ${sequence}`;
        button.dataset.puzzleId = puzzle.id;
        button.classList.toggle('selected', selectedPuzzle?.id === puzzle.id);
        button.addEventListener('click', () => loadPuzzle(puzzle, section === 'practice'));
        buttons.append(button);
      }
      submenu.append(heading, buttons);
      heading.addEventListener('click', event => {
        event.preventDefault();
        submenu.open = true;
      });
      submenu.addEventListener('pointerenter', () => {
        submenu.open = true;
      });
      submenu.addEventListener('toggle', () => {
        if (submenu.open) {
          for (const sibling of list.querySelectorAll('.endgame-puzzle-submenu')) {
            if (sibling !== submenu) sibling.open = false;
          }
        }
      });
      list.append(submenu);
    }
    list.dataset.loaded = 'true';
  } catch (error) {
    delete list.dataset.loaded;
    list.textContent = error.message;
    status.textContent = `棋局目录载入失败：${error.message}`;
  }
}

async function loadPuzzle(puzzle, practice = false) {
  audio.stop();
  stopPlayback();
  cancelEngine();
  const token = ++loadToken;
  panel.controls.play.disabled = true;
  panel.controls.undo.disabled = true;
  panel.controls.redo.disabled = true;
  status.textContent = `正在载入：${puzzle.title}`;
  try {
    const fen = await fetchText(puzzle.fen);
    if (token !== loadToken) return;
    displayedBoard = parseFen(fen).board;
    game = createGameFromFen(fen);
    panel.setSide(puzzle.boardSide === 'black' ? 'black' : 'red');
    live = false;
    selectedSquare = null;
    legalTargets = [];
    const numbered = puzzle.solutions.filter(file => file.includes(`${puzzle.id}-`));
    selectedPuzzle = { ...puzzle, solutions: numbered.length ? numbered : puzzle.solutions };
    selectedFen = fen;
    playback = null;
    step = 0;
    renderBoard();
    variantSelect.replaceChildren();
    selectedPuzzle.solutions.forEach((file, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = `解法 ${index + 1}`;
      variantSelect.append(option);
    });
    variantSelect.hidden = selectedPuzzle.solutions.length < 2;
    document.querySelectorAll('[data-puzzle-id]').forEach(button => {
      button.classList.toggle('selected', button.dataset.puzzleId === puzzle.id);
    });
    closeMenus();
    if (practice && !puzzle.demonstration) {
      variantSelect.hidden = true;
      document.getElementById('endgameNotation').textContent = '操作练习：请先独立思考，在棋盘上尝试走法。';
      document.getElementById('endgameExplanation').textContent = '可通过控制面板切换双人、人机或 AI-AI 模式。';
      switchMode('manual');
      status.textContent = `操作练习：${puzzle.title} · ${game.turn === RED ? '红方' : '黑方'}走棋；可切换人机或 AI-AI 模式。`;
      return;
    }
    await loadVariant(0);
  } catch (error) {
    if (token === loadToken) status.textContent = `棋局载入失败：${error.message}`;
  }
}

async function loadVariant(index) {
  audio.stop();
  stopPlayback();
  cancelEngine();
  live = false;
  mode = 'manual';
  selectedSquare = null;
  legalTargets = [];
  panel.setMode(mode);
  const token = ++loadToken;
  const puzzle = selectedPuzzle;
  playback = null;
  game = createGameFromFen(selectedFen);
  displayedBoard = game.board;
  step = 0;
  renderBoard();
  panel.controls.play.disabled = true;
  panel.controls.undo.disabled = true;
  panel.controls.redo.disabled = true;
  document.getElementById('endgameNotation').textContent = '载入棋谱中…';
  document.getElementById('endgameExplanation').textContent = '载入解说中…';
  try {
    const [solution, explanation] = await Promise.all([
      puzzle.solutions[index] ? fetchText(puzzle.solutions[index]) : Promise.resolve(''),
      puzzle.explanations[index] ? fetchText(puzzle.explanations[index]) : Promise.resolve('该解法暂无配套解说。')
    ]);
    if (token !== loadToken) return;
    document.getElementById('endgameExplanation').textContent = explanation.split(/\r?\n/)
      .filter(line => !line.trim().startsWith('#')).join('\n').trim();
    document.getElementById('endgameNotation').textContent = solution;
    if (!notationContent(solution)) {
      document.getElementById('endgameNotation').textContent = puzzle.solutions[index]
        ? '原题库尚未录入正式棋谱（仅有占位文本），无法自动播放。可切换模式操作练习。'
        : '原题库没有解法棋谱文件，无法自动播放。可切换模式操作练习。';
      status.textContent = `已载入：${puzzle.title} · ${puzzle.id}；暂无正式解法棋谱。`;
      return;
    }
    try {
      playback = buildNotationPlayback(selectedFen, solution);
    } catch (error) {
      const annotation = course?.annotations?.[puzzle.id];
      if (!annotation?.previewNotation) throw error;
      playback = buildNotationPlayback(selectedFen, annotation.previewNotation);
      playback.warning = annotation.previewWarning;
      document.getElementById('endgameExplanation').textContent = annotation.previewWarning;
    }
    const notation = document.getElementById('endgameNotation');
    notation.replaceChildren();
    const startsRed = parseFen(selectedFen).turn === RED;
    let round;
    playback.moves.forEach((move, index) => {
      const ply = index + (startsRed ? 0 : 1);
      if (index === 0 || ply % 2 === 0) {
        round = document.createElement('div');
        round.className = 'endgame-notation-round';
        const number = document.createElement('span');
        number.className = 'endgame-notation-number';
        number.textContent = `${Math.floor(ply / 2) + 1}.`;
        round.append(number);
        if (index === 0 && !startsRed) {
          const emptyRed = document.createElement('span');
          emptyRed.textContent = '—';
          emptyRed.setAttribute('aria-label', '第一回合红方为空，黑方先走');
          round.append(emptyRed);
        }
        notation.append(round);
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = move.notation;
      button.dataset.side = ply % 2 === 0 ? 'red' : 'black';
      button.setAttribute('aria-label', `第${Math.floor(ply / 2) + 1}回合${ply % 2 === 0 ? '红方' : '黑方'}：${move.notation}`);
      button.addEventListener('click', () => {
        stopPlayback();
        cancelEngine();
        live = false;
        mode = 'manual';
        panel.setMode(mode);
        selectedSquare = null;
        legalTargets = [];
        panel.controls.play.disabled = false;
        showStep(index + 1, true);
      });
      round.append(button);
    });
    panel.controls.play.disabled = false;
    showStep(0);
  } catch (error) {
    if (token === loadToken) status.textContent = `棋谱载入失败：${error.message}`;
  }
}

function showStep(value, speak = false) {
  if (!playback) return;
  audio.stop();
  const previousStep = step;
  step = Math.max(0, Math.min(value, playback.moves.length));
  game = createGameFromFen(selectedFen);
  for (const move of playback.moves.slice(0, step)) {
    if (!makeMove(game, move.from, move.to)) throw new Error(`棋谱着法无法应用：${move.notation}`);
  }
  displayedBoard = game.board;
  renderBoard();
  const buttons = document.querySelectorAll('#endgameNotation button');
  buttons.forEach((button, index) => {
    button.classList.toggle('current', index === step - 1);
    button.setAttribute('aria-current', index === step - 1 ? 'step' : 'false');
  });
  const currentMoveButton = buttons[step - 1];
  if (currentMoveButton && course?.classificationFamily === 'opening') {
    const notation = document.getElementById('endgameNotation');
    const listBounds = notation.getBoundingClientRect();
    const moveBounds = currentMoveButton.getBoundingClientRect();
    if (moveBounds.top < listBounds.top) notation.scrollTop -= listBounds.top - moveBounds.top;
    else if (moveBounds.bottom > listBounds.bottom) notation.scrollTop += moveBounds.bottom - listBounds.bottom;
  } else {
    currentMoveButton?.scrollIntoView({ block: 'nearest' });
  }
  panel.controls.undo.disabled = step === 0;
  panel.controls.redo.disabled = step === playback.moves.length;
  status.textContent = `${selectedPuzzle.title} · ${selectedPuzzle.courseDisplaySequence ?? selectedPuzzle.id.slice(-3)} · ${step}/${playback.moves.length} 着${step ? `：${playback.moves[step - 1].notation}` : '，可单步或自动播放'}`;
  if (playback.warning) status.textContent += ` · ${playback.warning}`;
  const feedback = getLessonMoveFeedback(game);
  if (feedback.text) status.textContent += ` · ${feedback.text}`;
  if (speak && step > previousStep) announceMove(playback.moves[step - 1].notation);
}

function announceMove(notation = '') {
  audio.move(game, notation);
}

function stopPlayback() {
  clearInterval(timer);
  timer = null;
  panel?.setPlaying(false);
}

function startPlayback() {
  if (!playback) return;
  if (step === playback.moves.length) showStep(0);
  panel.setPlaying(true);
  timer = setInterval(() => {
    showStep(step + 1, true);
    if (step === playback.moves.length) stopPlayback();
  }, 2600 - panel.getSpeed() * 200);
}

function cancelEngine() {
  engineToken += 1;
  engineAbort?.abort();
  engineAbort = null;
  clearTimeout(engineTimer);
  engineThinking = false;
  duelRunning = false;
  panel?.setPlaying(false);
}

function switchMode(value) {
  stopPlayback();
  cancelEngine();
  const note = document.getElementById('openingPlaybackNote');
  if (note) note.hidden = true;
  mode = value;
  live = true;
  selectedSquare = null;
  legalTargets = [];
  panel.setMode(mode);
  humanSide = panel.getSide() === 'red' ? RED : 'black';
  duelRunning = mode === 'human-ai';
  renderLive();
  continueEngine();
}

function renderLive() {
  displayedBoard = game.board;
  renderBoard();
  panel.controls.play.disabled = mode === 'manual';
  panel.controls.undo.disabled = !game.history.length || engineThinking;
  panel.controls.redo.disabled = !game.redoStack.length || engineThinking;
  panel.setPlaying(duelRunning);
  const state = getGameStatus(game);
  const finished = isTerminalGameStatus(state);
  if (finished) {
    duelRunning = false;
    panel.setPlaying(false);
    panel.controls.play.disabled = true;
  }
  const label = { manual: '双人手动', 'human-ai': '人机对弈', 'ai-ai': 'AI-AI' }[mode];
  status.textContent = `${label} · ${finished ? '对局结束' : `${game.turn === RED ? '红方' : '黑方'}走棋`} · ${getLessonMoveFeedback(game).text || (engineThinking ? '引擎思考中…' : '保留当前局面及解法棋谱')}`;
}

function handleSquare(point) {
  if (!live || engineThinking || isTerminalGameStatus(getGameStatus(game)) || mode === 'ai-ai'
    || (mode === 'human-ai' && game.turn !== humanSide)) return;
  if (selectedSquare && legalTargets.some(target => target.row === point.row && target.col === point.col)) {
    if (!makeMove(game, selectedSquare, point)) {
      status.textContent = '当前着法不合法。';
      return;
    }
    selectedSquare = null;
    legalTargets = [];
    renderLive();
    announceMove();
    duelRunning = mode === 'human-ai';
    continueEngine();
    return;
  }
  const piece = game.board[point.row][point.col];
  selectedSquare = piece && (piece === piece.toUpperCase() ? RED : 'black') === game.turn ? point : null;
  legalTargets = selectedSquare ? getLegalMoves(game, point) : [];
  renderLive();
}

function continueEngine() {
  if (!live || mode === 'manual' || !duelRunning || engineThinking || (mode === 'human-ai' && game.turn === humanSide)) return;
  const state = getGameStatus(game);
  if (isTerminalGameStatus(state)) {
    duelRunning = false;
    renderLive();
    return;
  }
  requestEngineMove();
}

async function requestEngineMove() {
  const token = ++engineToken;
  engineThinking = true;
  engineAbort = new AbortController();
  renderLive();
  try {
    const response = await fetch('http://localhost:8787/api/v1/chinese-chess/engine/ai-ai/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: engineAbort.signal,
      body: JSON.stringify({ fen: toFen(game), history: getEngineHistory(game), side: game.turn, settings: loadEngineSettings() })
    });
    const result = await response.json();
    if (token !== engineToken) return;
    if (!response.ok) throw new Error(result.error || `引擎请求失败 (${response.status})`);
    if (!result.move || !makeMove(game, result.move.from, result.move.to)) throw new Error('引擎返回了无法应用的着法。');
    engineThinking = false;
    renderLive();
    announceMove();
    engineTimer = setTimeout(continueEngine, 2600 - panel.getSpeed() * 200);
  } catch (error) {
    if (token !== engineToken) return;
    engineThinking = false;
    duelRunning = false;
    renderLive();
    status.textContent = `引擎不可用：${error.message}。请启动本地引擎服务（8787），点击播放重试；当前局面已保留。`;
  } finally {
    if (token === engineToken) engineAbort = null;
  }
}

window.addEventListener('pagehide', () => {
  stopPlayback();
  cancelEngine();
});
