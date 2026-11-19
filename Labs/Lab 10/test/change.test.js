import test from "node:test";
import assert from "node:assert/strict";
import { createTestClient, makeApp } from "./helpers.js";

test("readiness for an untouched draft is read-only and lists every requirement", async () => {
  const client = createTestClient(makeApp());
  const response = await client.request("/api/draft/readiness");

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("set-cookie"), null);
  assert.deepEqual(await response.json(), {
    data: {
      ready: false,
      answeredCount: 0,
      requiredCount: 3,
      missingQuestionIds: ["workspace", "visit-length", "needs-outlet"],
    },
  });
});

test("readiness is derived from the current client's answers", async () => {
  const client = createTestClient(makeApp());
  await client.postJSON("/api/draft/answers", {
    questionId: "workspace",
    value: "collaborative",
  });
  await client.postJSON("/api/draft/answers", {
    questionId: "needs-outlet",
    value: false,
  });

  const incomplete = await client.request("/api/draft/readiness");
  assert.deepEqual(await incomplete.json(), {
    data: {
      ready: false,
      answeredCount: 2,
      requiredCount: 3,
      missingQuestionIds: ["visit-length"],
    },
  });

  await client.postJSON("/api/draft/answers", {
    questionId: "visit-length",
    value: 90,
  });
  const complete = await client.request("/api/draft/readiness");
  assert.deepEqual(await complete.json(), {
    data: {
      ready: true,
      answeredCount: 3,
      requiredCount: 3,
      missingQuestionIds: [],
    },
  });
});
