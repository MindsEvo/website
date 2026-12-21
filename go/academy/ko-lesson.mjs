import { quizNarration } from './quiz-narration.mjs';
import { BLACK, WHITE, createEmptyBoard, createGame, getGroupInfo, playStone } from '../core.mjs';
import metadata from './ko-bank.mjs';
import { libertyPosition } from './liberties-schema.mjs';
import { loadStoredLibertiesBank } from './liberties-storage.mjs';
import { validateKoBank } from './ko-schema.mjs';

let bank;
let bankError = '';
try {
  bank = await loadStoredLibertiesBank(metadata, new URL('./ko-bank.mjs', import.meta.url), validateKoBank);
} catch (error) {
  bankError = `题库加载失败：${error.message}`;
}

const demos = [
  { label: '提劫与立即回提', stages: [0, 1, 2] },
  { label: '隔手后再回提', stages: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
  { label: '认识劫材', stages: [10, 11, 12, 13, 14, 15, 16, 17, 18] }
];

const practices = [
  { label: '找到提劫点', stage: 0, target: 'capture', result: 1 },
  { label: '找出禁止立即回提的点', stage: 1, target: 'recapture', result: 2 },
  { label: '在别处落子', stage: 1, target: 'elsewhere', result: 3 },
  { label: '隔手后回提', stage: 4, target: 'recapture', result: 5 }
];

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

export function createKoLesson({ setBoard, setFeedback }) {
  const content = document.getElementById('koContent');
  const controls = document.getElementById('koControls');
  const prompt = document.getElementById('koPracticePrompt');
  const questionElement = document.getElementById('koQuestion');
  const playButton = controls.querySelector('[data-action="play"]');
  controls.addEventListener('go-pause-lesson', stop);
  const voiceButton = controls.querySelector('[data-action="voice"]');
  const speed = controls.querySelector('[data-setting="speed"]');
  const volume = controls.querySelector('[data-setting="volume"]');
  const speedValue = controls.querySelector('[data-speed-value]');
  let size = 9;
  let mode = 'none';
  let index = 0;
  let step = 0;
  let complete = false;
  let playing = false;
  let voice = true;
  let sequence = 0;
  let timer = null;
  let activeSpeech = null;

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function points() {
    return {
      capture: [2, 1], recapture: [1, 1],
      elsewhere: [size - 3, size - 3], response: [size - 3, size - 4],
      secondElsewhere: [size - 5, size - 3], secondResponse: [size - 5, size - 4],
      threat: [size - 1, size - 3], save: [size - 3, size - 2],
      threatened: [[size - 2, size - 4], [size - 2, size - 3], [size - 2, size - 2]],
      counterThreat: [size - 1, 2], counterSave: [size - 2, 3],
      counterGroup: [[size - 2, 1], [size - 2, 2]],
      secondThreat: [size - 4, size - 2], remainingLiberty: [size - 3, size - 1]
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
    const board = libertyPosition(bank.demos[2].steps[0], size).board;
    const p = points();
    const game = createGame(size, { board, turn: WHITE });
    game.captures[BLACK] = 1;
    if (getGroupInfo(game.board, ...p.threatened[0]).liberties.length !== 2) throw new Error('劫材示例的黑棋串应有两口气。');
    if (stage >= 11) {
      if (!playStone(game, ...p.threat) || getGroupInfo(game.board, ...p.threatened[0]).liberties.length !== 1) {
        throw new Error('劫材示例的打吃不合法。');
      }
    }
    if (stage >= 12) {
      if (!playStone(game, ...p.save) || getGroupInfo(game.board, ...p.threatened[0]).liberties.length < 2) {
        throw new Error('劫材示例的应劫不合法。');
      }
    }
    if (stage >= 13 && (!playStone(game, ...p.recapture) || game.captures[WHITE] !== 1)) {
      throw new Error('劫材示例的回提不合法。');
    }
    if (stage >= 14 && (!playStone(game, ...p.counterThreat) || getGroupInfo(game.board, ...p.counterGroup[0]).liberties.length !== 1)) {
      throw new Error('劫材示例的黑方打吃不合法。');
    }
    if (stage >= 15 && (!playStone(game, ...p.counterSave) || getGroupInfo(game.board, ...p.counterGroup[0]).liberties.length < 2)) {
      throw new Error('劫材示例的白方应劫不合法。');
    }
    if (stage >= 16 && (!playStone(game, ...p.capture) || game.captures[BLACK] !== 2)) {
      throw new Error('劫材示例的黑方回提不合法。');
    }
    if (stage >= 17 && (!playStone(game, ...p.secondThreat) || getGroupInfo(game.board, ...p.threatened[0]).liberties.length !== 1)) {
      throw new Error('劫材示例的第二次打吃不合法。');
    }
    if (stage >= 18 && !playStone(game, ...p.recapture)) throw new Error('劫材示例的粘劫不合法。');
    return game;
  }

  function publishThreat(stage) {
    const game = useEditedPosition(makeThreatGame(stage));
    const p = points();
    const group = getGroupInfo(game.board, ...(stage === 14 || stage === 15 ? p.counterGroup[0] : p.threatened[0]));
    const selected = stage === 13 ? new Set([key(...p.recapture)])
      : stage === 16 ? new Set([key(...p.capture)])
      : new Set(group.stones.map(point => key(point.row, point.col)));
    if (stage === 18) selected.add(key(...p.recapture));
    setBoard({
      size, board: game.board, turn: game.turn, game, selected,
      liberties: stage === 13 || stage === 16 ? new Set() : new Set(group.liberties.map(point => key(point.row, point.col))),
      incorrect: null,
      highlights: { horizontal: null, vertical: null, border: false,
        intersections: new Set(), coordinates: new Set() }
    });
  }

  function threatDescription(stage) {
    const p = points();
    const take = coordinate(p.capture);
    const back = coordinate(p.recapture);
    const threat = coordinate(p.threat);
    const save = coordinate(p.save);
    switch (stage) {
      case 10: return `黑棋在 ${take} 提劫，白棋不能立即回提。观察右下角圈出的三颗黑棋，它们还有两口气。`;
      case 11: return `白棋在 ${threat} 打吃，三颗黑棋只剩 ${save} 一口气。如果黑方不理，白方下一手可以提掉它们，这就是一个劫材。`;
      case 12: return `黑方选择在 ${save} 长出，棋串又有了两口气，暂时避免被提。这一步是应劫。`;
      case 13: return `黑方应劫后，白棋可以在 ${back} 回提，劫争继续。棋串只是暂时脱离打吃，之后仍需关注它的安全。`;
      case 14: return `轮到黑方，黑棋先在 ${coordinate(p.counterThreat)} 打吃左下角两颗白棋，给白方出了一个劫材。`;
      case 15: return `白方在 ${coordinate(p.counterSave)} 长出应劫，让白棋串暂时脱离打吃。`;
      case 16: return `白方应劫后，黑方可以在 ${take} 回提，劫争继续。`;
      case 17: return `白方在 ${coordinate(p.secondThreat)} 打吃右下角的黑棋串，只剩 ${coordinate(p.remainingLiberty)} 一口气。黑方若在这里应劫，可以向外长出，暂时获得三口气。`;
      case 18: return `这次黑方不应劫，而是在 ${back} 粘住劫点。白方不能再从这里回提；右下角的黑棋仍只剩一口气，但白方不必马上提子，认识劫材的示例到此结束。`;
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
      case 2: return `白棋不能立即在 ${back} 回提：那样会立刻还原黑方提劫前的棋盘局面，这就是单劫规则。`;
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
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode && Number(button.dataset.index) === index));
    }
    for (const button of controls.querySelectorAll('[data-board-size]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.boardSize) === size));
    }
    controls.querySelector('[data-action="previous"]').disabled = mode !== 'demo' || step === 0;
    controls.querySelector('[data-action="next"]').disabled = mode !== 'demo' || step === demos[index].stages.length - 1;
    playButton.disabled = mode !== 'demo';
  }

  function showDemo() {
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

  function scheduleNext(token) {
    if (!playing || token !== sequence) return;
    if (step === demos[index].stages.length - 1) {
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

  function start() {
    if (mode !== 'demo') return;
    stop();
    if (step === demos[index].stages.length - 1) step = 0;
    playing = true;
    playButton.textContent = 'Ⅱ 暂停';
    narrate(showDemo());
  }

  function practicePrompt() {
    const p = points();
    if (index === 0) return '轮到黑方，请找出提劫的落点。';
    if (index === 1) return '轮到白方，请找出被单劫规则禁止立即回提的交叉点。';
    if (index === 2) return `轮到白方，不能立即回提。请在 ${coordinate(p.elsewhere)} 落子，示意先到别处下一手。`;
    return '双方在别处各下一手后，轮到白方，请找出本例中可以回提的交叉点。';
  }

  function showPractice() {
    complete = false;
    prompt.textContent = practicePrompt();
    publish(practices[index].stage);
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
    step = 0;
    complete = false;
    questionElement.replaceChildren();
    if (mode === 'demo') start();
    else if (mode === 'practice') showPractice();
    else if (mode === 'quiz') showQuiz();
    else {
      setBoard({ size, board: createEmptyBoard(size), turn: BLACK, selected: new Set(), liberties: new Set(), incorrect: null });
      prompt.textContent = '选择一道练习，观察提劫和回提。';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  for (const [id, items, itemMode] of [
    ['koDemos', bank?.demos || demos, 'demo'], ['koPractices', bank?.practices || practices, 'practice'],
    ['koQuizzes', bank?.quizzes || quizzes, 'quiz']
  ]) {
    items.forEach((item, itemIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item.label;
      button.dataset.mode = itemMode;
      button.dataset.index = itemIndex;
      button.addEventListener('click', () => select(itemMode, itemIndex));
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
    if (action === 'hint') {
      const hints = [
        '找出白棋最后一口气，黑棋占住它就能提子。',
        '找到刚被黑棋提走的白棋所在位置，想一想立即回提会不会重复局面。',
        `先不用回提，试着在 ${coordinate(points().elsewhere)} 落子。`,
        '观察只剩一口气的黑棋，想一想这次回提是否还会立即重复局面。'
      ];
      say(hints[index]);
    } else if (action === 'answer') {
      const practice = practices[index];
      step = 1;
      publish(practice.result);
      complete = true;
      say(`参考答案：${coordinate(points()[practice.target])}。${description(practice.result)}点击重置可以再试一次。`);
    }
  });

  speedValue.textContent = `${rate().toFixed(2)}x`;
  return {
    enter() {
      size = 9;
      select('none');
      if (bankError) setFeedback(bankError, 'error');
    },
    leave: stop,
    handlePoint(row, col) {
      if (mode !== 'practice' || complete) return;
      const practice = practices[index];
      const target = points()[practice.target];
      if (row !== target[0] || col !== target[1]) {
        publish(practice.stage, { wrong: key(row, col) });
        say('这不是本题要求的位置。请结合题目和棋盘再找一找。', 'error');
        return;
      }
      step = 1;
      publish(practice.result);
      complete = true;
      say(`答对了！${coordinate(target)}。${description(practice.result)}`, 'success');
    }
  };
}
