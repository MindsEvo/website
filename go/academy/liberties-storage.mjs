import { libertyPosition, validateLibertiesBank } from './liberties-schema.mjs';

const sizes = [9, 13, 19];
const refPattern = /^p-[0-9a-f-]{36}$/;
const filePattern = /^liberties-positions-[0-9a-f-]{36}\.sgf$/;
const positionFilePattern = /^go-position-[0-9a-f]{64}\.sgf$/;

function parts(bank) {
  return [
    ...bank.demos.flatMap(demo => demo.steps),
    ...bank.practices.flatMap(practice => practice.steps || practice.examples || [practice]),
    ...(bank.quizzes || []).flatMap(quiz => quiz.steps || [quiz])
  ].filter(part => !part.editorDeleted);
}

function point(row, col) {
  return String.fromCharCode(97 + col, 97 + row);
}

function setupTree(ref, size, board, record, turn = 'B') {
  const stones = { B: [], W: [] };
  board.forEach((row, r) => row.forEach((color, c) => {
    if (color) stones[color].push(`[${point(r, c)}]`);
  }));
  return `(;FF[4]GM[1]CA[UTF-8]SZ[${size}]GN[${ref}-${size}]PL[${record?.turn || turn}]`
    + (record ? `KM[${record.komi}]` : '')
    + (stones.B.length ? `AB${stones.B.join('')}` : '')
    + (stones.W.length ? `AW${stones.W.join('')}` : '')
    + (record ? record.moves.map(move => `;${move.color}[${move.pass ? '' : point(move.row, move.col)}]`).join('') : '')
    + ')';
}

export function packLibertiesBank(input, nameForSgf, makeId, validate = validateLibertiesBank) {
  validate(input);
  const metadata = structuredClone(input);
  const refs = new Set();
  const files = new Map();
  for (const part of parts(metadata)) {
    const ref = part.positionRef || `p-${makeId()}`;
    if (!refPattern.test(ref) || refs.has(ref)) throw new Error('题库局面编号无效或重复。');
    refs.add(ref);
    part.sgfFiles = {};
    for (const size of sizes) {
      const sgf = `${setupTree(ref, size, libertyPosition(part, size).board, part.records?.[size], part.turn)}\n`;
      const name = nameForSgf(sgf);
      if (!positionFilePattern.test(name)) throw new Error('围棋棋谱文件名无效。');
      part.sgfFiles[size] = name;
      files.set(name, sgf);
    }
    part.positionRef = ref;
    delete part.stones;
    delete part.positions;
    if (part.records) {
      part.records = Object.fromEntries(Object.entries(part.records).map(([size, record]) => [size, { explanation: record.explanation }]));
    }
  }
  metadata.format = 'sgf-positions-v2';
  return { metadata, files };
}

function parseCollection(source) {
  if (typeof source !== 'string') throw new Error('棋谱内容无效。');
  let index = 0;
  const result = new Map();
  const skip = () => { while (/\s/.test(source[index] || '') && index < source.length) index += 1; };
  const expect = char => {
    skip();
    if (source[index++] !== char) throw new Error('棋谱格式无效。');
  };
  while (true) {
    skip();
    if (index === source.length) break;
    expect('(');
    expect(';');
    const properties = new Map();
    while (true) {
      skip();
      if (source[index] === ')' || source[index] === ';') break;
      const name = /^[A-Z]+/.exec(source.slice(index))?.[0];
      if (!name || properties.has(name) || !['FF', 'GM', 'CA', 'SZ', 'GN', 'PL', 'KM', 'AB', 'AW'].includes(name)) {
        throw new Error('棋谱包含不支持或重复的属性。');
      }
      index += name.length;
      const values = [];
      skip();
      while (source[index] === '[') {
        index += 1;
        const end = source.indexOf(']', index);
        if (end < 0 || source.slice(index, end).includes('\\')) throw new Error('棋谱属性格式无效。');
        values.push(source.slice(index, end));
        index = end + 1;
        skip();
      }
      if (!values.length) throw new Error('棋谱属性缺少值。');
      properties.set(name, values);
    }
    const one = name => {
      const values = properties.get(name);
      if (!values || values.length !== 1) throw new Error(`棋谱 ${name} 属性无效。`);
      return values[0];
    };
    const turn = one('PL');
    if (one('FF') !== '4' || one('GM') !== '1' || one('CA') !== 'UTF-8' || !['B', 'W'].includes(turn)) {
      throw new Error('棋谱格式或行棋方不受支持。');
    }
    const size = Number(one('SZ'));
    const name = one('GN');
    if (!sizes.includes(size) || !new RegExp(`^p-[0-9a-f-]{36}-${size}$`).test(name) || result.has(name)) {
      throw new Error('棋谱局面编号或棋盘尺寸无效。');
    }
    const board = Array.from({ length: size }, () => Array(size).fill(null));
    for (const [property, color] of [['AB', 'B'], ['AW', 'W']]) {
      for (const value of properties.get(property) || []) {
        if (!/^[a-s]{2}$/.test(value)) throw new Error('棋谱坐标无效。');
        const col = value.charCodeAt(0) - 97;
        const row = value.charCodeAt(1) - 97;
        if (row >= size || col >= size || board[row][col]) throw new Error('棋谱棋子越界或重叠。');
        board[row][col] = color;
      }
    }
    const moves = [];
    while (source[index] === ';') {
      index += 1;
      skip();
      const color = source[index++];
      if (!['B', 'W'].includes(color) || source[index++] !== '[') throw new Error('棋谱着法格式无效。');
      const end = source.indexOf(']', index);
      if (end < 0) throw new Error('棋谱着法格式无效。');
      const value = source.slice(index, end);
      index = end + 1;
      skip();
      if (value === '') moves.push({ color, pass: true });
      else {
        if (!/^[a-s]{2}$/.test(value)) throw new Error('棋谱着法坐标无效。');
        moves.push({ color, row: value.charCodeAt(1) - 97, col: value.charCodeAt(0) - 97, pass: false });
      }
    }
    expect(')');
    const komiValue = properties.has('KM') ? one('KM') : null;
    if (komiValue !== null && !/^(?:\d+)(?:\.\d+)?$/.test(komiValue)) throw new Error('棋谱贴目无效。');
    const komi = komiValue === null ? null : Number(komiValue);
    result.set(name, { board, turn, komi, moves });
  }
  return result;
}

