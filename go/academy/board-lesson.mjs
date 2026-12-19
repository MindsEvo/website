import { BLACK, WHITE, createEmptyBoard, createGame, getGroupInfo, playStone } from '../core.mjs';

const demos = [
  {
    label: '认识棋盘的线和点',
    steps: [
      { stones: [], highlights: { horizontal: 'middle' }, text: '先看横线：棋盘上从左向右延伸的线叫横线。' },
      { stones: [], highlights: { vertical: 'middle' }, text: '从上向下延伸的线叫竖线。横线和竖线组成棋盘的网格。' },
      { stones: [], highlights: { border: true }, text: '棋盘最外侧的线围成边框。边框上的交叉点也可以落子。' },
      { stones: [], highlights: { intersections: ['center'] }, text: '横线和竖线相交的位置叫交叉点，围棋棋子就落在交叉点上。' }
    ]
  },
  {
    label: '棋盘、边和角',
    steps: [
      { stones: [], text: '棋盘由横线和竖线组成，线与线相交的地方叫交叉点，棋子落在交叉点上。' },
      { stones: [['center', BLACK]], selected: 'center', turn: WHITE, text: '黑棋落在中央交叉点 {center}。' },
      { stones: [['center', BLACK], ['top', WHITE]], selected: 'top', turn: BLACK, text: '白棋落在上边中间的交叉点 {top}；边外没有交叉点。' },
      { stones: [['center', BLACK], ['top', WHITE], ['corner', BLACK]], selected: 'corner', turn: WHITE, text: '黑棋落在左上角的交叉点 {corner}。' }
    ]
  },
  {
    label: '认识棋盘坐标',
    steps: [
      {
        stones: [['center', BLACK]],
        selected: 'center',
        highlights: { coordinates: ['center'], intersections: ['center'] },
        text: '每个交叉点都能用坐标表示：先读横向字母，再读纵向数字。中央的黑棋在 {center}。'
      },
      {
        stones: [['corner', WHITE], ['bottomRight', BLACK]],
        selected: 'corner',
        highlights: { coordinates: ['corner', 'bottomRight'], intersections: ['corner', 'bottomRight'] },
        text: '字母从左向右，数字从下向上增加。左上角白棋在 {corner}，右下角黑棋在 {bottomRight}。围棋坐标字母跳过 I，避免与数字 1 混淆。'
      },
      {
        stones: [['center', BLACK], ['top', WHITE]],
        selected: 'top',
        highlights: { coordinates: ['center', 'top'], intersections: ['center', 'top'] },
        text: '描述棋子位置时，使用“字母加数字”坐标。例如黑棋在 {center}，白棋在 {top}。'
      }
    ]
  },
  {
    label: '比赛与练习棋盘',
    steps: [
      {
        stones: [],
        text: '正式比赛的标准棋盘是十九路。本系统提供九路、十三路和十九路棋盘，建议从九路开始，熟悉后逐步过渡到十三路和十九路。可以使用棋盘下方的选项切换棋盘大小。'
      }
    ]
  },
  {
    label: '黑白轮流落子',
    steps: [
      { stones: [], text: '一盘棋开始时由黑方先下。' },
      { stones: [['center', BLACK]], selected: 'center', turn: WHITE, text: '黑方先在 {center} 落下一子，接下来轮到白方。' },
      { stones: [['center', BLACK], ['top', WHITE]], selected: 'top', turn: BLACK, text: '白方在 {top} 落下一子后，再轮到黑方。' },
      { stones: [['center', BLACK], ['top', WHITE], ['right', BLACK]], selected: 'right', turn: WHITE, text: '黑方在 {right} 落子。双方每次轮流落一子，黑白交替行棋。' }
    ]
  },
  {
    label: '落子后不移动',
    steps: [
      { stones: [['center', BLACK]], selected: 'center', turn: WHITE, text: '黑棋落在 {center}。' },
      { stones: [['center', BLACK], ['top', WHITE]], selected: 'top', turn: BLACK, text: '白棋落在 {top}，先前的黑棋仍留在 {center}。' },
      { stones: [['center', BLACK], ['top', WHITE], ['corner', BLACK]], selected: 'corner', turn: WHITE, text: '黑棋再落在 {corner}；前两颗棋子仍在 {center} 和 {top}，不会移动。' }
    ]
  }
];

