import { quizNarration } from './quiz-narration.mjs';
import { BLACK, WHITE, BOARD_SIZES, createEmptyBoard, createGame, getGroupInfo, playStone } from '../core.mjs';
import { defaultKomi, loadGoSettings, saveGoSettings } from '../settings.mjs';
import { findConnectionPoints } from './connection-points.mjs';

const horizontal = [[0, -1, BLACK], [0, 1, BLACK]];
const diagonal = [[0, 0, BLACK], [1, 1, BLACK]];
const shapes = {
  horizontal: { stones: horizontal, anchors: [[0, -1], [0, 1]] },
  vertical: { stones: [[-1, 0, BLACK], [1, 0, BLACK]], anchors: [[-1, 0], [1, 0]] },
  diagonal: { stones: diagonal, anchors: [[0, 0], [1, 1]] },
  blocked: { stones: [...diagonal, [0, 1, WHITE]], anchors: [[0, 0], [1, 1]] },
  groups: {
    stones: [[0, -2, BLACK], [0, -1, BLACK], [0, 1, BLACK], [1, 1, BLACK], [-1, -1, WHITE]],
    anchors: [[0, -1], [0, 1]]
  },
  whiteDiagonal: { stones: diagonal, anchors: [[0, 0], [1, 1]], turn: WHITE },
  whiteHorizontal: { stones: horizontal, anchors: [[0, -1], [0, 1]], turn: WHITE, blockPoint: [0, 0] }
};

const demos = [
  {
    label: '中间一手连接', shape: 'horizontal', steps: [
      { focus: 'anchors', text: '两颗绿圈黑棋中间隔着一个空点，现在还是两串。' },
      { focus: 'candidates', text: '中间的空点同时挨着两串黑棋，黑方可以在这里连接。' },
      { moves: [[0, 0]], merged: true, text: '黑方落在连接点后，三颗黑棋上下左右连成一串，绿色点是整串的气。' }
    ]
  },
  {
    label: '斜向的两个连接点', shape: 'diagonal', steps: [
      { focus: 'anchors', text: '两颗黑棋斜着相邻，目前仍是两串，不能把靠近当成已经连接。' },
      { focus: 'candidates', text: '在这个例子中，两个红圈空点都可以让黑棋一手连成一串。' },
      { moves: [[0, 1]], merged: true, text: '黑方任选其中一个点落子，三颗棋子连成一串。' }
    ]
  },
  {
    label: '一个点被占后', shape: 'whiteDiagonal', steps: [
      { focus: 'anchors', text: '两颗黑棋斜着相邻。这次轮到白方，观察白棋占住其中一个连接点后会怎样。' },
      { moves: [[0, 1]], focus: 'candidates', text: '白棋占住一个点，但另一个红圈空点仍可让黑棋连接。' },
      { moves: [[0, 1], [1, 0]], merged: true, text: '黑棋在另一个点落子，两串黑棋现在连成一串。' }
    ]
  },
  {
    label: '连接两块棋串', shape: 'groups', steps: [
      { focus: 'anchors', text: '绿圈分别属于两块黑棋串。先沿上下左右观察每一块。' },
      { focus: 'candidates', text: '中间空点同时挨着两块黑棋串，是本例的一手连接点。' },
      { moves: [[0, 0]], merged: true, text: '黑棋落子后，两块棋串和新落下的棋子合成一整串。' }
    ]
  },
  {
    label: '连接点被对方占住', shape: 'whiteHorizontal', steps: [
      { focus: 'anchors', text: '轮到白方。两颗黑棋中间只有一个共同相邻的空点。' },
      { moves: [[0, 0]], focus: 'last', text: '白棋占住中间点后，黑棋不能再在这个点直接连接；是否有其他办法，要结合后续局面判断。' }
    ]
  }
];

