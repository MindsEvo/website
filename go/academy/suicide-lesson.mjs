import { quizNarration } from './quiz-narration.mjs';
import { BLACK, WHITE, createEmptyBoard, createGame, getGroupInfo, playStone } from '../core.mjs';
import metadata from './suicide-bank.mjs?v=tiger-04-1';
import { libertyPosition, validatePosition } from './liberties-schema.mjs';
import { loadStoredLibertiesBank } from './liberties-storage.mjs';
import { validateSuicideBank } from './suicide-schema.mjs?v=tiger-04-1';
import { suicidePracticeGroups } from './suicide-practice-groups.mjs?v=tiger-04-1';

let bank;
let bankError = '';
try {
  bank = await loadStoredLibertiesBank(metadata, new URL('./suicide-bank.mjs', import.meta.url), validateSuicideBank);
} catch (error) {
  bankError = `题库加载失败：${error.message}`;
}

let connectedPosition;
let connectedPositionError = '';
try {
  const saved = await loadStoredLibertiesBank({
    format: 'sgf-positions-v2',
    demos: [{ steps: [{
      turn: 'W',
      positionRef: 'p-931c30ed-1cb5-4f90-9800-12338deb8c99',
      sgfFiles: {
        9: 'go-position-9d42bc3abfeb1e1e2d9112716cb85362ac16e9260a3a391b5da4ff8e2d5c952a.sgf',
        13: 'go-position-086b01993437ec891e268ceb9a3500eea091f22b81401e41ae502dfc85b98804.sgf',
        19: 'go-position-0515c35dfd514ff4b3af9c29c518de04cc04b0d9cb0afb67231fbeba25221bee.sgf'
      }
    }] }],
    practices: [],
    quizzes: []
  }, import.meta.url, value => {
    validatePosition(value.demos[0].steps[0], '禁入点第二个演示', false, false);
    return value;
  });
  connectedPosition = saved.demos[0].steps[0];
} catch (error) {
  connectedPositionError = `禁入点第二个演示加载失败：${error.message}`;
}

let capturePosition;
let capturePositionError = '';
try {
  const saved = await loadStoredLibertiesBank({
    format: 'sgf-positions-v2',
    demos: [{ steps: [{
      positionRef: 'p-b9d5a3dc-9ffe-492d-a44d-11ce3144b798',
      sgfFiles: {
        9: 'go-position-55198a4483b62ee4a9edbfed173543c9a4556101273eb38dd0de6600d4f2ac6c.sgf',
        13: 'go-position-198adb01ea7ddddc970ec1fb07c09b11bd7bbfd2c282b80492a6e5f2b9ee570d.sgf',
        19: 'go-position-30b54874bcd5c69b1842de41f05c77dd94e446e5b4a2615937e897cd0a65220a.sgf'
      }
    }] }],
    practices: [],
    quizzes: []
  }, import.meta.url, value => {
    validatePosition(value.demos[0].steps[0], '新演示', false, false);
    return value;
  });
  capturePosition = saved.demos[0].steps[0];
} catch (error) {
  capturePositionError = `可吃即可落新演示加载失败：${error.message}`;
}

let capturePracticePosition;
let capturePracticeError = '';
try {
  const saved = await loadStoredLibertiesBank({
    format: 'sgf-positions-v2',
    demos: [{ steps: [{
      positionRef: 'p-539d4592-b977-4129-ae87-cee8529c3d74',
      sgfFiles: {
        9: 'go-position-71f8bace6048d7729f5063e141db6ce25ce3ddd2c57ba28b0a5e878000ea0a02.sgf',
        13: 'go-position-3971d3d821acf418ac3a351281e9fced2f8b6c0a5dc694f12557b5b118dfb91d.sgf',
        19: 'go-position-3241e604210285ba09ee346e5ef0e8c66bae35e44e785a89ce8e8de790904af1.sgf'
      }
    }] }],
    practices: [],
    quizzes: []
  }, import.meta.url, value => {
    validatePosition(value.demos[0].steps[0], '可吃即可落第二题', false, false);
    return value;
  });
  capturePracticePosition = saved.demos[0].steps[0];
} catch (error) {
  capturePracticeError = `可吃即可落第二题加载失败：${error.message}`;
}

let compositePosition;
let compositePositionError = '';
try {
  const saved = await loadStoredLibertiesBank({
    format: 'sgf-positions-v2',
    demos: [{ steps: [{
      corner: true,
      positionRef: 'p-83284b3c-de21-496e-adfa-c2013a2796f2',
      sgfFiles: {
        9: 'go-position-3b41daa3a2b71afcd04fa0bb734638a8b731c1b59938346e6c100a2b5b6f784a.sgf',
        13: 'go-position-2b463e919d64e91a1ce151c8479724f629ef4155eac2efb1e9dc567d1a242f5d.sgf',
        19: 'go-position-2a1056c69a22c970be532453c6dfdb05d84ec2fbdf9b2a9e2d0c3a3655a67681.sgf'
      }
    }] }],
    practices: [],
    quizzes: []
  }, import.meta.url, value => {
    validatePosition(value.demos[0].steps[0], '禁入点第四题', false, false);
    return value;
  });
  compositePosition = saved.demos[0].steps[0];
} catch (error) {
  compositePositionError = `禁入点第四题加载失败：${error.message}`;
}

