/*
 * Error boundary.
 *
 * Known failures are AppErrors with a status, a stable code and a safe
 * message. The final middleware sends every failure in the same JSON shape
 * and keeps internal details in the server log.
 */

export class AppError extends Error {
  constructor(status, code, message, options = {}) {
    super(message, options);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export function errorBody(code, message) {
  return { error: { code, message } };
}

export const invalidInput = () =>
  new AppError(400, "INVALID_INPUT", "The request input is invalid.");

export const questionNotFound = () =>
  new AppError(404, "QUESTION_NOT_FOUND", "Question not found.");

export const answerExists = () =>
  new AppError(409, "ANSWER_EXISTS", "This question already has an answer.");

export const answerNotFound = () =>
  new AppError(404, "ANSWER_NOT_FOUND", "This draft has no answer for that question.");

export const questionsUnavailable = (cause) =>
  new AppError(503, "QUESTIONS_UNAVAILABLE", "Check-in questions are temporarily unavailable.", { cause });

export function methodNotAllowed(allow) {
  return (req, res) => {
    res.set("Allow", allow);
    res.status(405).json(errorBody("METHOD_NOT_ALLOWED", `This path only supports ${allow}.`));
  };
}

export function errorHandler({ logError = console.error } = {}) {
  return (error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    // Errors thrown before the header middleware (like bad JSON) still need it.
    if (req.path.startsWith("/api")) res.set("Cache-Control", "no-store");

    if (error.type === "entity.parse.failed") {
      const known = invalidInput();
      res.status(known.status).json(errorBody(known.code, known.message));
      return;
    }

    if (error instanceof AppError) {
      if (error.cause) logError(`${error.code}:`, error.cause);
      res.status(error.status).json(errorBody(error.code, error.message));
      return;
    }

    logError("Unexpected request failure:", error);
    res.status(500).json(errorBody("INTERNAL_ERROR", "Unexpected server error."));
  };
}
