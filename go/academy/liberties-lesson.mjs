import { BLACK, WHITE, createEmptyBoard, createGame, getGroupInfo, passTurn, playStone } from '../core.mjs';
import metadata from './liberties-bank.mjs';
import { libertyPosition, libertyTarget } from './liberties-schema.mjs';
import { loadStoredLibertiesBank } from './liberties-storage.mjs';
import { libertyExerciseName, libertyExplanation } from './liberties-directory.mjs';
import { quizNarration } from './quiz-narration.mjs';

let bankError = '';
let bank;
try {
  bank = await loadStoredLibertiesBank(metadata, new URL('./liberties-bank.mjs', import.meta.url));
} catch (error) {
  bankError = `题库加载失败：${error.message}`;
}

const quizzes = [
  { label: '气是什么', question: '哪一种点是棋子的气？', answers: ['上下左右紧挨着的空交叉点', '斜着相邻的所有点', '任何空交叉点'], correct: 0, explanation: '气必须是上下左右紧挨着棋子或棋串的空交叉点。', revealLiberties: true },
  { label: '棋串连接', question: '同色棋子只在斜方向相邻，算连成一串吗？', answers: ['算', '不算'], correct: 1, explanation: '不算。只有上下左右相邻的同色棋子才直接连接。', stones: [[0, 0, BLACK], [1, 1, BLACK]], revealDiagonals: true },
  { label: '角上的气', question: '空棋盘角上的一颗棋子有几口气？', answers: ['2口', '3口', '4口'], correct: 0, explanation: '角上只有两个相邻的棋盘内交叉点，所以有两口气。', corner: true, revealLiberties: true },
  { label: '边上的气', question: '棋盘边上（不在角上）的一颗黑棋有几口气？', answers: ['2口', '3口', '4口'], correct: 1, explanation: '边上的棋子没有棋盘外侧的交叉点，左右和棋盘内侧共有三个相邻点，所以有三口气。', edge: true, revealLiberties: true },
  { label: '盘中一颗棋', question: '空棋盘中央的一颗黑棋有几口气？', answers: ['2口', '3口', '4口'], correct: 2, explanation: '盘中这颗棋上下左右各有一个相邻空点，共四口气。', revealLiberties: true },
  { label: '共同的气', question: '同一个空点同时挨着一串棋里的两颗棋子，数几口气？', answers: ['一口', '两口'], correct: 0, explanation: '同一个空交叉点只算一口气，即使它挨着棋串里的多颗棋子。', stones: [[0, 0, BLACK], [0, 1, BLACK], [1, 0, BLACK]], revealLiberties: true },
  { label: '被占住的点', question: '白棋占住黑棋旁边的一个交叉点后，那个点还是黑棋的气吗？', answers: ['不是，因为它不再是空点', '是，只要紧挨黑棋就算气'], correct: 0, explanation: '气必须是空交叉点，被白棋占住的点不再是黑棋的气。', stones: [[0, 0, BLACK], [-1, 0, WHITE]], revealLiberties: true }
];
const quizGroups = [[0, 4], [3, 2], [5], [1], [6]];

const key = (row, col) => `${row},${col}`;

