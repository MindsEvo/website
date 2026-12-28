import { defaultKomi, loadGoSettings } from '../settings.mjs';

const topicListSelector = '.liberty-section .liberty-buttons:not(.liberty-help)';
const lessonContent = document.querySelector('.lesson-content');
for (const content of lessonContent.querySelectorAll('[id$="Content"], #legacyLessonContent')) {
  const notes = content.querySelectorAll(':scope > .lesson-intro, :scope > .board-lesson-note, :scope > .lesson-focus');
  if (!notes.length) continue;
  const details = document.createElement('details');
  details.className = 'lesson-notes';
  const summary = document.createElement('summary');
  summary.textContent = '课程说明';
  details.append(summary, ...notes);
  content.append(details);
}
const topicNumbers = new WeakMap();
function numberTopicButtons(list) {
  const buttons = list.querySelectorAll(':scope > button[data-mode]');
  if (!buttons.length) return;
  list.classList.add('lesson-topic-list');
  buttons.forEach((button, index) => {
    const number = String(index + 1).padStart(2, '0');
    const previous = topicNumbers.get(button) || number;
    const label = button.textContent.replace(new RegExp(`^(?:${previous}|${number})\\.?\\s+`), '');
    const text = `${number}. ${label}`;
    topicNumbers.set(button, number);
    if (button.textContent !== text) button.textContent = text;
  });
}
function numberQuizOptions(question) {
  question.querySelectorAll('button').forEach((button, index) => {
    button.setAttribute('aria-label', `${index + 1}. ${button.textContent.trim()}`);
  });
}
lessonContent.querySelectorAll(topicListSelector).forEach(numberTopicButtons);
lessonContent.querySelectorAll('.liberty-question').forEach(numberQuizOptions);
new MutationObserver(records => {
  const lists = new Set();
  const questions = new Set();
  for (const record of records) {
    const target = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
    const list = target.closest(topicListSelector);
    if (list) lists.add(list);
    const question = target.closest('.liberty-question');
    if (question) questions.add(question);
  }
  lists.forEach(numberTopicButtons);
  questions.forEach(numberQuizOptions);
}).observe(lessonContent, { childList: true, characterData: true, subtree: true });

const panel = document.querySelector('.lesson-board-panel');
const layout = panel.closest('.rules-layout');
const board = panel.querySelector('.go-board');
const lessonControls = [...panel.querySelectorAll('.liberty-controls, .lesson-board-controls')];
const modes = document.createElement('nav');
modes.className = 'go-control-panel go-study-modes';
modes.setAttribute('aria-label', '围棋教学与对弈控制面板');
modes.innerHTML = `
  <div class="segmented-control mode-picker" role="group" aria-label="选择对弈模式">
    <button type="button" class="mode-option" data-go-mode="manual" aria-pressed="false" title="双人手动对弈" aria-label="双人手动对弈">👥</button>
    <button type="button" class="mode-option" data-go-mode="human-ai" aria-pressed="false" title="人机对弈" aria-label="人机对弈">👤</button>
    <button type="button" class="mode-option" data-go-mode="ai-ai" aria-pressed="false" title="AI 对弈" aria-label="AI 对弈">🤖</button>
  </div>
  <p class="go-study-play-status" role="status" hidden></p>
`;
panel.querySelector('.lesson-board-stage').after(modes);
for (const controls of lessonControls) modes.append(controls);

const modePicker = modes.querySelector('.mode-picker');
function placeModes() {
  const active = lessonControls.find(controls => !controls.hidden);
  if (!active) {
    modes.prepend(modePicker);
    return;
  }
  const next = active.querySelector('[data-action="next"]');
  if (next) next.after(modePicker);
  else active.append(modePicker);
}
for (const controls of lessonControls) {
  new MutationObserver(placeModes).observe(controls, { attributes: true, attributeFilter: ['hidden'] });
}
placeModes();

for (const sizes of modes.querySelectorAll('.liberty-sizes')) {
  const sizeButtons = [...sizes.querySelectorAll('[data-board-size]')];
  if (!sizeButtons.length) continue;
  const label = document.createElement('label');
  label.append('棋盘 ');
  const select = document.createElement('select');
  select.setAttribute('aria-label', '棋盘尺寸');
  for (const button of sizeButtons) select.add(new Option(button.textContent, button.dataset.boardSize));
  label.append(select);
  sizes.after(label);
  sizes.hidden = true;
  const syncSize = () => {
    const active = sizeButtons.find(button => button.getAttribute('aria-pressed') === 'true');
    if (active) select.value = active.dataset.boardSize;
    for (const [index, button] of sizeButtons.entries()) {
      select.options[index].disabled = button.disabled;
    }
  };
  for (const button of sizeButtons) {
    new MutationObserver(syncSize).observe(button, { attributes: true, attributeFilter: ['aria-pressed', 'disabled'] });
  }
  select.addEventListener('change', () => {
    const button = sizeButtons.find(item => item.dataset.boardSize === select.value);
    if (!button) throw new Error('不支持的棋盘尺寸。');
    button.click();
  });
  syncSize();
}

const actionLabels = { reset: '重置', previous: '上一步', next: '下一步' };
for (const button of modes.querySelectorAll('[data-action="reset"], [data-action="previous"], [data-action="next"]')) {
  button.title = actionLabels[button.dataset.action];
  button.setAttribute('aria-label', button.title);
}
for (const button of modes.querySelectorAll('[data-action="play"]')) {
  const updatePlayLabel = () => {
    const playing = button.textContent.includes('暂停');
    button.classList.toggle('is-playing', playing);
    button.title = playing ? '暂停' : '播放';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(playing));
  };
  new MutationObserver(updatePlayLabel).observe(button, { childList: true, characterData: true, subtree: true });
  updatePlayLabel();
}
for (const button of modes.querySelectorAll('[data-action="voice"]')) {
  const updateVoiceLabel = () => {
    button.title = button.getAttribute('aria-pressed') === 'true' ? '关闭语音' : '开启语音';
    button.setAttribute('aria-label', button.title);
  };
  new MutationObserver(updateVoiceLabel).observe(button, { attributes: true, attributeFilter: ['aria-pressed'] });
  updateVoiceLabel();
}

