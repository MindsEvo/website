import { quizNarration } from './quiz-narration.mjs';
import { BLACK, WHITE, BOARD_SIZES, createEmptyBoard, createGame, getGroupInfo, playStone } from '../core.mjs';
import { defaultKomi, loadGoSettings, saveGoSettings } from '../settings.mjs';
import { findConnectionPoints } from './connection-points.mjs';

const horizontal = [[0, -1, BLACK], [0, 1, BLACK]];
const diagonal = [[0, 0, BLACK], [1, 1, BLACK]];
const reconnectMoves = [[0, 0], [1, -1], [3, 3], [1, 0], [3, 2]];
const shapes = {
  horizontal: { stones: horizontal, anchors: [[0, -1], [0, 1]], turn: WHITE },
  vertical: { stones: [[-1, 0, BLACK], [1, 0, BLACK]], anchors: [[-1, 0], [1, 0]], turn: WHITE },
  edge: { stones: horizontal, anchors: [[0, -1], [0, 1]], turn: WHITE, edge: true },
  diagonal: { stones: diagonal, anchors: [[0, 0], [1, 1]], turn: WHITE },
  blockedWhite: { stones: [...diagonal, [0, 1, WHITE]], anchors: [[0, 0], [1, 1]], turn: WHITE },
  blockedBlack: { stones: [...diagonal, [0, 1, WHITE]], anchors: [[0, 0], [1, 1]], turn: BLACK },
  suicide: {
    stones: [[0, -1, BLACK], [0, 1, BLACK], [-1, 0, BLACK], [1, 0, BLACK]],
    anchors: [[0, -1], [0, 1]], turn: WHITE
  }
};

const demos = [
  {
    label: '占住中间断点', shape: 'horizontal', steps: [
      { focus: 'anchors', text: '两颗绿圈黑棋还没有连成一串，中间有一个一手连接点。轮到白方。' },
      { focus: 'connections', text: '红圈空点是黑棋在这个局面下的一手连接点，白棋也要检查能否合法落在那里。' },
      { moves: [[0, 0]], focus: 'last', text: '白棋占住这个点后，两颗黑棋仍是两串，现在不能一手直接连成一串。' }
    ]
  },
  {
    label: '断后仍可绕接', shape: 'horizontal', steps: [
      { moves: [[0, 0]], focus: 'last', text: '白棋占住中间点。暂时不能一手连接，不代表以后不能连接。' },
      { moves: [[0, 0], [1, -1]], focus: 'last', text: '黑棋先从左侧向下延伸，尝试绕开白棋。' },
      { moves: [[0, 0], [1, -1], [3, 3]], focus: 'last', text: '白棋在远处落子。这里只是说明一种后续变化，并不代表白棋的最佳应对。' },
      { moves: [[0, 0], [1, -1], [3, 3], [1, 0]], focus: 'last', text: '黑棋继续向右延伸，离右侧黑棋更近了一步。' },
      { moves: [[0, 0], [1, -1], [3, 3], [1, 0], [3, 2]], focus: 'last', text: '白棋再次在远处落子；实际对局中，对手也可能选择阻止连接。' },
      { moves: [[0, 0], [1, -1], [3, 3], [1, 0], [3, 2], [1, 1]], merged: true, text: '在这条变化中，黑棋从下面绕过白棋，最终连成一串。' },
      { moves: [[0, 0], [1, -1], [3, 3], [1, 0], [3, 2]], focusRelative: [[1, 1], [-1, 0]], text: '回到黑棋连接之前。黑棋也可以不走右下方的连接点，而是占住中央白棋上方的最后一口气。' },
      { moves: [[0, 0], [1, -1], [3, 3], [1, 0], [3, 2], [-1, 0]], focus: 'last', text: '这一次黑棋从上方直接提走中央白棋，白棋原来的位置变成空点。' },
      { moves: [[0, 0], [1, -1], [3, 3], [1, 0], [3, 2], [-1, 0]], focusRelative: [[0, -1], [0, 1], [-1, 0]], text: '非常有意思， 此时黑棋变成了三串。' },
      { moves: [[0, 0], [1, -1], [3, 3], [1, 0], [3, 2], [-1, 0]], focus: 'point', text: '提子后的黑棋其实更生动，我们这里只是介绍基本概念。' }
    ]
  },
  {
    label: '占一处，接另一处', shape: 'diagonal', steps: [
      { focus: 'connections', text: '两颗斜向黑棋还没有连通；图中有两个一手连接点。' },
      { moves: [[0, 1]], focus: 'connections', text: '白棋占住一个点，但另一个红圈点仍可以让黑棋一手连接。' },
      { moves: [[0, 1], [1, 0]], merged: true, text: '黑棋在另一个点落子，两颗原本分开的黑棋连成一串。' }
    ]
  },
  {
    label: '占住剩余连接点', shape: 'blockedWhite', steps: [
      { focus: 'connections', text: '一处已被白棋占住，另一处红圈空点是黑棋目前的一手连接点。轮到白方。' },
      { moves: [[1, 0]], focus: 'last', text: '白方合法占住剩余点后，此时黑白是扭断状态， 各两串。' }
    ]
  },
  {
    label: '断点也要合法', shape: 'suicide', steps: [
      { focus: 'point', text: '轮到白方，中间空点挨着黑棋。看上去像断点，白棋一定能下吗？' },
      { focus: 'point', illegal: [0, 0], text: '本例白棋下在这里会无气，也不能提掉黑棋，因此是禁入点。' }
    ]
  }
];