const practices = [
  { label: '横向连接', shape: 'horizontal', hint: '找横向两块黑棋都紧挨着的空点。' },
  { label: '竖向连接', shape: 'vertical', hint: '找竖向两块黑棋中间的空点。' },
  { label: '斜向连接', shape: 'diagonal', hint: '找同时上下左右挨着两颗黑棋的空点；本例有两个答案。' },
  { label: '绕开已占的点', shape: 'blocked', hint: '一个连接点已被白棋占住，看看另一个共同相邻的空点。' },
  { label: '连接两块棋串', shape: 'groups', hint: '先找到绿圈所在的两块黑棋串，再找它们共同相邻的空点。' },
  { label: '占住中间点', shape: 'whiteHorizontal', kind: 'block', hint: '轮到白方，找两颗黑棋共同相邻的中间空点。' }
];

const quizzes = [
  {
    label: '已经连接了吗', shape: 'horizontal',
    question: '两颗黑棋中间隔着一个空点，能一手连接。它们现在已经是一串了吗？',
    answers: ['还没有，落子连通后才是一串', '已经是一串，因为可以连接'], correct: 0,
    explanation: '空点还没有黑棋时，两边不是直接连通的一串。'
  },
  {
    label: '几个连接点', shape: 'diagonal', reveal: 'candidates',
    question: '图中两颗斜着相邻的黑棋，两处中间空点都没有被占。黑方有几个一手连接点？',
    answers: ['一个', '两个'], correct: 1,
    explanation: '本例两个红圈空点都能合法连接两串黑棋。'
  },
  {
    label: '对方占一个点', shape: 'blocked', reveal: 'candidates',
    question: '白棋占住图中一个连接点后，黑棋还能一手连接这两串吗？',
    answers: ['能，另一个红圈空点可以连接', '不能，只要对方占一个点就永远无法连接'], correct: 0,
    explanation: '这个局面还有另一个合法连接点；不能只看一个点就断定。'
  },
  {
    label: '连接后的气', shape: 'groups',
    question: '连接两块棋串后，计算气时应怎样处理？',
    answers: ['把原来两块棋串的气直接相加，不用检查', '看连接后整串周围的空点，同一个空点只算一次'], correct: 1,
    explanation: '连接点落子后不再是空点；要重新观察整串的气，重复的空点只算一次。'
  },
  {
    label: '连接点被占住', shape: 'whiteHorizontal', moves: [[0, 0]],
    question: '白棋占住中间点后，黑棋还能在这个点落子直接连接吗？',
    answers: ['不能，这个点已被白棋占据；其他办法要看后续局面', '能，黑棋可以落在已有白棋的点上'], correct: 0,
    explanation: '被白棋占据的点不能直接落子；是否有其他连接办法，还要结合后续局面判断。'
  }
];

const exerciseGroups = [
  { practices: [0, 1], quizzes: [0] },
  { practices: [2], quizzes: [1] },
  { practices: [3], quizzes: [2] },
  { practices: [4], quizzes: [3] },
  { practices: [5], quizzes: [4] }
];

const key = (row, col) => `${row},${col}`;