function storedFiles(metadata) {
  if (metadata?.format === 'sgf-positions-v1' && filePattern.test(metadata.sgfFile)) return [metadata.sgfFile];
  if (metadata?.format !== 'sgf-positions-v2') {
    throw new Error('围棋题库索引格式无效。');
  }
  const files = [];
  for (const part of parts(metadata)) {
    if (!part.sgfFiles || Object.keys(part.sgfFiles).length !== sizes.length) throw new Error('题库棋谱文件索引无效。');
    for (const size of sizes) {
      const name = part.sgfFiles[size];
      if (!positionFilePattern.test(name)) throw new Error('题库棋谱文件名无效。');
      files.push(name);
    }
  }
  return [...new Set(files)];
}

export function unpackLibertiesBank(metadata, files, validate = validateLibertiesBank) {
  const names = storedFiles(metadata);
  const boards = new Map();
  for (const name of names) {
    const source = files.get(name);
    if (source === undefined) throw new Error('题库棋谱文件缺失。');
    const games = parseCollection(source);
    if (metadata.format === 'sgf-positions-v2' && games.size !== 1) throw new Error('单局棋谱文件必须包含一个棋局。');
    for (const [key, game] of games) {
      if (boards.has(key)) throw new Error('题库棋谱局面编号重复。');
      boards.set(key, { ...game, file: name });
    }
  }
  const bank = structuredClone(metadata);
  delete bank.format;
  delete bank.sgfFile;
  const refs = new Set();
  for (const part of parts(bank)) {
    const ref = part.positionRef;
    if (!refPattern.test(ref) || refs.has(ref)) throw new Error('题库局面编号无效或重复。');
    refs.add(ref);
    part.positions = {};
    for (const size of sizes) {
      const name = `${ref}-${size}`;
      const game = boards.get(name);
      if (!game) throw new Error(`题库缺少 ${size} 路棋局。`);
      if (metadata.format === 'sgf-positions-v2' && part.sgfFiles[size] !== game.file) throw new Error('题库棋谱索引与局面不匹配。');
      boards.delete(name);
      const { row, col } = libertyPosition({ ...part, stones: [] }, size);
      part.positions[size] = game.board.flatMap((line, r) => line.flatMap((color, c) =>
        color ? [[r - row, c - col, color]] : []));
      const record = part.records?.[size];
      if (record) {
        if (typeof record.explanation !== 'string' || Object.keys(record).some(key => key !== 'explanation') || game.komi === null) {
          throw new Error('题库棋谱解说无效。');
        }
        part.records[size] = { turn: game.turn, komi: game.komi, moves: game.moves, explanation: record.explanation };
      } else {
        // Older position-only SGFs always used PL[B], even when the metadata specified white.
        if (game.moves.length || game.komi !== null || !['B', part.turn].includes(game.turn)) {
          throw new Error('棋谱着法缺少对应题库记录。');
        }
      }
    }
    part.stones = structuredClone(part.positions[9]);
    delete part.sgfFiles;
  }
  if (boards.size) throw new Error('棋谱包含未关联的局面。');
  return validate(bank);
}

export async function loadStoredLibertiesBank(metadata, bankUrl, validate = validateLibertiesBank) {
  if (!metadata?.format) return validate(structuredClone(metadata));
  const names = storedFiles(metadata);
  const files = await Promise.all(names.map(async name => {
    const url = new URL(name, bankUrl);
    let sgf;
    if (url.protocol === 'file:' && typeof process !== 'undefined' && process.versions?.node) {
      const { readFile } = await import('node:fs/promises');
      sgf = await readFile(url, 'utf8');
    } else {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`棋谱文件加载失败（HTTP ${response.status}）：${name}`);
      sgf = await response.text();
    }
    if (metadata.format === 'sgf-positions-v2') {
      if (!globalThis.crypto?.subtle) throw new Error('当前环境无法验证棋谱文件。');
      const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(sgf));
      const hex = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
      if (name !== `go-position-${hex}.sgf`) throw new Error(`棋谱文件内容校验失败：${name}`);
    }
    return [name, sgf];
  }));
  return unpackLibertiesBank(metadata, new Map(files), validate);
}
