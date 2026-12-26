import { quizNarration } from './quiz-narration.mjs';
import {
  BOARD_SIZES, BLACK, WHITE, calculateAreaScore, createEmptyBoard, createGame,
  finishScoring, getAreaOwnership, getGroupInfo, passTurn, playStone
} from '../core.mjs';
import { defaultKomi, KOMI_OPTIONS, loadGoSettings, populateKomiOptions, saveGoSettings } from '../settings.mjs';
import { createKoStartingGame } from './ko-lesson.mjs';
import { createScoreExampleBoard } from './score-lesson.mjs';

const allScenarios = [
  { id: 'capture', label: '观察气、提子与轮流', exercise: '提子后轮流落子', actions: ['capture', 'reply'] },
  { id: 'suicide', label: '禁入点与合法落子', exercise: '辨认禁入点', actions: ['suicide', 'legal'] },
  { id: 'ko', label: '提劫与隔手回提', exercise: '判断回提时机', actions: ['koBlocked', 'elsewhere', 'response', 'recapture'] },
  { id: 'finish', label: '停着、数子与胜负', exercise: '从停着到数子', actions: ['pass', 'pass', 'confirm'] }
];

const allQuizzes = [
  {
    label: '先看气', scenario: 'capture', step: 0, focus: 'capture',
    question: '白棋只剩一口气，黑方占住这口气会怎样？',
    answers: ['白棋被提走', '白棋继续留在棋盘上'], correct: 0,
    explanation: '一整串棋的最后一口气被占住后，这串棋被提走。'
  },
  {
    label: '禁入点', scenario: 'suicide', step: 0, focus: 'suicide',
    question: '黑棋下在圈出的空点既无气又不能提子，能这样下吗？',
    answers: ['可以，任何空点都能下', '不能，这是禁入点'], correct: 1,
    explanation: '在本系统规则中，不能下出无气且没有提掉对方棋子的着法。'
  },
  {
    label: '立即回提', scenario: 'ko', step: 0, focus: 'koBlocked',
    question: '黑棋刚提劫，白棋能立即在圈出的点回提吗？',
    answers: ['不能，会立即还原上一手之前的局面', '可以，只要能提子就行'], correct: 0,
    explanation: '单劫不能立即回提；双方在别处落子后还要重新检查是否合法。'
  },
  {
    label: '连续停着', scenario: 'finish', step: 2,
    question: '双方连续停着后，可以直接忽略死活并宣布结果吗？',
    answers: ['可以，立即结束并忽略死活', '不可以，先确认死活和数子结果'], correct: 1,
    explanation: '双方连续停着后先进入数子；有死活争议时可恢复对弈。'
  },
  {
    label: '数子与提子', scenario: 'finish', step: 2,
    question: '本系统按面积数子时，已经提掉的棋子还要另外加分吗？',
    answers: ['不用另加', '需要再加一次'], correct: 0,
    explanation: '面积数子统计棋子和单方包围的空点，不再另外加提子数。'
  }
];

const key = (row, col) => `${row},${col}`;

