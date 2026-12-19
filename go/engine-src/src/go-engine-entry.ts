import { getKataGoEngineClient } from './engine/katago/client';
import type { BoardState, Move, Player } from './types';

const modelPath = './models/katago-small.bin.gz';
const modelUrl = new URL(/* @vite-ignore */ modelPath, import.meta.url).href;
const client = getKataGoEngineClient();

export function getModelUrl(): string {
  return modelUrl;
}

export function getEngineInfo() {
  return client.getEngineInfo();
}

export function initializeEngine(): Promise<void> {
  return client.init(modelUrl, 'webgpu');
}

type Analysis = Awaited<ReturnType<typeof client.analyze>>;

export function analyzePosition(args: {
  board: BoardState;
  currentPlayer: Player;
  moveHistory: Move[];
  komi: number;
  previousBoard?: BoardState;
  previousPreviousBoard?: BoardState;
}, signal?: { aborted: boolean; addAbortListener(listener: () => void): () => void }, options?: {
  visits: number;
  maxTimeMs: number;
  onProgress?: (analysis: Analysis) => void;
}): Promise<Analysis> {
  if (options && (!Number.isInteger(options.visits) || options.visits < 16
    || !Number.isFinite(options.maxTimeMs) || options.maxTimeMs <= 0)) {
    throw new Error('Invalid Go AI search limits.');
  }
  return client.analyze({
    ...args,
    signal,
    modelUrl,
    rules: 'chinese',
    visits: options?.visits ?? 64,
    maxTimeMs: options?.maxTimeMs ?? 1800,
    onProgress: options?.onProgress,
    reportDuringSearchEveryMs: options?.onProgress ? 250 : undefined,
    batchSize: 8,
    topK: 5,
    analysisPvLen: 8,
    ownershipMode: 'none',
    reuseTree: false
  });
}