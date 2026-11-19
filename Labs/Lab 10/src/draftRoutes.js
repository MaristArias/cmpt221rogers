/*
 * Draft routes.
 *
 * The HTTP layer. It reads the request, calls the draft service with plain
 * values, and only writes to the session after the service accepts the
 * change. Reads never write to the session, so they never create a cookie.
 */

import express from "express";
import { methodNotAllowed } from "./errors.js";
import { readAnswerBody, readQuestionId } from "./answerInput.js";

export function createDraftRouter({ draftService, cookieName, cookieOptions }) {
  const router = express.Router();

  // Reading answers this way never touches the session.
  const savedAnswers = (req) => req.session?.answers ?? {};

  router.get("/", async (req, res) => {
    const answers = await draftService.describe(savedAnswers(req));
    res.status(200).json({ data: { answers } });
  });

  router.delete("/", async (req, res) => {
    const hadCookie = (req.headers.cookie ?? "").includes(`${cookieName}=`);

    if (hadCookie && req.session) {
      await new Promise((resolve, reject) => {
        req.session.destroy((error) => (error ? reject(error) : resolve()));
      });
      // Same path and flags as the original cookie so the browser matches it.
      res.clearCookie(cookieName, cookieOptions);
    }

    res.status(204).end();
  });

  router.all("/", methodNotAllowed("GET, DELETE"));

  router.post("/answers", async (req, res) => {
    // Basic shape check comes before the questions are loaded.
    const input = readAnswerBody(req.body);
    const { answers, answer } = await draftService.add(savedAnswers(req), input);

    // Only a valid, new answer changes the session.
    req.session.answers = answers;

    res.location(`/api/draft/answers/${answer.questionId}`);
    res.status(201).json({ data: answer });
  });

  router.all("/answers", methodNotAllowed("POST"));

  router.delete("/answers/:questionId", (req, res) => {
    const questionId = readQuestionId(req.params.questionId);
    req.session.answers = draftService.remove(savedAnswers(req), questionId);
    res.status(204).end();
  });

  router.all("/answers/:questionId", methodNotAllowed("DELETE"));

  router.get("/readiness", async (req, res) => {
    const data = await draftService.readiness(savedAnswers(req));
    res.status(200).json({ data });
  });

  router.all("/readiness", methodNotAllowed("GET"));

  return router;
}
