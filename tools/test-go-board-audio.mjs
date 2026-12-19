import assert from 'node:assert/strict';
import { createGoBoardAudio } from '../go/board-audio.mjs';

const original = {
  Audio: globalThis.Audio,
  window: globalThis.window,
  SpeechSynthesisUtterance: globalThis.SpeechSynthesisUtterance
};
let plays = 0;
let failSound = false;
let canceled = 0;
const spoken = [];
const messages = [];

try {
  globalThis.Audio = class {
    constructor(url) {
      assert.match(url.pathname, /\/chess\/play\/assets\/sounds\/move\.wav$/);
    }
    play() {
      plays += 1;
      return failSound ? Promise.reject(new Error('blocked')) : Promise.resolve();
    }
  };
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text; }
  };
  globalThis.window = {
    SpeechSynthesisUtterance: globalThis.SpeechSynthesisUtterance,
    speechSynthesis: {
      speak(utterance) { spoken.push(utterance); },
      cancel() { canceled += 1; }
    }
  };
  const audio = createGoBoardAudio({ onStatus: message => messages.push(message) });
  audio.move();
  assert.equal(plays, 1);
  audio.setSoundEnabled(false);
  audio.move();
  assert.equal(plays, 1);
  audio.speak('对局结束，黑方胜。');
  assert.equal(spoken[0].text, '对局结束，黑方胜。');
  assert.equal(spoken[0].lang, 'zh-CN');
  audio.setVoiceEnabled(false);
  assert.equal(canceled, 1);
  audio.speak('不应播放');
  assert.equal(spoken.length, 1);
  audio.setVoiceEnabled(true);
  audio.speak('数子确认');
  spoken[0].onerror({ error: 'interrupted' });
  audio.stop();
  assert.equal(canceled, 2);
  audio.stop();
  assert.equal(canceled, 2);
  audio.setSoundEnabled(true);
  failSound = true;
  audio.move();
  await Promise.resolve();
  assert.match(messages.at(-1), /落子音效播放失败.*blocked/);
  delete window.speechSynthesis;
  audio.speak('对局结束');
  assert.match(messages.at(-1), /不支持语音/);
  console.log('Go board audio passed: independent toggles, cancellation and playback errors.');
} finally {
  for (const [name, value] of Object.entries(original)) {
    if (value === undefined) delete globalThis[name];
    else globalThis[name] = value;
  }
}