const practices = [
  { label: '{center}', prompt: '请在 {center} 落下一颗黑棋。', moves: [{ point: 'center' }] },
  { label: '{top}', prompt: '请在 {top} 落下一颗黑棋。', moves: [{ point: 'top' }] },
  { label: '{corner}', prompt: '请在 {corner} 落下一颗黑棋。', moves: [{ point: 'corner' }] },
  {
    label: '四手坐标练习',
    prompt: '请按顺序在 {center}、{top}、{right}、{bottomLeft} 落子，完成四手并观察黑白交替。',
    moves: [
      { point: 'center' },
      { point: 'top' },
      { point: 'right' },
      { point: 'bottomLeft' }
    ]
  }
];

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
    explanation: '围棋通常由黑方先行，之后双方轮流落子。示例黑棋落在 {center}。',
    after: { stones: [['center', BLACK]], selected: 'center', turn: WHITE }
  },
  {
    label: '棋子会移动吗',
    question: '黑棋落在 {center} 后，白棋在 {top} 落子，黑棋需要移动吗？',
    answers: ['需要，轮到白棋时要挪开黑棋', '不需要，黑棋留在原处'],
    correct: 1,
    explanation: '落下的棋子不会移动：黑棋仍在 {center}，白棋落在 {top}。只有棋串被提走时，棋子才会从棋盘上移除。',
    before: { stones: [['center', BLACK]], selected: 'center', turn: WHITE },
    after: { stones: [['center', BLACK], ['top', WHITE]], selected: 'center', turn: BLACK }
  },
  {
    label: '比赛标准棋盘',
    question: '正式比赛的标准围棋棋盘是几路？',
    answers: ['9路', '13路', '19路'],
    correct: 2,
    explanation: '19路是正式比赛的标准棋盘。本系统还提供9路和13路，方便从易到难循序练习。示例黑棋落在 {center}。',
    afterSize: 19,
    after: { stones: [['center', BLACK]], selected: 'center', turn: WHITE }
  }
];

const key = (row, col) => `${row},${col}`;

