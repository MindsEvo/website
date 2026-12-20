const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const defaultFile = path.resolve(__dirname, "../../go/academy/liberties-bank.mjs");
const schemaFile = path.resolve(__dirname, "../../go/academy/liberties-schema.mjs");
const prefix = "export default ";

function createService(file = defaultFile) {
  let pending = Promise.resolve();

  async function load() {
    const source = await fs.readFile(file, "utf8");
    if (!source.startsWith(prefix) || !source.trimEnd().endsWith(";")) throw new Error("围棋题库文件格式无效。");
    const data = JSON.parse(source.slice(prefix.length).trimEnd().slice(0, -1));
    const { validateLibertiesBank } = await import(pathToFileURL(schemaFile).href);
    return validateLibertiesBank(data);
  }

  async function save(input) {
    const operation = pending.then(async () => {
      const current = await load();
      const { validateLibertiesBank } = await import(pathToFileURL(schemaFile).href);
      try {
        validateLibertiesBank(input);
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
      const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
      let created = false;
      try {
        await fs.writeFile(temporary, `${prefix}${JSON.stringify(updated, null, 2)};\n`, { flag: "wx" });
        created = true;
        await fs.rename(temporary, file);
        created = false;
      } finally {
        if (created) await fs.unlink(temporary);
      }
      return updated;
    });
    pending = operation.catch(() => {});
    return operation;
  }

  return { load, save };
}

module.exports = { createService };