export function createConnectionLesson({ setBoard, setFeedback: reportFeedback }) {
  const content = document.getElementById('connectionContent');
  const controls = document.getElementById('connectionControls');
  const prompt = document.getElementById('connectionPrompt');
  const questionElement = document.getElementById('connectionQuestion');
  const practicePicker = document.getElementById('connectionPracticePicker');
  const practiceExample = document.getElementById('connectionPracticeExample');
  const quizPicker = document.getElementById('connectionQuizPicker');
  const quizExample = document.getElementById('connectionQuizExample');
  const playButton = controls.querySelector('[data-action="play"]');
  controls.addEventListener('go-pause-lesson', stop);
  const voiceButton = controls.querySelector('[data-action="voice"]');
  const volume = controls.querySelector('[data-setting="volume"]');
  const speed = controls.querySelector('[data-setting="speed"]');
  const speedValue = controls.querySelector('[data-speed-value]');
  const sizeSelect = controls.querySelector('[data-setting="board-size"]');
  let size = 9;
  let mode = 'none';
  let index = 0;
  let step = 0;
  let game;
  let complete = false;
  let playing = false;
  let voice = true;
  let timer = null;
  let sequence = 0;
  let activeSpeech = null;
  let storageWarning = false;

  function setFeedback(text, state = '') {
    reportFeedback(`${text}${storageWarning ? '（棋盘设置未能保存到其他页面。）' : ''}`, state);
  }

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function absolute([row, col]) {
    const middle = Math.floor(size / 2);
    return [middle + row, middle + col];
  }

  function coordinate(row, col) {
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function makeGame(shape, moves = []) {
    const board = createEmptyBoard(size);
    for (const [row, col, color] of shape.stones) {
      const [absoluteRow, absoluteCol] = absolute([row, col]);
      board[absoluteRow][absoluteCol] = color;
    }
    const state = createGame(size, { board, turn: shape.turn || BLACK });
    for (const move of moves) {
      if (!playStone(state, ...absolute(move))) throw new Error('连接点演示中有不合法的着法。');
    }
    return state;
  }

  function connectionPoints(shape, state) {
    return findConnectionPoints(state, ...shape.anchors.map(absolute));
  }

  function draw(shape, state, { focus = 'anchors', merged = false, wrong = null } = {}) {
    let points;
    if (focus === 'candidates') points = connectionPoints(shape, state).map(({ row, col }) => [row, col]);
    else if (focus === 'last') points = state.lastMove ? [[state.lastMove.row, state.lastMove.col]] : [];
    else if (focus === 'blockPoint') points = [absolute(shape.blockPoint)];
    else points = shape.anchors.map(absolute);
    const group = merged ? getGroupInfo(state.board, ...absolute(shape.anchors[0])) : null;
    setBoard({
      size, board: state.board, turn: state.turn, game: state,
      selected: new Set(group ? group.stones.map(({ row, col }) => key(row, col)) : []),
      liberties: new Set(group ? group.liberties.map(({ row, col }) => key(row, col)) : []),
      focus: new Set(points.map(([row, col]) => key(row, col))),
      incorrect: wrong
    });
    return group;
  }

  function updateButtons() {
    for (const button of content.querySelectorAll('[data-mode]')) {
      const activeIndex = mode === 'practice' || mode === 'quiz'
        ? exerciseGroups.findIndex(group => group[mode === 'practice' ? 'practices' : 'quizzes'].includes(index))
        : index;
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode && Number(button.dataset.index) === activeIndex));
    }
    sizeSelect.value = String(size);
    playButton.disabled = mode !== 'demo';
    controls.querySelector('[data-action="previous"]').disabled = mode !== 'demo' || step === 0;
    controls.querySelector('[data-action="next"]').disabled = mode !== 'demo' || step === demos[index].steps.length - 1;
  }

  function showDemo() {
    const demo = demos[index];
    const current = demo.steps[step];
    draw(shapes[demo.shape], makeGame(shapes[demo.shape], current.moves), current);
    setFeedback(`${step + 1} / ${demo.steps.length}：${current.text}`);
    updateButtons();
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

  function speak(text, kind, token, onEnd, onError) {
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

  function say(text, state = '', spokenText = text) {
    setFeedback(text, state);
    if (!voice) return;
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`, state);
      return;
    }
    const token = ++sequence;
    window.speechSynthesis.cancel();
    speak(spokenText, 'feedback', token, null, () => setFeedback(`${text}（语音播放失败，可继续阅读文字。）`, state));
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
      narrate();
    }, 900 / rate());
  }

  function narrate() {
    const token = sequence;
    const text = demos[index].steps[step].text;
    if (!voice) {
      scheduleNext(token);
      return;
    }
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`);
      scheduleNext(token);
      return;
    }
    speak(text, 'demo', token, () => scheduleNext(token), () => {
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      scheduleNext(token);
    });
  }

  function start() {
    if (mode !== 'demo') return;
    stop();
    if (step === demos[index].steps.length - 1) step = 0;
    playing = true;
    playButton.textContent = 'Ⅱ 暂停';
    showDemo();
    narrate();
  }

  function showPractice() {
    const item = practices[index];
    const shape = shapes[item.shape];
    game = makeGame(shape);
    if (item.kind !== 'block' && !connectionPoints(shape, game).length) throw new Error('连接点练习没有合法答案。');
    draw(shape, game);
    prompt.textContent = item.kind === 'block'
      ? '轮到白方，请占住两颗黑棋中间的连接点。'
      : '轮到黑方，请落一子，把两颗绿圈黑棋所在的棋串连接成一串。';
    say(prompt.textContent);
    updateButtons();
  }

  function showQuiz() {
    const quiz = quizzes[index];
    const shape = shapes[quiz.shape];
    const state = makeGame(shape, quiz.moves);
    draw(shape, state);
    questionElement.replaceChildren();
    const question = document.createElement('p');
    question.textContent = quiz.question;
    questionElement.append(question);
    quiz.answers.forEach((answer, answerIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = answer;
      button.addEventListener('click', () => {
        const correct = answerIndex === quiz.correct;
        for (const option of questionElement.querySelectorAll('button')) option.classList.remove('answer-correct', 'answer-incorrect');
        button.classList.add(correct ? 'answer-correct' : 'answer-incorrect');
        draw(shape, state, { focus: quiz.reveal || 'anchors' });
        say(`${correct ? '答对了！' : '再想一想。'}${quiz.explanation}`, correct ? 'success' : 'error');
        if (correct) for (const option of questionElement.querySelectorAll('button')) option.disabled = true;
      });
      questionElement.append(button);
    });
    say('请选择一个答案。', '', quizNarration(question.textContent, quiz.answers));
    updateButtons();
  }

  function select(nextMode, nextIndex = 0) {
    stop();
    mode = nextMode;
    index = nextIndex;
    step = 0;
    complete = false;
    questionElement.replaceChildren();
    for (const [itemMode, picker, example, items, groupKey] of [
      ['practice', practicePicker, practiceExample, practices, 'practices'],
      ['quiz', quizPicker, quizExample, quizzes, 'quizzes']
    ]) {
      picker.hidden = true;
      example.replaceChildren();
      if (mode !== itemMode) continue;
      const group = exerciseGroups.find(entry => entry[groupKey].includes(index));
      picker.hidden = group[groupKey].length < 2;
      group[groupKey].forEach((itemIndex, choiceIndex) => {
        const option = document.createElement('option');
        option.value = String(itemIndex);
        option.textContent = `${String(choiceIndex + 1).padStart(2, '0')}. ${items[itemIndex].label}`;
        example.append(option);
      });
      example.value = String(index);
    }
    if (mode === 'demo') start();
    else if (mode === 'practice') showPractice();
    else if (mode === 'quiz') showQuiz();
    else {
      setBoard({ size, board: createEmptyBoard(size), selected: new Set(), liberties: new Set(), focus: new Set() });
      prompt.textContent = '选择一道练习，寻找合法的连接点。';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  for (const [id, itemMode] of [
    ['connectionDemos', 'demo'], ['connectionPractices', 'practice'], ['connectionQuizzes', 'quiz']
  ]) {
    demos.forEach((item, itemIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item.label;
      button.dataset.mode = itemMode;
      button.dataset.index = itemIndex;
      button.addEventListener('click', () => select(itemMode, itemMode === 'demo'
        ? itemIndex : exerciseGroups[itemIndex][itemMode === 'practice' ? 'practices' : 'quizzes'][0]));
      document.getElementById(id).append(button);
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
    const action = button.dataset.action;
    if (action === 'reset') select(mode, index);
    else if (action === 'play') {
      if (playing) stop();
      else start();
    } else if ((action === 'previous' || action === 'next') && mode === 'demo') {
      const next = step + (action === 'next' ? 1 : -1);
      if (next < 0 || next >= demos[index].steps.length) return;
      stop();
      step = next;
      showDemo();
      narrate();
    } else if (action === 'voice') {
      const wasPlaying = playing;
      stop();
      voice = !voice;
      voiceButton.setAttribute('aria-pressed', String(voice));
      voiceButton.textContent = voice ? '语音开' : '语音关';
      if (wasPlaying) {
        playing = true;
        playButton.textContent = 'Ⅱ 暂停';
        showDemo();
        narrate();
      }
    }
  });

  sizeSelect.addEventListener('change', () => {
    const nextSize = Number(sizeSelect.value);
    if (!BOARD_SIZES.includes(nextSize)) throw new Error('不支持的棋盘尺寸。');
    if (nextSize === size) return;
    size = nextSize;
    storageWarning = !saveGoSettings(size, defaultKomi(size));
    select(mode, index);
  });

  speed.addEventListener('input', () => {
    speedValue.textContent = `${rate().toFixed(2)}x`;
    if (!activeSpeech) return;
    const { text, kind, onError } = activeSpeech;
    const token = ++sequence;
    window.speechSynthesis.cancel();
    activeSpeech = null;
    speak(text, kind, token, kind === 'demo' && playing ? () => scheduleNext(token) : null, () => {
      if (kind === 'feedback') { onError?.(); return; }
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      if (kind === 'demo' && playing) scheduleNext(token);
    });
  });

  content.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    if (mode !== 'practice') {
      say('请先选择一道操作练习。');
      return;
    }
    if (complete) {
      say('练习已完成。点击重置可以再试一次。');
      return;
    }
    if (action === 'hint') say(`提示：${practices[index].hint}`);
    else if (action === 'answer') {
      const item = practices[index];
      const shape = shapes[item.shape];
      if (item.kind === 'block') {
        draw(shape, game, { focus: 'blockPoint' });
        complete = true;
        prompt.textContent = '已显示参考答案。点击重置可以再试一次。';
        say(`参考答案：白方可以落在 ${coordinate(...absolute(shape.blockPoint))}，占住中间连接点。其他连接办法要看后续局面。`);
        return;
      }
      const points = connectionPoints(shape, game);
      draw(shape, game, { focus: 'candidates' });
      complete = true;
      prompt.textContent = '已显示参考答案。点击重置可以再试一次。';
      say(`参考答案：黑方可以在 ${points.map(({ row, col }) => coordinate(row, col)).join(' 或 ')} 落子，把两串连接起来。`);
    }
  });

  speedValue.textContent = `${rate().toFixed(2)}x`;
  return {
    enter() {
      ({ size } = loadGoSettings());
      storageWarning = false;
      select('none');
    },
    leave: stop,
    handlePoint(row, col) {
      if (mode !== 'practice' || complete) return;
      const item = practices[index];
      const shape = shapes[item.shape];
      if (item.kind === 'block') {
        const [targetRow, targetCol] = absolute(shape.blockPoint);
        if (row !== targetRow || col !== targetCol) {
          const trial = createGame(size, { board: game.board, turn: game.turn });
          const legal = playStone(trial, row, col);
          draw(shape, game, { wrong: key(row, col) });
          say(legal ? '这手没有占住中间连接点，再找找。' : '这里不能落子，请寻找中间的空点。', 'error');
          return;
        }
        if (!playStone(game, row, col)) throw new Error('占住连接点的正确着法不合法。');
        draw(shape, game, { focus: 'last' });
        complete = true;
        prompt.textContent = '练习完成。点击重置可以再试一次。';
        say('答对了！白棋占住中间点，黑棋不能再在此处直接连接；其他办法要看后续局面。', 'success');
        return;
      }
      const candidates = connectionPoints(shape, game);
      if (!candidates.some(point => point.row === row && point.col === col)) {
        const trial = createGame(size, { board: game.board, turn: game.turn });
        trial.previousPositionKey = game.previousPositionKey;
        const legal = playStone(trial, row, col);
        draw(shape, game, { wrong: key(row, col) });
        say(legal ? '这手没有把绿圈棋子所在的两串连成一串，再找找连接点。' : '这里不能落子，请寻找合法的连接点。', 'error');
        return;
      }
      if (!playStone(game, row, col)) throw new Error('连接点练习的正确着法不合法。');
      const group = draw(shape, game, { focus: 'last', merged: true });
      complete = true;
      prompt.textContent = '练习完成。点击重置可以再试一次。';
      say(`答对了！两块黑棋连成一串，共 ${group.stones.length} 颗棋子、${group.liberties.length} 口气。`, 'success');
    }
  };
}