const practices = [
  { label: '横向找断点', shape: 'horizontal', kind: 'blockAll', hint: '看看两颗黑棋中间的空点，白棋要合法占住它。' },
  { label: '竖向找断点', shape: 'vertical', kind: 'blockAll', hint: '观察上下两颗黑棋之间的空点。' },
  { label: '棋盘边的断点', shape: 'edge', kind: 'blockAll', hint: '看棋盘边上两颗黑棋之间的空点，也要检查白棋落下后有没有气。' },
  { label: '占住剩余点', shape: 'blockedWhite', kind: 'blockAll', hint: '一个点已有白棋，找黑棋目前还能一手连接的另一个点。' },
  { label: '守住连接', shape: 'blockedBlack', kind: 'connect', hint: '轮到黑方，看看白棋没有占住的另一处共同相邻空点。' },
  { label: '断与接两步', shape: 'diagonal', kind: 'blockThenConnect', hint: '白方先占一个连接点，随后黑方在另一个点连接。' },
  { label: '从下方绕接', shape: 'horizontal', kind: 'reconnect', moves: reconnectMoves, targets: [[1, 1]], prompt: '轮到黑方，请按照演示从白棋下方接上两串黑棋。', hint: '找右侧黑棋和下方黑棋共同相邻的空点。', success: '在这条变化中，黑棋从白棋下方绕接，两串黑棋连成一串。' },
  { label: '提掉中央白棋', shape: 'horizontal', kind: 'captureCut', moves: reconnectMoves, targets: [[-1, 0]], prompt: '轮到黑方，请按照演示提掉中间只剩一口气的白棋。', hint: '找中央白棋上方唯一的气。', success: '黑棋提掉了中央白棋。提子后还要重新检查棋串是否相连。' },
  { label: '试试禁入点', shape: 'suicide', kind: 'illegal', targets: [[0, 0]], prompt: '轮到白方，请点击中间的空点，试试白棋能不能断入。', hint: '看看白棋落下后有没有气，能不能提掉周围黑棋。' }
];