const connectedSteps = [
  '轮到白方。观察盘中、边上和角附近圈出的三个空点：白棋连入已有白棋后，还会有气吗？',
  '看盘中。白棋落在圈出的点后，和上面的白棋连成一串，整串没有气，也不能提走黑棋，因此这里是白方的禁入点。',
  '看边上。白棋落在圈出的点后，与旁边的白棋连成一串；棋盘外没有气，整串无气，也不能提子，所以这里是白方的禁入点。',
  '看左下角附近。白棋落在圈出的点后，与角上的白棋连成一串；整串没有气，也不能提子，这里也是白方的禁入点。'
];

const captureSteps = [
  '现在轮到黑方。E4 的上下左右都有白棋，黑棋能在这里落子吗？',
  '观察圈出的三颗白棋，它们连成一串，只剩 E4 一口气。',
  '黑棋落在 E4，先提走这三颗白棋，腾出的空点成为黑棋的气。所以，这手棋可以落，这叫可吃即可落。'
];

const examples = [
  {
    label: '中央禁入点', anchor: 'center', move: [0, 0],
    practiceIndex: 0,
    legal: false,
    reason: '黑棋落下后没有气，也不能提走白棋，因此这里是黑方禁入点。'
  },
  {
    label: '边上禁入点', anchor: 'top', move: [0, 0],
    practiceIndex: 1,
    legal: false,
    reason: '棋盘外没有气；黑棋落下后无气，也不能提子，因此这里是黑方禁入点。'
  },
  {
    label: '角上禁入点', anchor: 'corner', move: [0, 0],
    practiceIndex: 2,
    legal: false,
    reason: '角上只有两个相邻交叉点。黑棋落下后无气，也不能提子，因此这里是黑方禁入点。'
  },
  {
    label: '提子后可以落', anchor: 'center', move: [1, 0],
    practiceIndex: 3,
    legal: true, captures: 1,
    reason: '黑棋占住白棋最后一口气，先提走白棋；腾出的交叉点成为黑棋的气，所以这手可以落。'
  },
  {
    label: '连入有气的棋串', anchor: 'center', move: [0, 0],
    practiceIndex: 4,
    legal: true, captures: 0,
    reason: '黑棋连入已有的黑棋串，整串仍有气，所以这手可以落。要看整个棋串的气，不能只看新棋子四周。'
  },
  {
    label: '换一方来看', anchor: 'center', move: [0, 0], turn: WHITE,
    practiceIndex: 0,
    legal: true, captures: 0,
    reason: '同一个空点对黑方是禁入点，但白棋落下后连入有气的白棋串，可以落子。这里只是讲解，实际通常不会这样下， 要看具体情况'
  }
];

const demos = [
  { label: '虎口' },
  { label: '禁入点' },
  { examples: [3] },
  { examples: [4, 5] }
];

const practiceExamples = [
  ...examples.slice(0, 5),
  { anchor: 'center', move: [0, 0], tiger: true },
  { anchor: 'top', move: [0, 0], tiger: true },
  { anchor: 'corner', move: [0, 0], tiger: true },
  { anchor: 'corner', moves: [[1, 1], [0, 0], [0, 2]], tiger: true },
  { ...examples[5], quizPractice: 4 },
  { label: '禁入点-04', composite: true },
  { label: '可吃即可落-02（仅 9 路）', capturePractice: true }
];
const compositeIndex = practiceExamples.length - 2;
const capturePracticeIndex = practiceExamples.length - 1;
const practiceGroups = suicidePracticeGroups.map(group => ({ ...group, examples: [...group.examples] }));
practiceGroups[1].examples.push(compositeIndex);
practiceGroups[2].examples.push(capturePracticeIndex);
practiceGroups[3].examples.push(compositeIndex - 1);
const tigerReason = '这里是黑棋的虎口。白棋落入后只剩一口气，可以被打吃；这个点不是禁入点。';
const capturePracticeReason = '这五颗白棋连成一串，只剩 E5 一口气。黑棋落在 E5 后先提走它们，腾出的空点成为黑棋的气，所以可以落子。下方两颗白棋还有气，不会被提走。';

