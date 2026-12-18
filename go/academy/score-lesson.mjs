import { BOARD_SIZES, BLACK, WHITE, calculateAreaScore, createEmptyBoard, getAreaOwnership } from '../core.mjs';
import { defaultKomi, KOMI_OPTIONS, loadGoSettings, populateKomiOptions, saveGoSettings } from '../settings.mjs';

const demos = [
  { label: '9、13、19路比较', stages: ['size9', 'size13', 'size19'] },
  { label: '棋子、围空与中立点', stages: ['overview', 'black', 'white', 'neutral', 'result'] },
  { label: '贴目与胜负', stages: ['result', 'blackWins'] },
  { label: '确认死棋后数子', stages: ['deadStart', 'deadMarked', 'deadRemoved'] }
];

const practices = [
  { label: '找黑方空点', owner: BLACK, prompt: '点击一个由黑棋单独包围的空交叉点。', hint: '看看左侧黑棋墙围住的空点，不要点击棋子。' },
  { label: '找白方空点', owner: WHITE, prompt: '点击一个由白棋单独包围的空交叉点。', hint: '看看右侧白棋墙围住的空点，不要点击棋子。' },
  { label: '找中立点', owner: 'neutral', prompt: '点击一个同时接触黑白双方的中立空点。', hint: '两道棋墙之间的空点同时接触黑棋和白棋。' },
  { label: '标记已确认的死棋', owner: 'dead', prompt: '假设双方已确认左侧这颗白棋为死棋，请点击它作标记。', hint: '找到左侧黑棋包围中只剩一口气的白棋，点击白棋。' }
];

const quizzes = [
  {
    label: '数哪些点', question: '本系统的中国数子法，黑方要数哪些点？',
    answers: ['黑棋和黑方单独包围的空点', '只数黑棋提掉的白棋'], correct: 0,
    stage: 'black', explanation: '黑方棋子和黑方单独包围的空点都计入黑方面积。'
  },
  {
    label: '中立点', question: '同时接触黑白双方的中立空点算给谁？',
    answers: ['黑白各算一次', '双方都不算'], correct: 1,
    stage: 'neutral', explanation: '中立点不计入黑方或白方的面积。'
  },
  {
    label: '提子数', question: '本系统按面积数子时，已经提掉的棋子还要另外加分吗？',
    answers: ['不用另加', '需要再加一次'], correct: 0,
    stage: 'result', explanation: '提子会改变棋盘上的棋子和空点，但提子数不再另外加分。'
  },
  {
    label: '贴目与胜负', question: '在这张黑白面积相同的示意图里，按当前贴目结果如何？',
    answers: ['黑方胜', '白方胜', '和棋'],
    stage: 'result'
  },
  {
    label: '死活有争议', question: '双方对一块棋是否为死棋有争议时，应该怎么办？',
    answers: ['可以恢复对弈，继续处理', '不讨论，随意移除棋子'], correct: 0,
    stage: 'deadStart', explanation: '真实对局要先确认死活；有争议时可以恢复对弈，继续处理。'
  }
];

const key = (row, col) => `${row},${col}`;

export function createScoreExampleBoard(size, shift = 0) {
  const board = createEmptyBoard(size);
  const middle = Math.floor(size / 2);
  for (let row = 0; row < size; row += 1) {
    board[row][middle - 1 + shift] = BLACK;
    board[row][middle + 1 + shift] = WHITE;
  }
  return board;
}

