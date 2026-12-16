import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createGame, getEngineHistory, getRepetitionSafeMoves, isLegalMove, makeMove, parseFen, toFen } from '../chinese-chess/core.mjs';
import { DEFAULT_ENGINE_SETTINGS } from '../chinese-chess/shared/engine-defaults.mjs';

const require = createRequire(import.meta.url);
const engine = require('../server/src/pikafishService.js');

const startFen = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';

try {
  const status = engine.getPikafishStatus();
  if (!status.available) {
    console.log('SKIP: Pikafish executable is not installed at the configured path.');
    process.exitCode = 0;
  } else {
    const result = await engine.getPikafishMove({
      fen: startFen,
      side: 'red',
      settings: { threads: 1, hash: 64, depth: 6, movetime: 500, multiPv: 2 }
    });
    assert.ok(result.bestMove, 'Pikafish returns a best move');
    assert.ok(result.move, 'Pikafish move is converted to board coordinates');
    const game = createGame(parseFen(startFen));
    assert.equal(isLegalMove(game, result.move.from, result.move.to), true, `Pikafish move ${result.bestMove} is legal`);
    assert.equal(result.side, 'red');
    assert.equal(makeMove(game, result.move.from, result.move.to), true, 'red move applies to shared rules core');

    const blackResult = await engine.getPikafishMove({
      fen: toFen(game),
      side: 'black',
      settings: { threads: 1, hash: 64, depth: 6, movetime: 500, multiPv: 1 }
    });
    assert.ok(blackResult.bestMove, 'Pikafish returns a reply for black');
    assert.equal(isLegalMove(game, blackResult.move.from, blackResult.move.to), true, `Pikafish move ${blackResult.bestMove} is legal for black`);
    const strongResult = await engine.getPikafishMove({
      fen: toFen(game), side: 'black', settings: DEFAULT_ENGINE_SETTINGS
    });
    assert.equal(strongResult.settings.depth, DEFAULT_ENGINE_SETTINGS.depth);
    assert.equal(strongResult.settings.movetime, DEFAULT_ENGINE_SETTINGS.movetime);
    assert.equal(strongResult.settings.multiPv, 1);
    assert.equal(strongResult.settings.threads, DEFAULT_ENGINE_SETTINGS.threads);
    assert.equal(strongResult.settings.hash, DEFAULT_ENGINE_SETTINGS.hash);
    assert.equal(isLegalMove(game, strongResult.move.from, strongResult.move.to), true);
    const repetition = createGame(parseFen('2raka3/3R3R1/4C4/9/9/2B6/4p4/6h2/1r2A4/c2K1A3 b - - 0 1'));
    const cycle = [
      [[8, 1], [9, 1]], [[9, 3], [8, 3]],
      [[9, 1], [8, 1]], [[8, 3], [9, 3]]
    ];
    for (let index = 0; index < 8; index += 1) {
      const [from, to] = cycle[index % cycle.length];
      assert.equal(makeMove(repetition, { row: from[0], col: from[1] }, { row: to[0], col: to[1] }), true);
    }
    const isolated = new engine.PikafishService();
    const search = isolated._searchPosition.bind(isolated);
    let first = true;
    isolated._searchPosition = request => {
      if (first) {
        first = false;
        return Promise.resolve({ bestMove: 'b1b0', move: { from: { row: 8, col: 1 }, to: { row: 9, col: 1 } } });
      }
      return search(request);
    };
    try {
      const varied = await isolated.getBestMove({
        fen: toFen(repetition), history: getEngineHistory(repetition), side: 'black',
        settings: { threads: 1, hash: 64, depth: 6, movetime: 500, multiPv: 1 }
      });
      assert.equal(varied.avoidedRepetitionLoss, true);
      assert.equal(isLegalMove(repetition, varied.move.from, varied.move.to), true);
      assert.equal(getRepetitionSafeMoves(repetition, varied.move), null);
    } finally {
      isolated.stop();
    }
    console.log(`PASS: red ${result.bestMove}; black ${blackResult.bestMove}; both legal.`);
  }
} finally {
  engine.stopPikafish();
}