const quizzes = [
  {
    label: '判断禁入点', example: 0,
    question: '轮到黑方，这个点能落子吗？',
    answers: ['不能，黑棋无气且不能提子', '可以，交叉点是空的就能落'],
    correct: 0
  },
  {
    label: '提子例外', example: 3,
    question: '轮到黑方，这个点能落子吗？',
    answers: ['不能，四周没有空点', '可以，落子同时提走白棋'],
    correct: 1
  },
  {
    label: '角上的禁入点', example: 2,
    question: '轮到黑方，这个角上的点能落子吗？',
    answers: ['可以，棋盘外还有气', '不能，落子后无气且不能提子'],
    correct: 1
  },
  {
    label: '连入己方棋串', example: 4,
    question: '轮到黑方，这个点四周都没有空点，还能落子吗？',
    answers: ['可以，连入的黑棋串仍有气', '不能，四周没有空点就一定禁入'],
    correct: 0
  },
  {
    label: '换白方行棋', example: 5,
    question: '换成白方行棋，白棋能落在圈出的点吗？',
    answers: ['不能，这个点永远禁止落子', '可以，白棋连成的棋串仍有气'],
    correct: 1
  }
];
const quizGroups = [[-1], [0, 2], [1], [3, 4]];
const tigerQuiz = {
  label: '认识虎口',
  question: '这个黑棋虎口，白棋落进去后会怎样？',
  answers: ['可以落子，但只剩一口气', '不能落子，这里是禁入点'],
  correct: 0
};

const key = (row, col) => `${row},${col}`;

