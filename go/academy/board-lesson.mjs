import { BLACK, WHITE, createEmptyBoard, createGame, getGroupInfo, playStone } from '../core.mjs';
import { starLines } from '../board-grid.mjs';
import metadata from './board-bank.mjs?v=free-placement-1';
import { boardPoint, boardRegionLabels, boardRegionSlots, validateBoardBank } from './board-schema.mjs?v=free-placement-1';
import { libertyPosition } from './liberties-schema.mjs';
import { loadStoredLibertiesBank } from './liberties-storage.mjs';
import { quizNarration } from './quiz-narration.mjs';

let bankError = '';
let bank;
try {
  bank = await loadStoredLibertiesBank(metadata, new URL('./board-bank.mjs', import.meta.url), validateBoardBank);
} catch (error) {
  bankError = `题库加载失败：${error.message}`;
}
const { demos = [], practices = [] } = bank || {};

const quizzes = [
  {
    label: '棋子落在哪里',
    question: '围棋棋子应该落在哪里？例如，棋盘中央的坐标是 {center}。',
    answers: ['横线与竖线的交叉点', '方格的中间', '棋盘边框外面'],
    correct: 0,
    explanation: '围棋棋子落在横线与竖线相交的交叉点上。示例黑棋落在 {center}。',
    after: { stones: [['center', BLACK]], selected: 'center', turn: WHITE }
  },
  {
    label: '谁先落子',
    question: '空棋盘开始一盘棋时，通常由哪一方先落子？',
    answers: ['白方', '黑方'],
    correct: 1,
    explanation: '围棋通常由黑方先行，之后双方轮流落子。示例黑棋落在右下角的星。',
    after: { stones: [['bottomRightStar', BLACK]], selected: 'bottomRightStar', turn: WHITE }
  },
  {
    label: '棋子会移动吗',
    question: '黑棋落在右下角的星后，白棋在左上角的星落子，黑棋需要移动吗？',
    answers: ['需要，轮到白棋时要挪开黑棋', '不需要，黑棋留在原处'],
    correct: 1,
    explanation: '落下的棋子不会移动：黑棋仍在右下角的星，白棋落在左上角的星。只有棋串被提走时，棋子才会从棋盘上移除。',
    before: { stones: [['bottomRightStar', BLACK]], selected: 'bottomRightStar', turn: WHITE },
    after: { stones: [['bottomRightStar', BLACK], ['topLeftStar', WHITE]], selected: 'bottomRightStar', turn: BLACK }
  },
  {
    label: '比赛标准棋盘',
    question: '正式比赛的标准围棋棋盘是几路？',
    answers: ['9路', '13路', '19路'],
    correct: 2,
    explanation: '19路是正式比赛的标准棋盘。本系统还提供9路和13路，方便从易到难循序练习。示例黑棋落在 {center}。',
    afterSize: 19,
    after: { stones: [['center', BLACK]], selected: 'center', turn: WHITE }
  },
  {
    label: '坐标怎么读',
    question: '围棋坐标通常先读什么，再读什么？',
    answers: ['先读横向字母，再读纵向数字', '先读纵向数字，再读横向字母'],
    correct: 0,
    explanation: '先读横向字母，再读纵向数字。例如当前棋盘的中央是 {center}。',
    after: { stones: [['center', BLACK]], selected: 'center', turn: WHITE }
  },
  {
    label: '跳过字母 I',
    question: '围棋横向坐标为什么跳过字母 I？',
    answers: ['为了避免与数字 1 混淆', '因为棋盘没有竖线'],
    correct: 0,
    explanation: '字母 I 容易和数字 1 混淆，所以坐标字母从 H 跳到 J。'
  }
];

