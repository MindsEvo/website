const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const DEFAULT_BANK_ROOT = path.resolve(__dirname, "../../chinese-chess/bank/endgame/L1");
const CUSTOM_ID_RE = /^(eg|at|tac|oc|comp)_([\p{L}\p{N}]+)_(L[1-3])-(\d{3})$/u;
const CUSTOM_TYPES = { eg: "endgame", at: "attacking", tac: "tactics", oc: "opening", comp: "comprehensive" };
const PIECE_LIMITS = { K: 1, A: 2, E: 2, H: 2, R: 2, C: 2, P: 5 };
const PIECE_LABELS = { K: "帅", A: "仕", E: "相", H: "马", R: "车", C: "炮", P: "兵", k: "将", a: "士", e: "象", h: "马", r: "车", c: "炮", p: "卒" };

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function parseFen(fen) {
  const fields = String(fen || "").trim().split(/\s+/);
  if (fields.length !== 6 || !/^[rbw]$/i.test(fields[1])) throw httpError(400, "FEN 需要包含棋盘、行棋方及完整六个字段。");
  const ranks = fields[0].split("/");
  if (ranks.length !== 10) throw httpError(400, "象棋 FEN 必须包含 10 行棋盘。");
  const counts = Object.fromEntries(Object.keys(PIECE_LIMITS).flatMap(code => [[code, 0], [code.toLowerCase(), 0]]));
  for (const [rankIndex, rank] of ranks.entries()) {
    let width = 0;
    for (const token of rank) {
      const piece = { N: "H", n: "h", B: "E", b: "e" }[token] || token;
      if (/^[1-9]$/.test(token)) {
        width += Number(token);
      } else if (PIECE_LABELS[piece]) {
        width += 1;
        counts[piece] += 1;
      } else {
        throw httpError(400, `FEN 第 ${rankIndex + 1} 行含无效棋子符号。`);
      }
    }
    if (width !== 9) throw httpError(400, `FEN 第 ${rankIndex + 1} 行必须正好有 9 路。`);
  }
  for (const color of ["red", "black"]) {
    const king = color === "red" ? "K" : "k";
    if (counts[king] !== 1) throw httpError(400, "局面必须恰好包含红帅和黑将各一枚。");
  }
  for (const [type, maximum] of Object.entries(PIECE_LIMITS)) {
    if (counts[type] > maximum || counts[type.toLowerCase()] > maximum) {
      throw httpError(400, `每方${PIECE_LABELS[type]}的数量不能超过 ${maximum} 枚。`);
    }
  }
  return { fen: fields.join(" "), counts };
}

function validateId(value) {
  const id = String(value || "").trim();
  if (!CUSTOM_ID_RE.test(id)) throw httpError(400, "编号必须符合 eg/at/tac/oc/comp_棋局名_L1/L2/L3-001 格式，并使用三位序号。");
  return id;
}

function puzzleBoardSide(input, previous) {
  if (input.boardSide !== undefined && !["red", "black"].includes(input.boardSide)) {
    throw httpError(400, "棋盘朝向必须是 red 或 black。");
  }
  return input.boardSide ?? previous?.boardSide ?? "red";
}

function reservedPuzzleIds(item) {
  return [item.id, item.previousId, item.originalId, ...(Array.isArray(item.previousIds) ? item.previousIds : [])].filter(Boolean);
}

function relativePuzzleFiles(id, version) {
  const suffix = String(version).padStart(3, "0");
  return {
    solution: `custom/${id}/${id}-${suffix}.txt`,
    explanation: `custom/${id}/${id}_exp-${suffix}.txt`
  };
}

async function readManifest(root) {
  const file = path.join(root, "manifest.json");
  const parsed = JSON.parse(await fs.readFile(file, "utf8"));
  if (!Array.isArray(parsed.categories)) throw httpError(500, "象棋残局题库 manifest 格式不正确。");
  return { file, data: parsed };
}

async function writeAtomic(file, contents) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, contents, "utf8");
    await fs.rename(temporary, file);
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
}

function classificationCatalogPaths(root) {
  const bankRoot = path.resolve(root, "../..");
  return {
    bankRoot,
    catalogFile: path.join(bankRoot, "classifications.json"),
    manifestFiles: [
      path.join(bankRoot, "manifest.json"),
      path.join(root, "manifest.json")
    ]
  };
}

function validateClassificationGroups(groups) {
  if (!groups || typeof groups !== "object" || Array.isArray(groups)) {
    throw httpError(400, "分类目录格式无效。");
  }
  for (const [family, familyGroups] of Object.entries(groups)) {
    if (!/^(endgame|attacking|tactics|opening|comprehensive)$/.test(family)
      || !familyGroups || typeof familyGroups !== "object" || Array.isArray(familyGroups)) {
      throw httpError(400, "分类目录包含无效的棋种或组分类。");
    }
    for (const [group, categories] of Object.entries(familyGroups)) {
      if (!group.trim() || group === "待定" || !Array.isArray(categories)) {
        throw httpError(400, "组分类无效，且不能使用历史状态“待定”。");
      }
      if (new Set(categories).size !== categories.length
        || categories.some(category => typeof category !== "string" || !category.trim() || category === "待定")) {
        throw httpError(400, "子分类名称无效或重复，且不能使用历史状态“待定”。");
      }
    }
  }
  return groups;
}

async function loadClassificationGroups(root = DEFAULT_BANK_ROOT) {
  const { catalogFile } = classificationCatalogPaths(root);
  const { CLASSIFICATION_GROUPS } = await import("../../chinese-chess/academy/classification.mjs");
  try {
    const saved = JSON.parse(await fs.readFile(catalogFile, "utf8"));
    return validateClassificationGroups(saved.groups);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return Object.fromEntries(Object.entries(CLASSIFICATION_GROUPS).map(([family, groups]) => [
      family, Object.fromEntries(Object.entries(groups).map(([group, categories]) => [group, [...categories]]))
    ]));
  }
}

async function saveClassificationGroups(file, groups) {
  validateClassificationGroups(groups);
  await writeAtomic(file, `${JSON.stringify({ version: 1, groups }, null, 2)}\n`);
}

async function updateStoredClassifications(root, transform) {
  const { manifestFiles } = classificationCatalogPaths(root);
  const updates = [];
  for (const file of manifestFiles) {
    const text = await fs.readFile(file, "utf8");
    const manifest = JSON.parse(text);
    let changed = false;
    for (const category of manifest.categories || []) {
      for (const item of category.items || []) {
        if (!Array.isArray(item.classifications)) continue;
        const next = item.classifications.map(transform);
        if (next.some((entry, index) => entry !== item.classifications[index])) {
          item.classifications = next;
          changed = true;
        }
      }
    }
    if (changed) updates.push({ file, previous: text, next: `${JSON.stringify(manifest, null, 2)}\n` });
  }
  const written = [];
  try {
    for (const update of updates) {
      await writeAtomic(update.file, update.next);
      written.push(update);
    }
  } catch (error) {
    const rollbackErrors = [];
    for (const update of written.reverse()) {
      try { await writeAtomic(update.file, update.previous); }
      catch (rollbackError) { rollbackErrors.push(rollbackError.message); }
    }
    if (rollbackErrors.length) throw httpError(500, `${error.message}；分类回滚失败：${rollbackErrors.join("；")}`);
    throw error;
  }
  return async () => {
    const rollbackErrors = [];
    for (const update of [...updates].reverse()) {
      try { await writeAtomic(update.file, update.previous); }
      catch (rollbackError) { rollbackErrors.push(rollbackError.message); }
    }
    if (rollbackErrors.length) throw httpError(500, rollbackErrors.join("；"));
  };
}