export function createSuicideLesson({ setBoard, setFeedback }) {
  const content = document.getElementById('suicideContent');
  const controls = document.getElementById('suicideControls');
  const prompt = document.getElementById('suicidePracticePrompt');
  const demoPicker = document.getElementById('suicideDemoPicker');
  const demoSelect = document.getElementById('suicideDemoExample');
  const examplePicker = document.getElementById('suicideExamplePicker');
  const exampleSelect = document.getElementById('suicidePracticeExample');
  const quizPicker = document.getElementById('suicideQuizPicker');
  const quizSelect = document.getElementById('suicideQuizExample');
  const practiceNavigation = document.getElementById('suicidePracticeNavigation');
  const previousExercise = document.getElementById('suicidePreviousExercise');
  const nextExercise = document.getElementById('suicideNextExercise');
  const questionElement = document.getElementById('suicideQuestion');
  const playButton = controls.querySelector('[data-action="play"]');
  controls.addEventListener('go-pause-lesson', stop);
  const voiceButton = controls.querySelector('[data-action="voice"]');
  const speed = controls.querySelector('[data-setting="speed"]');
  const volume = controls.querySelector('[data-setting="volume"]');
  const speedValue = controls.querySelector('[data-speed-value]');
  let size = 9;
  let mode = 'none';
  let index = 0;
  let demoChoice = 0;
  let practiceGroup = 0;
  let practiceChoice = 0;
  let quizGroup = 0;
  let quizChoice = 0;
  let step = 0;
  let complete = false;
  let compositeStage = 0;
  const foundPoints = new Set();
  let playing = false;
  let voice = true;
  let sequence = 0;
  let timer = null;
  let activeSpeech = null;

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function position(example) {
    const middle = Math.floor(size / 2);
    const row = example.anchor === 'center' ? middle : 0;
    const col = example.anchor === 'corner' ? 0 : middle;
    const source = mode === 'demo'
      ? bank.demos[index].steps[step]
      : mode === 'quiz' ? bank.quizzes[index].steps[step]
        : example.quizPractice !== undefined ? bank.quizzes[example.quizPractice].steps[step] : bank.practices[index].steps[step];
    const { board } = libertyPosition(source, size);
    const moves = (example.moves || [example.move]).map(([dr, dc]) => [row + dr, col + dc]);
    return { board, move: moves[0], moves };
  }

  function coordinate([row, col]) {
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function publish(example, result = false, wrong = null, markPoint = false) {
    const layout = position(example);
    const color = example.turn || BLACK;
    const source = result
      ? mode === 'demo' ? bank.demos[index].steps[step - 1]
        : mode === 'quiz' ? bank.quizzes[index].steps[0]
          : example.quizPractice !== undefined ? bank.quizzes[example.quizPractice].steps[0] : bank.practices[index].steps[0]
      : null;
    const sourceBoard = source ? libertyPosition(source, size).board : layout.board;
    const game = createGame(size, { board: sourceBoard, turn: color });
    const selected = new Set();
    const liberties = new Set();
    if (result && !example.tiger) {
      const legal = playStone(game, ...layout.move);
      if (legal && example.legal) {
        selected.add(key(...layout.move));
        for (const point of getGroupInfo(game.board, ...layout.move).liberties) {
          liberties.add(key(point.row, point.col));
        }
      }
      game.board = layout.board;
      game.turn = example.legal ? (color === BLACK ? 'W' : BLACK) : color;
    }
    if (result && example.tiger) game.board = layout.board;
    setBoard({
      size, board: game.board, turn: game.turn, game, selected, liberties,
      incorrect: wrong || (result && !example.legal && !example.tiger ? key(...layout.move) : null),
      incorrectDescription: result && !example.legal && !example.tiger ? '禁入点' : '选择错误',
      highlights: { horizontal: null, vertical: null, border: false,
        intersections: result && example.tiger ? new Set(layout.moves.map(point => key(...point)))
          : mode === 'practice' && example.tiger && layout.moves.length > 1 ? new Set(foundPoints)
          : markPoint && !result ? new Set([key(...layout.move)]) : new Set(), coordinates: new Set() }
    });
    return layout;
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

  function demoExamples() {
    return demos[index].examples || [demos[index].example];
  }

  function demoLength() {
    if (index === 1 && demoChoice === 1) return connectedSteps.length;
    if (index === 2 && demoChoice === 0) return captureSteps.length;
    return index < 2 ? bank.demos[index].steps.length : demoExamples().length * 2;
  }

  function updateButtons() {
    for (const button of content.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode
        && Number(button.dataset.index) === (mode === 'practice' ? practiceGroup : mode === 'quiz' ? quizGroup : index)));
    }
    for (const button of controls.querySelectorAll('[data-board-size]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.boardSize) === size));
      button.disabled = ((mode === 'demo' && ((index === 1 && demoChoice === 1) || (index === 2 && demoChoice === 0)))
        || (mode === 'practice' && index === capturePracticeIndex))
        && Number(button.dataset.boardSize) !== 9;
      button.title = button.disabled ? '此棋局目前只支持 9 路' : '';
    }
    controls.querySelector('[data-action="previous"]').disabled = mode !== 'demo' || step === 0;
    controls.querySelector('[data-action="next"]').disabled = mode !== 'demo' || step === demoLength() - 1;
    playButton.disabled = mode !== 'demo';
  }

  function showDemo() {
    if (index === 1 && demoChoice === 1) {
      const { board } = libertyPosition(connectedPosition, 9);
      const points = [[4, 4], [8, 6], [8, 1]];
      const stones = [[3, 4], [8, 5], [8, 0]];
      const marked = step === 0 ? points : [points[step - 1]];
      const selected = new Set();
      const liberties = new Set();
      if (step > 0) {
        const stone = stones[step - 1];
        selected.add(key(...stone));
        for (const point of getGroupInfo(board, ...stone).liberties) {
          liberties.add(key(point.row, point.col));
        }
      }
      const game = createGame(9, { board, turn: WHITE });
      setBoard({
        size: 9, board, turn: WHITE, game, selected, liberties,
        incorrect: step > 0 ? key(...marked[0]) : null,
        incorrectDescription: '禁入点',
        highlights: { horizontal: null, vertical: null, border: false,
          intersections: new Set(marked.map(point => key(...point))), coordinates: new Set() }
      });
      const text = connectedSteps[step];
      setFeedback(`${step + 1} / ${demoLength()}：${text}`);
      updateButtons();
      return text;
    }
    if (index === 2 && demoChoice === 0) {
      const { board } = libertyPosition(capturePosition, 9);
      const game = createGame(9, { board, turn: BLACK });
      const move = [5, 4];
      const selected = new Set();
      const liberties = new Set();
      if (step === 1) {
        for (const point of [[4, 4], [4, 5], [5, 5]]) selected.add(key(...point));
        liberties.add(key(...move));
      } else if (step === 2) {
        if (!playStone(game, ...move)) throw new Error('可吃即可落演示的提子无效。');
        selected.add(key(...move));
        for (const point of getGroupInfo(game.board, ...move).liberties) {
          liberties.add(key(point.row, point.col));
        }
      }
      setBoard({
        size: 9, board: game.board, turn: game.turn, game, selected, liberties, incorrect: null,
        highlights: { horizontal: null, vertical: null, border: false,
          intersections: new Set([key(...move)]), coordinates: new Set() }
      });
      const text = captureSteps[step];
      setFeedback(`${step + 1} / ${demoLength()}：${text}`);
      updateButtons();
      return text;
    }
    if (index < 2) {
      const { board } = libertyPosition(bank.demos[index].steps[step], size);
      const middle = Math.floor(size / 2);
      const points = [[middle, middle], [size - 1, middle + 1], [size - 1, 0]];
      const pointIndex = index === 0 ? [null, 0, 0, 0, 1, 2][step] : step - 1;
      const marked = step === 0 ? points : [points[pointIndex]];
      const turn = index === 0 && step === 2 ? BLACK : WHITE;
      const game = createGame(size, { board, turn });
      const selected = new Set();
      const liberties = new Set();
      if (index === 0 && (step === 2 || step === 3)) {
        const move = step === 2 ? points[0] : [middle + 1, middle];
        selected.add(key(...move));
        if (step === 2) {
          for (const point of getGroupInfo(board, ...move).liberties) {
            liberties.add(key(point.row, point.col));
          }
        }
      }
      setBoard({
        size, board, turn, game, selected, liberties,
        incorrect: index === 1 && step > 0 ? key(...marked[0]) : null,
        incorrectDescription: '禁入点',
        highlights: { horizontal: null, vertical: null, border: false,
          intersections: new Set(marked.map(point => key(...point))), coordinates: new Set() }
      });
      const text = bank.demos[index].steps[step].text;
      setFeedback(`${step + 1} / ${demoLength()}：${text}`);
      updateButtons();
      return text;
    }
    const example = examples[demoExamples()[Math.floor(step / 2)]];
    const result = step % 2 === 1;
    const layout = publish(example, result, null, true);
    let text = result
      ? `${coordinate(layout.move)}：${example.reason}`
      : `轮到${example.turn === WHITE ? '白' : '黑'}方。观察圈出的 ${coordinate(layout.move)}，想一想能不能落在这里。`;
    if (index === 2 && demoChoice === 1 && result) {
      text += '这是一种特殊的情况，叫打劫，我们将单独讲解。';
    }
    setFeedback(`${step + 1} / ${demoLength()}：${text}`);
    updateButtons();
    return text;
  }

  function scheduleNext(token) {
    if (!playing || token !== sequence) return;
    if (step === demoLength() - 1) {
      stop();
      return;
    }
    timer = window.setTimeout(() => {
      timer = null;
      if (!playing || token !== sequence) return;
      step += 1;
      narrate(showDemo());
    }, 900 / rate());
  }

  function narrate(text) {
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
    speak(text, 'demo', token, () => scheduleNext(token), () => {
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      scheduleNext(token);
    });
  }

  function start(restartAtEnd = true) {
    if (mode !== 'demo') return;
    stop();
    if (restartAtEnd && step === demoLength() - 1) step = 0;
    playing = true;
    playButton.textContent = 'Ⅱ 暂停';
    narrate(showDemo());
  }

  function showPractice() {
    const example = practiceExamples[index];
    complete = false;
    if (example.capturePractice) {
      prompt.textContent = '轮到黑方，请找出能提走一串白棋的落点。';
      showCapturePractice();
      say(prompt.textContent);
      updateButtons();
      return;
    }
    if (example.composite) {
      prompt.textContent = '第一步：找出黑棋围出的 4 个虎口，用绿圈标记。';
      showComposite();
      say(prompt.textContent);
      updateButtons();
      return;
    }
    prompt.textContent = example.tiger ? example.moves?.length > 1
      ? `请找出黑棋围出的全部 ${example.moves.length} 个虎口空点。` : '请找出黑棋围出的虎口空点。' : example.legal
      ? index === 3 ? '轮到黑方，请找出可以提子的落点。'
        : `轮到${example.turn === WHITE ? '白' : '黑'}方，请找出连入己方棋串后仍有气的落点。`
      : '轮到黑方，请找出黑棋不能落子的空交叉点。';
    publish(example);
    say(prompt.textContent);
    updateButtons();
  }

  function showCapturePractice(result = false, wrong = null) {
    const { board } = libertyPosition(capturePracticePosition, 9);
    const game = createGame(9, { board, turn: BLACK });
    const move = [4, 4];
    const selected = new Set();
    const liberties = new Set();
    if (result) {
      if (!playStone(game, ...move)) throw new Error('可吃即可落第二题的提子无效。');
      selected.add(key(...move));
      for (const point of getGroupInfo(game.board, ...move).liberties) {
        liberties.add(key(point.row, point.col));
      }
    }
    setBoard({ size: 9, board: game.board, turn: game.turn, game, selected, liberties,
      incorrect: wrong, incorrectDescription: '选择错误',
      highlights: { horizontal: null, vertical: null, border: false,
        intersections: new Set(), coordinates: new Set() } });
  }

  function compositePoints(stage) {
    return stage === 0
      ? [[size - 3, 4], [size - 2, 5], [size - 4, 5], [size - 4, 0]]
      : [[size - 2, 0], [size - 3, 1], [size - 5, 4]];
  }

  function showComposite(wrong = null, points = foundPoints) {
    const { board } = libertyPosition(compositePosition, size);
    const game = createGame(size, { board, turn: WHITE });
    const tigers = compositeStage === 1 ? compositePoints(0).map(point => key(...point)) : [];
    const marked = new Set([...tigers, ...points]);
    const tigerTargets = new Set(compositePoints(0).map(point => key(...point)));
    const tigerIntersections = new Set([...marked].filter(point => tigerTargets.has(point)));
    const forbiddenIntersections = new Set([...marked].filter(point => !tigerTargets.has(point)));
    setBoard({
      size, board, turn: WHITE, game, selected: new Set(), liberties: new Set(),
      incorrect: wrong, incorrectDescription: '选择错误',
      highlights: { horizontal: null, vertical: null, border: false,
        intersections: marked, tigerIntersections, forbiddenIntersections, coordinates: new Set() }
    });
  }

  function compositeAnswer() {
    const tigers = compositePoints(0);
    const forbidden = compositePoints(1);
    complete = true;
    showComposite(null, [...tigers, ...forbidden].map(point => key(...point)));
    say(`参考答案：虎口是 ${tigers.map(coordinate).join('、')}；白方禁入点是 ${forbidden.map(coordinate).join('、')}。虎口用绿圈标记，禁入点用红圈标记。B3 四面被黑棋占住，白棋落下无气，是禁入点，不是本题的虎口。点击重置可以再试一次。`);
  }

  function showQuiz() {
    const tiger = index === -1;
    const quiz = tiger ? tigerQuiz : quizzes[index];
    const questionData = tiger ? tigerQuiz : bank.quizzes[index];
    const example = tiger ? null : examples[quiz.example];
    const tigerBoard = tiger ? libertyPosition(bank.practices[5].steps[0], size).board : null;
    const move = tiger ? [Math.floor(size / 2), Math.floor(size / 2)] : publish(example, false, null, true).move;
    function showTiger(result) {
      const game = createGame(size, { board: tigerBoard, turn: WHITE });
      if (result && !playStone(game, ...move)) throw new Error('虎口问答的落子无效。');
      const liberties = result ? getGroupInfo(game.board, ...move).liberties : [];
      setBoard({ size, board: game.board, turn: game.turn, game,
        selected: result ? new Set([key(...move)]) : new Set(),
        liberties: new Set(liberties.map(point => key(point.row, point.col))), incorrect: null,
        highlights: { horizontal: null, vertical: null, border: false,
          intersections: new Set([key(...move)]), coordinates: new Set() } });
    }
    if (tiger) showTiger(false);
    questionElement.replaceChildren();
    const question = document.createElement('p');
    question.textContent = `${questionData.question}（${coordinate(move)}）`;
    questionElement.append(question);
    questionData.answers.forEach((answer, answerIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = answer;
      button.addEventListener('click', () => {
        const correct = answerIndex === questionData.correct;
        for (const option of questionElement.querySelectorAll('button')) option.classList.remove('answer-correct', 'answer-incorrect');
        button.classList.add(correct ? 'answer-correct' : 'answer-incorrect');
        step = 1;
        if (tiger) showTiger(true);
        else publish(example, true);
        say(`${correct ? '答对了！' : '再想一想。'}${coordinate(move)}：${tiger ? tigerReason : example.reason}`, correct ? 'success' : 'error');
        if (correct) for (const option of questionElement.querySelectorAll('button')) option.disabled = true;
      });
      questionElement.append(button);
    });
    say('请选择一个答案。', '', quizNarration(question.textContent, questionData.answers));
    updateButtons();
  }

  function select(nextMode, nextIndex = 0) {
    stop();
    if (!bank) {
      setFeedback(bankError);
      return;
    }
    mode = nextMode;
    index = nextIndex;
    if (mode === 'demo' && index === 1 && demoChoice === 1) size = 9;
    if (mode === 'demo' && index === 2 && demoChoice === 0) size = 9;
    if (mode === 'practice' && index === capturePracticeIndex) size = 9;
    step = 0;
    complete = false;
    compositeStage = 0;
    foundPoints.clear();
    questionElement.replaceChildren();
    demoPicker.hidden = mode !== 'demo' || (index !== 1 && index !== 2);
    demoSelect.replaceChildren();
    if (!demoPicker.hidden) {
      const labels = index === 1
        ? ['01. 禁入点-01（原有讲解）', '02. 禁入点-02（仅 9 路）']
        : ['01. 可吃即可落（新棋局，仅 9 路）', '02. 可吃即可落（原有讲解）'];
      demoSelect.setAttribute('aria-label', index === 1 ? '选择禁入点演示' : '选择可吃即可落演示');
      labels.forEach((label, choice) => {
        const option = document.createElement('option');
        option.value = String(choice);
        option.dataset.positionNumber = String(index === 2 ? 2 - choice : choice + 1);
        option.textContent = label;
        demoSelect.append(option);
      });
      demoSelect.value = String(demoChoice);
    }
    const choices = mode === 'practice' ? practiceGroups[practiceGroup].examples : [];
    examplePicker.hidden = choices.length < 2;
    practiceNavigation.hidden = choices.length < 2;
    exampleSelect.replaceChildren();
    if (mode === 'practice') {
      choices.forEach((practiceIndex, choiceIndex) => {
        const option = document.createElement('option');
        option.value = String(choiceIndex);
        option.dataset.positionNumber = String(choiceIndex + 1);
        const label = practiceExamples[practiceIndex].quizPractice !== undefined || practiceIndex >= compositeIndex
          ? practiceExamples[practiceIndex].label : bank.practices[practiceIndex].label;
        option.textContent = `${String(choiceIndex + 1).padStart(2, '0')}. ${label === '提子后可以落' ? '可吃即可落' : label}`;
        exampleSelect.append(option);
      });
      exampleSelect.value = String(practiceChoice);
      previousExercise.disabled = practiceChoice === 0;
      nextExercise.disabled = practiceChoice === choices.length - 1;
    }
    const quizChoices = mode === 'quiz' ? quizGroups[quizGroup] : [];
    quizPicker.hidden = quizChoices.length < 2;
    quizSelect.replaceChildren();
    quizChoices.forEach((quizIndex, choiceIndex) => {
      const option = document.createElement('option');
      option.value = String(choiceIndex);
      if (quizIndex >= 0) {
        option.dataset.bankIndex = String(quizIndex);
        option.dataset.positionNumber = '1';
      }
      option.textContent = `${String(choiceIndex + 1).padStart(2, '0')}. ${quizIndex < 0 ? tigerQuiz.label : bank.quizzes[quizIndex].label}`;
      quizSelect.append(option);
    });
    if (quizChoices.length) quizSelect.value = String(quizChoice);
    if (mode === 'demo' && index === 1 && demoChoice === 1 && !connectedPosition) {
      setBoard({ size, board: createEmptyBoard(size), turn: WHITE, selected: new Set(), liberties: new Set(), incorrect: null });
      setFeedback(connectedPositionError, 'error');
      updateButtons();
      playButton.disabled = true;
      controls.querySelector('[data-action="next"]').disabled = true;
    } else if (mode === 'demo' && index === 2 && demoChoice === 0 && !capturePosition) {
      setBoard({ size, board: createEmptyBoard(size), turn: BLACK, selected: new Set(), liberties: new Set(), incorrect: null });
      setFeedback(capturePositionError, 'error');
      updateButtons();
      playButton.disabled = true;
      controls.querySelector('[data-action="next"]').disabled = true;
    } else if (mode === 'practice' && index === compositeIndex && !compositePosition) {
      setBoard({ size, board: createEmptyBoard(size), turn: WHITE, selected: new Set(), liberties: new Set(), incorrect: null });
      setFeedback(compositePositionError, 'error');
      updateButtons();
    } else if (mode === 'practice' && index === capturePracticeIndex && !capturePracticePosition) {
      setBoard({ size, board: createEmptyBoard(size), turn: BLACK, selected: new Set(), liberties: new Set(), incorrect: null });
      setFeedback(capturePracticeError, 'error');
      updateButtons();
    } else if (mode === 'demo') start();
    else if (mode === 'practice') showPractice();
    else if (mode === 'quiz') showQuiz();
    else {
      setBoard({ size, board: createEmptyBoard(size), turn: BLACK, selected: new Set(), liberties: new Set(), incorrect: null });
      prompt.textContent = '选择一道练习，观察棋形并回答问题。';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  function selectPractice(group, choice = 0) {
    practiceGroup = group;
    practiceChoice = choice;
    select('practice', practiceGroups[group].examples[choice]);
  }

  function selectQuiz(group, choice = 0) {
    quizGroup = group;
    quizChoice = choice;
    select('quiz', quizGroups[group][choice]);
  }

  for (const [id, items, itemMode] of [
    ['suicideDemos', bank?.demos || demos, 'demo'],
    ['suicidePractices', bank?.demos || demos, 'practice'],
    ['suicideQuizzes', bank?.demos || demos, 'quiz']
  ]) {
    items.forEach((item, itemIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      const label = itemIndex === 2 ? '可吃即可落' : item.label;
      button.textContent = `${String(itemIndex + 1).padStart(2, '0')}. ${label}`;
      button.dataset.mode = itemMode;
      button.dataset.index = itemIndex;
      button.addEventListener('click', () => {
        if (itemMode === 'practice') selectPractice(itemIndex);
        else if (itemMode === 'quiz') selectQuiz(itemIndex);
        else {
          if (itemMode === 'demo') demoChoice = 0;
          select(itemMode, itemIndex);
        }
      });
      document.getElementById(id).append(button);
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
      narrate(showDemo());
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
        narrate(showDemo());
      }
    }
  });

  exampleSelect.addEventListener('change', () => {
    if (mode === 'practice') selectPractice(practiceGroup, Number(exampleSelect.value));
  });
  quizSelect.addEventListener('change', () => {
    if (mode === 'quiz') selectQuiz(quizGroup, Number(quizSelect.value));
  });
  demoSelect.addEventListener('change', () => {
    if (mode !== 'demo' || (index !== 1 && index !== 2)) return;
    demoChoice = Number(demoSelect.value);
    select('demo', index);
  });
  previousExercise.addEventListener('click', () => {
    if (mode === 'practice' && practiceChoice > 0) selectPractice(practiceGroup, practiceChoice - 1);
  });
  nextExercise.addEventListener('click', () => {
    if (mode === 'practice' && practiceChoice < practiceGroups[practiceGroup].examples.length - 1) {
      selectPractice(practiceGroup, practiceChoice + 1);
    }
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
    const example = practiceExamples[index];
    if (example.capturePractice) {
      if (!capturePracticePosition) {
        setFeedback(capturePracticeError, 'error');
      } else if (action === 'hint') {
        say('观察中间相连的白棋，找找它们最后的一口气。');
      } else if (action === 'answer') {
        complete = true;
        showCapturePractice(true);
        say(`参考答案：E5。${capturePracticeReason}点击重置可以再试一次。`);
      }
      return;
    }
    if (example.composite) {
      if (!compositePosition) {
        setFeedback(compositePositionError, 'error');
      } else if (action === 'hint') {
        say(compositeStage === 0
          ? '观察黑棋围出的空点：白棋落下后还剩一口气。被黑棋完全围住、不能落入的点不是本题的虎口。'
          : '轮到白方，检查落下后整个白棋串是否还有气，以及能否提走黑棋。');
      } else if (action === 'answer') compositeAnswer();
      return;
    }
    if (action === 'hint') {
      say(example.quizPractice !== undefined ? '注意现在轮到哪一方，观察落子后整串棋的气。' : bank.practices[index].hint);
    } else if (action === 'answer') {
      step = 1;
      const answerLayout = publish(example, true);
      complete = true;
      say(`参考答案：${answerLayout.moves.map(coordinate).join('、')}。${example.tiger ? tigerReason : example.reason}点击重置可以再试一次。`);
    }
  });

  speedValue.textContent = `${rate().toFixed(2)}x`;
  return {
    publishedPositions: [
      ...(connectedPosition ? [{ type: 'demos', group: 'demos:1', number: 2, position: connectedPosition }] : []),
      ...(capturePosition ? [{ type: 'demos', group: 'demos:2', number: 2,
        label: '提子后可以落-02', position: capturePosition }] : []),
      ...(compositePosition ? [{ type: 'practices', group: 'practices:1', number: 4,
        label: '禁入点-04', position: compositePosition }] : []),
      ...(capturePracticePosition ? [{ type: 'practices', group: 'practices:2', number: 2,
        label: '可吃即可落-02', position: capturePracticePosition }] : []),
      ...(bank?.quizzes[4] ? [{ type: 'practices', group: 'practices:3', number: 2,
        label: '换一方来看', position: { ...bank.quizzes[4].steps[0], turn: WHITE } }] : [])
    ],
    enter() {
      size = 9;
      select('none');
      if (bankError) setFeedback(bankError, 'error');
    },
    leave: stop,
    handlePoint(row, col) {
      if (mode !== 'practice' || complete) return;
      const example = practiceExamples[index];
      if (example.capturePractice) {
        if (!capturePracticePosition) {
          setFeedback(capturePracticeError, 'error');
        } else if (row !== 4 || col !== 4) {
          showCapturePractice(false, key(row, col));
          say('这不是本题的提子点，再找找白棋的最后一口气。', 'error');
        } else {
          showCapturePractice(true);
          complete = true;
          say(`答对了！E5：${capturePracticeReason}`, 'success');
        }
        return;
      }
      if (example.composite) {
        if (!compositePosition) {
          setFeedback(compositePositionError, 'error');
          return;
        }
        const points = compositePoints(compositeStage);
        const point = key(row, col);
        const category = compositeStage === 0 ? '虎口' : '白方禁入点';
        if (!points.some(candidate => candidate[0] === row && candidate[1] === col)) {
          showComposite(point);
          say(compositeStage === 0
            ? '这里不是本题的虎口。白棋落入虎口后应剩一口气；不能落入的点请留到下一步判断。'
            : '这里不是白方禁入点。再检查白棋落下后整串有没有气。', 'error');
          return;
        }
        if (foundPoints.has(point)) {
          showComposite();
          say(`这个${category}已经找到，请继续寻找（${foundPoints.size} / ${points.length}）。`, '',
            `这个${category}已经找到，请继续寻找。`);
          return;
        }
        foundPoints.add(point);
        showComposite();
        if (foundPoints.size < points.length) {
          say(`找对了！${coordinate([row, col])}是${category}。已找到 ${foundPoints.size} / ${points.length}。`, 'success',
            `已找到第 ${foundPoints.size} 个${category}。`);
        } else if (compositeStage === 0) {
          compositeStage = 1;
          foundPoints.clear();
          prompt.textContent = '第二步：轮到白方，请找出 3 个白棋不能落入的禁入点。虎口是绿圈，禁入点是红圈。';
          showComposite();
          say(`4 个虎口都找对了！${prompt.textContent}`, 'success');
        } else {
          complete = true;
          say(`全部找对了！${points.map(coordinate).join('、')}是白方禁入点。B3 四面被黑棋占住，白棋落下无气。`, 'success');
        }
        return;
      }
      const layout = position(example);
      if (!layout.moves.some(point => row === point[0] && col === point[1])) {
        publish(example, false, key(row, col));
        say(example.tiger ? '这不是虎口空点，再看看黑棋围住的位置。'
          : index === 3 ? '这不是本题要求的提子点，再找找白棋的最后一口气。'
            : example.legal ? '这不是本题要求的落点，再找找可以连入的棋串。'
              : '这不是本题指定的禁入点，再检查黑棋落子后有没有气。', 'error');
        return;
      }
      if (example.tiger && layout.moves.length > 1) {
        const point = key(row, col);
        if (foundPoints.has(point)) {
          publish(example);
          say(`这个虎口已经找到，请继续寻找其他虎口（${foundPoints.size} / ${layout.moves.length}）。`, '',
            '这个虎口已经找到，请继续寻找其他虎口。');
          return;
        }
        foundPoints.add(point);
        if (foundPoints.size < layout.moves.length) {
          publish(example);
          say(`找对了！${coordinate([row, col])}是虎口。已找到 ${foundPoints.size} / ${layout.moves.length}，继续找一找。`, 'success',
            `已找到第 ${foundPoints.size} 个虎口。`);
          return;
        }
      }
      step = 1;
      publish(example, true);
      complete = true;
      say(example.tiger && layout.moves.length > 1
        ? `全部找对了！${layout.moves.map(coordinate).join('、')}都是虎口。${tigerReason}`
        : `答对了！${coordinate([row, col])}：${example.tiger ? tigerReason : example.reason}`, 'success');
    }
  };
}