export function createLibertiesLesson({ setBoard, setFeedback, lessonBank = bank }) {
  const { demos = [], practices = [] } = lessonBank || {};
  const bankExamples = practiceIndex => {
    const practice = practices[practiceIndex];
    if (!practice) return [];
    return (practice.examples || [practice]).map((item, exampleIndex) => ({
      item, hint: practice.hint, bankIndex: practiceIndex,
      number: item.number ?? exampleIndex + 1,
      label: libertyExerciseName(practice.label, exampleIndex, 'L2', item.number)
    }));
  };
  const demoExamples = (demoIndex, labels, hint) => (demos[demoIndex]?.steps || []).map((item, stepIndex) => ({
    item, hint, label: `${String(stepIndex + 1).padStart(2, '0')} ${labels[stepIndex] || `演示局面 ${stepIndex + 1}`}`
  }));
  const practiceGroups = [
    bankExamples(0),
    [...bankExamples(1), ...bankExamples(2)],
    [...bankExamples(3), ...practices.slice(4).flatMap((_, i) => bankExamples(i + 4))],
    demoExamples(3, ['斜着分开', '补子连接'], '先看圈出的黑棋与其他黑棋是否上下左右相连，再找整串的气。'),
    demoExamples(4, ['白棋占气前', '白棋占气后'], '只找棋串上下左右相邻的空点，白棋占住的点不算气。')
  ];
  const content = document.getElementById('libertyContent');
  const controls = document.getElementById('libertyControls');
  const questionElement = document.getElementById('libertyQuestion');
  const examplePicker = document.getElementById('libertyExamplePicker');
  const exampleSelect = document.getElementById('libertyPracticeExample');
  const quizPicker = document.getElementById('libertyQuizPicker');
  const quizSelect = document.getElementById('libertyQuizExample');
  const practiceNavigation = document.getElementById('libertyPracticeNavigation');
  const previousExercise = document.getElementById('libertyPreviousExercise');
  const nextExercise = document.getElementById('libertyNextExercise');
  const materials = document.getElementById('libertyMaterials');
  const explanation = document.getElementById('libertyExplanation');
  const showMaterials = document.getElementById('libertyShowMaterials');
  const recordPrevious = document.getElementById('libertyRecordPrevious');
  const recordNext = document.getElementById('libertyRecordNext');
  const recordPlay = document.getElementById('libertyRecordPlay');
  const recordStatus = document.getElementById('libertyRecordStatus');
  const playButton = controls.querySelector('[data-action="play"]');
  controls.addEventListener('go-pause-lesson', stop);
  const voiceButton = controls.querySelector('[data-action="voice"]');
  const volume = controls.querySelector('[data-setting="volume"]');
  const speed = controls.querySelector('[data-setting="speed"]');
  const speedValue = controls.querySelector('[data-speed-value]');
  let size = 9;
  let mode = 'none';
  let index = 0;
  let exampleIndex = 0;
  let step = 0;
  let playing = false;
  let voice = true;
  let timer = null;
  let sequence = 0;
  let found = new Set();
  let answered = false;
  let incorrect = null;
  let activeSpeech = null;
  let recordStep = 0;
  let recordTimer = null;
  let recordPlaying = false;

  function speedRate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5
      ? 0.55 + (value - 1) * (0.45 / 4)
      : 1 + (value - 5) * (0.6 / 5);
  }

  function updateSpeedValue() {
    speedValue.textContent = `${speedRate().toFixed(2)}x`;
  }

  function speakText(text, kind, token, onEnd, onError) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.volume = Number(volume.value) / 100;
    utterance.rate = speedRate();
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

  function position(item) {
    return { ...libertyPosition(item, size), ...libertyTarget(item, size) };
  }

  function targetGroup(item, board, row, col) {
    return !item.pendingTargets?.includes(size) && board[row][col] === BLACK
      ? getGroupInfo(board, row, col) : { stones: [], liberties: [] };
  }

  function stop() {
    stopRecord();
    const clearArrows = mode === 'demo' && activeSpeech?.kind === 'demo';
    playing = false;
    sequence += 1;
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    activeSpeech = null;
    if (clearArrows) {
      const current = demos[index].steps[step];
      draw(current, Boolean(current.highlight));
    }
    playButton.textContent = '▶ 播放';
  }

  function stopRecord() {
    recordPlaying = false;
    if (recordTimer !== null) window.clearTimeout(recordTimer);
    recordTimer = null;
    recordPlay.textContent = '▶ 播放棋谱';
  }

  function currentMaterial() {
    return mode === 'demo' ? demos[index].steps[step] : selectedPractice();
  }

  function drawRecord() {
    const item = currentMaterial();
    const record = item.records?.[size];
    if (!record) return;
    const game = createGame(size, { board: position(item).board, turn: record.turn });
    for (const move of record.moves.slice(0, recordStep)) {
      if (!(move.pass ? passTurn(game) : playStone(game, move.row, move.col))) throw new Error('棋谱包含非法着法。');
    }
    setBoard({ size, board: game.board, selected: new Set(), liberties: new Set(), notLiberties: new Set(), incorrect: null });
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

  function closeRecord() {
    stopRecord();
    materials.hidden = true;
  }

  function advanceRecord() {
    const record = currentMaterial().records?.[size];
    if (!record || recordStep >= record.moves.length) {
      stopRecord();
      return;
    }
    recordStep += 1;
    drawRecord();
    if (recordStep === record.moves.length) stopRecord();
    else if (recordPlaying) recordTimer = window.setTimeout(advanceRecord, 900 / speedRate());
  }

  function draw(item, showLiberties = false, marks = new Set(), showArrows = false) {
    const { board, row, col } = position(item);
    const group = targetGroup(item, board, row, col);
    const liberties = showLiberties
      ? new Set(group.liberties.sort((a, b) => a.row - b.row || a.col - b.col).map(point => key(point.row, point.col)))
      : marks;
    const diagonals = item.diagonals && group.stones.length
      ? new Set([[-1, -1], [-1, 1], [1, -1], [1, 1]]
        .map(([rowOffset, colOffset]) => key(row + rowOffset, col + colOffset))
        .filter(point => {
          const [rowIndex, colIndex] = point.split(',').map(Number);
          return rowIndex >= 0 && rowIndex < size && colIndex >= 0 && colIndex < size && !board[rowIndex][colIndex];
        }))
      : new Set();
    const origins = new Map();
    if (showArrows) {
      for (const point of liberties) {
        const [targetRow, targetCol] = point.split(',').map(Number);
        const stone = group.stones.find(stone => Math.abs(stone.row - targetRow) + Math.abs(stone.col - targetCol) === 1);
        if (!stone) throw new Error('气没有相邻的棋串棋子。');
        origins.set(point, [stone.row, stone.col]);
      }
      for (const point of diagonals) origins.set(point, [row, col]);
    }
    setBoard({
      size,
      board,
      selected: new Set(group.stones.map(point => key(point.row, point.col))),
      liberties,
      notLiberties: diagonals,
      arrows: showArrows ? { liberties, diagonals, origins } : null,
      incorrect
    });
    return group;
  }

  function updateButtons() {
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
    closeRecord();
    const current = demos[index].steps[step];
    const group = draw(current, Boolean(current.highlight));
    setFeedback(group.stones.length
      ? `${step + 1} / ${demos[index].steps.length}：${current.text}`
      : '当前局面尚未配置可用的教学目标。', group.stones.length ? '' : 'error');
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
    }, 900 / speedRate());
  }

  function narrateStep() {
    const token = sequence;
    const current = demos[index].steps[step];
    const { board, row, col } = position(current);
    if (!targetGroup(current, board, row, col).stones.length) {
      stop();
      return;
    }
    const text = current.text;
    if (!voice || !('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      if (voice) setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`);
      scheduleNext(token);
      return;
    }
    draw(current, Boolean(current.highlight), new Set(), true);
    speakText(text, 'demo', token, () => finishDemoSpeech(token), () => {
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      finishDemoSpeech(token);
    });
  }

  function finishDemoSpeech(token) {
    const current = demos[index].steps[step];
    draw(current, Boolean(current.highlight));
    scheduleNext(token);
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

  function practiceFeedback(text, state = '', spokenText = text) {
    setFeedback(text, state);
    if (!voice) return;
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`, state);
      return;
    }
    const token = ++sequence;
    window.speechSynthesis.cancel();
    speakText(spokenText, 'feedback', token, null, () => {
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`, state);
    });
  }

  function showPractice() {
    const group = draw(selectedPractice(), false, found);
    if (!group.stones.length || !group.liberties.length) {
      practiceFeedback('当前局面尚未配置可用的教学目标，暂不能练习。', 'error');
    } else {
      practiceFeedback(`请点击黑棋串所有的气。已找到 ${found.size} 口，共有 ${group.liberties.length} 口。`, '', '请点击黑棋串所有的气。');
    }
    updateButtons();
  }

  function selectedPractice() {
    return practiceGroups[index][exampleIndex].item;
  }

  function renderPracticeExamples() {
    const examples = mode === 'practice' ? practiceGroups[index] : [];
    examplePicker.hidden = examples.length < 2;
    practiceNavigation.hidden = examples.length < 2;
    exampleSelect.replaceChildren();
    examples.forEach((example, exampleNumber) => {
      const option = document.createElement('option');
      option.value = String(exampleNumber);
      if (example.bankIndex !== undefined) {
        option.dataset.bankIndex = String(example.bankIndex);
        option.dataset.positionNumber = String(example.number);
      }
      option.textContent = example.label;
      exampleSelect.append(option);
    });
    if (examples.length) exampleSelect.value = String(exampleIndex);
    previousExercise.disabled = exampleIndex === 0;
    nextExercise.disabled = exampleIndex >= examples.length - 1;
  }

  function renderQuizExamples() {
    const examples = mode === 'quiz' ? quizGroups[index] : [];
    quizPicker.hidden = examples.length < 2;
    quizSelect.replaceChildren();
    examples.forEach((quizIndex, choiceIndex) => {
      const option = document.createElement('option');
      option.value = String(choiceIndex);
      option.textContent = `${String(choiceIndex + 1).padStart(2, '0')} ${quizzes[quizIndex].label}`;
      quizSelect.append(option);
    });
    if (examples.length) quizSelect.value = String(exampleIndex);
  }

  function showQuiz() {
    const quiz = quizzes[quizGroups[index][exampleIndex]];
    const example = {
      stones: quiz.stones || [[0, 0, BLACK]],
      corner: quiz.corner,
      edge: quiz.edge
    };
    draw(example);
    questionElement.replaceChildren();
    const question = document.createElement('p');
    question.textContent = quiz.question;
    questionElement.append(question);
    for (const [answerIndex, answer] of quiz.answers.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = answer;
      button.addEventListener('click', () => {
        const correct = answerIndex === quiz.correct;
        for (const option of questionElement.querySelectorAll('button')) {
          option.classList.remove('answer-correct', 'answer-incorrect');
        }
        button.classList.add(correct ? 'answer-correct' : 'answer-incorrect');
        if (quiz.revealLiberties || quiz.revealDiagonals) {
          draw({ ...example, diagonals: quiz.revealDiagonals }, Boolean(quiz.revealLiberties));
        }
        practiceFeedback(
          correct ? `答对了！${quiz.explanation}` : `再想一想。${quiz.explanation}`,
          correct ? 'success' : 'error'
        );
        if (correct) {
          for (const option of questionElement.querySelectorAll('button')) option.disabled = true;
        }
      });
      questionElement.append(button);
    }
    practiceFeedback('请选择一个答案。', '', quizNarration(question.textContent, quiz.answers));
    updateButtons();
  }

  function select(nextMode, nextIndex, nextExampleIndex = 0) {
    stop();
    closeRecord();
    mode = nextMode;
    index = nextIndex;
    exampleIndex = nextExampleIndex;
    step = 0;
    found = new Set();
    answered = false;
    incorrect = null;
    showMaterials.hidden = mode !== 'demo';
    questionElement.replaceChildren();
    renderQuizExamples();
    if (mode === 'none') {
      renderPracticeExamples();
      setBoard({ size, board: createEmptyBoard(size), selected: new Set(), liberties: new Set(), notLiberties: new Set(), incorrect: null });
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    } else if (mode === 'demo') {
      renderPracticeExamples();
      start();
    } else if (mode === 'practice') {
      renderPracticeExamples();
      showPractice();
    } else {
      renderPracticeExamples();
      showQuiz();
    }
  }

  for (const [containerId, itemMode] of [
    ['libertyDemos', 'demo'], ['libertyPractices', 'practice'], ['libertyQuizzes', 'quiz']
  ]) {
    const container = document.getElementById(containerId);
    demos.forEach((item, itemIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${String(itemIndex + 1).padStart(2, '0')} ${item.label}`;
      button.dataset.mode = itemMode;
      button.dataset.index = itemIndex;
      if (itemMode === 'practice' && !practiceGroups[itemIndex]?.length) button.disabled = true;
      if (itemMode === 'quiz' && !quizGroups[itemIndex]?.length) button.disabled = true;
      button.addEventListener('click', () => select(itemMode, itemIndex));
      container.append(button);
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
      showDemo();
    }
    if (action === 'voice') {
      voice = !voice;
      voiceButton.setAttribute('aria-pressed', String(voice));
      voiceButton.textContent = voice ? '语音开' : '语音关';
      if (playing) {
        stop();
        start(false);
      } else if (!voice) {
        stop();
      }
    }
  });

  exampleSelect.addEventListener('change', () => {
    if (mode !== 'practice') return;
    select('practice', index, Number(exampleSelect.value));
  });
  quizSelect.addEventListener('change', () => {
    if (mode === 'quiz') select('quiz', index, Number(quizSelect.value));
  });
  previousExercise.addEventListener('click', () => {
    if (mode === 'practice' && exampleIndex > 0) select('practice', index, exampleIndex - 1);
  });
  nextExercise.addEventListener('click', () => {
    if (mode === 'practice' && exampleIndex < practiceGroups[index].length - 1) select('practice', index, exampleIndex + 1);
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

  content.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    if (mode !== 'practice') {
      setFeedback('请先选择一道操作练习。');
      return;
    }
    const { board, row, col } = position(selectedPractice());
    const group = targetGroup(selectedPractice(), board, row, col);
    if (!group.stones.length || !group.liberties.length) {
      if (action === 'answer') showRecord();
      practiceFeedback('当前局面尚未配置可用的教学目标，暂不能练习。', 'error');
      return;
    }
    const liberties = group.liberties;
    if (action === 'hint') {
      practiceFeedback(practiceGroups[index][exampleIndex].hint);
    } else if (action === 'answer') {
      answered = true;
      incorrect = null;
      draw(selectedPractice(), true);
      showRecord();
      practiceFeedback(`绿色数字都是气，共 ${liberties.length} 口。点击重置可以再试一次。`);
    }
  });

  speed.addEventListener('input', () => {
    updateSpeedValue();
    if (!activeSpeech) return;
    const { text, kind, onError } = activeSpeech;
    const token = ++sequence;
    window.speechSynthesis.cancel();
    activeSpeech = null;
    if (kind === 'demo' && playing) {
      speakText(text, kind, token, () => finishDemoSpeech(token), () => {
        setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
        finishDemoSpeech(token);
      });
    } else if (kind === 'feedback' && voice) {
      speakText(text, kind, token, null, onError);
    }
  });
  updateSpeedValue();

  return {
    enter() {
      size = 9;
      select('none', 0);
      if (bankError) setFeedback(bankError, 'error');
    },
    leave() { stop(); closeRecord(); },
    handlePoint(row, col) {
      if (mode !== 'practice' || answered) return;
      const { board, row: targetRow, col: targetCol } = position(selectedPractice());
      const group = targetGroup(selectedPractice(), board, targetRow, targetCol);
      if (!group.stones.length || !group.liberties.length) {
        practiceFeedback('当前局面尚未配置可用的教学目标，暂不能练习。', 'error');
        return;
      }
      const liberties = group.liberties;
      const point = key(row, col);
      if (!liberties.some(liberty => key(liberty.row, liberty.col) === point)) {
        incorrect = point;
        draw(selectedPractice(), false, found);
        practiceFeedback('这里不是这串黑棋的气。找上下左右紧挨着的空交叉点。', 'error');
        return;
      }
      if (found.has(point)) {
        incorrect = null;
        draw(selectedPractice(), false, found);
        practiceFeedback('这口气已经找到啦，再找找其他的。');
        return;
      }
      incorrect = null;
      found.add(point);
      draw(selectedPractice(), false, found);
      const complete = found.size === liberties.length;
      practiceFeedback(
        complete ? `太棒了！你找到了全部 ${liberties.length} 口气。` : `找到了！已找到 ${found.size} 口，共有 ${liberties.length} 口气。`,
        'success',
        complete ? '太棒了！你找到了全部的气。' : '找到了！再找找其他的气。'
      );
    }
  };
}