export function createBoardLesson({ setBoard, setFeedback }) {
  const content = document.getElementById('boardLessonContent');
  const controls = document.getElementById('boardLessonControls');
  const demoContainer = document.getElementById('boardDemos');
  const practiceContainer = document.getElementById('boardPractices');
  const quizContainer = document.getElementById('boardQuizzes');
  const promptElement = document.getElementById('boardPracticePrompt');
  const questionElement = document.getElementById('boardQuestion');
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
  let game = createGame(size);
  let playing = false;
  let voice = true;
  let timer = null;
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
    const middle = Math.floor(size / 2);
    const points = {
      center: [middle, middle],
      top: [0, middle],
      corner: [0, 0],
      right: [middle, size - 1],
      bottom: [size - 1, middle],
      bottomLeft: [size - 1, 0],
      bottomRight: [size - 1, size - 1]
    };
    return points[name];
  }

  function coordinate(name) {
    const files = 'ABCDEFGHJKLMNOPQRST';
    const [row, col] = point(name);
    return `${files[col]}${size - row}`;
  }

  function resolveText(text) {
    return text.replace(/\{([A-Za-z]+)\}/g, (_match, name) => coordinate(name));
  }

  function moveDescription(move) {
    return coordinate(move.point);
  }

  function selectedStones(board, selectedPoint) {
    if (!selectedPoint) return new Set();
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
    return {
      horizontal: lineIndex(highlights.horizontal, 'top', 'bottom'),
      vertical: lineIndex(highlights.vertical, 'left', 'right'),
      border: Boolean(highlights.border),
      intersections: new Set((highlights.intersections || []).map(name => {
        const [row, col] = point(name);
        return key(row, col);
      })),
      coordinates: new Set((highlights.coordinates || []).map(name => {
        const [row, col] = point(name);
        return key(row, col);
      }))
    };
  }

  function publishLayout(layout = {}) {
    const board = createEmptyBoard(size);
    for (const [name, color] of layout.stones || []) {
      const [row, col] = point(name);
      board[row][col] = color;
    }
    setBoard({
      size,
      board,
      turn: layout.turn || BLACK,
      selected: selectedStones(board, layout.selected || null),
      liberties: new Set(),
      notLiberties: new Set(),
      incorrect: null,
      highlights: resolveHighlights(layout.highlights)
    });
  }

  function speech(text, kind, token, onEnd, onError) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.volume = Number(volume.value) / 100;
    utterance.rate = rate();
    activeSpeech = { text, kind };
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

  function sayFeedback(text, state = '') {
    setFeedback(text, state);
    if (!voice) return;
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`, state);
      return;
    }
    const token = ++sequence;
    window.speechSynthesis.cancel();
    speech(text, 'feedback', token, null, () => {
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`, state);
    });
  }

  function stop() {
    playing = false;
    sequence += 1;
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    activeSpeech = null;
    playButton.textContent = '▶ 播放';
  }

  function updateButtons() {
    practiceContainer.querySelectorAll('button').forEach((button, practiceIndex) => {
      button.textContent = resolveText(practices[practiceIndex].label);
    });
    for (const button of content.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode && Number(button.dataset.index) === index));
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
    publishLayout(current);
    setFeedback(`${step + 1} / ${demos[index].steps.length}：${resolveText(current.text)}`);
    updateButtons();
  }

  function scheduleNext(token) {
    if (!playing || token !== sequence) return;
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

  function narrateStep() {
    const text = resolveText(demos[index].steps[step].text);
    const token = sequence;
    if (!voice) {
      scheduleNext(token);
      return;
    }
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`);
      scheduleNext(token);
      return;
    }
    speech(text, 'demo', token, () => scheduleNext(token), () => {
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      scheduleNext(token);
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

  function showPractice() {
    const practice = practices[index];
    game = createGame(size);
    practiceMove = 0;
    incorrect = null;
    const prompt = resolveText(practice.prompt);
    promptElement.textContent = prompt;
    publish(game.board, game.turn, null, incorrect, game);
    sayFeedback(prompt);
    updateButtons();
  }

  function showQuiz() {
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
    setFeedback('请选择一个答案。');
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
    if (mode === 'demo') start();
    else if (mode === 'practice') showPractice();
    else if (mode === 'quiz') showQuiz();
    else {
      promptElement.textContent = '选择一道练习，按提示在棋盘上落子。';
      publishLayout();
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  for (const [container, items, itemMode] of [
    [demoContainer, demos, 'demo'],
    [practiceContainer, practices, 'practice'],
    [quizContainer, quizzes, 'quiz']
  ]) {
    items.forEach((item, itemIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = itemMode === 'practice' ? resolveText(item.label) : item.label;
      button.dataset.mode = itemMode;
      button.dataset.index = itemIndex;
      button.addEventListener('click', () => select(itemMode, itemIndex));
      container.append(button);
    });
  }

  controls.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.boardSize) {
      size = Number(button.dataset.boardSize);
      select(mode, index);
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
        if (voice) narrateStep();
        else scheduleNext(sequence);
      }
    }
  });

  controls.addEventListener('input', event => {
    if (event.target !== speed) return;
    updateSpeedValue();
    if (!activeSpeech) return;
    const { text, kind } = activeSpeech;
    const token = ++sequence;
    window.speechSynthesis.cancel();
    activeSpeech = null;
    if (kind === 'demo' && playing) {
      speech(text, kind, token, () => scheduleNext(token), () => {
        setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
        scheduleNext(token);
      });
    } else if (kind === 'feedback' && voice) {
      speech(text, kind, token, null, () => {
        setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      });
    }
  });

  function handlePracticePoint(row, col) {
    const practice = practices[index];
    const move = practice.moves[practiceMove];
    if (!move) return;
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
    },
    leave: stop,
    handlePoint(row, col) {
      if (mode === 'practice') handlePracticePoint(row, col);
    }
  };
}
