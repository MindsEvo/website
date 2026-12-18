import { BOARD_SIZES } from './core.mjs';

const STORAGE_KEY = 'mindsevo.go.settings';
const DEFAULT_KOMI = Object.freeze({ 9: 3.5, 13: 4.5, 19: 7.5 });
export const KOMI_OPTIONS = Object.freeze(Array.from({ length: 21 }, (_, index) => index / 2));

export function defaultKomi(size) {
  if (!BOARD_SIZES.includes(size)) throw new Error('不支持的棋盘尺寸。');
  return DEFAULT_KOMI[size];
}

export function loadGoSettings() {
  try {
    const stored = globalThis.localStorage.getItem(STORAGE_KEY);
    if (stored === null) return { size: 9, komi: defaultKomi(9) };
    const settings = JSON.parse(stored);
    if (!BOARD_SIZES.includes(settings.size) || !KOMI_OPTIONS.includes(settings.komi)) {
      throw new Error('棋盘或贴目设置无效。');
    }
    return settings;
  } catch (error) {
    console.warn('无法读取围棋设置，已使用默认设置。', error);
    return { size: 9, komi: defaultKomi(9) };
  }
}

export function saveGoSettings(size, komi) {
  if (!BOARD_SIZES.includes(size) || !KOMI_OPTIONS.includes(komi)) throw new Error('棋盘或贴目设置无效。');
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify({ size, komi }));
    return true;
  } catch (error) {
    console.warn('无法保存围棋设置。', error);
    return false;
  }
}

export function populateKomiOptions(select) {
  for (const komi of KOMI_OPTIONS) {
    const option = document.createElement('option');
    option.value = String(komi);
    option.textContent = `${komi} 目`;
    select.append(option);
  }
}