export function createScoreLesson({ setBoard, setFeedback: reportFeedback }) {
  const content = document.getElementById('scoreContent');
  const controls = document.getElementById('scoreControls');
  const prompt = document.getElementById('scorePracticePrompt');
  const questionElement = document.getElementById('scoreQuestion');
  const summary = document.getElementById('scoreSummary');
  const playButton = controls.querySelector('[data-action="play"]');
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

  function saveSettings() {
    storageWarning = !saveGoSettings(size, komi);
  }

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function deadPoint() {
    return [Math.floor(size / 2), 1];
  }

  function coordinate(row, col) {
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function makeBoard(kind = 'balanced') {
    const middle = Math.floor(size / 2);
    const shift = kind === 'strongBlack' ? 1 : 0;
    const board = createScoreExampleBoard(size, shift);
    if (kind === 'dead') {
      board[middle][1] = WHITE;
      for (const [row, col] of [
        [middle - 1, 1], [middle, 0], [middle, 2],
        [middle + 1, 0], [middle + 1, 2], [middle + 2, 1]
      ]) board[row][col] = BLACK;
    }
    return board;
  }

  function position(stage) {
    const isDead = stage.startsWith('dead');
    const board = makeBoard(isDead ? 'dead' : stage === 'blackWins' ? 'strongBlack' : 'balanced');
    const markedDead = new Set();
    if (stage === 'deadMarked') markedDead.add(key(...deadPoint()));
    if (stage === 'deadRemoved') {
      const [row, col] = deadPoint();
      board[row][col] = null;
    }
    return { board, markedDead };
  }

  function publish(state, { owners = [], selectedColors = [], wrong = null, showScore = false, focus = null } = {}) {
    const ownership = getAreaOwnership(state.board, size, state.markedDead);
    const territory = new Map();
    const selected = new Set();
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        const point = key(row, col);
        if (owners.includes(ownership[row][col]) && !state.board[row][col]) territory.set(point, ownership[row][col]);
        if (selectedColors.includes(state.board[row][col]) && !state.markedDead.has(point)) selected.add(point);
      }
    }
    if (focus) selected.add(key(...focus));
    setBoard({ size, board: state.board, markedDead: state.markedDead, selected, territory, incorrect: wrong });
    summary.hidden = !showScore;
    if (showScore) {
      const score = calculateAreaScore(state.board, size, state.markedDead, komi);
      let blackStones = 0;
      let whiteStones = 0;
      for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
          if (state.markedDead.has(key(row, col))) continue;
          if (state.board[row][col] === BLACK) blackStones += 1;
          if (state.board[row][col] === WHITE) whiteStones += 1;
        }
      }
      const result = score.winner ? `${score.winner === BLACK ? '黑' : '白'}方胜 ${score.difference} 目` : '和棋';
      summary.textContent = `黑：${blackStones} 棋子 + ${score.blackArea - blackStones} 空点 = ${score.blackArea}；白：${whiteStones} 棋子 + ${score.whiteArea - whiteStones} 空点 = ${score.whiteArea}；中立 ${score.neutralPoints} 点。白方加 ${score.komi} 目后：黑 ${score.blackScore}，白 ${score.whiteScore}；${result}。`;
    }
  }

  function describe(stage) {
    const state = position(stage);
    const score = calculateAreaScore(state.board, size, state.markedDead, komi);
    switch (stage) {
      case 'overview': return '这是为了学习数子而简化的示意图，不是真实终局。先看看黑白棋子和棋墙之间的空点。';
      case 'black': return `橙圈是黑棋，深色方块是黑方单独包围的空点。棋子和空点一起数，黑方面积共 ${score.blackArea} 点。`;
      case 'white': return `橙圈是白棋，浅色圆点是白方单独包围的空点。棋子和空点一起数，白方面积共 ${score.whiteArea} 点。`;
      case 'neutral': return `绿色菱形是同时接触黑白双方的中立点，共 ${score.neutralPoints} 个，不算给任何一方。`;
      case 'result': return `黑方 ${score.blackScore}，白方 ${score.whiteArea} 加上所选的 ${score.komi} 目贴目等于 ${score.whiteScore}。${score.winner ? `${score.winner === BLACK ? '黑' : '白'}方胜 ${score.difference} 目` : '双方和棋'}。提子数不另加。`;
      case 'blackWins': return `换一个示意局面，黑方 ${score.blackScore}，白方加贴目后 ${score.whiteScore}，黑方胜 ${score.difference} 目。不同局面要分别计算。`;
      case 'deadStart': {
        const [row, col] = deadPoint();
        return `观察 ${coordinate(row, col)} 的白棋：它只剩一口气，白方不能在这口气自救，黑方可以占住它提子。这里假设双方已经确认它是死棋。`;
      }
      case 'deadMarked': return '先用叉号标记双方确认的死棋。计算结果时，这颗白棋按移除处理；标记本身不是一次实际提子。';
      case 'deadRemoved': return '数子时移除已确认的死棋。这里原来的白棋位置变成黑方包围的空点，再计算棋子和空点。';
      case 'size9':
      case 'size13':
      case 'size19':
        return `${size} 路棋盘有 ${size} 乘 ${size}，共 ${size * size} 个交叉点。这张简化示意图中，黑方 ${score.blackArea} 点，白方 ${score.whiteArea} 点，中立 ${score.neutralPoints} 点；白方加 ${score.komi} 目贴目。`;
      default: throw new Error('未知的数子课程步骤。');
    }
  }

  function showStage(stage) {
    const state = position(stage);
    const options = {};
    if (stage === 'black' || stage === 'deadRemoved') {
      options.owners = [BLACK];
      options.selectedColors = [BLACK];
    } else if (stage === 'white') {
      options.owners = [WHITE];
      options.selectedColors = [WHITE];
    } else if (stage === 'neutral') options.owners = ['neutral'];
    else if (stage === 'result' || stage === 'blackWins' || stage.startsWith('size')) options.owners = [BLACK, WHITE, 'neutral'];
    if (stage === 'deadStart') options.focus = deadPoint();
    options.showScore = ['result', 'blackWins', 'deadMarked', 'deadRemoved'].includes(stage) || stage.startsWith('size');
    publish(state, options);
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

  function say(text, state = '') {
    setFeedback(text, state);
    if (!voice) return;
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`, state);
      return;
    }
    const token = ++sequence;
    window.speechSynthesis.cancel();
    speak(text, 'feedback', token, null, () => setFeedback(`${text}（语音播放失败，可继续阅读文字。）`, state));
  }

  function updateButtons() {
    for (const button of content.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode && Number(button.dataset.index) === index));
    }
    sizeSelect.value = String(size);
    komiSelect.value = String(komi);
    controls.querySelector('[data-action="previous"]').disabled = mode !== 'demo' || step === 0;
    controls.querySelector('[data-action="next"]').disabled = mode !== 'demo' || step === demos[index].stages.length - 1;
    playButton.disabled = mode !== 'demo';
  }

  function showDemo() {
    const stage = demos[index].stages[step];
    if (stage.startsWith('size') && size !== Number(stage.slice(4))) {
      size = Number(stage.slice(4));
      komi = defaultKomi(size);
      saveSettings();
    }
    showStage(stage);
    const text = describe(stage);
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

  function practiceState() {
    return position(practices[index].owner === 'dead' ? 'deadStart' : 'overview');
  }

  function showPractice() {
    complete = false;
    prompt.textContent = practices[index].prompt;
    publish(practiceState());
    say(prompt.textContent);
    updateButtons();
  }

  function finishPractice(row, col, reference = false) {
    const practice = practices[index];
    const state = practiceState();
    let text;
    if (practice.owner === 'dead') {
      state.markedDead.add(key(row, col));
      publish(state, { showScore: true });
      text = `标记 ${coordinate(row, col)} 的白棋。${describe('deadMarked')}`;
    } else {
      publish(state, { owners: [practice.owner], selectedColors: practice.owner === 'neutral' ? [] : [practice.owner] });
      text = `${coordinate(row, col)} 是${practice.owner === BLACK ? '黑方空点' : practice.owner === WHITE ? '白方空点' : '中立点'}。${practice.owner === 'neutral' ? describe('neutral') : describe(practice.owner === BLACK ? 'black' : 'white')}`;
    }
    complete = true;
    prompt.textContent = '练习完成。点击重置可以再试一次。';
    say(`${reference ? '参考答案：' : '答对了！'}${text}`, reference ? '' : 'success');
    updateButtons();
  }

  function showQuiz() {
    const quiz = quizzes[index];
    publish(position(quiz.stage));
    questionElement.replaceChildren();
    const question = document.createElement('p');
    question.textContent = quiz.question;
    questionElement.append(question);
    quiz.answers.forEach((answer, answerIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = answer;
      button.addEventListener('click', () => {
        const correct = answerIndex === (quiz.label === '贴目与胜负' ? komi === 0 ? 2 : 1 : quiz.correct);
        for (const option of questionElement.querySelectorAll('button')) option.classList.remove('answer-correct', 'answer-incorrect');
        button.classList.add(correct ? 'answer-correct' : 'answer-incorrect');
        showStage(quiz.stage);
        const explanation = quiz.label === '贴目与胜负'
          ? komi === 0 ? '当前贴目为零，双方面积相同，所以和棋。' : `当前白方加 ${komi} 目贴目，因此面积相同时白方胜。`
          : quiz.explanation;
        say(`${correct ? '答对了！' : '再想一想。'}${explanation}`, correct ? 'success' : 'error');
        if (correct) for (const option of questionElement.querySelectorAll('button')) option.disabled = true;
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
    complete = false;
    questionElement.replaceChildren();
    if (mode === 'demo') start();
    else if (mode === 'practice') showPractice();
    else if (mode === 'quiz') showQuiz();
    else {
      setBoard({ size, board: createEmptyBoard(size) });
      summary.hidden = true;
      prompt.textContent = '选择一道练习，辨认区域或标记死棋。';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  for (const [id, items, itemMode] of [
    ['scoreDemos', demos, 'demo'], ['scorePractices', practices, 'practice'], ['scoreQuizzes', quizzes, 'quiz']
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
    const action = button.dataset.action;
    if (action === 'reset') select(mode, index);
    else if (action === 'play') {
      if (playing) stop();
      else start();
    } else if ((action === 'previous' || action === 'next') && mode === 'demo') {
      const next = step + (action === 'next' ? 1 : -1);
      if (next < 0 || next >= demos[index].stages.length) return;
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
    }
  });

  sizeSelect.addEventListener('change', () => {
    const nextSize = Number(sizeSelect.value);
    if (!BOARD_SIZES.includes(nextSize)) throw new Error('不支持的棋盘尺寸。');
    if (nextSize === size) return;
    size = nextSize;
    komi = defaultKomi(size);
    saveSettings();
    if (mode === 'demo' && demos[index].stages[0].startsWith('size')) {
      stop();
      step = demos[index].stages.indexOf(`size${size}`);
      say(showDemo());
    } else select(mode, index);
  });

  komiSelect.addEventListener('change', () => {
    const value = Number(komiSelect.value);
    if (!KOMI_OPTIONS.includes(value)) throw new Error('不支持的贴目设置。');
    if (value === komi) return;
    komi = value;
    saveSettings();
    select(mode, index);
  });

  speed.addEventListener('input', () => {
    speedValue.textContent = `${rate().toFixed(2)}x`;
    if (!activeSpeech) return;
    const { text, kind } = activeSpeech;
    const token = ++sequence;
    window.speechSynthesis.cancel();
    activeSpeech = null;
    speak(text, kind, token, kind === 'demo' && playing ? () => scheduleNext(token) : null, () => {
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
    if (action === 'hint') say(practices[index].hint);
    else if (action === 'answer') {
      const practice = practices[index];
      if (practice.owner === 'dead') {
        finishPractice(...deadPoint(), true);
        return;
      }
      const state = practiceState();
      const ownership = getAreaOwnership(state.board, size);
      for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
          if (ownership[row][col] === practice.owner) {
            finishPractice(row, col, true);
            return;
          }
        }
      }
      throw new Error('数子课程示例缺少参考答案。');
    }
  });

  speedValue.textContent = `${rate().toFixed(2)}x`;
  return {
    enter() {
      ({ size, komi } = loadGoSettings());
      storageWarning = false;
      select('none');
    },
    leave: stop,
    handlePoint(row, col) {
      if (mode !== 'practice' || complete) return;
      const practice = practices[index];
      const state = practiceState();
      const correct = practice.owner === 'dead'
        ? key(row, col) === key(...deadPoint())
        : getAreaOwnership(state.board, size)[row][col] === practice.owner;
      if (!correct) {
        publish(state, { wrong: key(row, col) });
        say(`再想一想。${practice.hint}`, 'error');
        return;
      }
      finishPractice(row, col);
    }
  };
}
