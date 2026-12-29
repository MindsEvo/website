const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { createHash, randomUUID } = require("node:crypto");

const defaultFile = path.resolve(__dirname, "../../go/academy/liberties-bank.mjs");
const schemaFile = path.resolve(__dirname, "../../go/academy/liberties-schema.mjs");
const boardFile = path.resolve(__dirname, "../../go/academy/board-bank.mjs");
const boardSchemaFile = path.resolve(__dirname, "../../go/academy/board-schema.mjs");
const captureFile = path.resolve(__dirname, "../../go/academy/capture-bank.mjs");
const captureSchemaFile = path.resolve(__dirname, "../../go/academy/capture-schema.mjs");
const suicideFile = path.resolve(__dirname, "../../go/academy/suicide-bank.mjs");
const koFile = path.resolve(__dirname, "../../go/academy/ko-bank.mjs");
const lifeFile = path.resolve(__dirname, "../../go/academy/life-bank.mjs");
const scoreFile = path.resolve(__dirname, "../../go/academy/score-bank.mjs");
const passFile = path.resolve(__dirname, "../../go/academy/pass-bank.mjs");
const suicideSchemaFile = path.resolve(__dirname, "../../go/academy/suicide-schema.mjs");
const koSchemaFile = path.resolve(__dirname, "../../go/academy/ko-schema.mjs");
const storageFile = path.resolve(__dirname, "../../go/academy/liberties-storage.mjs");
const editorSchemaFile = path.resolve(__dirname, "../../go/academy/editor-bank.mjs");
const prefix = "export default ";

function createService(file, type = "liberties", working = false) {
  if (!["liberties", "board", "capture", "suicide", "ko", "life", "score", "pass"].includes(type)) throw new Error("不支持的围棋题库。");
  file = file || (type === "board" ? boardFile : type === "capture" ? captureFile
    : type === "suicide" ? suicideFile : type === "ko" ? koFile : type === "life" ? lifeFile
    : type === "score" ? scoreFile : type === "pass" ? passFile : defaultFile);
  const publishedFile = file;
  if (working) file = path.join(path.dirname(file), `editor-${path.basename(file)}`);
  let pending = Promise.resolve();

  async function validator() {
    if (working || type === "score" || type === "pass") {
      const { validateEditorBank } = await import(pathToFileURL(editorSchemaFile).href);
      return bank => validateEditorBank(bank, type);
    }
    const schemaFileForType = type === "board" ? boardSchemaFile : type === "capture" ? captureSchemaFile
      : type === "suicide" ? suicideSchemaFile : type === "ko" ? koSchemaFile : schemaFile;
    const schema = await import(pathToFileURL(schemaFileForType).href);
    return type === "board" ? schema.validateBoardBank : type === "capture" ? schema.validateCaptureBank
      : type === "suicide" ? schema.validateSuicideBank : type === "ko" ? schema.validateKoBank : schema.validateLibertiesBank;
  }

  async function load() {
    let source;
    try {
      source = await fs.readFile(file, "utf8");
    } catch (error) {
      if (!working || error.code !== "ENOENT") throw error;
      return createService(publishedFile, type).load();
    }
    if (!source.startsWith(prefix) || !source.trimEnd().endsWith(";")) throw new Error("围棋题库文件格式无效。");
    const data = JSON.parse(source.slice(prefix.length).trimEnd().slice(0, -1));
    const { loadStoredLibertiesBank } = await import(pathToFileURL(storageFile).href);
    return loadStoredLibertiesBank(data, pathToFileURL(file), await validator());
  }

  async function save(input) {
    const operation = pending.then(async () => {
      const current = await load();
      const validateBank = await validator();
      try {
        validateBank(input);
      } catch (error) {
        error.status = 400;
        throw error;
      }
      if (input.revision !== current.revision) {
        const error = new Error("题库已被其他编辑修改，请重新载入后再保存。");
        error.status = 409;
        throw error;
      }
      const updated = { ...input, revision: current.revision + 1 };
      const { packLibertiesBank, unpackLibertiesBank } = await import(pathToFileURL(storageFile).href);
      let metadata, files, saved;
      try {
        ({ metadata, files } = packLibertiesBank(updated,
          sgf => `go-position-${createHash("sha256").update(sgf, "utf8").digest("hex")}.sgf`, randomUUID, validateBank));
        saved = unpackLibertiesBank(metadata, files, validateBank);
      } catch (error) {
        error.status = 400;
        throw error;
      }
      const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
      let created = false;
      try {
        for (const [name, sgf] of files) {
          const sgfPath = path.join(path.dirname(file), name);
          const sgfTemp = `${sgfPath}.${randomUUID()}.tmp`;
          await fs.writeFile(sgfTemp, sgf, { flag: "wx" });
          try {
            try {
              await fs.link(sgfTemp, sgfPath);
            } catch (error) {
              if (error.code !== "EEXIST") throw error;
              if (await fs.readFile(sgfPath, "utf8") !== sgf) throw new Error("已有棋谱文件内容不一致，未保存题库。");
            }
          } finally {
            await fs.unlink(sgfTemp);
          }
        }
        await fs.writeFile(temporary, `${prefix}${JSON.stringify(metadata, null, 2)};\n`, { flag: "wx" });
        created = true;
        await fs.rename(temporary, file);
        created = false;
      } finally {
        if (created) await fs.unlink(temporary);
      }
      return saved;
    });
    pending = operation.catch(() => {});
    return operation;
  }

  return { load, save };
}

module.exports = { createService };
