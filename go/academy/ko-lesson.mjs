import { quizNarration } from './quiz-narration.mjs';
import { BLACK, WHITE, createEmptyBoard, createGame, getGroupInfo, playStone } from '../core.mjs';
import metadata from './ko-bank.mjs';
import { libertyPosition, validatePosition } from './liberties-schema.mjs';
import { loadStoredLibertiesBank } from './liberties-storage.mjs';
import { validateKoBank } from './ko-schema.mjs';

let bank;
let bankError = '';
try {
  bank = await loadStoredLibertiesBank(metadata, new URL('./ko-bank.mjs', import.meta.url), validateKoBank);
} catch (error) {
  bankError = `题库加载失败：${error.message}`;
}

let threatPosition;
let threatPositionError = '';
try {
  const saved = await loadStoredLibertiesBank({
    format: 'sgf-positions-v2',
    demos: [{ steps: [{
      anchor: 'top-left',
      positionRef: 'p-03b78ac7-e002-42ca-82f2-2ac3022e4753',
      sgfFiles: {
        9: 'go-position-0fb885bd4c7273d677d757679d2babc475367e5be7ad6d21347c8785a62d5732.sgf',
        13: 'go-position-06e2ba81c998b1b143ab3b64633f2d440acf2512fdb511f893d43a00b271af39.sgf',
        19: 'go-position-f353e409bfde8aedebb5b50bc7ece7a53efde4ebc4c3033d2fa9e5c01dd805f3.sgf'
      }
    }] }],
    practices: [],
    quizzes: []
  }, import.meta.url, value => {
    validatePosition(value.demos[0].steps[0], '认识劫材新棋局', false, false);
    return value;
  });
  threatPosition = saved.demos[0].steps[0];
} catch (error) {
  threatPositionError = `认识劫材新棋局加载失败：${error.message}`;
}

const demos = [
  { label: '提劫与立即回提', stages: [0, 1, 2] },
  { label: '隔手后再回提', stages: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
  { label: '认识劫材', stages: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20] }
];

const practices = [
  { label: '找到提劫点', stage: 0, target: 'capture', result: 1 },
  { label: '找出禁止立即回提的点', stage: 1, target: 'recapture', result: 2 },
  { label: '在别处落子', stage: 1, target: 'elsewhere', result: 3 },
  { label: '隔手后回提', stage: 4, target: 'recapture', result: 5 }
];
const practiceGroups = [[0, 1], [2, 3], [4]];
const quizGroups = [[0], [1], [2, 3]];
const threatPractice = { label: '找出劫材' };

const quizzes = [
  {
    label: '为什么不能立即回提', stage: 1, target: 'recapture', result: 2,
    practiceIndex: 1,
    question: '白方能立即在圈出的点回提吗？',
    answers: ['不能，会立即还原上一手之前的棋盘局面', '可以，只要能提子就没有限制'],
    correct: 0
  },
  {
    label: '何时可以回提', stage: 4, target: 'recapture', result: 5,
    practiceIndex: 3,
    question: '双方已经在别处各下一手，白方现在可以在圈出的点回提吗？',
    answers: ['可以，本例回提不会立即还原上一手之前的局面', '不可以，劫点永远不能再落子'],
    correct: 0
  },
  {
    label: '什么是劫材', stage: 1, target: 'elsewhere', result: 3,
    practiceIndex: 2,
    question: '白方不能立即回提，什么样的别处落子才可能是劫材？',
    answers: ['任意一个空点都是劫材', '若对方不应，会给对方造成损失的威胁'],
    correct: 1
  },
  {
    label: '对方一定要应劫吗', stage: 3, target: 'response', result: 4,
    practiceIndex: 2,
    question: '白方在别处落子后，黑方一定要跟着应吗？',
    answers: ['一定，规则强制黑方应劫', '不一定，黑方可以权衡后选择其他合法着法'],
    correct: 1
  }
];

const key = (row, col) => `${row},${col}`;