async function getClassificationCatalog(options = {}) {
  const root = options.bankRoot || DEFAULT_BANK_ROOT;
  return { groups: await loadClassificationGroups(root) };
}

async function updateClassificationCatalog(input, options = {}) {
  const root = options.bankRoot || DEFAULT_BANK_ROOT;
  const { bankRoot, catalogFile, manifestFiles } = classificationCatalogPaths(root);
  const groups = await loadClassificationGroups(root);
  const { action, family, group, category, name } = input;
  if (!groups[family]) throw httpError(400, "请选择有效的棋局类型。");
  let rollbackStoredClassifications = null;
  const validName = value => typeof value === "string" && value.trim().length <= 40
    && /^[\p{L}\p{N}][\p{L}\p{N} _（）()·-]*$/u.test(value.trim())
    && value.trim() !== "待定";
  const assertName = value => {
    if (!validName(value)) throw httpError(400, "分类名称需为 1–40 个中英文、数字或常用连接符。");
    return value.trim();
  };
  const usedByPuzzles = async predicate => {
    let count = 0;
    for (const file of manifestFiles) {
      const manifest = JSON.parse(await fs.readFile(file, "utf8"));
      for (const item of (manifest.categories || []).flatMap(entry => entry.items || [])) {
        if (item.classifications?.some(predicate)) count += 1;
      }
    }
    return count;
  };

  if (action === "add-group") {
    const newGroup = assertName(group);
    const firstCategory = assertName(category);
    if (groups[family][newGroup]) throw httpError(409, "组分类已存在。");
    groups[family][newGroup] = [firstCategory];
  } else if (action === "add-category") {
    const targetGroup = groups[family][group];
    if (!targetGroup) throw httpError(404, "组分类不存在。");
    const newCategory = assertName(category);
    if (targetGroup.includes(newCategory)) throw httpError(409, "子分类已存在。");
    targetGroup.push(newCategory);
  } else if (action === "rename-group") {
    if (!groups[family][group]) throw httpError(404, "组分类不存在。");
    const newGroup = assertName(name);
    if (groups[family][newGroup]) throw httpError(409, "目标组分类已存在。");
    const count = await usedByPuzzles(entry => entry.family === family && entry.group === group);
    const next = {};
    for (const [key, values] of Object.entries(groups[family])) next[key === group ? newGroup : key] = values;
    groups[family] = next;
    if (count) rollbackStoredClassifications = await updateStoredClassifications(root, entry =>
      entry.family === family && entry.group === group ? { ...entry, group: newGroup } : entry);
  } else if (action === "rename-category") {
    if (!groups[family][group]?.includes(category)) throw httpError(404, "子分类不存在。");
    const newCategory = assertName(name);
    if (groups[family][group].includes(newCategory)) throw httpError(409, "目标子分类已存在。");
    const count = await usedByPuzzles(entry =>
      entry.family === family && entry.group === group && entry.category === category);
    groups[family][group] = groups[family][group].map(value => value === category ? newCategory : value);
    if (count) rollbackStoredClassifications = await updateStoredClassifications(root, entry =>
      entry.family === family && entry.group === group && entry.category === category
        ? { ...entry, category: newCategory } : entry);
  } else if (action === "delete-group") {
    if (!groups[family][group]) throw httpError(404, "组分类不存在。");
    const count = await usedByPuzzles(entry => entry.family === family && entry.group === group);
    if (count) throw httpError(409, `该组分类仍关联 ${count} 个棋局，请先迁移棋局分类。`);
    delete groups[family][group];
  } else if (action === "delete-category") {
    if (!groups[family][group]?.includes(category)) throw httpError(404, "子分类不存在。");
    const count = await usedByPuzzles(entry =>
      entry.family === family && entry.group === group && entry.category === category);
    if (count) throw httpError(409, `该子分类仍关联 ${count} 个棋局，请先迁移棋局分类。`);
    groups[family][group] = groups[family][group].filter(value => value !== category);
  } else {
    throw httpError(400, "不支持的分类操作。");
  }

  try {
    await fs.mkdir(bankRoot, { recursive: true });
    await saveClassificationGroups(catalogFile, groups);
  } catch (error) {
    if (rollbackStoredClassifications) {
      try { await rollbackStoredClassifications(); }
      catch (rollbackError) {
        throw httpError(500, `${error.message}；题目分类回滚失败：${rollbackError.message}`);
      }
    }
    throw error;
  }
  return { groups };
}

async function clearMetadataClassificationPending(item, base) {
  if (!item.metadata) return;
  const root = path.resolve(base);
  const file = path.resolve(root, item.metadata);
  if (!file.startsWith(root + path.sep)) throw httpError(500, `棋局 ${item.id} 的元数据路径无效。`);
  const metadata = JSON.parse(await fs.readFile(file, "utf8"));
  if (!Object.hasOwn(metadata, "classificationPending")) return;
  delete metadata.classificationPending;
  await writeAtomic(file, `${JSON.stringify(metadata, null, 2)}\n`);
}

async function findExactDuplicates(fen, root, customManifest) {
  const bankRoot = path.resolve(root, "../..");
  const mainManifest = JSON.parse(await fs.readFile(path.join(bankRoot, "manifest.json"), "utf8"));
  if (!Array.isArray(mainManifest.categories)) throw httpError(500, "象棋题库 manifest 格式不正确。");
  const { parseFen: parseBoard } = await import("../../chinese-chess/core.mjs");
  const key = value => {
    const position = parseBoard(value);
    return JSON.stringify([position.board, position.turn]);
  };
  const positionKey = key(fen);
  const entries = [
    ...mainManifest.categories.flatMap(category => category.items.map(item => ({ item, base: bankRoot }))),
    ...(customManifest.categories.find(category => category.key === "custom")?.items || [])
      .map(item => ({ item, base: root }))
  ];
  const matches = [];
  for (const { item, base } of entries) {
    const file = path.resolve(base, item.fen);
    if (!file.startsWith(path.resolve(base) + path.sep)) throw httpError(500, `棋局 ${item.id} 的局面路径无效。`);
    try {
      if (key(await fs.readFile(file, "utf8")) === positionKey) matches.push(item.id);
    } catch (error) {
      throw httpError(500, `读取或解析棋局 ${item.id} 失败：${error.message}`);
    }
  }
  return [...new Set(matches)];
}

async function validateClassificationInput(input, root = DEFAULT_BANK_ROOT) {
  const groups = await loadClassificationGroups(root);
  const { validClassification } = await import("../../chinese-chess/academy/classification.mjs");
  if (!Array.isArray(input.classifications) || !input.classifications.length
    || input.classifications.some(entry => !validClassification(entry, groups))) {
    throw httpError(400, "请选择有效的主分类和子分类。");
  }
  const isPending = entry => entry.group === "待定" || entry.category === "待定";
  const classifications = input.classifications.some(entry => !isPending(entry))
    ? input.classifications.filter(entry => !isPending(entry))
    : input.classifications;
  const unique = new Set(classifications.map(entry => JSON.stringify([entry.family, entry.group, entry.category])));
  if (unique.size !== classifications.length) throw httpError(400, "分类不能重复。");
  if (!Array.isArray(input.lessonSections) || !input.lessonSections.length
    || input.lessonSections.some(section => !["observation", "practice"].includes(section))
    || new Set(input.lessonSections).size !== input.lessonSections.length) {
    throw httpError(400, "请至少选择一个有效的课程展示入口。");
  }
  if (input.comprehensiveSections != null && (!Array.isArray(input.comprehensiveSections)
    || !input.comprehensiveSections.length
    || input.comprehensiveSections.some(section => !["observation", "practice"].includes(section))
    || new Set(input.comprehensiveSections).size !== input.comprehensiveSections.length)) {
    throw httpError(400, "综合运用展示入口无效。");
  }
  return {
    classifications: classifications.map(({ family, group, category }) => ({ family, group, category })),
    lessonSections: [...input.lessonSections],
    ...(input.comprehensiveSections !== undefined ? { comprehensiveSections: input.comprehensiveSections } : {})
  };
}