const exercisePractices = [
  { label: '盘中与边上', prompt: '先在中央 {center} 落子，再在上边 {top} 落子。',
    stones: [], moves: [{ point: 'center' }, { point: 'top' }] },
  ...practices,
  { label: '根据坐标落子', prompt: '依次在左上角 {corner}、右下角 {bottomRight} 和中央 {center} 落子。',
    stones: [], moves: [{ point: 'corner' }, { point: 'bottomRight' }, { point: 'center' }] },
  { label: '切换棋盘', kind: 'sizes' },
  { label: '黑白轮流落子', kind: 'free-play', prompt: '请在棋盘上的任何位置按黑先白后的次序走三回合。',
    stones: [], moves: [{ region: 'any-empty', count: 6 }] }
];
const practiceGroups = [
  [0],
  [...practices.map((_, i) => i + 1), practices.length + 1],
  [practices.length + 2],
  [practices.length + 3]
];
const quizGroups = [[0], [4, 5], [3], [1, 2]];
const boardSizes = [9, 13, 19];

const key = (row, col) => `${row},${col}`;
const numberedLabel = (index, label) => `${String(index + 1).padStart(2, '0')} ${label}`;

export function createBoardLesson({ setBoard, setFeedback }) {
  const content = document.getElementById('boardLessonContent');
  const controls = document.getElementById('boardLessonControls');
  const demoContainer = document.getElementById('boardDemos');
  const practiceContainer = document.getElementById('boardPractices');
  const quizContainer = document.getElementById('boardQuizzes');
  const promptElement = document.getElementById('boardPracticePrompt');
  const questionElement = document.getElementById('boardQuestion');
  const practicePicker = document.getElementById('boardPracticePicker');
  const practiceExample = document.getElementById('boardPracticeExample');
  const quizPicker = document.getElementById('boardQuizPicker');
  const quizExample = document.getElementById('boardQuizExample');
  const playButton = controls.querySelector('[data-action="play"]');
  controls.addEventListener('go-pause-lesson', stop);
  const voiceButton = controls.querySelector('[data-action="voice"]');
  const volume = controls.querySelector('[data-setting="volume"]');
  const speed = controls.querySelector('[data-setting="speed"]');
  const speedValue = controls.querySelector('[data-speed-value]');
  let size = 9;
  let mode = 'none';
  let index = 0;
  let step = 0;
  let practiceMove = 0;
  let practiceCount = 0;
  let sizeChoice = 0;
  let practiceSlots = new Set();
  let game = createGame(size);
  let playing = false;
  let voice = true;
  let timer = null;
  let animationTimer = null;
  let animationSequence = 0;
  let animationDone = true;
  let narrationDone = false;
  let sequence = 0;
  let activeSpeech = null;
  let incorrect = null;

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function updateSpeedValue() {
    speedValue.textContent = `${rate().toFixed(2)}x`;
  }

  function point(name) {
    return boardPoint(name, size);
  }

  function coordinate(name) {
    const [row, col] = point(name);
    return coordinateAt(row, col);
  }

  function coordinateAt(row, col) {
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function resolveText(text) {
    return text.replace(/\{([A-Za-z0-9]+)\}/g, (_match, name) => coordinate(name));
  }

  function moveDescription(move) {
    return coordinate(move.point);
  }

  function selectedStones(board, selectedPoint) {
    if (!selectedPoint) return new Set();
    if (Array.isArray(selectedPoint)) return new Set([key(...selectedPoint)]);
    const [row, col] = point(selectedPoint);
    return new Set(getGroupInfo(board, row, col).stones.map(stone => key(stone.row, stone.col)));
  }

  function publish(board, turn = BLACK, selectedPoint = null, wrongPoint = incorrect, gameState = null) {
    setBoard({
      size,
      board,
      turn,
      game: gameState,
      selected: selectedStones(board, selectedPoint),
      liberties: new Set(),
      notLiberties: new Set(),
      incorrect: wrongPoint,
      highlights: { horizontal: null, vertical: null, border: false, intersections: new Set(), coordinates: new Set() }
    });
  }

  function resolveHighlights(highlights = {}) {
    const middle = Math.floor(size / 2);
    const lineIndex = (position, edgeStart, edgeEnd) => (
      position === 'middle' ? middle : position === edgeStart ? 0 : position === edgeEnd ? size - 1 : null
    );
    const intersections = new Set();
    if (highlights.intersections === 'all' || highlights.intersections === 'border') {
      for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
          if (highlights.intersections === 'all' || row === 0 || col === 0 || row === size - 1 || col === size - 1) {
            intersections.add(key(row, col));
          }
        }
      }
    } else if (highlights.intersections === 'stars') {
      for (const row of starLines(size)) {
        for (const col of starLines(size)) intersections.add(key(row, col));
      }
    } else {
      for (const name of highlights.intersections || []) {
        const [row, col] = point(name);
        intersections.add(key(row, col));
      }
    }
    return {
      horizontal: lineIndex(highlights.horizontal, 'top', 'bottom'),
      vertical: lineIndex(highlights.vertical, 'left', 'right'),
      border: Boolean(highlights.border),
      intersections,
      coordinates: new Set((highlights.coordinates || []).map(name => {
        const [row, col] = point(name);
        return key(row, col);
      }))
    };
  }

  function publishLayout(layout = {}, highlightOverrides = {}) {
    const board = layout.positions ? libertyPosition(layout, size).board : createEmptyBoard(size);
    if (!layout.positions) {
      for (const [name, color] of layout.stones || []) {
        const [row, col] = point(name);
        board[row][col] = color;
      }
    }
    setBoard({
      size,
      board,
      turn: layout.turn || BLACK,
      selected: selectedStones(board, layout.selected || null),
      liberties: new Set(),
      notLiberties: new Set(),
      incorrect: null,
      highlights: { ...resolveHighlights(layout.highlights), ...highlightOverrides }
    });
  }

  function speech(text, kind, token, onEnd, onError) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.volume = Number(volume.value) / 100;
    utterance.rate = rate();
    activeSpeech = { text, kind, onError };
    utterance.onend = () => {
      if (token !== sequence) return;
      activeSpeech = null;
      onEnd?.();
    };
    utterance.onerror = () => {
      if (token !== sequence) return;
      activeSpeech = null;
      onError?.();
    };
    window.speechSynthesis.speak(utterance);
  }

  function sayFeedback(text, state = '', spokenText = text) {
    setFeedback(text, state);
    if (!voice) return;
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`, state);
      return;
    }
    const token = ++sequence;
    window.speechSynthesis.cancel();
    speech(spokenText, 'feedback', token, null, () => {
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`, state);
    });
  }

  function stop() {
    playing = false;
    sequence += 1;
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    animationSequence += 1;
    if (animationTimer !== null) window.clearTimeout(animationTimer);
    animationTimer = null;
    animationDone = true;
    narrationDone = false;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    activeSpeech = null;
    controls.classList.remove('is-highlighting-size');
    playButton.textContent = '▶ 播放';
  }

  function updateButtons() {
    const groups = mode === 'practice' ? practiceGroups : quizGroups;
    const groupIndex = mode === 'practice' || mode === 'quiz'
      ? groups.findIndex(group => group.includes(index)) : index;
    for (const button of content.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode && Number(button.dataset.index) === groupIndex));
    }
    if (mode === 'practice') {
      for (const option of practiceExample.children) {
        const choice = practiceGroups[groupIndex].indexOf(Number(option.value));
        option.textContent = numberedLabel(choice, resolveText(exercisePractices[Number(option.value)].label));
      }
    }
    for (const button of controls.querySelectorAll('[data-board-size]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.boardSize) === size));
    }
    controls.querySelector('[data-action="previous"]').disabled = mode !== 'demo' || step === 0;
    controls.querySelector('[data-action="next"]').disabled = mode !== 'demo' || step === demos[index].steps.length - 1;
    playButton.disabled = mode !== 'demo';
  }

  function showDemo() {
    const current = demos[index].steps[step];
    if (current.boardSize !== undefined) size = current.boardSize;
    controls.classList.toggle('is-highlighting-size', current.boardSize !== undefined);
    const animation = current.highlights?.animation;
    const animations = animation ? (Array.isArray(animation) ? [...animation] : [animation]) : [];
    if (current.boardSize !== undefined) animations.push('hold-board-size');
    narrationDone = false;
    animationDone = !animations.length;
    const token = ++animationSequence;
    let animationIndex = 0;
    const animateNext = () => {
      if (token !== animationSequence) return;
      const effect = animations[animationIndex++];
      if (!effect) {
        animationTimer = null;
        animationDone = true;
        scheduleNext(sequence);
      } else if (effect === 'hold-board-size') {
        publishLayout(current);
        animationTimer = window.setTimeout(animateNext, 2000 / rate());
      } else if (effect === 'blink-coordinates') {
        const points = current.highlights.coordinates.map(point);
        let frame = 0;
        const advance = () => {
          if (token !== animationSequence) return;
          if (frame === points.length * 12) {
            publishLayout(current);
            animateNext();
            return;
          }
          const [row, col] = points[Math.floor(frame / 12)];
          const visible = frame % 2 === 0;
          const column = frame % 12 < 6;
          publishLayout(current, {
            coordinates: new Set(),
            coordinateColumns: new Set(visible && column ? [col] : []),
            coordinateRows: new Set(visible && !column ? [row] : []),
            intersections: new Set([key(row, col)])
          });
          frame += 1;
          animationTimer = window.setTimeout(advance, 250 / rate());
        };
        advance();
      } else if (effect === 'sweep-horizontal' || effect === 'sweep-vertical') {
        const field = effect === 'sweep-horizontal' ? 'horizontal' : 'vertical';
        let line = 0;
        publishLayout(current, { [field]: line });
        const advance = () => {
          if (token !== animationSequence) return;
          line += 1;
          if (line < size) {
            publishLayout(current, { [field]: line });
            animationTimer = window.setTimeout(advance, 4200 / size / rate());
          } else {
            animateNext();
          }
        };
        animationTimer = window.setTimeout(advance, 4200 / size / rate());
      } else {
        const intersections = resolveHighlights(current.highlights).intersections;
        const draw = visible => {
          if (effect === 'blink-border') publishLayout(current, { border: visible });
          else if (effect === 'blink-grid') publishLayout(current, { vertical: null, horizontal: null, grid: visible });
          else if (effect === 'blink-intersections') publishLayout(current, { intersections: visible ? intersections : new Set() });
        };
        let phase = 0;
        draw(true);
        const advance = () => {
          if (token !== animationSequence) return;
          phase += 1;
          draw(phase % 2 === 0);
          if (phase < 8) animationTimer = window.setTimeout(advance, 350 / rate());
          else animateNext();
        };
        animationTimer = window.setTimeout(advance, 350 / rate());
      }
    };
    if (animations.length) animateNext();
    else publishLayout(current);
    setFeedback(`${step + 1} / ${demos[index].steps.length}：${resolveText(current.text)}`);
    updateButtons();
  }

  function scheduleNext(token) {
    if (!playing || token !== sequence || !animationDone || !narrationDone || timer !== null) return;
    if (step === demos[index].steps.length - 1) {
      stop();
      return;
    }
    timer = window.setTimeout(() => {
      timer = null;
      if (!playing || token !== sequence) return;
      step += 1;
      showDemo();
      narrateStep();
    }, 900 / rate());
  }

  function finishNarration(token) {
    if (token !== sequence) return;
    narrationDone = true;
    scheduleNext(token);
  }

  function narrateStep() {
    const text = resolveText(demos[index].steps[step].text);
    const token = sequence;
    if (!voice) {
      finishNarration(token);
      return;
    }
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`);
      finishNarration(token);
      return;
    }
    speech(text, 'demo', token, () => finishNarration(token), () => {
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      finishNarration(token);
    });
  }

  function start(restartAtEnd = true) {
    if (mode !== 'demo') return;
    stop();
    if (restartAtEnd && step === demos[index].steps.length - 1) step = 0;
    playing = true;
    playButton.textContent = 'Ⅱ 暂停';
    showDemo();
    narrateStep();
  }

  function regionPrompt(practice) {
    const move = practice.moves[practiceMove];
    const total = practice.moves.reduce((sum, item) => sum + item.count, 0);
    const available = boardRegionSlots(move.region, size).some((slot, index) => !practiceSlots.has(index)
      && slot.some(([row, col]) => !game.board[row][col] && playStone(structuredClone(game), row, col)));
    const warning = available ? '' : '当前没有符合要求的合法落点，请重置练习或调整初始棋盘。';
    const spoken = `请${game.turn === BLACK ? '黑' : '白'}方在${boardRegionLabels[move.region]}落子。${warning}`;
    return { display: `第 ${game.moves.length + 1}/${total} 手：${spoken}`, spoken };
  }

  function sayRegionFeedback(practice, prefix, state) {
    const prompt = regionPrompt(practice);
    sayFeedback(`${prefix}${prompt.display}`, state, `${prefix}${prompt.spoken}`);
  }

  function showPractice(narrate = true) {
    const practice = exercisePractices[index];
    if (practice.kind === 'sizes') {
      size = 9;
      sizeChoice = 1;
      const prompt = '现在是 9 路棋盘，请用控制栏依次选择 13 路和 19 路。';
      promptElement.textContent = prompt;
      publish(createEmptyBoard(size));
      if (narrate) sayFeedback(prompt);
      else setFeedback(prompt);
      updateButtons();
      return;
    }
    game = createGame(size, { board: libertyPosition(practice, size).board });
    practiceMove = 0;
    practiceCount = 0;
    practiceSlots = new Set();
    incorrect = null;
    const intro = resolveText(practice.prompt);
    const region = practice.moves[0].region ? regionPrompt(practice) : null;
    const prompt = region ? `${intro} ${region.display}` : intro;
    promptElement.textContent = prompt;
    publish(game.board, game.turn, null, incorrect, game);
    if (narrate) sayFeedback(prompt, '', practice.kind === 'free-play' ? intro : region ? region.spoken : prompt);
    else setFeedback(prompt);
    updateButtons();
  }

  function showQuiz(narrate = true) {
    const quiz = quizzes[index];
    publishLayout(quiz.before || {});
    questionElement.replaceChildren();
    const question = document.createElement('p');
    question.textContent = resolveText(quiz.question);
    questionElement.append(question);
    quiz.answers.forEach((answer, answerIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = answer;
      button.addEventListener('click', () => {
        const correct = answerIndex === quiz.correct;
        for (const option of questionElement.querySelectorAll('button')) {
          option.classList.remove('answer-correct', 'answer-incorrect');
        }
        button.classList.add(correct ? 'answer-correct' : 'answer-incorrect');
        if (quiz.afterSize && size !== quiz.afterSize) {
          size = quiz.afterSize;
          updateButtons();
        }
        publishLayout(quiz.after);
        sayFeedback(
          correct ? `答对了！${resolveText(quiz.explanation)}` : `再想一想。${resolveText(quiz.explanation)}`,
          correct ? 'success' : 'error'
        );
        if (correct) {
          for (const option of questionElement.querySelectorAll('button')) option.disabled = true;
        }
      });
      questionElement.append(button);
    });
    const narration = quizNarration(question.textContent, quiz.answers);
    if (narrate) sayFeedback('请选择一个答案。', '', narration);
    else setFeedback('请选择一个答案。');
    updateButtons();
  }

  function select(nextMode, nextIndex = 0) {
    stop();
    mode = nextMode;
    index = nextIndex;
    step = 0;
    practiceMove = 0;
    incorrect = null;
    questionElement.replaceChildren();
    for (const [itemMode, picker, example, groups, items] of [
      ['practice', practicePicker, practiceExample, practiceGroups, exercisePractices],
      ['quiz', quizPicker, quizExample, quizGroups, quizzes]
    ]) {
      picker.hidden = true;
      example.replaceChildren();
      if (mode !== itemMode) continue;
      const group = groups.find(entry => entry.includes(index));
      picker.hidden = group.length < 2;
      group.forEach((itemIndex, choiceIndex) => {
        const option = document.createElement('option');
        option.value = String(itemIndex);
        option.textContent = numberedLabel(choiceIndex, resolveText(items[itemIndex].label));
        if (itemMode === 'practice' && itemIndex > 0 && itemIndex <= practices.length) {
          option.dataset.bankIndex = String(itemIndex - 1);
        }
        example.append(option);
      });
      example.value = String(index);
    }
    if (mode === 'demo') start();
    else if (mode === 'practice') showPractice();
    else if (mode === 'quiz') showQuiz();
    else {
      promptElement.textContent = '';
      publishLayout();
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  for (const [container, itemMode] of [
    [demoContainer, 'demo'], [practiceContainer, 'practice'], [quizContainer, 'quiz']
  ]) {
    demos.forEach((item, itemIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = numberedLabel(itemIndex, item.label);
      button.dataset.mode = itemMode;
      button.dataset.index = itemIndex;
      const group = itemMode === 'practice' ? practiceGroups[itemIndex] : quizGroups[itemIndex];
      if (itemMode !== 'demo' && !group?.length) button.disabled = true;
      button.addEventListener('click', () => select(itemMode, itemMode === 'demo' ? itemIndex : group[0]));
      container.append(button);
    });
  }

  practiceExample.addEventListener('change', () => {
    if (mode === 'practice') select('practice', Number(practiceExample.value));
  });
  quizExample.addEventListener('change', () => {
    if (mode === 'quiz') select('quiz', Number(quizExample.value));
  });

  controls.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.boardSize) {
      const nextSize = Number(button.dataset.boardSize);
      if (mode === 'practice' && exercisePractices[index].kind === 'sizes') {
        if (sizeChoice >= boardSizes.length) {
          size = nextSize;
          publish(createEmptyBoard(size));
          sayFeedback('练习已完成，点击重置可以再试一次。');
          updateButtons();
          return;
        }
        if (nextSize !== boardSizes[sizeChoice]) {
          sayFeedback(`请先选择 ${boardSizes[sizeChoice]} 路棋盘。`, 'error');
          updateButtons();
          return;
        }
        size = nextSize;
        sizeChoice += 1;
        publish(createEmptyBoard(size));
        const message = sizeChoice === boardSizes.length
          ? '练习完成！你已认识 9、13、19 路棋盘。'
          : `正确！接下来请选择 ${boardSizes[sizeChoice]} 路棋盘。`;
        promptElement.textContent = message;
        sayFeedback(message, 'success');
        updateButtons();
        return;
      }
      if (nextSize === size) return;
      stop();
      size = nextSize;
      if (mode === 'demo') {
        const current = demos[index].steps[step];
        publishLayout(current);
        setFeedback(`${step + 1} / ${demos[index].steps.length}：${resolveText(current.text)}`);
        updateButtons();
      } else if (mode === 'practice') showPractice(false);
      else if (mode === 'quiz') showQuiz(false);
      else {
        publishLayout();
        updateButtons();
      }
      return;
    }
    const action = button.dataset.action;
    if (action === 'reset') select(mode, index);
    if (action === 'play') {
      if (playing) stop();
      else start();
    }
    if (action === 'previous' || action === 'next') {
      stop();
      step += action === 'next' ? 1 : -1;
      showDemo();
      narrateStep();
    }
    if (action === 'voice') {
      const wasPlaying = playing;
      stop();
      voice = !voice;
      voiceButton.setAttribute('aria-pressed', String(voice));
      voiceButton.textContent = voice ? '语音开' : '语音关';
      if (wasPlaying) {
        playing = true;
        playButton.textContent = 'Ⅱ 暂停';
        showDemo();
        narrateStep();
      }
    }
  });

  controls.addEventListener('input', event => {
    if (event.target !== speed) return;
    updateSpeedValue();
    if (!activeSpeech) return;
    const { text, kind, onError } = activeSpeech;
    const token = ++sequence;
    window.speechSynthesis.cancel();
    activeSpeech = null;
    if (kind === 'demo' && playing) {
      speech(text, kind, token, () => finishNarration(token), () => {
        setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
        finishNarration(token);
      });
    } else if (kind === 'feedback' && voice) {
      speech(text, kind, token, null, onError);
    }
  });

  function handlePracticePoint(row, col) {
    const practice = exercisePractices[index];
    if (practice.kind === 'sizes') {
      sayFeedback('请使用控制栏中的棋盘尺寸选择完成练习。');
      return;
    }
    const move = practice.moves[practiceMove];
    if (!move) {
      setFeedback('练习已完成，点击重置可以再试一次。');
      return;
    }
    if (move.region) {
      const slots = boardRegionSlots(move.region, size);
      const slot = slots.findIndex(points => points.some(([r, c]) => r === row && c === col));
      if (slot < 0 || (move.region !== 'any-empty' && practiceSlots.has(slot)) || game.board[row][col]) {
        incorrect = key(row, col);
        publish(game.board, game.turn, null, incorrect, game);
        const edge = move.region === 'side-edges' || move.region === 'end-edges';
        const corner = (row === 0 || row === size - 1) && (col === 0 || col === size - 1);
        const reason = game.board[row][col] ? '这里已经有棋子，请换一个位置。'
          : edge && slot >= 0 && practiceSlots.has(slot) ? '请换另一边落子。'
          : edge && corner ? '请选择边上不是角点的位置。' : '这里不符合当前要求。';
        sayRegionFeedback(practice, reason, 'error');
        return;
      }
      const color = game.turn === BLACK ? '黑' : '白';
      if (!playStone(game, row, col)) {
        incorrect = key(row, col);
        publish(game.board, game.turn, null, incorrect, game);
        sayRegionFeedback(practice, '这里不能落子，请选择合法的空交叉点。', 'error');
        return;
      }
      incorrect = null;
      if (move.region !== 'any-empty') practiceSlots.add(slot);
      practiceCount += 1;
      if (practiceCount === move.count) {
        practiceMove += 1;
        practiceCount = 0;
        practiceSlots.clear();
      }
      publish(game.board, game.turn, [row, col], null, game);
      const placed = `${color}棋落在 ${coordinateAt(row, col)}。`;
      if (practiceMove === practice.moves.length) {
        promptElement.textContent = '练习完成！点击重置可以再试一次。';
        sayFeedback(`正确！${placed}练习完成。`, 'success', '练习完成。');
      } else {
        const prompt = regionPrompt(practice);
        promptElement.textContent = prompt.display;
        sayFeedback(`正确！${placed}${prompt.display}`, 'success', prompt.spoken);
      }
      return;
    }
    const [targetRow, targetCol] = point(move.point);
    if (row !== targetRow || col !== targetCol) {
      incorrect = key(row, col);
      publish(game.board, game.turn, null, incorrect, game);
      sayFeedback(`这里不是本题指定的落点。请在${moveDescription(move)}落下一子。`, 'error');
      return;
    }
    incorrect = null;
    if (!playStone(game, row, col)) {
      incorrect = key(row, col);
      publish(game.board, game.turn, null, incorrect, game);
      sayFeedback('这里不能落子，请检查交叉点是否已经有棋子。', 'error');
      return;
    }
    practiceMove += 1;
    publish(game.board, game.turn, move.point, incorrect, game);
    if (practiceMove === practice.moves.length) {
      sayFeedback(`完成啦！棋子位置依次是：${practice.moves.map(moveDescription).join('、')}。`, 'success');
    } else {
      const next = practice.moves[practiceMove];
      sayFeedback(`落子正确。现在轮到${game.turn === BLACK ? '黑' : '白'}方，请在${moveDescription(next)}继续落子。`, 'success');
    }
  }

  updateSpeedValue();

  return {
    enter() {
      size = 9;
      voiceButton.setAttribute('aria-pressed', String(voice));
      voiceButton.textContent = voice ? '语音开' : '语音关';
      speed.value = '5';
      updateSpeedValue();
      select('none');
      if (bankError) setFeedback(bankError, 'error');
    },
    leave: stop,
    handlePoint(row, col) {
      if (mode === 'practice') handlePracticePoint(row, col);
    }
  };
}