const quizzes = [
  {
    label: '断之前', shape: 'horizontal',
    question: '两颗黑棋中间隔着空点，白棋还没下。它们现在是一串吗？',
    answers: ['不是，当前仍是两串', '是，白棋落子后才会变成两串'], correct: 0,
    explanation: '本例两颗黑棋原本就没有上下左右连通；白棋占点是阻止这个直接连接点。'
  },
  {
    label: '占一处就断定', shape: 'blockedBlack', reveal: 'connections',
    question: '图中白棋占了一个斜向连接点，黑棋还能一手连接吗？',
    answers: ['不能，以后也绝不可能连接', '能，另一个红圈空点可以连接'], correct: 1,
    explanation: '本例黑棋还有另一个合法的一手连接点。'
  },
  {
    label: '一手与以后', shape: 'blockedWhite', moves: [[1, 0]],
    question: '白棋占住两个共同相邻点后，能否只凭此断定黑棋以后绝不能连接？',
    answers: ['不能，还要看后续局面', '能，暂时无法一手连接就意味着永远无法连接'], correct: 0,
    explanation: '当前无法一手连接，不等于后续不能绕接；还要看双方如何继续走。'
  },
  {
    label: '检查合法性', shape: 'suicide', reveal: 'point', illegal: [0, 0],
    question: '轮到白方。中间红圈点下白棋无气，也不能提子，白方能下吗？',
    answers: ['能，只要看起来像断点', '不能，本例是禁入点'], correct: 1,
    explanation: '本例落白棋既无气又不能提子，规则引擎会拒绝这手。'
  },
  {
    label: '断点附近的气', shape: 'horizontal',
    question: '判断一手断入能不能下，除了看位置，还要检查什么？',
    answers: ['气、提子以及规则限制', '只看这个点是不是两块棋之间'], correct: 0,
    explanation: '断点附近也要检查落子是否合法，以及落子后棋子和气怎样变化。'
  },
  {
    label: '断后还能连接吗', shape: 'horizontal', moves: [[0, 0]],
    question: '白棋占住中间点后，能否只凭此断定两串黑棋以后绝不能连接？',
    answers: ['不能，还要看双方后续着法', '能，只要中间被占就永远无法连接'], correct: 0,
    explanation: '本例黑棋可以尝试从旁边绕接，但对方也可能阻止，需要继续观察。'
  }
];

const exerciseGroups = [
  { practices: [0, 1, 2], quizzes: [0] },
  { practices: [6, 7], quizzes: [5] },
  { practices: [4, 5], quizzes: [1] },
  { practices: [3], quizzes: [2] },
  { practices: [8], quizzes: [3, 4] }
];

const key = (row, col) => `${row},${col}`;