async function savePuzzleClassification(input, options = {}) {
  const root = options.bankRoot || DEFAULT_BANK_ROOT;
  const id = String(input.id || "");
  const classification = await validateClassificationInput(input, root);
  const { file: customFile, data: custom } = await readManifest(root);
  const customItem = custom.categories.find(category => category.key === "custom")?.items.find(item => item.id === id);
  const hasClassifiedClassification = classification.classifications.some(entry => entry.group !== "待定" && entry.category !== "待定");
  if (customItem) {
    Object.assign(customItem, classification);
    if (hasClassifiedClassification) {
      delete customItem.classificationPending;
      await clearMetadataClassificationPending(customItem, root);
    }
    await writeAtomic(customFile, `${JSON.stringify(custom, null, 2)}\n`);
    return { id };
  }
  const bankRoot = path.resolve(root, "../..");
  const file = path.join(bankRoot, "manifest.json");
  const manifest = JSON.parse(await fs.readFile(file, "utf8"));
  const items = manifest.categories.flatMap(category => category.items).filter(item => item.id === id);
  if (items.length !== 1) throw httpError(items.length ? 409 : 404, "棋局不存在或编号不唯一。");
  Object.assign(items[0], classification);
  if (hasClassifiedClassification) {
    delete items[0].classificationPending;
    await clearMetadataClassificationPending(items[0], bankRoot);
  }
  await writeAtomic(file, `${JSON.stringify(manifest, null, 2)}\n`);
  return { id };
}