export function createKoStartingGame(size) {
  const board = createEmptyBoard(size);
  for (const [row, col, color] of [
    [1, 1, WHITE], [0, 1, BLACK], [1, 0, BLACK], [1, 2, BLACK],
    [3, 1, WHITE], [2, 0, WHITE], [2, 2, WHITE]
  ]) board[row][col] = color;
  return createGame(size, { board, turn: BLACK });
}

export function createKoLesson({ setBoard, setFeedback, lessonBank = bank }) {
  const bank = lessonBank;
  const content = document.getElementById('koContent');
  const controls = document.getElementById('koControls');
  const prompt = document.getElementById('koPracticePrompt');
  const questionElement = document.getElementById('koQuestion');
  const examplePicker = document.getElementById('koExamplePicker');
  const exampleSelect = document.getElementById('koPracticeExample');
  const practiceNavigation = document.getElementById('koPracticeNavigation');
  const previousExercise = document.getElementById('koPreviousExercise');
  const nextExercise = document.getElementById('koNextExercise');
  const quizPicker = document.getElementById('koQuizPicker');
  const quizSelect = document.getElementById('koQuizExample');
  const playButton = controls.querySelector('[data-action="play"]');
  controls.addEventListener('go-pause-lesson', stop);
  const voiceButton = controls.querySelector('[data-action="voice"]');
  const speed = controls.querySelector('[data-setting="speed"]');
  const volume = controls.querySelector('[data-setting="volume"]');
  const speedValue = controls.querySelector('[data-speed-value]');
  let size = 9;
  let mode = 'none';
  let index = 0;
  let practiceGroup = 0;
  let practiceChoice = 0;
  let quizGroup = 0;
  let quizChoice = 0;
  let step = 0;
  let complete = false;
  let playing = false;
  let voice = true;
  let sequence = 0;
  let timer = null;
  let activeSpeech = null;
  let continuation = null;

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function points() {
    return {
      capture: [2, 1], recapture: [1, 1],
      elsewhere: [size - 3, size - 3], response: [size - 3, size - 4],
      secondElsewhere: [size - 5, size - 3], secondResponse: [size - 5, size - 4]
    };
  }

  function coordinate([row, col]) {
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function displayPosition() {
    if (mode === 'demo') return bank.demos[index].steps[step];
    if (mode === 'practice') return bank.practices[index].steps[step];
    if (mode === 'quiz') return bank.quizzes[index].steps[step];
    return bank.demos[0].steps[0];
  }

  function startingGame() {
    return createGame(size, { board: libertyPosition(bank.demos[0].steps[0], size).board, turn: BLACK });
  }

  function useEditedPosition(game) {
    game.board = libertyPosition(displayPosition(), size).board;
    return game;
  }

  function makeGame(stage) {
    const game = startingGame();
    const p = points();
    if (stage >= 1 && (!playStone(game, ...p.capture) || game.captures[BLACK] !== 1)) {
      throw new Error('打劫示例的提劫不合法或提子数不正确。');
    }
    if (stage === 2 && playStone(game, ...p.recapture)) {
      throw new Error('打劫示例不应允许立即回提。');
    }
    if (stage >= 3 && !playStone(game, ...p.elsewhere)) throw new Error('打劫示例的白方落子不合法。');
    if (stage >= 4 && !playStone(game, ...p.response)) throw new Error('打劫示例的黑方落子不合法。');
    if (stage >= 5 && (!playStone(game, ...p.recapture) || game.captures[WHITE] !== 1)) {
      throw new Error('打劫示例的回提不合法或提子数不正确。');
    }
    if (stage === 6 && playStone(game, ...p.capture)) {
      throw new Error('打劫示例不应允许黑方立即回提。');
    }
    if (stage >= 7 && !playStone(game, ...p.secondElsewhere)) throw new Error('打劫示例的黑方落子不合法。');
    if (stage >= 8 && !playStone(game, ...p.secondResponse)) throw new Error('打劫示例的白方落子不合法。');
    if (stage >= 9 && (!playStone(game, ...p.capture) || game.captures[BLACK] !== 2)) {
      throw new Error('打劫示例的第二次回提不合法或提子数不正确。');
    }
    return game;
  }

  function makeThreatGame(stage) {
    const board = libertyPosition(threatPosition, 9).board;
    const game = createGame(9, { board, turn: BLACK });
    const moves = [[3, 4], [2, 4], [6, 6], [5, 7], [3, 4], [6, 2], [5, 1], [2, 4], [1, 6], [3, 4]];
    for (const [moveIndex, move] of moves.slice(0, stage - 10).entries()) {
      if (!playStone(game, ...move)) throw new Error(`认识劫材第 ${moveIndex + 1} 手不合法。`);
    }
    return game;
  }

  function publishThreat(stage, wrong = null) {
    const game = makeThreatGame(stage);
    const point = stage === 11 || stage === 15 ? [3, 4] : stage === 12 || stage === 18 ? [2, 4] : null;
    const groupPoint = stage === 13 || stage === 14 ? [6, 7]
      : stage === 16 || stage === 17 ? [6, 1] : stage === 20 ? [3, 4] : point;
    const group = groupPoint ? getGroupInfo(game.board, ...groupPoint) : null;
    const selected = new Set((group?.stones || []).map(stone => key(stone.row, stone.col)));
    const liberties = new Set((group?.liberties || []).map(point => key(point.row, point.col)));
    const incorrect = wrong || (stage === 12 || stage === 18 ? key(3, 4) : stage === 15 ? key(2, 4) : null);
    if (incorrect) liberties.delete(incorrect);
    setBoard({
      size: 9, board: game.board, turn: game.turn, game, selected, liberties, incorrect,
      incorrectDescription: incorrect && !wrong ? '禁止立即回提' : '选择错误',
      highlights: { horizontal: null, vertical: null, border: false,
        intersections: stage === 10 ? new Set([key(3, 4)]) : stage === 19 ? new Set([key(1, 5)]) : new Set(),
        tigerIntersections: stage === 19 ? new Set([key(1, 5)]) : new Set(), coordinates: new Set() }
    });
  }

  function threatDescription(stage) {
    switch (stage) {
      case 10: return '轮到黑方，先在 E6 落子，看看双方怎样开始劫争。';
      case 11: return '黑棋落在 E6，周围的白棋让它只剩 E7 一口气。';
      case 12: return '白棋在 E7 提走黑棋。黑方不能立即在 E6 回提，否则会还原上一手之前的局面。';
      case 13: return '黑棋在 G3 打吃右下角两颗白棋，它们只剩 H4 一口气。如果白方不应，黑棋下一手可以提子。这是黑方的一个劫材。';
      case 14: return '白棋在 H4 长出，棋串暂时脱离打吃。这一步是应劫。';
      case 15: return '白方应劫后，黑棋可以在 E6 回提。现在白方不能立即在 E7 回提。';
      case 16: return '白棋在 C3 打吃左下角两颗黑棋，它们只剩 B4 一口气。如果黑方不应，白棋下一手可以提子。这是白方的一个劫材。';
      case 17: return '黑棋在 B4 长出，棋串暂时脱离打吃。这一步是应劫。';
      case 18: return '黑方应劫后，白棋可以在 E7 回提。接下来黑方不能立即在 E6 回提，可以继续寻找劫材或选择其他合法着法。';
      case 19: return '黑棋没有找劫材，而是在 G8 做出虎口，F8 就是虎口。这样白方不必应劫，可以选择粘住劫。';
      case 20: return '白棋在 E6 粘上，连接周围的白棋，堵住了劫点。黑棋不能再在这里回提，白方赢得了这次劫争。';
      default: throw new Error('未知的劫材示例步骤。');
    }
  }

  function publish(stage, { target = null, wrong = null, mark = false } = {}) {
    const game = useEditedPosition(makeGame(stage));
    const p = points();
    const last = stage === 1 || stage === 2 ? p.capture
      : stage === 3 ? p.elsewhere : stage === 4 ? p.response
      : stage === 5 || stage === 6 ? p.recapture : stage === 7 ? p.secondElsewhere
      : stage === 8 ? p.secondResponse : stage === 9 ? p.capture : null;
    const selected = last ? new Set([key(...last)]) : new Set([key(...p.recapture)]);
    const liberties = last && (stage === 1 || stage === 2 || stage === 5 || stage === 6 || stage === 9)
      ? new Set(getGroupInfo(game.board, ...last).liberties.map(point => key(point.row, point.col)))
      : new Set();
    const incorrect = wrong || (stage === 2 ? key(...p.recapture) : stage === 6 ? key(...p.capture) : null);
    if (incorrect) liberties.delete(incorrect);
    setBoard({
      size, board: game.board, turn: game.turn, game, selected, liberties,
      incorrect,
      incorrectDescription: (stage === 2 || stage === 6) && !wrong ? '禁止立即回提' : '选择错误',
      highlights: { horizontal: null, vertical: null, border: false,
        intersections: mark && target ? new Set([key(...p[target])]) : new Set(), coordinates: new Set() }
    });
    return game;
  }

  function description(stage) {
    const p = points();
    const take = coordinate(p.capture);
    const back = coordinate(p.recapture);
    const elsewhere = coordinate(p.elsewhere);
    const response = coordinate(p.response);
    switch (stage) {
      case 0: return `轮到黑方。圈出的白棋只剩 ${take} 一口气，黑棋可以在这里提子。`;
      case 1: return `黑棋在 ${take} 提走白棋，轮到白方。黑棋只剩 ${back} 一口气，但白棋能立即回提吗？`;
      case 2: return `白棋不能立即在 ${back} 回提：那样会立刻还原黑方提劫前的棋盘局面，这就是单劫规则， 也叫打劫。`;
      case 3: return `白棋先在 ${elsewhere} 落子。这里仅用来示意别处落子，不一定是劫材。劫材是对方若不应会造成损失的威胁。`;
      case 4: return `本例中黑棋选择在 ${response} 应对，双方已在别处各下一手。对方不一定应劫，也可能选择其他合法着法。`;
      case 5: return `白棋现在可以在 ${back} 回提，提走 ${take} 的黑棋；局面不会立即还原上一手之前的局面。轮到黑方后，黑方也不能立即回提。`;
      case 6: return `现在换黑方不能立即在 ${take} 回提，否则会还原白方回提前的局面。`;
      case 7: return `黑方先在 ${coordinate(p.secondElsewhere)} 落子。这里仍然只是示意别处落子，不一定是真正的劫材。`;
      case 8: return `本例中白方选择在 ${coordinate(p.secondResponse)} 落子应对。双方又在别处各下了一手。`;
      case 9: return `黑棋现在可以在 ${take} 回提，提走 ${back} 的白棋。接下来白方又不能立即回提，打劫时双方都要遵守同样的规则。`;
      default: throw new Error('未知的打劫示例步骤。');
    }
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

  function updateButtons() {
    for (const button of content.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode
        && Number(button.dataset.index) === (mode === 'practice' ? practiceGroup : mode === 'quiz' ? quizGroup : index)));
    }
    for (const button of controls.querySelectorAll('[data-board-size]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.boardSize) === size));
      button.disabled = ((mode === 'demo' && index === 2) || (mode === 'practice' && index === 4))
        && Number(button.dataset.boardSize) !== 9;
      button.title = button.disabled ? '此棋局目前只支持 9 路' : '';
    }
    const position = continuation ? continuation.step : step;
    const length = continuation ? continuation.games.length : mode === 'demo' ? demos[index].stages.length : 0;
    controls.querySelector('[data-action="previous"]').disabled = !length || position === 0;
    controls.querySelector('[data-action="next"]').disabled = !length || position === length - 1;
    playButton.disabled = !length;
  }

  function showCurrent() {
    if (continuation) {
      if (continuation.step === 0) {
        publish(practices[index].result);
      } else {
        const game = continuation.games[continuation.step];
        const point = continuation.step === 1 ? [size - 2, size - 3] : points().capture;
        const group = getGroupInfo(game.board, ...point);
        setBoard({
          size, board: game.board, turn: game.turn, game,
          selected: new Set(group.stones.map(stone => key(stone.row, stone.col))),
          liberties: new Set(group.liberties.map(point => key(point.row, point.col))),
          incorrect: null
        });
      }
      const text = continuation.texts[continuation.step];
      setFeedback(text, 'success');
      updateButtons();
      return text;
    }
    const stage = demos[index].stages[step];
    if (stage >= 10) {
      publishThreat(stage);
      const text = threatDescription(stage);
      setFeedback(`${step + 1} / ${demos[index].stages.length}：${text}`);
      updateButtons();
      return text;
    }
    publish(stage, { target: stage === 0 ? 'capture' : stage === 1 ? 'recapture' : null, mark: true });
    const text = description(stage);
    setFeedback(`${step + 1} / ${demos[index].stages.length}：${text}`);
    updateButtons();
    return text;
  }

  function scheduleNext(token, readingText = '') {
    if (!playing || token !== sequence) return;
    const position = continuation ? continuation.step : step;
    const length = continuation ? continuation.games.length : demos[index].stages.length;
    if (position === length - 1) {
      stop();
      return;
    }
    timer = window.setTimeout(() => {
      timer = null;
      if (!playing || token !== sequence) return;
      if (continuation) continuation.step += 1;
      else step += 1;
      narrate(showCurrent());
    }, (readingText ? Math.max(2400, readingText.length * 140) : 900) / rate());
  }

  function narrate(text) {
    const token = sequence;
    if (!voice) {
      scheduleNext(token, continuation ? text : '');
      return;
    }
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`);
      scheduleNext(token, continuation ? text : '');
      return;
    }
    speak(text, 'demo', token, () => scheduleNext(token), () => {
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      scheduleNext(token, continuation ? text : '');
    });
  }

  function start() {
    if (mode !== 'demo' && !continuation) return;
    stop();
    if (continuation) {
      if (continuation.step === continuation.games.length - 1) continuation.step = 0;
    } else if (step === demos[index].stages.length - 1) step = 0;
    playing = true;
    playButton.textContent = 'Ⅱ 暂停';
    narrate(showCurrent());
  }

  function completePractice(prefix, state = '', suffix = '') {
    if (index === 4) {
      complete = true;
      publishThreat(13);
      say(`${prefix}${threatDescription(13)}点击重置可以再试一次。`, state);
      updateButtons();
      return;
    }
    const practice = practices[index];
    step = 1;
    const game = publish(practice.result);
    complete = true;
    const text = `${prefix}${description(practice.result)}${suffix}`;
    if (index !== 3) {
      say(text, state);
      return;
    }
    const elsewhere = [size - 2, size - 3];
    const next = structuredClone(game);
    if (!playStone(next, ...elsewhere)) throw new Error('隔手后回提练习的黑方后续落子不合法。');
    const settled = structuredClone(next);
    if (!playStone(settled, ...points().capture)) throw new Error('隔手后回提练习的白方粘劫不合法。');
    continuation = {
      step: 0,
      games: [game, next, settled],
      texts: [
        text,
        `假设黑方暂时没有合适的劫材，黑棋在 ${coordinate(elsewhere)} 落子，争取别处的利益。`,
        `白棋在 ${coordinate(points().capture)} 粘劫，连接周围的白棋，补上劫点。这次劫争结束，白方取得了这个劫。`
      ]
    };
    start();
  }

  function practicePrompt() {
    const p = points();
    if (index === 4) return '轮到黑方，不能立即回提。请找出能打吃右下角两颗白棋的劫材。';
    if (index === 0) return '轮到黑方，请找出提劫的落点。';
    if (index === 1) return '轮到白方，请找出被单劫规则禁止立即回提的交叉点。';
    if (index === 2) return `轮到白方，不能立即回提。请在 ${coordinate(p.elsewhere)} 落子，示意先到别处下一手。`;
    return '双方在别处各下一手后，轮到白方，请找出本例中可以回提的交叉点。';
  }

  function showPractice() {
    complete = false;
    prompt.textContent = practicePrompt();
    if (index === 4) publishThreat(12);
    else publish(practices[index].stage);
    say(prompt.textContent);
    updateButtons();
  }

  function showQuiz() {
    const quiz = quizzes[index];
    const questionData = bank.quizzes[index];
    const location = coordinate(points()[quiz.target]);
    publish(quiz.stage, { target: quiz.target, mark: true });
    questionElement.replaceChildren();
    const question = document.createElement('p');
    question.textContent = `${questionData.question}（${location}）`;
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
        publish(quiz.result);
        say(`${correct ? '答对了！' : '再想一想。'}${description(quiz.result)}`, correct ? 'success' : 'error');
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
    continuation = null;
    if ((mode === 'demo' && index === 2) || (mode === 'practice' && index === 4)) size = 9;
    step = 0;
    complete = false;
    questionElement.replaceChildren();
    const choices = mode === 'practice' ? practiceGroups[practiceGroup] : [];
    examplePicker.hidden = choices.length < 2;
    practiceNavigation.hidden = choices.length < 2;
    exampleSelect.replaceChildren();
    choices.forEach((practiceIndex, choiceIndex) => {
      const option = document.createElement('option');
      option.value = String(choiceIndex);
      if (practiceIndex < practices.length) {
        option.dataset.bankIndex = String(practiceIndex);
        option.dataset.positionNumber = '1';
      }
      option.textContent = `${String(choiceIndex + 1).padStart(2, '0')}. ${practiceIndex === 4 ? `${threatPractice.label}（仅 9 路）` : bank.practices[practiceIndex].label}`;
      exampleSelect.append(option);
    });
    if (choices.length) exampleSelect.value = String(practiceChoice);
    previousExercise.disabled = practiceChoice === 0;
    nextExercise.disabled = practiceChoice >= choices.length - 1;
    const quizChoices = mode === 'quiz' ? quizGroups[quizGroup] : [];
    quizPicker.hidden = quizChoices.length < 2;
    quizSelect.replaceChildren();
    quizChoices.forEach((quizIndex, choiceIndex) => {
      const option = document.createElement('option');
      option.value = String(choiceIndex);
      option.dataset.bankIndex = String(quizIndex);
      option.dataset.positionNumber = '1';
      option.textContent = `${String(choiceIndex + 1).padStart(2, '0')}. ${bank.quizzes[quizIndex].label}`;
      quizSelect.append(option);
    });
    if (quizChoices.length) quizSelect.value = String(quizChoice);
    if (((mode === 'demo' && index === 2) || (mode === 'practice' && index === 4)) && !threatPosition) {
      setBoard({ size, board: createEmptyBoard(size), turn: BLACK, selected: new Set(), liberties: new Set(), incorrect: null });
      setFeedback(threatPositionError, 'error');
      updateButtons();
      playButton.disabled = true;
      controls.querySelector('[data-action="next"]').disabled = true;
    } else if (mode === 'demo') start();
    else if (mode === 'practice') showPractice();
    else if (mode === 'quiz') showQuiz();
    else {
      setBoard({ size, board: createEmptyBoard(size), turn: BLACK, selected: new Set(), liberties: new Set(), incorrect: null });
      prompt.textContent = '选择一道练习，观察提劫和回提。';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  function selectPractice(group, choice = 0) {
    practiceGroup = group;
    practiceChoice = choice;
    select('practice', practiceGroups[group][choice]);
  }

  function selectQuiz(group, choice = 0) {
    quizGroup = group;
    quizChoice = choice;
    select('quiz', quizGroups[group][choice]);
  }

  for (const [id, items, itemMode] of [
    ['koDemos', bank?.demos || demos, 'demo'], ['koPractices', bank?.demos || demos, 'practice'],
    ['koQuizzes', bank?.demos || demos, 'quiz']
  ]) {
    items.forEach((item, itemIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item.label;
      button.dataset.mode = itemMode;
      button.dataset.index = itemIndex;
      button.addEventListener('click', () => {
        if (itemMode === 'practice') selectPractice(itemIndex);
        else if (itemMode === 'quiz') selectQuiz(itemIndex);
        else select(itemMode, itemIndex);
      });
      document.getElementById(id).append(button);
    });
  }

  controls.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.boardSize) {
      if (((mode === 'demo' && index === 2) || (mode === 'practice' && index === 4))
        && Number(button.dataset.boardSize) !== 9) return;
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
    if ((action === 'previous' || action === 'next') && (mode === 'demo' || continuation)) {
      const position = continuation ? continuation.step : step;
      const length = continuation ? continuation.games.length : demos[index].stages.length;
      const next = position + (action === 'next' ? 1 : -1);
      if (next < 0 || next >= length) return;
      stop();
      if (continuation) continuation.step = next;
      else step = next;
      narrate(showCurrent());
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
        narrate(showCurrent());
      }
    }
  });

  exampleSelect.addEventListener('change', () => {
    if (mode === 'practice') selectPractice(practiceGroup, Number(exampleSelect.value));
  });
  previousExercise.addEventListener('click', () => {
    if (mode === 'practice' && practiceChoice > 0) selectPractice(practiceGroup, practiceChoice - 1);
  });
  nextExercise.addEventListener('click', () => {
    if (mode === 'practice' && practiceChoice < practiceGroups[practiceGroup].length - 1) selectPractice(practiceGroup, practiceChoice + 1);
  });
  quizSelect.addEventListener('change', () => {
    if (mode === 'quiz') selectQuiz(quizGroup, Number(quizSelect.value));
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
    if (index === 4 && !threatPosition) {
      setFeedback(threatPositionError, 'error');
      return;
    }
    if (action === 'hint') {
      if (continuation) stop();
      if (index === 4) {
        say('观察右下角相连的两颗白棋，找一个落点，让它们只剩一口气。');
        return;
      }
      const hints = [
        '找出白棋最后一口气，黑棋占住它就能提子。',
        '找到刚被黑棋提走的白棋所在位置，想一想立即回提会不会重复局面。',
        `先不用回提，试着在 ${coordinate(points().elsewhere)} 落子。`,
        '观察只剩一口气的黑棋，想一想这次回提是否还会立即重复局面。'
      ];
      say(hints[index]);
    } else if (action === 'answer') {
      if (index === 4) {
        completePractice('参考答案：G3。');
        return;
      }
      const practice = practices[index];
      if (continuation) stop();
      continuation = null;
      completePractice(`参考答案：${coordinate(points()[practice.target])}。`, '',
        index === 3 ? '' : '点击重置可以再试一次。');
    }
  });

  speedValue.textContent = `${rate().toFixed(2)}x`;
  return {
    publishedPositions: threatPosition ? [{ type: 'demos', group: 'demos:2', number: 1,
      label: '认识劫材', position: threatPosition }] : [],
    enter() {
      size = 9;
      select('none');
      if (bankError) setFeedback(bankError, 'error');
    },
    leave: stop,
    handlePoint(row, col) {
      if (mode !== 'practice' || complete) return;
      if (index === 4) {
        if (!threatPosition) {
          setFeedback(threatPositionError, 'error');
        } else if (row === 6 && col === 6) {
          completePractice('答对了！G3。', 'success');
        } else {
          publishThreat(12, key(row, col));
          say('这不是本题的打吃点，再看看右下角的白棋。', 'error');
        }
        return;
      }
      const practice = practices[index];
      const target = points()[practice.target];
      if (row !== target[0] || col !== target[1]) {
        publish(practice.stage, { wrong: key(row, col) });
        say('这不是本题要求的位置。请结合题目和棋盘再找一找。', 'error');
        return;
      }
      completePractice(`答对了！${coordinate(target)}。`, 'success');
    }
  };
}
