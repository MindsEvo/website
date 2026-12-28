import { quizNarration } from './quiz-narration.mjs';
import { BLACK, WHITE, createEmptyBoard, createGame, getGroupInfo, passTurn, playStone } from '../core.mjs';
import metadata from './capture-bank.mjs';
import { libertyPosition } from './liberties-schema.mjs';
import { loadStoredLibertiesBank } from './liberties-storage.mjs';
import { libertyExerciseName, libertyExplanation } from './liberties-directory.mjs';
import { validateCaptureBank } from './capture-schema.mjs';
import { atariCourse, absoluteShapePoint, makeShapeGame, shapeTacticalCandidates } from './shape-study-lesson.mjs?v=capture-atari-1';

let bank;
let bankError = '';
try {
  bank = await loadStoredLibertiesBank(metadata, new URL('./capture-bank.mjs', import.meta.url), validateCaptureBank);
} catch (error) {
  bankError = `题库加载失败：${error.message}`;
}

const quizExamples = [
  {
    label: '中央提一子', anchor: 'center',
    stones: [[0, 0, WHITE], [-1, 0, BLACK], [0, -1, BLACK], [0, 1, BLACK]],
    target: [0, 0], move: [1, 0], count: 1
  },
  {
    label: '边上提一子', anchor: 'top',
    stones: [[0, 0, WHITE], [0, 1, BLACK], [1, 0, BLACK]],
    target: [0, 0], move: [0, -1], count: 1
  },
  {
    label: '角上提一子', anchor: 'corner',
    stones: [[0, 0, WHITE], [0, 1, BLACK]],
    target: [0, 0], move: [1, 0], count: 1
  },
  {
    label: '提两子棋串', anchor: 'center',
    stones: [[0, 0, WHITE], [0, 1, WHITE], [-1, 0, BLACK], [-1, 1, BLACK], [0, -1, BLACK], [1, 0, BLACK], [1, 1, BLACK]],
    target: [0, 0], move: [0, 2], count: 2
  }
];

const quizzes = [
  {
    label: '什么时候提子', example: 0,
    question: '什么时候可以把对方棋子提走？',
    answers: ['占住它最后一口气之后', '只要棋子被碰到', '它还有一口气时'],
    correct: 0, explanation: '占住对方棋串最后一口气，这串棋子就被提走。'
  },
  {
    label: '提走几颗', example: 3,
    question: '黑棋占住白棋串的最后一口气后，会提走几颗白棋？',
    answers: ['只提走一颗', '整串两颗都提走', '一颗也不提'],
    correct: 1, explanation: '这两颗白棋上下左右相连，共享气；失去最后一口气时，整串两颗一起提走。'
  },
  {
    label: '角上的提子', example: 2,
    question: '角上的白棋只有一口气，黑棋占住这口气后会怎样？',
    answers: ['白棋被提走', '棋盘外还有气，白棋留在原处'],
    correct: 0, explanation: '棋盘外没有交叉点。黑棋占住最后一口气后，角上的白棋被提走。'
  },
  {
    label: '什么是叫吃', example: 0,
    question: '图中白棋只剩一口气，它现在已经被提走了吗？',
    answers: ['还没有，它现在被叫吃', '已经被提走了'],
    correct: 0, explanation: '只剩一口气叫被叫吃；黑棋占住最后一口气后，白棋才会被提走。'
  },
  {
    label: '边上的提子', example: 1,
    question: '边上的白棋只剩一口气，黑棋占住这口气后会怎样？',
    answers: ['白棋被提走', '棋盘外还有气，白棋留在原处'],
    correct: 0, explanation: '棋盘外没有交叉点，白棋失去最后一口气后被提走。'
  }
];
const quizGroups = [[0, 3], [4, 2], [1]];
const atariPractices = [[0, 4], [], [], [5]];
const atariQuizzes = [[0, 1, 2], [], [], [5]];

const key = (row, col) => `${row},${col}`;

