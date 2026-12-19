export function createGoBoardAudio({ onStatus }) {
  const sound = new Audio(new URL('../chess/play/assets/sounds/move.wav', import.meta.url));
  sound.preload = 'auto';
  let soundEnabled = true;
  let voiceEnabled = true;
  let currentSpeech = null;

  function stop() {
    if (!currentSpeech) return;
    currentSpeech = null;
    window.speechSynthesis.cancel();
  }

  function move() {
    if (!soundEnabled) return;
    try {
      sound.currentTime = 0;
      sound.play().catch(error => onStatus(`落子音效播放失败：${error.message}`));
    } catch (error) {
      onStatus(`落子音效播放失败：${error.message}`);
    }
  }

  function speak(text) {
    if (!voiceEnabled) return;
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      onStatus('当前浏览器不支持语音提示。');
      return;
    }
    stop();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.volume = 0.8;
    currentSpeech = utterance;
    utterance.onend = () => {
      if (currentSpeech === utterance) currentSpeech = null;
    };
    utterance.onerror = event => {
      if (currentSpeech !== utterance) return;
      currentSpeech = null;
      if (!['canceled', 'interrupted'].includes(event.error)) {
        onStatus(`语音播放失败：${event.error || '未知错误'}`);
      }
    };
    try {
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      currentSpeech = null;
      onStatus(`语音播放失败：${error.message}`);
    }
  }

  return {
    move,
    speak,
    stop,
    getSoundEnabled: () => soundEnabled,
    getVoiceEnabled: () => voiceEnabled,
    setSoundEnabled(enabled) { soundEnabled = enabled; },
    setVoiceEnabled(enabled) {
      voiceEnabled = enabled;
      if (!enabled) stop();
    }
  };
}