async function replacePuzzle(input, options = {}) {
  const root = options.bankRoot || DEFAULT_BANK_ROOT;
  const bankRoot = path.resolve(root, "../..");
  const id = validateId(input.id);
  const [, prefix, , level, sequence] = id.match(CUSTOM_ID_RE);
  const title = String(input.title || "").trim();
  if (!title || title.length > 80) throw httpError(400, "棋局名称不能为空，且不能超过 80 个字符。");
  const { fen } = parseFen(input.fen);
  const classification = await validateClassificationInput(input, root);
  if (classification.classifications[0].family !== CUSTOM_TYPES[prefix]) {
    throw httpError(400, "主分类类型必须与棋局编号一致。");
  }
  const { file: customFile, data: custom } = await readManifest(root);
  const mainFile = path.join(bankRoot, "manifest.json");
  const main = JSON.parse(await fs.readFile(mainFile, "utf8"));
  const entries = [
    ...main.categories.flatMap(category => category.items.map((item, index) => ({ item, category, index, base: bankRoot, file: mainFile, manifest: main, custom: false }))),
    ...(custom.categories.find(category => category.key === "custom")?.items || [])
      .map((item, index) => ({ item, category: custom.categories.find(category => category.key === "custom"), index, base: root, file: customFile, manifest: custom, custom: true }))
  ];
  const targets = entries.filter(entry => entry.item.id === input.replaceId);
  if (targets.length !== 1) throw httpError(targets.length ? 409 : 404, "替换目标不存在或编号不唯一，请重新检查。");
  const target = targets[0];
  if (target.item.title !== input.expectedTitle) throw httpError(409, "替换目标已发生变化，请重新检查。");
  if (target.custom) validateId(target.item.id);
  if (id === target.item.id) throw httpError(409, "替换时请使用新的编号。");
  if (entries.some(entry => reservedPuzzleIds(entry.item).includes(id))) throw httpError(409, "新编号已被使用或保留用于追溯，请重新保存以生成可用序号。");
  if (!(await findExactDuplicates(fen, root, custom)).includes(target.item.id)) {
    throw httpError(409, "替换目标的局面或行棋方已变化，请重新检查。");
  }
  const previous = target.item;
  for (const relative of [previous.fen, previous.metadata, ...(previous.solutions || []), ...(previous.explanations || []), ...(previous.pgn || [])].filter(Boolean)) {
    const file = path.resolve(target.base, relative);
    if (!file.startsWith(path.resolve(target.base) + path.sep)) throw httpError(500, "原棋局材料路径无效。");
    try { await fs.access(file); }
    catch (error) { throw httpError(500, `原棋局材料无法读取：${relative}（${error.message}）`); }
  }
  const previousIds = [...new Set([...(previous.previousIds || []), previous.id])].filter(oldId => oldId !== id);
  const item = { ...previous, ...classification, id, title, label: title, previousIds, boardSide: puzzleBoardSide(input, previous) };
  delete item.namingPending;
  delete item.classificationPending;
  let directory;
  if (id !== previous.id) {
    directory = path.join(target.custom ? root : bankRoot, target.custom ? "custom" : "rootgene-replacements", id);
    try {
      await fs.mkdir(directory, { recursive: false });
    } catch (error) {
      if (error.code === "ENOENT") {
        await fs.mkdir(path.dirname(directory), { recursive: true });
        await fs.mkdir(directory);
      } else if (error.code === "EEXIST") {
        throw httpError(409, "新编号的材料目录已存在，未覆盖；请使用其他序号。");
      } else throw error;
    }
  }
  try {
    if (target.custom && directory) {
      const source = path.join(root, "custom", previous.id);
      const entriesInDirectory = await fs.readdir(source, { withFileTypes: true });
      for (const entry of entriesInDirectory) {
        const newName = entry.name.startsWith(previous.id) ? id + entry.name.slice(previous.id.length) : entry.name;
        await fs.cp(path.join(source, entry.name), path.join(directory, newName), { recursive: true, errorOnExist: true, force: false });
      }
      const mapFile = file => {
        const oldPrefix = `custom/${previous.id}/`;
        if (!file.startsWith(oldPrefix)) throw httpError(409, "手工棋局材料路径异常，未进行替换。");
        const name = file.slice(oldPrefix.length);
        return `custom/${id}/${name.startsWith(previous.id) ? id + name.slice(previous.id.length) : name}`;
      };
      item.fen = mapFile(previous.fen);
      item.metadata = mapFile(previous.metadata);
      item.solutions = (previous.solutions || []).map(mapFile);
      item.explanations = (previous.explanations || []).map(mapFile);
      const metadataPath = path.join(directory, `${id}.json`);
      const metadata = JSON.parse(await fs.readFile(metadataPath, "utf8"));
      Object.assign(metadata, { id, title, type: CUSTOM_TYPES[prefix], difficulty: level, sequence: Number(sequence), previousIds, boardSide: item.boardSide });
      await writeAtomic(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`);
      item.type = CUSTOM_TYPES[prefix];
      item.difficulty = level;
    } else if (!target.custom && directory && previous.metadata) {
      const oldMetadataPath = path.resolve(bankRoot, previous.metadata);
      if (!oldMetadataPath.startsWith(bankRoot + path.sep)) throw httpError(500, "原棋局元数据路径无效。");
      const metadata = JSON.parse(await fs.readFile(oldMetadataPath, "utf8"));
      if ("geneId" in metadata) metadata.geneId = id;
      if ("id" in metadata) metadata.id = id;
      if (metadata.displayInfo) metadata.displayInfo.chineseName = title;
      if ("title" in metadata) metadata.title = title;
      if (metadata.metadata) Object.assign(metadata.metadata, { difficulty: level, sequence: Number(sequence) });
      metadata.previousIds = previousIds;
      metadata.boardSide = item.boardSide;
      const relative = `rootgene-replacements/${id}/${id}.json`;
      await writeAtomic(path.join(bankRoot, relative), `${JSON.stringify(metadata, null, 2)}\n`);
      item.metadata = relative;
    }
    target.category.items[target.index] = item;
    await writeAtomic(target.file, `${JSON.stringify(target.manifest, null, 2)}\n`);
  } catch (error) {
    if (directory) {
      try { await fs.rm(directory, { recursive: true, force: true }); }
      catch (cleanupError) { throw httpError(500, `${error.message}；清理未完成的目录失败：${cleanupError.message}`); }
    }
    throw error;
  }
  return { id, replacedId: previous.id };
}

async function suggestPuzzleId(input, options = {}) {
  const root = options.bankRoot || DEFAULT_BANK_ROOT;
  const bankRoot = path.resolve(root, "../..");
  const stem = String(input.stem || "");
  if (!/^(eg|at|tac|oc|comp)_[\p{L}\p{N}]+_L[1-3]-$/u.test(stem)) throw httpError(400, "棋局名称或类型无效。");
  const { data: custom } = await readManifest(root);
  const main = JSON.parse(await fs.readFile(path.join(bankRoot, "manifest.json"), "utf8"));
  const ids = new Set([...main.categories, ...custom.categories].flatMap(category => category.items.flatMap(reservedPuzzleIds)));
  const exists = async file => {
    try { await fs.access(file); return true; }
    catch (error) { if (error.code === "ENOENT") return false; throw error; }
  };
  for (let n = 1; n <= 999; n += 1) {
    const id = `${stem}${String(n).padStart(3, "0")}`;
    if (!ids.has(id) && !await exists(path.join(root, "custom", id))
      && !await exists(path.join(bankRoot, "rootgene-replacements", id))) return { id };
  }
  throw httpError(409, "该名称和级别的序号已用完。");
}

async function updateSourcePuzzle(input, root) {
  const bankRoot = path.resolve(root, "../..");
  const mainFile = path.join(bankRoot, "manifest.json");
  const mainText = await fs.readFile(mainFile, "utf8");
  const main = JSON.parse(mainText);
  const matches = main.categories.flatMap(category => category.items).filter(item => item.id === input.updateSourceId);
  if (matches.length !== 1) throw httpError(matches.length ? 409 : 404, "原题不存在或编号不唯一，请重新载入。");
  const previous = matches[0];
  if (previous.title !== input.expectedTitle) throw httpError(409, "原题名称已变化，请重新载入后修改。");
  const id = validateId(input.id);
  const [, prefix, , level, sequence] = id.match(CUSTOM_ID_RE);
  const title = String(input.title || "").trim();
  if (!title || title.length > 80) throw httpError(400, "棋局名称不能为空，且不能超过 80 个字符。");
  const { fen } = parseFen(input.fen);
  const classification = await validateClassificationInput(input, root);
  if (classification.classifications[0].family !== CUSTOM_TYPES[prefix]) {
    throw httpError(400, "主分类类型必须与棋局编号一致。");
  }
  const { file: localFile, data: local } = await readManifest(root);
  const entries = [...main.categories, ...local.categories].flatMap(category => category.items);
  if (id !== previous.id && entries.some(item => reservedPuzzleIds(item).includes(id))) {
    throw httpError(409, "新编号已被使用或保留用于追溯，请重新保存以生成可用序号。");
  }
  const resolveFile = relative => {
    if (typeof relative !== "string" || !relative) throw httpError(500, "原题文件路径缺失。");
    const file = path.resolve(bankRoot, relative);
    if (!file.startsWith(bankRoot + path.sep)) throw httpError(500, "原题文件路径无效。");
    return file;
  };
  const fenFile = resolveFile(previous.fen);
  const oldFen = await fs.readFile(fenFile, "utf8");
  const { parseFen: parseBoard } = await import("../../chinese-chess/core.mjs");
  const boardKey = value => {
    const position = parseBoard(value);
    return JSON.stringify([position.board, position.turn]);
  };
  if (boardKey(oldFen) !== boardKey(input.expectedFen)) throw httpError(409, "原题局面已变化，请重新载入后修改。");
  const duplicates = (await findExactDuplicates(fen, root, local)).filter(match => match !== previous.id);
  const confirmed = Array.isArray(input.confirmedDuplicateIds) ? input.confirmedDuplicateIds : [];
  if (duplicates.some(match => !confirmed.includes(match))) throw httpError(409, "发现未确认的相同局面，请重新检查后保存。");
  const previousIds = [...new Set([...(previous.previousIds || []), ...(id !== previous.id ? [previous.id] : [])])];
  const changes = { ...classification, id, title, label: title, type: CUSTOM_TYPES[prefix], difficulty: level, previousIds, boardSide: puzzleBoardSide(input, previous) };
  const item = { ...previous, ...changes };
  delete item.namingPending;
  delete item.classificationPending;
  const updates = [{ file: fenFile, previous: oldFen, next: `${fen}\n` }];
  if (previous.metadata) {
    const file = resolveFile(previous.metadata);
    const text = await fs.readFile(file, "utf8");
    const metadata = JSON.parse(text);
    if ("geneId" in metadata) metadata.geneId = id;
    Object.assign(metadata, changes, { fen, firstMover: fen.split(/\s+/)[1] });
    if (metadata.displayInfo) metadata.displayInfo.chineseName = title;
    if (metadata.metadata) Object.assign(metadata.metadata, { difficulty: level, sequence: Number(sequence) });
    delete metadata.namingPending;
    delete metadata.classificationPending;
    updates.push({ file, previous: text, next: `${JSON.stringify(metadata, null, 2)}\n` });
  }
  for (const category of main.categories) {
    category.items = category.items.map(entry => entry === previous ? item : entry);
  }
  let localChanged = false;
  const localText = await fs.readFile(localFile, "utf8");
  for (const category of local.categories) {
    for (const entry of category.items) {
      if (entry.id !== previous.id) continue;
      Object.assign(entry, changes);
      delete entry.namingPending;
      delete entry.classificationPending;
      localChanged = true;
    }
  }
  if (localChanged) updates.push({ file: localFile, previous: localText, next: `${JSON.stringify(local, null, 2)}\n` });
  updates.push({ file: mainFile, previous: mainText, next: `${JSON.stringify(main, null, 2)}\n` });
  const written = [];
  try {
    for (const update of updates) {
      await writeAtomic(update.file, update.next);
      written.push(update);
    }
  } catch (error) {
    for (const update of written.reverse()) {
      try { await writeAtomic(update.file, update.previous); }
      catch (rollbackError) { throw httpError(500, `${error.message}；恢复原题失败：${rollbackError.message}`); }
    }
    throw error;
  }
  return { id, title, fen, item, source: true };
}

async function updateCustomPuzzleIdentity(input, root) {
  const oldId = validateId(input.updateCustomId);
  const id = validateId(input.id);
  if (id === oldId) throw httpError(400, "新编号必须与原编号不同。");
  const [, prefix, , level, sequence] = id.match(CUSTOM_ID_RE);
  const title = String(input.title || "").trim();
  if (!title || title.length > 80) throw httpError(400, "棋局名称不能为空，且不能超过 80 个字符。");
  const { fen, counts } = parseFen(input.fen);
  const classification = await validateClassificationInput(input, root);
  if (classification.classifications[0].family !== CUSTOM_TYPES[prefix]) {
    throw httpError(400, "主分类类型必须与手工棋局编号一致。");
  }
  const { file: manifestFile, data: manifest } = await readManifest(root);
  const category = manifest.categories.find(entry => entry.key === "custom");
  const matches = (category?.items || []).filter(item => item.id === oldId);
  if (matches.length !== 1) throw httpError(matches.length ? 409 : 404, "原手工棋局不存在或编号不唯一，请重新载入。");
  const previous = matches[0];
  if (previous.title !== input.expectedTitle) throw httpError(409, "原棋局名称已变化，请重新载入。");
  const bankRoot = path.resolve(root, "../..");
  const main = JSON.parse(await fs.readFile(path.join(bankRoot, "manifest.json"), "utf8"));
  const entries = [...main.categories, ...manifest.categories].flatMap(entry => entry.items);
  if (entries.some(item => reservedPuzzleIds(item).includes(id))) throw httpError(409, "新编号已被使用或保留用于追溯。");

  const source = path.join(root, "custom", oldId);
  const destination = path.join(root, "custom", id);
  const mapFile = relative => {
    const prefix = `custom/${oldId}/`;
    if (typeof relative !== "string" || !relative.startsWith(prefix)) throw httpError(409, "原棋局材料路径异常，请先检查题库。");
    const name = relative.slice(prefix.length);
    if (!name || name.includes("/") || name.includes("\\") || name === "." || name === "..") {
      throw httpError(409, "原棋局材料路径异常，请先检查题库。");
    }
    return `custom/${id}/${name.startsWith(oldId) ? id + name.slice(oldId.length) : name}`;
  };
  for (const relative of [previous.fen, previous.metadata, ...(previous.solutions || []), ...(previous.explanations || []), ...(previous.pgn || [])]) {
    mapFile(relative);
    await fs.access(path.join(root, relative));
  }
  const { parseFen: parseBoard } = await import("../../chinese-chess/core.mjs");
  const boardKey = value => {
    const position = parseBoard(value);
    return JSON.stringify([position.board, position.turn]);
  };
  const oldFen = await fs.readFile(path.join(root, previous.fen), "utf8");
  if (boardKey(oldFen) !== boardKey(input.expectedFen)) throw httpError(409, "原棋局局面已变化，请重新载入。");
  const duplicates = (await findExactDuplicates(fen, root, manifest)).filter(match => match !== oldId);
  const confirmed = Array.isArray(input.confirmedDuplicateIds) ? input.confirmedDuplicateIds : [];
  if (duplicates.some(match => !confirmed.includes(match))) throw httpError(409, "发现未确认的相同局面，请重新检查后保存。");
  const previousIds = [...new Set([...(previous.previousIds || []), oldId])];
  const item = { ...previous, ...classification, id, title, label: title, type: CUSTOM_TYPES[prefix], difficulty: level, previousIds, boardSide: puzzleBoardSide(input, previous) };
  for (const key of ["fen", "metadata"]) item[key] = mapFile(previous[key]);
  for (const key of ["solutions", "explanations", "pgn"]) {
    if (previous[key]) item[key] = previous[key].map(mapFile);
  }
  delete item.namingPending;
  delete item.classificationPending;
  const metadata = JSON.parse(await fs.readFile(path.join(root, previous.metadata), "utf8"));
  Object.assign(metadata, { id, title, type: CUSTOM_TYPES[prefix], difficulty: level, sequence: Number(sequence), firstMover: fen.split(/\s+/)[1], pieces: counts, fen, previousIds, boardSide: item.boardSide });
  delete metadata.namingPending;
  delete metadata.classificationPending;
  try {
    await fs.mkdir(destination);
  } catch (error) {
    if (error.code === "EEXIST") throw httpError(409, "新编号的材料目录已存在，未覆盖；请使用其他序号。");
    throw error;
  }
  const backup = path.join(root, "custom", `.moving-${crypto.randomUUID()}`);
  let sourceMoved = false;
  try {
    for (const entry of await fs.readdir(source, { withFileTypes: true })) {
      const newName = entry.name.startsWith(oldId) ? id + entry.name.slice(oldId.length) : entry.name;
      await fs.cp(path.join(source, entry.name), path.join(destination, newName), { recursive: true, errorOnExist: true, force: false });
    }
    await writeAtomic(path.join(root, item.fen), `${fen}\n`);
    await writeAtomic(path.join(root, item.metadata), `${JSON.stringify(metadata, null, 2)}\n`);
    await fs.rename(source, backup);
    sourceMoved = true;
    category.items[category.items.indexOf(previous)] = item;
    await writeAtomic(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  } catch (error) {
    try {
      if (sourceMoved) await fs.rename(backup, source);
      await fs.rm(destination, { recursive: true, force: true });
    } catch (rollbackError) {
      throw httpError(500, `${error.message}；恢复原棋局失败：${rollbackError.message}`);
    }
    throw error;
  }
  let warning = "";
  try {
    await fs.rm(backup, { recursive: true, force: true });
  } catch (error) {
    warning = `棋局已更新，但旧材料备份清理失败（${backup}）：${error.message}`;
  }
  return { id, title, fen, item, previousId: oldId, warning };
}

async function persistOpeningPuzzle(input, root) {
  const id = validateId(input.id);
  const [, , , level] = id.match(CUSTOM_ID_RE);
  const sequence = Number(id.match(/(\d{3})$/)[1]);
  const title = String(input.title || "").trim();
  if (!title || title.length > 80) throw httpError(400, "棋局名称不能为空，且不能超过 80 个字符。");
  const { fen, counts } = parseFen(input.fen);
  const classification = await validateClassificationInput(input, root);
  const primary = classification.classifications[0];
  if (primary.family !== "opening") throw httpError(400, "主分类类型必须与手工棋局编号一致。");
  if (primary.group === "待定" || primary.category === "待定") {
    throw httpError(400, "开局棋局必须选择具体的组分类与子分类。");
  }
  const bankRoot = path.resolve(root, "../..");
  const manifestFile = path.join(bankRoot, "manifest.json");
  const manifest = JSON.parse(await fs.readFile(manifestFile, "utf8"));
  if (!Array.isArray(manifest.categories)) throw httpError(500, "象棋题库 manifest 格式不正确。");
  const allItems = () => manifest.categories.flatMap(entry => entry.items || []);
  const existing = allItems().find(item => item.id === id);
  if (existing && !input.updateExisting) throw httpError(409, "该编号已存在，请使用下一个三位序号。");
  if (allItems().some(item => item.id !== id && reservedPuzzleIds(item).includes(id))) {
    throw httpError(409, "该编号已保留用于追溯，请使用其他序号。");
  }
  const confirmed = Array.isArray(input.confirmedDuplicateIds) ? input.confirmedDuplicateIds : [];
  const duplicates = (await findExactDuplicates(fen, root, { categories: [] }))
    .filter(match => !(input.updateExisting && match === id));
  if (!existing) {
    const repeated = allItems().find(item => duplicates.includes(item.id)
      && item.title === title
      && item.classifications?.[0]?.family === primary.family
      && item.classifications?.[0]?.group === primary.group
      && item.classifications?.[0]?.category === primary.category);
    if (repeated) throw httpError(409, `已存在相同开局 ${repeated.id}，请载入已有棋局修改，不要重复新建。`);
  }
  if (duplicates.some(match => !confirmed.includes(match))) {
    throw httpError(409, `发现未确认的相同局面：${duplicates.join("、")}。请重新检查后保存。`);
  }
  const base = path.posix.join("opening", primary.group, primary.category);
  const fenFile = `${base}/${id}.fen`;
  const metadataFile = `${base}/${id}.json`;
  const directory = path.join(bankRoot, "opening", primary.group, primary.category);
  const relativeDir = path.relative(bankRoot, directory);
  if (relativeDir.startsWith("..") || path.isAbsolute(relativeDir)) throw httpError(400, "无效的题库保存路径。");
  let category = manifest.categories.find(entry => entry.family === "opening" && entry.label === primary.group);
  if (!category) {
    category = { key: `opening/${level}/${primary.group}`, family: "opening", familyLabel: "开局基因", level, label: primary.group, items: [] };
    manifest.categories.push(category);
  }
  const previousIndex = category.items.findIndex(item => item.id === id);
  const previous = previousIndex >= 0 ? category.items[previousIndex] : null;
  const boardSide = puzzleBoardSide(input, previous);
  const metadata = {
    id, title, type: "opening", difficulty: level, sequence,
    verified: false, firstMover: fen.split(/\s+/)[1], pieces: counts, fen, boardSide,
    classifications: classification.classifications
  };
  const item = {
    ...(previous || {}),
    id, title, label: title, fen: fenFile, metadata: metadataFile,
    solutions: previous?.solutions || [], explanations: previous?.explanations || [],
    classifications: classification.classifications,
    lessonSections: classification.lessonSections,
    type: "opening", difficulty: level, rootGene: "manual", boardSide
  };
  if (previousIndex >= 0) category.items[previousIndex] = item;
  else category.items.push(item);
  await fs.mkdir(directory, { recursive: true });
  await Promise.all([
    writeAtomic(path.join(bankRoot, fenFile), `${fen}\n`),
    writeAtomic(path.join(bankRoot, metadataFile), `${JSON.stringify(metadata, null, 2)}\n`)
  ]);
  await writeAtomic(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  return { id, title, fen, item, relativePath: `web/chinese-chess/bank/${base}/${id}` };
}

async function persistCustomPuzzle(input, options = {}) {
  const root = options.bankRoot || DEFAULT_BANK_ROOT;
  if (input.updateSourceId) return updateSourcePuzzle(input, root);
  if (input.updateCustomId) return updateCustomPuzzleIdentity(input, root);
  const id = validateId(input.id);
  const [, prefix, , level] = id.match(CUSTOM_ID_RE);
  if (CUSTOM_TYPES[prefix] === "opening") return persistOpeningPuzzle(input, root);
  const title = String(input.title || "").trim();
  if (!title || title.length > 80) throw httpError(400, "棋局名称不能为空，且不能超过 80 个字符。");
  const { fen, counts } = parseFen(input.fen);
  const { file: manifestFile, data: manifest } = await readManifest(root);
  let category = manifest.categories.find(item => item.key === "custom");
  if (!category) {
    category = { key: "custom", label: "手工编辑", items: [] };
    manifest.categories.push(category);
  }
  const existingIndex = category.items.findIndex(item => item.id === id);
  if (existingIndex >= 0 && !input.updateExisting) throw httpError(409, "该编号已存在，请使用下一个三位序号。");
  const mainManifest = JSON.parse(await fs.readFile(path.join(path.resolve(root, "../.."), "manifest.json"), "utf8"));
  if (mainManifest.categories.some(entry => entry.items.some(item => item.id === id))) {
    throw httpError(409, "该编号已存在于原题库，请使用其他名称或序号。");
  }
  if ([...mainManifest.categories.flatMap(entry => entry.items), ...category.items]
    .some(item => item.id !== id && reservedPuzzleIds(item).includes(id))) {
    throw httpError(409, "该编号已保留用于追溯，请使用其他序号。");
  }
  const confirmed = Array.isArray(input.confirmedDuplicateIds) ? input.confirmedDuplicateIds : [];
  const duplicates = (await findExactDuplicates(fen, root, manifest))
    .filter(match => !(input.updateExisting && match === id));
  if (existingIndex < 0 && input.classifications?.[0]?.family === 'opening') {
    const primary = input.classifications[0];
    const repeated = category.items.find(item => duplicates.includes(item.id)
      && item.title === title
      && item.classifications?.[0]?.family === primary.family
      && item.classifications[0].group === primary.group
      && item.classifications[0].category === primary.category);
    if (repeated) throw httpError(409, `已存在相同开局 ${repeated.id}，请载入已有棋局修改，不要重复新建。`);
  }
  if (duplicates.some(match => !confirmed.includes(match))) {
    throw httpError(409, `发现未确认的相同局面：${duplicates.join("、")}。请重新检查后保存。`);
  }

  const directory = path.join(root, "custom", id);
  const folder = path.relative(root, directory);
  if (folder.startsWith("..") || path.isAbsolute(folder)) throw httpError(400, "无效的题库保存路径。");
  if (existingIndex < 0) {
    try {
      await fs.access(directory);
      throw httpError(409, "该编号的材料目录已存在，未覆盖；请使用其他序号。");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  const fenFile = path.posix.join("custom", id, `${id}.fen`);
  const metadataFile = path.posix.join("custom", id, `${id}.json`);
  const fenPath = path.join(directory, `${id}.fen`);
  const oldFen = await fs.readFile(fenPath, "utf8").catch(error => error.code === "ENOENT" ? "" : Promise.reject(error));
  const { parseFen: parseBoard } = await import("../../chinese-chess/core.mjs");
  const boardKey = value => {
    const position = parseBoard(value);
    return JSON.stringify([position.board, position.turn]);
  };
  const fenChanged = !oldFen || boardKey(oldFen) !== boardKey(fen);
  const previous = existingIndex >= 0 ? category.items[existingIndex] : null;
  const boardSide = puzzleBoardSide(input, previous);
  const metadata = {
    id,
    title,
    type: CUSTOM_TYPES[prefix],
    difficulty: level,
    sequence: Number(id.match(/(\d{3})$/)[1]),
    verified: false,
    firstMover: fen.split(/\s+/)[1],
    pieces: counts,
    fen,
    boardSide
  };
  const classification = input.classifications === undefined ? {} : await validateClassificationInput(input, root);
  if (classification.classifications && classification.classifications[0].family !== CUSTOM_TYPES[prefix]) {
    throw httpError(400, "主分类类型必须与手工棋局编号一致。");
  }
  const item = { ...(previous || {}), ...classification, id, title, label: title, fen: fenFile, metadata: metadataFile, solutions: fenChanged ? [] : previous?.solutions || [], explanations: fenChanged ? [] : previous?.explanations || [], type: CUSTOM_TYPES[prefix], difficulty: level, rootGene: "manual", boardSide };
  if (existingIndex >= 0) category.items[existingIndex] = item;
  else category.items.push(item);

  await fs.mkdir(directory, { recursive: true });
  await Promise.all([
    writeAtomic(fenPath, `${fen}\n`),
    writeAtomic(path.join(directory, `${id}.json`), `${JSON.stringify(metadata, null, 2)}\n`)
  ]);
  if (fenChanged && previous) {
    const oldFiles = [...(previous.solutions || []), ...(previous.explanations || [])];
    await Promise.all(oldFiles.map(relative => {
      if (!relative.startsWith(`custom/${id}/`)) return Promise.resolve();
      const oldPath = path.resolve(root, relative);
      return oldPath.startsWith(directory + path.sep) ? fs.rm(oldPath, { force: true }) : Promise.resolve();
    }));
  }
  await writeAtomic(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  return { id, title, fen, item, relativePath: `web/chinese-chess/bank/endgame/L1/custom/${id}` };
}

async function materialContext(input, options) {
  const root = path.resolve(options.bankRoot || DEFAULT_BANK_ROOT);
  const bankRoot = path.resolve(root, "../..");
  if (typeof input.id !== "string" || !/^[\p{L}\p{N}_-]{1,200}$/u.test(input.id)) throw httpError(400, "棋局编号无效。");
  if (!["solution", "explanation"].includes(input.kind)) throw httpError(400, "材料类型无效。");
  const manifests = await Promise.all([[path.join(bankRoot, "manifest.json"), bankRoot], [path.join(root, "manifest.json"), root]]
    .map(async ([file, base]) => {
      const text = await fs.readFile(file, "utf8");
      const data = JSON.parse(text);
      if (!Array.isArray(data.categories)) throw httpError(500, "题库清单格式无效。");
      return { file, base, text, data };
    }));
  const entries = manifests.flatMap(manifest => manifest.data.categories.flatMap(category =>
    (category.items || []).map(item => ({ manifest, category, item }))));
  const target = entries.find(entry => entry.manifest.base === bankRoot && entry.item.id === input.id)
    || entries.find(entry => entry.manifest.base === root && entry.category.key === "custom" && entry.item.id === input.id);
  if (!target) throw httpError(404, "找不到对应棋局，请先保存局面。");
  const listName = input.kind === "solution" ? "solutions" : "explanations";
  const files = target.item[listName] || (target.item[listName] = []);
  if (!Array.isArray(files)) throw httpError(500, "棋局材料列表格式无效。");
  const version = Number(input.version);
  if (!Number.isInteger(version) || version < 1 || version > 999) throw httpError(400, "序号必须在 1 到 999 之间。");
  if (input.expectedCount !== undefined && input.expectedCount !== files.length) throw httpError(409, "材料列表已变化，请重新载入棋局。");
  const resolveFile = (base, relative) => {
    if (typeof relative !== "string" || !relative || path.isAbsolute(relative)) throw httpError(400, "材料路径无效。");
    const file = path.resolve(base, relative);
    if (!file.startsWith(bankRoot + path.sep)) throw httpError(400, "材料路径超出题库。");
    return file;
  };
  const oldFile = files[version - 1];
  if (input.expectedPath !== undefined) {
    const expected = input.expectedPath ? resolveFile(bankRoot, input.expectedPath) : null;
    if (expected !== (oldFile ? resolveFile(target.manifest.base, oldFile) : null)) {
      throw httpError(409, "所选材料已变化，请重新载入棋局。");
    }
  }
  const referencedElsewhere = file => entries.some(entry =>
    ["fen", "metadata", "solutions", "explanations", "pgn"].some(key => {
      const values = Array.isArray(entry.item[key]) ? entry.item[key] : [entry.item[key]];
      return values.some((value, index) => value && !(entry === target && key === listName && index === version - 1)
        && resolveFile(entry.manifest.base, value) === file);
    }));
  const bankPaths = () => files.map(file => path.relative(bankRoot, resolveFile(target.manifest.base, file)).split(path.sep).join("/"));
  return { root, bankRoot, target, files, version, oldFile, resolveFile, referencedElsewhere, bankPaths };
}

async function commitMaterialChange(manifest, changes) {
  const backups = new Map();
  for (const { file } of changes) {
    if (backups.has(file)) continue;
    try { backups.set(file, await fs.readFile(file)); }
    catch (error) { if (error.code === "ENOENT") backups.set(file, null); else throw error; }
  }
  try {
    for (const { file, contents } of changes) {
      if (contents === null) await fs.rm(file, { force: true });
      else await writeAtomic(file, contents);
    }
    await writeAtomic(manifest.file, `${JSON.stringify(manifest.data, null, 2)}\n`);
  } catch (error) {
    const rollbackErrors = [];
    for (const [file, contents] of backups) {
      try {
        if (contents === null) await fs.rm(file, { force: true });
        else await writeAtomic(file, contents);
      } catch (rollbackError) { rollbackErrors.push(`${file}: ${rollbackError.message}`); }
    }
    try { await writeAtomic(manifest.file, manifest.text); }
    catch (rollbackError) { rollbackErrors.push(`${manifest.file}: ${rollbackError.message}`); }
    if (rollbackErrors.length) throw httpError(500, `${error.message}；回滚失败：${rollbackErrors.join("；")}`);
    throw error;
  }
}

async function savePuzzleMaterial(input, options = {}) {
  const context = await materialContext(input, options);
  const { root, target, files, version, oldFile, resolveFile, referencedElsewhere, bankPaths } = context;
  const text = String(input.text || "").trim();
  if (!text) throw httpError(400, "保存内容不能为空。");
  if (version > files.length + 1) throw httpError(400, `请选择已有序号或新序号 ${files.length + 1}。`);
  const filename = input.filename;
  if (filename !== undefined && (typeof filename !== "string"
    || !/^[\p{L}\p{N}][\p{L}\p{N} _()-]*\.txt$/u.test(filename)
    || filename.length > 180)) throw httpError(400, "文件名需为文字、数字、下划线或连接符，并以 .txt 结尾。");
  const defaultFile = relativePuzzleFiles(input.id, version)[input.kind];
  const directory = path.posix.dirname(oldFile || files[0] || (target.manifest.base === root ? defaultFile : target.item.fen));
  let relativePath = filename ? `${directory}/${filename}` : oldFile;
  if (!relativePath) {
    let suffix = version;
    do {
      const candidate = relativePuzzleFiles(input.id, suffix++)[input.kind];
      relativePath = target.manifest.base === root ? candidate : `${directory}/${path.posix.basename(candidate)}`;
      try { await fs.access(resolveFile(target.manifest.base, relativePath)); relativePath = ""; }
      catch (error) { if (error.code !== "ENOENT") throw error; }
    } while (!relativePath && suffix <= 10000);
    if (!relativePath) throw httpError(409, "无法生成未使用的材料文件名。");
  }
  const fullPath = resolveFile(target.manifest.base, relativePath);
  const oldPath = oldFile ? resolveFile(target.manifest.base, oldFile) : null;
  if (fullPath !== oldPath) {
    try { await fs.access(fullPath); throw httpError(409, "同名文件已存在，请更换文件名。"); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  } else if (referencedElsewhere(fullPath)) {
    throw httpError(409, "此文件被其他棋局或材料共用，请另存为不同文件名。");
  }
  const contents = input.kind === "solution" && !/^#\s*END\s*$/m.test(text) ? `${text}\n# END\n` : `${text}\n`;
  const changes = [{ file: fullPath, contents }];
  if (oldPath && oldPath !== fullPath && !referencedElsewhere(oldPath)) changes.push({ file: oldPath, contents: null });
  if (oldFile) files[version - 1] = relativePath;
  else files.push(relativePath);
  await commitMaterialChange(target.manifest, changes);
  return { id: input.id, kind: input.kind, version, relativePath,
    bankRelativePath: bankPaths()[version - 1], files: bankPaths() };
}

async function deletePuzzleMaterial(input, options = {}) {
  const { target, files, version, oldFile, resolveFile, referencedElsewhere, bankPaths } = await materialContext(input, options);
  if (!oldFile) throw httpError(404, "该序号的材料不存在，请重新载入棋局。");
  const file = resolveFile(target.manifest.base, oldFile);
  const shared = referencedElsewhere(file);
  files.splice(version - 1, 1);
  await commitMaterialChange(target.manifest, shared ? [] : [{ file, contents: null }]);
  return { id: input.id, kind: input.kind, deleted: true, shared, files: bankPaths() };
}

async function deleteCustomPuzzle(input, options = {}) {
  const root = options.bankRoot || DEFAULT_BANK_ROOT;
  const id = validateId(input.id);
  const { file: manifestFile, data: manifest } = await readManifest(root);
  const category = manifest.categories.find(item => item.key === "custom");
  const itemIndex = category?.items.findIndex(item => item.id === id) ?? -1;
  if (!category || itemIndex < 0) throw httpError(404, "找不到该手工棋局。");

  const directory = path.resolve(root, "custom", id);
  if (!directory.startsWith(path.resolve(root, "custom") + path.sep)) throw httpError(400, "无效的题库删除路径。");
  category.items.splice(itemIndex, 1);
  await writeAtomic(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  await fs.rm(directory, { recursive: true, force: true });
  return { id, deleted: true };
}

async function deletePuzzle(input, options = {}) {
  const root = path.resolve(options.bankRoot || DEFAULT_BANK_ROOT);
  const bankRoot = path.resolve(root, "../..");
  const realBankRoot = await fs.realpath(bankRoot);
  const id = input.id;
  if (typeof id !== "string" || !id || id.length > 200 || typeof input.expectedTitle !== "string"
    || typeof input.expectedFen !== "string") throw httpError(400, "缺少棋局编号、名称或局面，请重新载入棋局。");

  const mainFile = path.join(bankRoot, "manifest.json");
  const localFile = path.join(root, "manifest.json");
  const manifests = await Promise.all([[mainFile, bankRoot], [localFile, root]].map(async ([file, base]) => {
    const text = await fs.readFile(file, "utf8");
    const data = JSON.parse(text);
    if (!Array.isArray(data.categories)) throw httpError(500, "题库清单格式无效。");
    return { file, base, text, data };
  }));
  const entries = manifests.flatMap(manifest => manifest.data.categories.flatMap(category =>
    (category.items || []).map(item => ({ manifest, category, item }))));
  const targets = entries.filter(entry => entry.item.id === id);
  if (!targets.length) throw httpError(404, "棋局不存在，请刷新题库目录。");
  const selected = targets[0];
  if (selected.item.title !== input.expectedTitle) throw httpError(409, "棋局名称已改变，请重新载入后删除。");

  function resolveFile(base, relative) {
    if (typeof relative !== "string" || !relative || path.isAbsolute(relative)) throw httpError(500, "棋局材料路径无效。");
    const file = path.resolve(base, relative);
    if (!file.startsWith(bankRoot + path.sep)) throw httpError(500, "棋局材料路径超出题库。");
    return file;
  }
  function filesFor(entry) {
    const { item, manifest } = entry;
    return [item.fen, item.metadata, ...(item.solutions || []), ...(item.explanations || []), ...(item.pgn || [])]
      .filter(Boolean).map(file => resolveFile(manifest.base, file));
  }
  const { parseFen: parseBoard } = await import("../../chinese-chess/core.mjs");
  const selectedFen = await fs.readFile(resolveFile(selected.manifest.base, selected.item.fen), "utf8");
  const boardKey = fen => {
    const position = parseBoard(fen);
    return JSON.stringify([position.board, position.turn]);
  };
  if (boardKey(selectedFen) !== boardKey(input.expectedFen)) throw httpError(409, "棋局局面已改变，请重新载入后删除。");

  const referenced = new Set(entries.filter(entry => entry.item.id !== id).flatMap(filesFor));
  const candidates = new Set(targets.flatMap(filesFor).filter(file => !referenced.has(file)));
  const ownedDirectories = [];
  if (CUSTOM_ID_RE.test(id) && targets.some(entry => entry.manifest.base === root && entry.category.key === "custom")) {
    const directory = path.join(root, "custom", id);
    async function collectFiles(folder) {
      let contents;
      try {
        const stat = await fs.lstat(folder);
        if (!stat.isDirectory()) throw httpError(500, "棋局材料目录无效，未删除。");
        const realFolder = await fs.realpath(folder);
        if (!realFolder.startsWith(realBankRoot + path.sep)) throw httpError(500, "棋局材料路径超出题库。");
        contents = await fs.readdir(folder, { withFileTypes: true });
      } catch (error) {
        if (error.code === "ENOENT") return;
        throw error;
      }
      for (const entry of contents) {
        const file = path.join(folder, entry.name);
        if (entry.isDirectory()) await collectFiles(file);
        else if (entry.isFile()) {
          if (!referenced.has(file)) candidates.add(file);
        } else throw httpError(500, "棋局材料目录包含非普通文件，未删除。");
      }
      ownedDirectories.push(folder);
    }
    await collectFiles(directory);
  }
  const backups = new Map();
  for (const file of candidates) {
    try {
      const parent = await fs.realpath(path.dirname(file));
      if (parent !== realBankRoot && !parent.startsWith(realBankRoot + path.sep)) throw httpError(500, "棋局材料路径超出题库。");
      const stat = await fs.lstat(file);
      if (!stat.isFile()) throw httpError(500, "棋局材料不是普通文件，未删除。");
      backups.set(file, await fs.readFile(file));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  const changed = manifests.filter(manifest => targets.some(entry => entry.manifest === manifest));
  for (const manifest of changed) {
    for (const category of manifest.data.categories) {
      category.items = (category.items || []).filter(item => item.id !== id);
    }
  }
  try {
    for (const manifest of changed) await writeAtomic(manifest.file, `${JSON.stringify(manifest.data, null, 2)}\n`);
    for (const file of backups.keys()) await fs.unlink(file);
    for (const directory of ownedDirectories) {
      try { await fs.rmdir(directory); }
      catch (error) {
        if (error.code !== "ENOTEMPTY" && error.code !== "ENOENT") throw error;
      }
    }
  } catch (error) {
    const rollbackErrors = [];
    for (const [file, contents] of backups) {
      try { await writeAtomic(file, contents); }
      catch (rollbackError) { rollbackErrors.push(`${file}: ${rollbackError.message}`); }
    }
    for (const manifest of changed) {
      try { await writeAtomic(manifest.file, manifest.text); }
      catch (rollbackError) { rollbackErrors.push(`${manifest.file}: ${rollbackError.message}`); }
    }
    if (rollbackErrors.length) throw httpError(500, `删除失败：${error.message}；回滚失败：${rollbackErrors.join("；")}`);
    throw error;
  }
  return { id, deleted: true, deletedFiles: backups.size, sharedFiles: targets.flatMap(filesFor).filter(file => referenced.has(file)).length };
}

module.exports = {
  persistCustomPuzzle, replacePuzzle, suggestPuzzleId, savePuzzleClassification,
  savePuzzleMaterial, deletePuzzleMaterial, deleteCustomPuzzle, deletePuzzle, getClassificationCatalog,
  updateClassificationCatalog, parseFen, validateId
};