export function createPracticeLesson({ setBoard, setFeedback: reportFeedback, course = 'basic' }) {
  if (!['basic', 'ko'].includes(course)) throw new Error('未知的综合练习课程。');
  const scenarios = allScenarios.filter(item => (item.id === 'ko') === (course === 'ko'));
  const quizzes = allQuizzes.filter(item => (item.scenario === 'ko') === (course === 'ko'));
  const prefix = course === 'ko' ? 'koReview' : 'practice';
  const content = document.getElementById(`${prefix}Content`);
  const controls = document.getElementById(`${prefix}Controls`);
  const prompt = document.getElementById(`${prefix}Prompt`);
  const questionElement = document.getElementById(`${prefix}Question`);
  const summary = document.getElementById(`${prefix}Summary`);
  const playButton = controls.querySelector('[data-action="play"]');
  controls.addEventListener('go-pause-lesson', stop);
  const voiceButton = controls.querySelector('[data-action="voice"]');
  const speed = controls.querySelector('[data-setting="speed"]');
  const volume = controls.querySelector('[data-setting="volume"]');
  const speedValue = controls.querySelector('[data-speed-value]');
  const sizeSelect = controls.querySelector('[data-setting="board-size"]');
  const komiSelect = controls.querySelector('[data-setting="komi"]');
  let size = 9;
  let komi = defaultKomi(size);
  let mode = 'none';
  let index = 0;
  let step = 0;
  let game;
  let invalidPoint = null;
  let complete = false;
  let playing = false;
  let voice = true;
  let sequence = 0;
  let timer = null;
  let activeSpeech = null;
  let storageWarning = false;
  populateKomiOptions(komiSelect);

  function setFeedback(text, state = '') {
    reportFeedback(`${text}${storageWarning ? '（设置未能保存到其他页面。）' : ''}`, state);
  }

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function point(action) {
    const middle = Math.floor(size / 2);
    switch (action) {
      case 'capture': return [middle + 1, middle];
      case 'reply':
      case 'legal': return [0, 0];
      case 'suicide': return [middle, middle];
      case 'koBlocked':
      case 'recapture': return [1, 1];
      case 'elsewhere': return [size - 3, size - 3];
      case 'response': return [size - 3, size - 4];
      default: return null;
    }
  }

  function coordinate([row, col]) {
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function makeGame(id) {
    if (id === 'ko') {
      const state = createKoStartingGame(size);
      if (!playStone(state, 2, 1) || state.captures[BLACK] !== 1) throw new Error('综合练习的提劫局面无效。');
      return state;
    }
    if (id === 'finish') return createGame(size, { board: createScoreExampleBoard(size), turn: BLACK });
    const board = createEmptyBoard(size);
    const middle = Math.floor(size / 2);
    if (id === 'capture') {
      board[middle][middle] = WHITE;
      for (const [row, col] of [[middle - 1, middle], [middle, middle - 1], [middle, middle + 1]]) board[row][col] = BLACK;
    } else if (id === 'suicide') {
      for (const [row, col] of [[middle - 1, middle], [middle + 1, middle], [middle, middle - 1], [middle, middle + 1]]) board[row][col] = WHITE;
    } else throw new Error('未知的综合练习局面。');
    return createGame(size, { board, turn: BLACK });
  }

  function apply(state, action, chosenPoint = point(action)) {
    if (action === 'suicide' || action === 'koBlocked') {
      if (playStone(state, ...chosenPoint)) throw new Error('综合练习中的禁着示例不应合法。');
      invalidPoint = key(...chosenPoint);
      return;
    }
    invalidPoint = null;
    if (action === 'pass') {
      if (!passTurn(state)) throw new Error('综合练习的停着不合法。');
    } else if (action === 'confirm') {
      if (!finishScoring(state)) throw new Error('综合练习不能确认数子结果。');
    } else {
      if (!playStone(state, ...chosenPoint)) throw new Error(`综合练习的落子不合法：${action}。`);
      if (action === 'capture' && state.captures[BLACK] !== 1) throw new Error('综合练习的提子结果不正确。');
      if (action === 'recapture' && state.captures[WHITE] !== 1) throw new Error('综合练习的回提结果不正确。');
    }
  }

  function scoreText(state) {
    const score = calculateAreaScore(state.board, size, new Set(), komi);
    const result = score.winner ? `${score.winner === BLACK ? '黑' : '白'}方胜 ${score.difference} 目` : '和棋';
    return `黑 ${score.blackArea}，白 ${score.whiteArea} + ${komi} 贴目 = ${score.whiteScore}；中立 ${score.neutralPoints} 点。${result}。`;
  }

  function publish(state, { wrong = null, focus = null, showLiberties = false } = {}) {
    const selected = new Set();
    const liberties = new Set();
    const territory = new Map();
    if (state.scoring || state.finished) {
      const ownership = getAreaOwnership(state.board, size);
      for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
          if (!state.board[row][col]) territory.set(key(row, col), ownership[row][col]);
        }
      }
    }
    if (state.lastMove && !state.lastMove.pass) selected.add(key(state.lastMove.row, state.lastMove.col));
    if (showLiberties) {
      const middle = Math.floor(size / 2);
      const group = getGroupInfo(state.board, middle, middle);
      for (const stone of group.stones) selected.add(key(stone.row, stone.col));
      for (const liberty of group.liberties) liberties.add(key(liberty.row, liberty.col));
    }
    setBoard({
      size, board: state.board, turn: state.turn, game: state, scoring: state.scoring, finished: state.finished,
      selected, liberties, territory, incorrect: wrong || invalidPoint,
      incorrectDescription: wrong ? '选择错误' : '此处禁止落子',
      highlights: { horizontal: null, vertical: null, border: false, intersections: focus ? new Set([key(...focus)]) : new Set(), coordinates: new Set() }
    });
    summary.hidden = !state.scoring && !state.finished;
    if (!summary.hidden) summary.textContent = `${state.finished ? '模拟结果已确认。' : '数子示意，假设双方已确认死活。'}${scoreText(state)}`;
  }

  function actionText(action) {
    const target = point(action);
    switch (action) {
      case 'capture': return `黑方在 ${coordinate(target)} 占住白棋最后一口气，提走白棋。`;
      case 'reply': return `接下来白方在 ${coordinate(target)} 落子，双方轮流行棋。`;
      case 'suicide': return `${coordinate(target)} 没有气，也不能提子，是黑方的禁入点。`;
      case 'legal': return '黑方改在有气的空点落子，这手合法。';
      case 'koBlocked': return `白方不能立即在 ${coordinate(target)} 回提，否则会立即还原局面。`;
      case 'elsewhere': return `白方先在别处 ${coordinate(target)} 落子；这里只演示隔手，不判断是否为有效劫材。`;
      case 'response': return `黑方在别处 ${coordinate(target)} 落子，局面继续变化。`;
      case 'recapture': return `白方现在可以在 ${coordinate(target)} 合法回提，提走一颗黑棋。`;
      case 'pass': return '一方停着一次，把行棋权交给对方。';
      case 'confirm': return '假设双方已确认死活和数子结果，确认后模拟结束。';
      default: throw new Error('未知的综合练习操作。');
    }
  }

  function practiceText() {
    const scenario = scenarios[index];
    const action = scenario.actions[step];
    switch (action) {
      case 'capture': return '轮到黑方，请找出白棋最后一口气，落子提掉它。';
      case 'reply': return `轮到白方，请在 ${coordinate(point(action))} 落子，继续轮流行棋。`;
      case 'suicide': return '轮到黑方，请点击四颗白棋围住的禁入点，不实际落子。';
      case 'legal': return '禁入点不能下，请为黑方选择一个有气的合法空点落子。';
      case 'koBlocked': return '黑方刚提劫，请点击白方不能立即回提的点，不实际落子。';
      case 'elsewhere': return `请让白方先在别处 ${coordinate(point(action))} 落子。`;
      case 'response': return `请让黑方在别处 ${coordinate(point(action))} 落子。`;
      case 'recapture': return '双方在别处各下一手后，请让白方回提。';
      case 'pass': return '假设双方认为不必继续落子，请点击“停着”。';
      case 'confirm': return '假设双方已确认死活和数子结果，请点击“确认结束（模拟）”。';
      default: throw new Error('未知的综合练习步骤。');
    }
  }

  function description(id, stage, state) {
    const scenario = scenarios.find(item => item.id === id);
    if (stage === 0) {
      if (id === 'capture') return '观察圈出的白棋：它只剩一口气。轮到黑方，想一想最后一口气在哪里。';
      if (id === 'suicide') return '轮到黑方。观察四颗白棋围住的空点：如果落在那里，棋子还有气吗？';
      if (id === 'ko') return '黑方刚提劫，轮到白方。先判断白方能否立即回提，再观察双方隔手落子。';
      return '假设双方已经认为不必再落子。';
    }
    const action = scenario.actions[stage - 1];
    if (id === 'finish' && stage === 2) return `双方连续停着，进入数子阶段。假设双方已确认死活，按所选贴目计算：${scoreText(state)}`;
    if (id === 'finish' && stage === 3) return `${actionText(action)}${scoreText(state)}`;
    return actionText(action);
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
    sizeSelect.value = String(size);
    komiSelect.value = String(komi);
    controls.querySelector('[data-action="previous"]').disabled = mode !== 'demo' || step === 0;
    controls.querySelector('[data-action="next"]').disabled = mode !== 'demo' || step === demoLastStep();
    playButton.disabled = mode !== 'demo';
    const expected = mode === 'practice' && !complete ? scenarios[index].actions[step] : null;
    controls.querySelector('[data-action="pass"]').disabled = expected !== 'pass';
    controls.querySelector('[data-action="confirm"]').disabled = expected !== 'confirm';
  }

  function demoLastStep() {
    return scenarios[index].actions.length + (scenarios[index].id === 'ko' ? 1 : 0);
  }

  function stageGame(scenario, stage) {
    const state = makeGame(scenario.id);
    invalidPoint = null;
    for (let actionIndex = 0; actionIndex < stage; actionIndex += 1) apply(state, scenario.actions[actionIndex]);
    return state;
  }

  function showDemo() {
    const scenario = scenarios[index];
    const beforeKoCapture = scenario.id === 'ko' && step === 0;
    const scenarioStep = step - (scenario.id === 'ko' ? 1 : 0);
    const state = beforeKoCapture ? createKoStartingGame(size) : stageGame(scenario, scenarioStep);
    if (beforeKoCapture) invalidPoint = null;
    const focus = step === 0 && scenario.id === 'suicide' ? point('suicide') : null;
    publish(state, { focus, showLiberties: scenario.id === 'capture' && step === 0 });
    const text = beforeKoCapture
      ? '轮到黑方。观察左上角的白棋，黑方可以占住它最后一口气，提走一子。'
      : scenario.id === 'ko' && step === 1
        ? `黑方在 ${coordinate([2, 1])} 提劫，轮到白方。想一想白方能否立即回提。`
        : description(scenario.id, scenarioStep, state);
    setFeedback(`${step + 1} / ${demoLastStep() + 1}：${text}`);
    updateButtons();
    return text;
  }

  function scheduleNext(token) {
    if (!playing || token !== sequence) return;
    if (step === demoLastStep()) {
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
    if (step === demoLastStep()) step = 0;
    playing = true;
    playButton.textContent = 'Ⅱ 暂停';
    narrate(showDemo());
  }

  function showPractice() {
    game = makeGame(scenarios[index].id);
    invalidPoint = null;
    complete = false;
    prompt.textContent = practiceText();
    publish(game);
    say(prompt.textContent);
    updateButtons();
  }

  function showQuiz() {
    const quiz = quizzes[index];
    const scenario = scenarios.find(item => item.id === quiz.scenario);
    const state = stageGame(scenario, quiz.step);
    publish(state, { focus: quiz.focus ? point(quiz.focus) : null, showLiberties: quiz.scenario === 'capture' });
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
        publish(state, { focus: quiz.focus ? point(quiz.focus) : null, showLiberties: quiz.scenario === 'capture' });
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
    if (mode === 'demo') start();
    else if (mode === 'practice') showPractice();
    else if (mode === 'quiz') showQuiz();
    else {
      setBoard({ size, board: createEmptyBoard(size), turn: BLACK });
      summary.hidden = true;
      prompt.textContent = '选择一道综合练习，按步骤操作。';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  function completeAction(action, chosenPoint = point(action)) {
    if (mode !== 'practice' || complete || scenarios[index].actions[step] !== action) return;
    apply(game, action, chosenPoint);
    step += 1;
    complete = step === scenarios[index].actions.length;
    publish(game);
    const explanation = description(scenarios[index].id, step, game);
    if (complete) {
      prompt.textContent = '练习完成。点击重置可以再试一次。';
      say(`答对了！${explanation}`, 'success');
    } else {
      prompt.textContent = practiceText();
      say(`${explanation}${prompt.textContent}`, 'success');
    }
    updateButtons();
  }

  for (const [id, items, itemMode] of [
    [`${prefix}Demos`, scenarios, 'demo'], [`${prefix}Exercises`, scenarios, 'practice'], [`${prefix}Quizzes`, quizzes, 'quiz']
  ]) {
    items.forEach((item, itemIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = itemMode === 'practice' ? item.exercise : item.label;
      button.dataset.mode = itemMode;
      button.dataset.index = itemIndex;
      button.addEventListener('click', () => select(itemMode, itemIndex));
      document.getElementById(id).append(button);
    });
  }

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
      if (next < 0 || next > demoLastStep()) return;
      stop();
      step = next;
      narrate(showDemo());
    } else if (action === 'voice') {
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
    } else if (action === 'pass' || action === 'confirm') completeAction(action);
  });

  sizeSelect.addEventListener('change', () => {
    const nextSize = Number(sizeSelect.value);
    if (!BOARD_SIZES.includes(nextSize)) throw new Error('不支持的棋盘尺寸。');
    if (nextSize === size) return;
    size = nextSize;
    komi = defaultKomi(size);
    storageWarning = !saveGoSettings(size, komi);
    select(mode, index);
  });
  komiSelect.addEventListener('change', () => {
    const value = Number(komiSelect.value);
    if (!KOMI_OPTIONS.includes(value)) throw new Error('不支持的贴目设置。');
    if (value === komi) return;
    komi = value;
    storageWarning = !saveGoSettings(size, komi);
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
    if (action === 'hint') {
      if (complete) {
        say('练习已完成。点击重置可以再试一次。');
        return;
      }
      const expected = scenarios[index].actions[step];
      const target = point(expected);
      const hint = target ? `看看 ${coordinate(target)}。` : practiceText();
      say(`提示：${hint}`);
    } else if (action === 'answer') {
      if (complete) {
        say('练习已完成。点击重置可以再试一次。');
        return;
      }
      const explanations = [];
      while (step < scenarios[index].actions.length) {
        const expected = scenarios[index].actions[step];
        apply(game, expected);
        step += 1;
        explanations.push(description(scenarios[index].id, step, game));
      }
      complete = true;
      prompt.textContent = '练习完成。点击重置可以再试一次。';
      publish(game);
      say(`参考答案：${explanations.join('')}`);
      updateButtons();
    }
  });

  speedValue.textContent = `${rate().toFixed(2)}x`;
  return {
    enter({ boardSize } = {}) {
      ({ size, komi } = loadGoSettings());
      if (boardSize !== undefined) {
        if (!BOARD_SIZES.includes(boardSize)) throw new Error('不支持的棋盘尺寸。');
        size = boardSize;
        komi = defaultKomi(size);
      }
      storageWarning = false;
      select('none');
    },
    leave: stop,
    getSettings: () => ({ size, komi }),
    handlePoint(row, col) {
      if (mode !== 'practice' || complete) return;
      const action = scenarios[index].actions[step];
      const target = point(action);
      if (!target || (action !== 'legal' && key(row, col) !== key(...target))) {
        publish(game, { wrong: key(row, col) });
        say(`再想一想。${practiceText()}`, 'error');
        return;
      }
      if (action === 'legal') {
        const probe = createGame(size, { board: game.board, turn: game.turn });
        if (!playStone(probe, row, col)) {
          publish(game, { wrong: key(row, col) });
          say('这个点不能落子。请选择一个有气的合法空点。', 'error');
          return;
        }
      }
      completeAction(action, [row, col]);
    }
  };
}
