import express from "express";
import session from "express-session";
import { loadQuestions as productionLoadQuestions } from "./questions.js";
import { errorHandler } from "./errors.js";
import { createDraftService } from "./draftService.js";
import { createDraftRouter } from "./draftRoutes.js";

export const SESSION_COOKIE_NAME = "checkin.sid";

function errorBody(code, message) {
  return { error: { code, message } };
}

export function createApp({
  loadQuestions = productionLoadQuestions,
  sessionSecret = "development-only-session-secret-change-me",
  secureCookies = false,
  logError,
} = {}) {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json());

  // TODO: Add API response-header middleware in the correct position.
  // It runs before the session so every /api response, even an error, is not cached.
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  // The flags that matter for matching the cookie again when it is cleared.
  const cookieOptions = {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies,
  };

  app.use(session({
    name: SESSION_COOKIE_NAME,
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: secureCookies,
      maxAge: 20 * 60 * 1000,
    },
  }));

  // Keep the injected dependency visible while the API is unfinished.
  app.locals.loadQuestions = loadQuestions;

  const draftService = createDraftService({ loadQuestions });

  app.use("/api/draft", createDraftRouter({
    draftService,
    cookieName: SESSION_COOKIE_NAME,
    cookieOptions,
  }));

  app.use("/api", (req, res) => {
    res.status(404).json(errorBody("NOT_FOUND", "API route not found."));
  });

  // TODO: Add final error middleware for malformed JSON and safe failures.
  app.use(errorHandler({ logError }));

  return app;
}