export function createCutLesson({ setBoard, setFeedback: reportFeedback }) {
  const content = document.getElementById('cutContent');
  const controls = document.getElementById('cutControls');
  const prompt = document.getElementById('cutPrompt');
  const questionElement = document.getElementById('cutQuestion');
  const practicePicker = document.getElementById('cutPracticePicker');
  const practiceExample = document.getElementById('cutPracticeExample');
  const quizPicker = document.getElementById('cutQuizPicker');
  const quizExample = document.getElementById('cutQuizExample');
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
  let phase = 0;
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

  function absolute(shape, [row, col]) {
    return [(shape.edge ? 0 : Math.floor(size / 2)) + row, Math.floor(size / 2) + col];
  }

  function coordinate(row, col) {
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function makeGame(shape, moves = []) {
    const board = createEmptyBoard(size);
    for (const [row, col, color] of shape.stones) {
      const [absoluteRow, absoluteCol] = absolute(shape, [row, col]);
      board[absoluteRow][absoluteCol] = color;
    }
    const state = createGame(size, { board, turn: shape.turn });
    for (const move of moves) {
      if (!playStone(state, ...absolute(shape, move))) throw new Error('分断演示中有不合法的着法。');
    }
    return state;
  }

  function copyGame(state, turn = state.turn) {
    const copy = createGame(size, { board: state.board, turn });
    copy.previousPositionKey = state.previousPositionKey;
    return copy;
  }

  function connectionPoints(shape, state) {
    const blackTurn = state.turn === BLACK ? state : copyGame(state, BLACK);
    return findConnectionPoints(blackTurn, ...shape.anchors.map(point => absolute(shape, point)));
  }

  function cutPoints(shape, state, kind) {
    if (state.turn !== WHITE) throw new Error('断点练习需要白方行棋。');
    const before = connectionPoints(shape, state);
    return before.filter(({ row, col }) => {
      const trial = copyGame(state);
      if (!playStone(trial, row, col)) return false;
      if (shape.anchors.some(point => {
        const [anchorRow, anchorCol] = absolute(shape, point);
        return trial.board[anchorRow][anchorCol] !== BLACK;
      })) return false;
      const remaining = connectionPoints(shape, trial).length;
      return kind === 'blockAll' ? remaining === 0 : remaining > 0 && remaining < before.length;
    });
  }

  function draw(shape, state, { focus = 'anchors', focusRelative = null, merged = false, wrong = null } = {}) {
    let points;
    if (focusRelative) points = focusRelative.map(point => absolute(shape, point));
    else if (focus === 'connections') points = connectionPoints(shape, state).map(({ row, col }) => [row, col]);
    else if (focus === 'last') points = state.lastMove ? [[state.lastMove.row, state.lastMove.col]] : [];
    else if (focus === 'point') points = [absolute(shape, [0, 0])];
    else if (Array.isArray(focus)) points = focus;
    else points = shape.anchors.map(point => absolute(shape, point));
    const group = merged ? getGroupInfo(state.board, ...absolute(shape, shape.anchors[0])) : null;
    setBoard({
      size, board: state.board, turn: state.turn, game: state,
      selected: new Set(group ? group.stones.map(({ row, col }) => key(row, col)) : []),
      liberties: new Set(group ? group.liberties.map(({ row, col }) => key(row, col)) : []),
      focus: new Set(points.map(([row, col]) => key(row, col))),
      incorrect: wrong
    });
    return group;
  }

  function checkIllegal(shape, state, point) {
    if (point && playStone(copyGame(state), ...absolute(shape, point))) {
      throw new Error('分断课程中的禁入点示例应当不合法。');
    }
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
    const shape = shapes[demo.shape];
    const state = makeGame(shape, current.moves);
    checkIllegal(shape, state, current.illegal);
    draw(shape, state, current);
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

  function practiceInstruction() {
    const item = practices[index];
    if (item.prompt) return item.prompt;
    if (item.kind === 'connect' || phase === 1) return '轮到黑方，请在剩余连接点落子，把绿圈黑棋所在的两串连成一串。';
    if (item.kind === 'blockThenConnect') return '轮到白方，请先占住一个连接点；接下来再让黑方尝试连接。';
    return '轮到白方，请合法占住断点，使绿圈黑棋在当前局面下不能一手直接连接。';
  }

  function candidates() {
    const item = practices[index];
    const shape = shapes[item.shape];
    if (item.targets) {
      return item.targets.map(point => {
        const [row, col] = absolute(shape, point);
        const legal = playStone(copyGame(game), row, col);
        if (legal === (item.kind === 'illegal')) throw new Error('分断练习的目标点与落子合法性不符。');
        return { row, col };
      });
    }
    return item.kind === 'connect' || phase === 1
      ? connectionPoints(shape, game)
      : cutPoints(shape, game, item.kind);
  }

  function showPractice() {
    const item = practices[index];
    const shape = shapes[item.shape];
    game = makeGame(shape, item.moves);
    if (!candidates().length) throw new Error('分断练习没有合法答案。');
    draw(shape, game);
    prompt.textContent = practiceInstruction();
    say(prompt.textContent);
    updateButtons();
  }

  function showQuiz() {
    const quiz = quizzes[index];
    const shape = shapes[quiz.shape];
    const state = makeGame(shape, quiz.moves);
    checkIllegal(shape, state, quiz.illegal);
    draw(shape, state, { focus: quiz.reveal === 'point' ? 'point' : 'anchors' });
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
    phase = 0;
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
      prompt.textContent = '选择一道练习，观察断点与应对。';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  for (const [id, itemMode] of [
    ['cutDemos', 'demo'], ['cutPractices', 'practice'], ['cutQuizzes', 'quiz']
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
    if (action === 'hint') {
      say(`提示：${phase === 1 ? '黑方找白棋没有占住的另一个连接点。' : practices[index].hint}`);
    } else if (action === 'answer') {
      const item = practices[index];
      const shape = shapes[item.shape];
      const points = candidates();
      draw(shape, game, { focus: points.map(({ row, col }) => [row, col]) });
      const color = game.turn === BLACK ? '黑方' : '白方';
      let answer = item.kind === 'illegal'
        ? `白方不能在 ${points.map(({ row, col }) => coordinate(row, col)).join('、')} 落子：无气且不能提子。`
        : `${color}可以在 ${points.map(({ row, col }) => coordinate(row, col)).join(' 或 ')} 落子。`;
      if (item.kind === 'blockThenConnect' && phase === 0) {
        const sequences = points.map(({ row, col }) => {
          const trial = copyGame(game);
          if (!playStone(trial, row, col)) throw new Error('分断练习的参考答案不合法。');
          const replies = connectionPoints(shape, trial);
          if (!replies.length) throw new Error('分断练习的参考答案缺少黑方应对。');
          return `白 ${coordinate(row, col)}，黑 ${replies.map(reply => coordinate(reply.row, reply.col)).join(' 或 ')}`;
        });
        answer = `${sequences.join('；或者')}。`;
      }
      complete = true;
      prompt.textContent = '已显示参考答案。点击重置可以再试一次。';
      say(`参考答案：${answer}`);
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
      if (!candidates().some(point => point.row === row && point.col === col)) {
        const trial = copyGame(game);
        const legal = playStone(trial, row, col);
        draw(shape, game, { wrong: key(row, col) });
        say(legal ? '这手没有达到题目要求，请再观察两块黑棋之间的连接点。' : '这里不能落子，请寻找合法的着法。', 'error');
        return;
      }
      if (item.kind === 'illegal') {
        if (playStone(copyGame(game), row, col)) throw new Error('分断练习中的禁入点应当不合法。');
        draw(shape, game, { focus: [[row, col]] });
        complete = true;
        prompt.textContent = '练习完成。点击重置可以再试一次。';
        say('答对了！白棋下在这里无气，也不能提掉黑棋，因此不能落子。', 'success');
        return;
      }
      const color = game.turn;
      if (!playStone(game, row, col)) throw new Error('分断练习的正确着法不合法。');
      if (item.kind === 'blockThenConnect' && phase === 0) {
        phase = 1;
        if (!candidates().length) throw new Error('分断练习中黑方应有连接点。');
        draw(shape, game);
        prompt.textContent = practiceInstruction();
        say(`白棋占住一处连接点，但还有另一处。${prompt.textContent}`, 'success');
        return;
      }
      if (item.kind === 'reconnect' || item.kind === 'captureCut') {
        const [first, second] = shape.anchors.map(point => absolute(shape, point));
        if (item.kind === 'reconnect' && !getGroupInfo(game.board, ...first).stones
          .some(stone => stone.row === second[0] && stone.col === second[1])) {
          throw new Error('绕接练习未能连接两串黑棋。');
        }
        const [cutRow, cutCol] = absolute(shape, [0, 0]);
        if (item.kind === 'captureCut' && (game.board[cutRow][cutCol] !== null || !game.captures[BLACK])) {
          throw new Error('提断子练习未能提掉中央白棋。');
        }
        draw(shape, game, { focus: 'last', merged: item.kind === 'reconnect' });
        complete = true;
        prompt.textContent = '练习完成。点击重置可以再试一次。';
        say(`答对了！${item.success}`, 'success');
        return;
      }
      const group = draw(shape, game, { focus: 'last', merged: color === BLACK });
      complete = true;
      prompt.textContent = '练习完成。点击重置可以再试一次。';
      say(color === BLACK
        ? `答对了！黑棋连成一串，共 ${group.stones.length} 颗棋子、${group.liberties.length} 口气。`
        : '答对了！白棋占住此点后，两串黑棋在当前局面下不能一手直接连接；以后如何变化还要继续观察。', 'success');
    }
  };
}
