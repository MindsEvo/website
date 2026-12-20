import { BLACK, WHITE, createEmptyBoard, getGroupInfo } from '../core.mjs';
import bank from './liberties-bank.mjs';
import { libertyPosition } from './liberties-schema.mjs';

const { demos, practices } = bank;

const quizzes = [
  { label: '气是什么', question: '哪一种点是棋子的气？', answers: ['上下左右紧挨着的空交叉点', '斜着相邻的所有点', '任何空交叉点'], correct: 0, explanation: '气必须是上下左右紧挨着棋子或棋串的空交叉点。', revealLiberties: true },
  { label: '棋串连接', question: '同色棋子只在斜方向相邻，算连成一串吗？', answers: ['算', '不算'], correct: 1, explanation: '不算。只有上下左右相邻的同色棋子才直接连接。', stones: [[0, 0, BLACK], [1, 1, BLACK]], revealDiagonals: true },
  { label: '角上的气', question: '空棋盘角上的一颗棋子有几口气？', answers: ['2口', '3口', '4口'], correct: 0, explanation: '角上只有两个相邻的棋盘内交叉点，所以有两口气。', corner: true, revealLiberties: true },
  { label: '边上的气', question: '棋盘边上（不在角上）的一颗黑棋有几口气？', answers: ['2口', '3口', '4口'], correct: 1, explanation: '边上的棋子没有棋盘外侧的交叉点，左右和棋盘内侧共有三个相邻点，所以有三口气。', edge: true, revealLiberties: true }
];

const key = (row, col) => `${row},${col}`;

export function createLibertiesLesson({ setBoard, setFeedback }) {
  const content = document.getElementById('libertyContent');
  const controls = document.getElementById('libertyControls');
  const questionElement = document.getElementById('libertyQuestion');
  const examplePicker = document.getElementById('libertyExamplePicker');
  const exampleSelect = document.getElementById('libertyPracticeExample');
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

  function position(item) {
    return libertyPosition(item, size);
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

  function draw(item, showLiberties = false, marks = new Set()) {
    const { board, row, col } = position(item);
    const group = getGroupInfo(board, row, col);
    setBoard({
      size,
      board,
      selected: new Set(group.stones.map(point => key(point.row, point.col))),
      liberties: showLiberties
        ? new Set(group.liberties.sort((a, b) => a.row - b.row || a.col - b.col).map(point => key(point.row, point.col)))
        : marks,
      notLiberties: item.diagonals
        ? new Set([[-1, -1], [-1, 1], [1, -1], [1, 1]]
          .map(([rowOffset, colOffset]) => key(row + rowOffset, col + colOffset))
          .filter(point => {
            const [rowIndex, colIndex] = point.split(',').map(Number);
            return rowIndex >= 0 && rowIndex < size && colIndex >= 0 && colIndex < size && !board[rowIndex][colIndex];
          }))
        : new Set(),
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
    const current = demos[index].steps[step];
    draw(current, Boolean(current.highlight));
    setFeedback(`${step + 1} / ${demos[index].steps.length}：${current.text}`);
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
    const text = demos[index].steps[step].text;
    if (!voice || !('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      if (voice) setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`);
      scheduleNext(token);
      return;
    }
    speakText(text, 'demo', token, () => scheduleNext(token), () => {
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

  function practiceFeedback(text, state = '') {
    setFeedback(text, state);
    if (!voice) return;
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`, state);
      return;
    }
    const token = ++sequence;
    window.speechSynthesis.cancel();
    speakText(text, 'feedback', token, null, () => {
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`, state);
    });
  }

  function showPractice() {
    const group = draw(selectedPractice(), false, found);
    practiceFeedback(`请点击黑棋串所有的气。已找到 ${found.size} 口，共有 ${group.liberties.length} 口。`);
    updateButtons();
  }

  function selectedPractice() {
    const practice = practices[index];
    return practice.examples ? practice.examples[exampleIndex] : practice;
  }

  function renderPracticeExamples() {
    const examples = mode === 'practice' ? practices[index].examples || [] : [];
    examplePicker.hidden = mode !== 'practice' || !examples.length;
    exampleSelect.replaceChildren();
    examples.forEach((example, exampleNumber) => {
      const option = document.createElement('option');
      option.value = String(exampleNumber);
      option.textContent = example.label;
      exampleSelect.append(option);
    });
    if (examples.length) exampleSelect.value = String(exampleIndex);
  }

  function showQuiz() {
    const quiz = quizzes[index];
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
    setFeedback('请选择一个答案。');
    updateButtons();
  }

  function select(nextMode, nextIndex, nextExampleIndex = 0) {
    stop();
    mode = nextMode;
    index = nextIndex;
    exampleIndex = nextExampleIndex;
    step = 0;
    found = new Set();
    answered = false;
    incorrect = null;
    questionElement.replaceChildren();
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

  for (const [containerId, items, itemMode] of [
    ['libertyDemos', demos, 'demo'], ['libertyPractices', practices, 'practice'], ['libertyQuizzes', quizzes, 'quiz']
  ]) {
    const container = document.getElementById(containerId);
    items.forEach((item, itemIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item.label;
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
    exampleIndex = Number(exampleSelect.value);
    found = new Set();
    answered = false;
    incorrect = null;
    showPractice();
  });

  content.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    if (mode !== 'practice') {
      setFeedback('请先选择一道操作练习。');
      return;
    }
    const { board, row, col } = position(selectedPractice());
    const liberties = getGroupInfo(board, row, col).liberties;
    if (action === 'hint') {
      practiceFeedback(practices[index].hint);
    } else if (action === 'answer') {
      answered = true;
      incorrect = null;
      draw(selectedPractice(), true);
      practiceFeedback(`绿色数字都是气，共 ${liberties.length} 口。点击重置可以再试一次。`);
    }
  });

  speed.addEventListener('input', () => {
    updateSpeedValue();
    if (!activeSpeech) return;
    const { text, kind } = activeSpeech;
    const token = ++sequence;
    window.speechSynthesis.cancel();
    activeSpeech = null;
    if (kind === 'demo' && playing) {
      speakText(text, kind, token, () => scheduleNext(token), () => {
        setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
        scheduleNext(token);
      });
    } else if (kind === 'feedback' && voice) {
      speakText(text, kind, token, null, () => {
        setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      });
    }
  });
  updateSpeedValue();

  return {
    enter() {
      size = 9;
      select('none', 0);
    },
    leave: stop,
    handlePoint(row, col) {
      if (mode !== 'practice' || answered) return;
      const { board, row: targetRow, col: targetCol } = position(selectedPractice());
      const liberties = getGroupInfo(board, targetRow, targetCol).liberties;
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
      practiceFeedback(complete ? `太棒了！你找到了全部 ${liberties.length} 口气。` : `找到了！已找到 ${found.size} 口，共有 ${liberties.length} 口气。`, 'success');
    }
  };
}
