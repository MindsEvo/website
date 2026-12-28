const express = require("express");
const { createService } = require("./goLibertiesBankService");

function createGoLibertiesBankRouter(file, type) {
  const router = express.Router();
  const bankTypes = ["liberties", "board", "capture", "suicide", "ko", "life", "score"];
  const configuredTypes = type ? [type] : file ? ["liberties"] : bankTypes;
  const services = new Map(configuredTypes.map(bankType => [bankType, createService(file, bankType)]));
  const workspaces = new Map(configuredTypes.map(bankType => [bankType, createService(file, bankType, true)]));
  const getService = (req, res, workspace) => {
    const bankType = typeof req.query.course === "string" ? req.query.course : type || "liberties";
    const service = (workspace ? workspaces : services).get(bankType);
    if (!service) {
      res.status(400).json({ ok: false, error: "不支持的围棋题库类型。" });
      return null;
    }
    return service;
  };
  router.use((req, res, next) => {
    const address = req.socket.remoteAddress;
    const host = req.hostname;
    const origin = req.get("origin");
    let allowedOrigin = !origin;
    if (origin) {
      try {
        const url = new URL(origin);
        allowedOrigin = ["http:", "https:"].includes(url.protocol) && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      } catch {
        allowedOrigin = false;
      }
    }
    if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(address)
      || !["localhost", "127.0.0.1", "::1", "[::1]"].includes(host) || !allowedOrigin) {
      return res.status(403).json({ ok: false, error: "围棋题库编辑仅允许本机访问。" });
    }
    return next();
  });
  for (const [route, workspace] of [["/", false], ["/workspace", true]]) {
    router.get(route, async (req, res) => {
      const service = getService(req, res, workspace);
      if (!service) return;
      try {
        return res.json({ ok: true, workspace, capabilities: { deletedGames: true }, bank: await service.load() });
      } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
      }
    });
    router.put(route, async (req, res) => {
      const service = getService(req, res, workspace);
      if (!service) return;
      try {
        return res.json({ ok: true, workspace, capabilities: { deletedGames: true }, bank: await service.save(req.body) });
      } catch (error) {
        return res.status(error.status || 500).json({ ok: false, error: error.message });
      }
    });
  }
  return router;
}

module.exports = { createGoLibertiesBankRouter };