const status = modes.querySelector('.go-study-play-status');
const buttons = [...modes.querySelectorAll('[data-go-mode]')];
let frame = null;
let ready = false;
let selectedMode = 'study';
let gameMode = 'manual';
let aiDisabled = false;
let loadTimer = null;
let pendingPosition = null;

function updateButtons() {
  for (const button of buttons) {
    const active = button.dataset.goMode === selectedMode;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
    button.disabled = selectedMode !== 'study' && aiDisabled
      && (button.dataset.goMode === 'human-ai' || button.dataset.goMode === 'ai-ai');
  }
}

function send(message) {
  frame.contentWindow.postMessage(message, window.location.origin);
}

function showStudy() {
  if (selectedMode === 'study') return;
  selectedMode = 'study';
  if (ready) {
    frame.contentWindow.dispatchEvent(new Event('go-stop-game-audio'));
    send({ type: 'go-play-suspend' });
  }
  panel.classList.remove('go-playing');
  layout.classList.remove('is-go-playing');
  if (frame) frame.hidden = true;
  pendingPosition = null;
  status.hidden = true;
  updateButtons();
}

function createFrame() {
  const size = Number(board.style.getPropertyValue('--size'));
  if (![9, 13, 19].includes(size)) throw new Error('无法确定当前教学棋盘尺寸。');
  frame = document.createElement('iframe');
  frame.className = 'go-study-play-frame';
  frame.title = '当前教学局面对弈';
  frame.src = `../play/index.html?embed=study&size=${size}`;
  frame.addEventListener('error', () => {
    showStudy();
    status.hidden = false;
    status.textContent = '对弈页面加载失败，请返回教学后重试。';
  });
  panel.append(frame);
  loadTimer = window.setTimeout(() => {
    if (ready) return;
    frame.remove();
    frame = null;
    showStudy();
    status.hidden = false;
    status.textContent = '对弈页面加载超时，请重新选择对弈模式。';
  }, 15000);
}

function showGame(nextMode) {
  if (selectedMode === 'study') {
    for (const controls of lessonControls) controls.dispatchEvent(new Event('go-pause-lesson'));
    const detail = {};
    window.dispatchEvent(new CustomEvent('go-get-lesson-position', { detail }));
    if (!detail.game) {
      status.hidden = false;
      status.textContent = '无法读取当前课程局面，不能开始对弈。';
      return;
    }
    const settings = loadGoSettings();
    const activeControls = lessonControls.find(controls => !controls.hidden);
    const komiControl = activeControls?.querySelector('[data-setting="komi"]');
    const komi = komiControl ? Number(komiControl.value)
      : settings.size === detail.game.size ? settings.komi : defaultKomi(detail.game.size);
    pendingPosition = { game: structuredClone(detail.game), komi, captureTarget: detail.captureTarget };
  }
  selectedMode = nextMode;
  panel.classList.add('go-playing');
  layout.classList.add('is-go-playing');
  status.hidden = false;
  status.textContent = '正在载入当前教学局面；选择课程或教学内容可返回。';
  updateButtons();
  if (!frame) {
    try {
      createFrame();
    } catch (error) {
      showStudy();
      status.hidden = false;
      status.textContent = `无法启动对弈：${error.message}`;
      return;
    }
  }
  frame.hidden = false;
  if (ready) {
    send({ type: 'go-play-position', ...pendingPosition, mode: nextMode });
    pendingPosition = null;
  }
}

modes.addEventListener('click', event => {
  const button = event.target.closest('[data-go-mode]');
  if (!button) return;
  showGame(button.dataset.goMode);
});

layout.querySelector('.lesson-nav').addEventListener('click', event => {
  if (event.target.closest('.lesson-nav-item')) showStudy();
}, true);
layout.querySelector('.lesson-sidebar')?.addEventListener('click', event => {
  if (event.target.closest('.lesson-record-panel button')) showStudy();
}, true);
layout.querySelector('.lesson-content').addEventListener('click', event => {
  if (event.target.closest('button')) showStudy();
}, true);
layout.querySelector('.lesson-content').addEventListener('change', event => {
  if (event.target.closest('select')) showStudy();
});
panel.querySelector('.mobile-course-back')?.addEventListener('click', showStudy, true);

window.addEventListener('message', event => {
  if (!frame || event.origin !== window.location.origin || event.source !== frame.contentWindow) return;
  if (event.data?.type === 'go-play-ready') {
    ready = true;
    window.clearTimeout(loadTimer);
    panel.classList.add('go-game-ready');
    if (selectedMode === 'study') send({ type: 'go-play-suspend' });
    else {
      send({ type: 'go-play-position', ...pendingPosition, mode: selectedMode });
      pendingPosition = null;
    }
  } else if (event.data?.type === 'go-play-state') {
    gameMode = event.data.mode;
    aiDisabled = event.data.aiDisabled;
    if (selectedMode !== 'study' && ready) {
      selectedMode = gameMode;
      updateButtons();
    }
  } else if (event.data?.type === 'go-play-position-error') {
    showStudy();
    status.hidden = false;
    status.textContent = `无法导入教学局面：${event.data.message}`;
  } else if (event.data?.type === 'go-play-height' && Number.isFinite(event.data.height)) {
    frame.style.height = `${Math.max(200, event.data.height)}px`;
  }
});