export function createCaptureLesson({ setBoard, setFeedback, lessonBank = bank }) {
  const { demos = [], practices = [] } = lessonBank || {};
  const groups = demos.length ? [...demos.map((demo, captureIndex) => ({ label: demo.label, captureIndex })),
    { label: atariCourse.demos[4].label, atariIndex: 4 }] : [];
  const content = document.getElementById('captureContent');
  const controls = document.getElementById('captureControls');
  const questionElement = document.getElementById('captureQuestion');
  const prompt = document.getElementById('capturePracticePrompt');
  const examplePicker = document.getElementById('captureExamplePicker');
  const exampleSelect = document.getElementById('capturePracticeExample');
  const quizPicker = document.getElementById('captureQuizPicker');
  const quizSelect = document.getElementById('captureQuizExample');
  const practiceNavigation = document.getElementById('capturePracticeNavigation');
  const previousExercise = document.getElementById('capturePreviousExercise');
  const nextExercise = document.getElementById('captureNextExercise');
  const materials = document.getElementById('captureMaterials');
  const explanation = document.getElementById('captureExplanation');
  const showMaterials = document.getElementById('captureShowMaterials');
  const recordPrevious = document.getElementById('captureRecordPrevious');
  const recordNext = document.getElementById('captureRecordNext');
  const recordPlay = document.getElementById('captureRecordPlay');
  const recordStatus = document.getElementById('captureRecordStatus');
  const playButton = controls.querySelector('[data-action="play"]');
  controls.addEventListener('go-pause-lesson', stop);
  const voiceButton = controls.querySelector('[data-action="voice"]');
  const speed = controls.querySelector('[data-setting="speed"]');
  const volume = controls.querySelector('[data-setting="volume"]');
  const speedValue = controls.querySelector('[data-speed-value]');
  let size = 9;
  let mode = 'none';
  let index = 0;
  let exampleIndex = 0;
  let step = 0;
  let game;
  let complete = false;
  let playing = false;
  let voice = true;
  let sequence = 0;
  let timer = null;
  let activeSpeech = null;
  let recordStep = 0;
  let recordTimer = null;
  let recordPlaying = false;

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function position(example) {
    if (example.solutions || example.pendingTargets) {
      return { board: libertyPosition(example, size).board,
        ...(example.pendingTargets?.includes(size) ? {} : example.solutions?.[size]) };
    }
    const middle = Math.floor(size / 2);
    const baseRow = example.anchor === 'center' ? middle : 0;
    const baseCol = example.anchor === 'corner' ? 0 : middle;
    const board = createEmptyBoard(size);
    for (const [row, col, color] of example.stones) board[baseRow + row][baseCol + col] = color;
    const [targetRow, targetCol] = example.target;
    const [moveRow, moveCol] = example.move;
    return { board, target: [baseRow + targetRow, baseCol + targetCol], move: [baseRow + moveRow, baseCol + moveCol], count: example.count };
  }

  function coordinate([row, col]) {
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function drawOpenPlay(target, wrong = null) {
    const stones = game.board[target[0]][target[1]] === WHITE ? getGroupInfo(game.board, ...target).stones : [];
    setBoard({
      size, board: game.board, turn: game.turn, game,
      selected: new Set(stones.map(point => key(point.row, point.col))),
      liberties: new Set(), incorrect: wrong
    });
  }

  function publish(example, after = false, wrong = null, reveal = false) {
    const layout = position(example);
    if (!layout.target || !layout.move) {
      setBoard({ size, board: layout.board, turn: BLACK, selected: new Set(), liberties: new Set(), incorrect: null });
      return layout;
    }
    const group = getGroupInfo(layout.board, ...layout.target);
    const currentGame = createGame(size, { board: layout.board });
    if (after && !playStone(currentGame, ...layout.move)) throw new Error('提子示例落子不合法。');
    const captured = currentGame.captures[BLACK];
    if (after && captured !== layout.count) throw new Error('提子示例的提子数量不正确。');
    const marked = after ? [key(...layout.move)] : group.stones.map(point => key(point.row, point.col));
    setBoard({
      size, board: currentGame.board, turn: currentGame.turn, game: currentGame,
      selected: new Set(marked),
      liberties: reveal && !after ? new Set(group.liberties.map(point => key(point.row, point.col))) : new Set(),
      incorrect: wrong
    });
    return layout;
  }

  function drawAtari(item, state, { wrong = null, focus = [], liberties = item.liberties } = {}) {
    const shape = atariCourse.shapes[item.shape];
    const seeds = item.allGroups ? shape.seeds : [shape.seed];
    const groups = seeds.map(seed => getGroupInfo(state.board, ...absoluteShapePoint(shape, size, seed)));
    setBoard({
      size, board: state.board, turn: state.turn, game: state,
      selected: new Set(groups.flatMap(group => group.stones.map(({ row, col }) => key(row, col)))),
      liberties: new Set(liberties ? groups.flatMap(group => group.liberties.map(({ row, col }) => key(row, col))) : []),
      focus: new Set(focus.map(({ row, col }) => key(row, col))), incorrect: wrong
    });
  }

  function atariGame(item) {
    return makeShapeGame(atariCourse.shapes[item.shape], size, item.surround, item.moves, item.turn);
  }

  function atariTargets(item, state) {
    const shape = atariCourse.shapes[item.shape];
    return shapeTacticalCandidates(item, shape, state, size);
  }

  function stop() {
    stopRecord();
    playing = false;
    sequence += 1;
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    activeSpeech = null;
    playButton.textContent = '▶ 播放';
  }

  function stopRecord() {
    recordPlaying = false;
    if (recordTimer !== null) window.clearTimeout(recordTimer);
    recordTimer = null;
    recordPlay.textContent = '▶ 播放棋谱';
  }

  function practiceChoices(group) {
    const groups = [[0], [1, 2], [3, ...practices.slice(4).map((_, i) => i + 4)]];
    const choices = (groups[group] || []).flatMap(bankIndex => {
      const practice = practices[bankIndex];
      if (!practice) return [];
      return (practice.examples || [practice]).map((item, choiceIndex) => ({
        item, hint: practice.hint, bankIndex, number: item.number ?? choiceIndex + 1,
        label: libertyExerciseName(practice.label, choiceIndex, 'L2', item.number)
      }));
    });
    for (const entry of atariPractices[group] || []) {
      const item = atariCourse.practices[entry];
      choices.push({ item, tactical: true, label: item.label });
    }
    return choices;
  }

  function selectedChoice() {
    return practiceChoices(index)[exampleIndex];
  }

  function selectedPractice() {
    return selectedChoice().item;
  }

  function quizChoices(group) {
    return [
      ...(quizGroups[group] || []).map(quizIndex => ({ quiz: quizzes[quizIndex] })),
      ...(atariQuizzes[group] || []).map(quizIndex => ({ quiz: atariCourse.quizzes[quizIndex], tactical: true }))
    ];
  }

  function currentMaterial() {
    return mode === 'demo' ? demos[index].steps[Math.floor(step / 2)] : selectedPractice();
  }

  function drawRecord() {
    const item = currentMaterial();
    const record = item.records?.[size];
    if (!record) return;
    const state = createGame(size, { board: libertyPosition(item, size).board, turn: record.turn });
    for (const move of record.moves.slice(0, recordStep)) {
      if (!(move.pass ? passTurn(state) : playStone(state, move.row, move.col))) throw new Error('棋谱包含非法着法。');
    }
    setBoard({ size, board: state.board, turn: state.turn, game: state, selected: new Set(), liberties: new Set(), incorrect: null });
    recordStatus.textContent = `棋谱 ${recordStep} / ${record.moves.length} 手`;
    recordPrevious.disabled = recordStep === 0;
    recordNext.disabled = recordStep === record.moves.length;
  }

  function showRecord() {
    stop();
    const item = currentMaterial();
    const record = item.records?.[size];
    materials.hidden = false;
    explanation.textContent = libertyExplanation(item, size) || '暂无解说。';
    recordStep = 0;
    recordPrevious.disabled = true;
    recordNext.disabled = !record;
    recordPlay.disabled = !record;
    recordStatus.textContent = record ? `棋谱 0 / ${record.moves.length} 手` : '本题暂无棋谱。';
  }

  function advanceRecord() {
    const record = currentMaterial().records?.[size];
    if (!record || recordStep >= record.moves.length) { stopRecord(); return; }
    recordStep += 1;
    drawRecord();
    if (recordStep === record.moves.length) stopRecord();
    else if (recordPlaying) recordTimer = window.setTimeout(advanceRecord, 900 / rate());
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

  function demoLength() {
    const group = groups[index];
    return (group.captureIndex === undefined ? 0 : demos[group.captureIndex].steps.length * 2)
      + (index === 0 ? atariCourse.demos[0].steps.length
        : group.atariIndex === undefined ? 0 : atariCourse.demos[group.atariIndex].steps.length);
  }

  function updateButtons() {
    for (const button of content.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode && Number(button.dataset.index) === index));
    }
    for (const button of controls.querySelectorAll('[data-board-size]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.boardSize) === size));
    }
    controls.querySelector('[data-action="previous"]').disabled = mode !== 'demo' || step === 0;
    controls.querySelector('[data-action="next"]').disabled = mode !== 'demo' || step === demoLength() - 1;
    playButton.disabled = mode !== 'demo';
  }

  function showDemo() {
    const group = groups[index];
    const captureLength = group.captureIndex === undefined ? 0 : demos[group.captureIndex].steps.length * 2;
    if (step >= captureLength) {
      const item = atariCourse.demos[index === 0 ? 0 : group.atariIndex].steps[step - captureLength];
      const state = atariGame(item);
      const focus = item.focusMove && state.lastMove ? [state.lastMove] : [];
      const text = index === 0 && step === captureLength ? `换一个局面。${item.text}` : item.text;
      drawAtari(item, state, { focus });
      materials.hidden = true;
      showMaterials.hidden = true;
      setFeedback(`${step + 1} / ${demoLength()}：${text}`);
      updateButtons();
      return text;
    }
    showMaterials.hidden = false;
    const example = demos[group.captureIndex].steps[Math.floor(step / 2)];
    const after = step % 2 === 1;
    materials.hidden = true;
    const layout = publish(example, after, null, true);
    if (!layout.target || !layout.move) {
      setFeedback('当前局面尚未配置可用的教学目标，暂不能演示。', 'error');
      updateButtons();
      return '';
    }
    const text = after
      ? `黑棋落在 ${coordinate(layout.move)}，占住最后一口气，提走了 ${layout.count} 颗白棋，简称气尽提子`
      : `观察圈出的白棋${layout.count > 1 ? '串' : ''}：只剩 ${coordinate(layout.move)} 一口气，任何一个只剩一口气的棋串， 就是被叫吃`;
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
    if (!text) { stop(); return; }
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
    const example = selectedPractice();
    if (selectedChoice().tactical) {
      game = atariGame(example);
      complete = false;
      if (!atariTargets(example, game).length) throw new Error('打吃练习缺少答案。');
      drawAtari(example, game);
      prompt.textContent = example.prompt;
      say(prompt.textContent);
      updateButtons();
      return;
    }
    const layout = position(example);
    game = createGame(size, { board: layout.board });
    complete = false;
    prompt.textContent = !layout.target ? '当前局面尚未配置可用的教学目标，暂不能练习。'
      : layout.mode === 'play' ? '请用人机模式，执黑提走圈出的白棋。'
        : '轮到黑方，请找出白棋串的最后一口气并提子。';
    if (layout.mode === 'play') drawOpenPlay(layout.target);
    else publish(example);
    say(prompt.textContent, layout.target ? '' : 'error');
    updateButtons();
  }

  function showQuiz() {
    const { quiz, tactical } = quizChoices(index)[exampleIndex];
    const example = tactical ? null : quizExamples[quiz.example];
    if (tactical) drawAtari(quiz, atariGame(quiz));
    else publish(example);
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
        const layout = tactical ? null : publish(example, true);
        say(`${correct ? '答对了！' : '再想一想。'}${quiz.explanation}${layout ? `黑棋落在 ${coordinate(layout.move)}。` : ''}`, correct ? 'success' : 'error');
        if (correct) for (const option of questionElement.querySelectorAll('button')) option.disabled = true;
      });
      questionElement.append(button);
    });
    say('请选择一个答案。', '', quizNarration(question.textContent, quiz.answers));
    updateButtons();
  }

  function select(nextMode, nextIndex = 0, nextExampleIndex = 0) {
    stop();
    mode = nextMode;
    index = nextIndex;
    exampleIndex = nextExampleIndex;
    step = 0;
    complete = false;
    materials.hidden = true;
    showMaterials.hidden = mode !== 'demo';
    const choices = mode === 'practice' ? practiceChoices(index) : [];
    examplePicker.hidden = choices.length < 2;
    practiceNavigation.hidden = choices.length < 2;
    exampleSelect.replaceChildren();
    choices.forEach((example, i) => {
      const option = document.createElement('option');
      option.value = String(i);
      if (!example.tactical) {
        option.dataset.bankIndex = String(example.bankIndex);
        option.dataset.positionNumber = String(example.number);
      }
      option.textContent = example.label;
      exampleSelect.append(option);
    });
    if (choices.length) exampleSelect.value = String(exampleIndex);
    previousExercise.disabled = exampleIndex === 0;
    nextExercise.disabled = exampleIndex >= choices.length - 1;
    const choicesForQuiz = mode === 'quiz' ? quizChoices(index) : [];
    quizPicker.hidden = choicesForQuiz.length < 2;
    quizSelect.replaceChildren();
    choicesForQuiz.forEach(({ quiz }, i) => {
      const option = document.createElement('option');
      option.value = String(i);
      option.textContent = `${String(i + 1).padStart(2, '0')} ${quiz.label}`;
      quizSelect.append(option);
    });
    if (choicesForQuiz.length) quizSelect.value = String(exampleIndex);
    questionElement.replaceChildren();
    if (mode === 'demo') start();
    else if (mode === 'practice') showPractice();
    else if (mode === 'quiz') showQuiz();
    else {
      setBoard({ size, board: createEmptyBoard(size), turn: BLACK, selected: new Set(), liberties: new Set(), incorrect: null });
      prompt.textContent = '选择一道练习，找出提子的一手。';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  for (const [id, itemMode] of [
    ['captureDemos', 'demo'], ['capturePractices', 'practice'], ['captureQuizzes', 'quiz']
  ]) {
    groups.forEach((item, itemIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item.label;
      button.dataset.mode = itemMode;
      button.dataset.index = itemIndex;
      if (itemMode === 'practice' && !practiceChoices(itemIndex).length) button.disabled = true;
      if (itemMode === 'quiz' && !quizChoices(itemIndex).length) button.disabled = true;
      if (itemIndex >= demos.length) button.dataset.pendingExcluded = 'true';
      button.addEventListener('click', () => select(itemMode, itemIndex));
      document.getElementById(id).append(button);
    });
  }

  controls.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.boardSize) {
      size = Number(button.dataset.boardSize);
      select(mode, index, exampleIndex);
      return;
    }
    const action = button.dataset.action;
    if (action === 'reset') select(mode, index, exampleIndex);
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
    if (mode === 'practice') select('practice', index, Number(exampleSelect.value));
  });
  quizSelect.addEventListener('change', () => {
    if (mode === 'quiz') select('quiz', index, Number(quizSelect.value));
  });
  previousExercise.addEventListener('click', () => {
    if (mode === 'practice' && exampleIndex > 0) select('practice', index, exampleIndex - 1);
  });
  nextExercise.addEventListener('click', () => {
    if (mode === 'practice' && exampleIndex < practiceChoices(index).length - 1) select('practice', index, exampleIndex + 1);
  });
  showMaterials.addEventListener('click', showRecord);
  recordPrevious.addEventListener('click', () => {
    stopRecord();
    if (recordStep > 0) { recordStep -= 1; drawRecord(); }
  });
  recordNext.addEventListener('click', () => { stopRecord(); advanceRecord(); });
  recordPlay.addEventListener('click', () => {
    if (recordPlaying) { stopRecord(); return; }
    const record = currentMaterial().records?.[size];
    if (!record) return;
    if (recordStep === record.moves.length) recordStep = 0;
    recordPlaying = true;
    recordPlay.textContent = 'Ⅱ 暂停棋谱';
    advanceRecord();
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
    const example = selectedPractice();
    if (selectedChoice().tactical) {
      if (complete) {
        say('练习已完成。点击重置可以再试一次。');
        return;
      }
      if (action === 'hint') say(`提示：${example.hint}`);
      else if (action === 'answer') {
        const targets = atariTargets(example, game);
        drawAtari(example, game, { focus: targets });
        const points = targets.map(({ row, col }) => coordinate([row, col])).join(' 或 ');
        say(`参考答案：${game.turn === WHITE ? '白' : '黑'}方可以下在 ${points}。`);
      }
      return;
    }
    const layout = position(example);
    if (!layout.target || (!layout.move && layout.mode !== 'play')) {
      if (action === 'answer') showRecord();
      say('当前局面尚未配置可用的教学目标，暂不能练习。', 'error');
      return;
    }
    if (action === 'hint') {
      say(layout.mode === 'play' ? '请选择人机模式，观察白棋串的气，执黑提走白棋。' : practiceChoices(index)[exampleIndex].hint);
    } else if (action === 'answer') {
      if (layout.mode === 'play') {
        showRecord();
        say(example.records?.[size]
          ? '这是一种参考变化，实战还要观察白棋的应手。'
          : '这道题没有固定答案；请根据白棋的应手继续对弈。');
        return;
      }
      publish(example, true);
      complete = true;
      showRecord();
      say(`参考答案：黑棋落在 ${coordinate(layout.move)}，提走 ${layout.count} 颗白棋。点击重置可以再试一次。`);
    }
  });

  speedValue.textContent = `${rate().toFixed(2)}x`;
  return {
    enter() {
      size = 9;
      select('none');
      if (bankError) setFeedback(bankError, 'error');
    },
    leave() { stop(); materials.hidden = true; },
    playTarget() {
      if (mode !== 'practice') return null;
      if (selectedChoice().tactical) return null;
      const layout = position(selectedPractice());
      return layout.mode === 'play' && game.board[layout.target[0]][layout.target[1]] === WHITE
        ? layout.target : null;
    },
    handlePoint(row, col) {
      if (mode !== 'practice' || complete) return;
      const example = selectedPractice();
      if (selectedChoice().tactical) {
        const targets = atariTargets(example, game);
        if (!targets.some(point => point.row === row && point.col === col)) {
          drawAtari(example, game, { wrong: key(row, col) });
          say('这个位置不符合题目要求，请再观察。', 'error');
          return;
        }
        if (!playStone(game, row, col)) throw new Error('打吃练习的正确着法不合法。');
        complete = true;
        drawAtari(example, game, { focus: [{ row, col }], liberties: true });
        say(example.kind === 'escape' ? '答对了！白棋向外长出，这串棋暂时增加了气，仍要看后续应对。'
            : example.kind === 'doubleAtari' ? '答对了！两串白棋各只剩一口气，都还没有被提走。'
              : '答对了！这串白棋只剩一口气，还没有被提走；白方仍可能应对。', 'success');
        return;
      }
      const layout = position(example);
      if (!layout.target || (!layout.move && layout.mode !== 'play')) {
        say('当前局面尚未配置可用的教学目标，暂不能练习。', 'error');
        return;
      }
      if (layout.mode === 'play') {
        say('请先选择人机模式，执黑提走圈出的白棋。');
        return;
      }
      if (row !== layout.move[0] || col !== layout.move[1]) {
        publish(example, false, key(row, col));
        say('这里不能提走目标白棋。请先找出白棋串的最后一口气。', 'error');
        return;
      }
      if (!playStone(game, row, col) || game.captures[BLACK] !== layout.count) {
        throw new Error('提子练习的目标落子或提子数量不正确。');
      }
      complete = true;
      publish(example, true);
      say(`答对了！黑棋落在 ${coordinate(layout.move)}，提走 ${layout.count} 颗白棋。`, 'success');
    }
  };
}
