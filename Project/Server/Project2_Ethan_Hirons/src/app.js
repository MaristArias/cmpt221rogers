import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AppError, ProviderError, errorBody } from "./errors/AppError.js";
import { createConditionsRouter } from "./routes/conditions.js";

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

export function createApp({ weatherService, staleAfterMinutes = 60, now = Date.now, logger = console }) {
  const app = express();
  app.disable("x-powered-by");

  app.use((req, res, next) => {
    const started = Date.now();
    const requestPath = req.path;
    res.on("finish", () => {
      if (requestPath.startsWith("/api")) {
        logger.info(`${req.method} ${requestPath} ${res.statusCode} ${Date.now() - started}ms`);
      }
    });
    next();
  });

  app.use(express.static(publicDir));

  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  app.use("/api", createConditionsRouter({ weatherService, staleAfterMinutes, now }));

  app.use("/api", (req, res) => {
    res.status(404).json(errorBody("NOT_FOUND", "No API endpoint exists at this path."));
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ProviderError) {
      logger.warn(`provider failure: ${error.reason}`);
      return res.status(502).json(errorBody(error.code, error.message));
    }
    if (error instanceof AppError) {
      return res.status(error.status).json(errorBody(error.code, error.message));
    }
    logger.error(`unexpected error: ${error?.name ?? "Error"}`);
    res.status(500).json(errorBody("INTERNAL_ERROR", "Something went wrong on the server."));
  });

  return app;
}
