/*
 * Input validation.
 *
 * Step 1 checks the basic shape before anything is loaded.
 * Step 2 checks the value against the question's type.
 * Strings are trimmed and lowercased. Numbers and Booleans are never
 * coerced, so "30" and "false" are rejected.
 */

import { invalidInput } from "./errors.js";

const QUESTION_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function readQuestionId(raw) {
  if (typeof raw !== "string") throw invalidInput();

  const questionId = raw.trim().toLowerCase();
  if (!QUESTION_ID_PATTERN.test(questionId)) throw invalidInput();

  return questionId;
}

export function readAnswerBody(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw invalidInput();
  }

  const { value } = body;
  const allowedType = typeof value === "string"
    || typeof value === "boolean"
    || (typeof value === "number" && Number.isFinite(value));

  if (!allowedType) throw invalidInput();

  return { questionId: readQuestionId(body.questionId), value };
}

export function readAnswerValue(question, value) {
  if (question.type === "boolean") {
    if (typeof value !== "boolean") throw invalidInput();
    return value;
  }

  if (question.type === "choice") {
    const normalized = typeof value === "string" ? value.trim().toLowerCase() : value;
    // includes() uses strict matching, so 30 matches but "30" does not.
    if (!question.options.includes(normalized)) throw invalidInput();
    return normalized;
  }

  throw new Error(`Unsupported question type: ${question.type}`);
}
