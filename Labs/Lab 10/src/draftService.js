/*
 * Draft service.
 *
 * Works on plain values only. It gets the saved answers object
 * ({ questionId: value }) and returns new values. It never sees req, res
 * or the session, and it never stores whole question records.
 */

import { answerExists, answerNotFound, questionNotFound, questionsUnavailable } from "./errors.js";
import { readAnswerValue } from "./answerInput.js";

export function createDraftService({ loadQuestions }) {
  if (typeof loadQuestions !== "function") {
    throw new TypeError("createDraftService requires a loadQuestions function.");
  }

  async function questions() {
    try {
      const list = await loadQuestions();
      if (!Array.isArray(list)) throw new Error("loadQuestions did not return an array.");
      return list;
    } catch (error) {
      throw questionsUnavailable(error);
    }
  }

  return {
    // Saved answers in question order, with prompts from the current questions.
    async describe(answers = {}) {
      const list = await questions();
      return list
        .filter((question) => Object.hasOwn(answers, question.id))
        .map((question) => toAnswer(question, answers[question.id]));
    },

    // Returns the new answers object and the created answer. Throws on any rejection.
    async add(answers = {}, { questionId, value }) {
      const list = await questions();
      const question = list.find((item) => item.id === questionId);

      if (!question) throw questionNotFound();

      const cleanValue = readAnswerValue(question, value);
      if (Object.hasOwn(answers, questionId)) throw answerExists();

      return {
        answers: { ...answers, [questionId]: cleanValue },
        answer: toAnswer(question, cleanValue),
      };
    },

    remove(answers = {}, questionId) {
      if (!Object.hasOwn(answers, questionId)) throw answerNotFound();

      const rest = { ...answers };
      delete rest[questionId];
      return rest;
    },

    // Worked out fresh every time, never saved.
    async readiness(answers = {}) {
      const required = (await questions()).filter((question) => question.required);
      const missingQuestionIds = required
        .filter((question) => !Object.hasOwn(answers, question.id))
        .map((question) => question.id);

      return {
        ready: missingQuestionIds.length === 0,
        answeredCount: required.length - missingQuestionIds.length,
        requiredCount: required.length,
        missingQuestionIds,
      };
    },
  };
}

function toAnswer(question, value) {
  return { questionId: question.id, prompt: question.prompt, value };
}
