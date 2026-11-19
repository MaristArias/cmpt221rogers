import test from "node:test";
import assert from "node:assert/strict";
import { createTestClient, makeApp } from "./helpers.js";

test("a first empty read returns no draft and does not create a cookie", async () => {
  const client = createTestClient(makeApp());
  const response = await client.request("/api/draft");

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("set-cookie"), null);
  assert.deepEqual(await response.json(), { data: { answers: [] } });
});

test("a valid answer is created and remains visible to the same client", async () => {
  const client = createTestClient(makeApp());
  const created = await client.postJSON("/api/draft/answers", {
    questionId: " WORKSPACE ",
    value: " QUIET ",
  });

  assert.equal(created.status, 201);
  assert.equal(created.headers.get("location"), "/api/draft/answers/workspace");
  assert.match(created.headers.get("set-cookie") ?? "", /^checkin\.sid=/);
  assert.deepEqual(await created.json(), {
    data: {
      questionId: "workspace",
      prompt: "Which type of workspace would help today?",
      value: "quiet",
    },
  });

  const read = await client.request("/api/draft");
  assert.equal(read.status, 200);
  assert.deepEqual((await read.json()).data.answers, [
    {
      questionId: "workspace",
      prompt: "Which type of workspace would help today?",
      value: "quiet",
    },
  ]);
});

test("invalid input is rejected without creating a session", async () => {
  const client = createTestClient(makeApp());
  const response = await client.postJSON("/api/draft/answers", {
    questionId: "visit-length",
    value: 45,
  });

  assert.equal(response.status, 400);
  assert.equal(response.headers.get("set-cookie"), null);
  assert.deepEqual(await response.json(), {
    error: { code: "INVALID_INPUT", message: "The request input is invalid." },
  });
});

test("an unknown question is distinct from invalid input", async () => {
  const client = createTestClient(makeApp());
  const response = await client.postJSON("/api/draft/answers", {
    questionId: "parking",
    value: "yes",
  });

  assert.equal(response.status, 404);
  assert.equal(response.headers.get("set-cookie"), null);
  assert.equal((await response.json()).error.code, "QUESTION_NOT_FOUND");
});

test("a duplicate answer is rejected without replacing the original", async () => {
  const client = createTestClient(makeApp());
  await client.postJSON("/api/draft/answers", {
    questionId: "workspace",
    value: "quiet",
  });

  const duplicate = await client.postJSON("/api/draft/answers", {
    questionId: "workspace",
    value: "collaborative",
  });
  assert.equal(duplicate.status, 409);
  assert.equal((await duplicate.json()).error.code, "ANSWER_EXISTS");

  const read = await client.request("/api/draft");
  assert.equal((await read.json()).data.answers[0].value, "quiet");
});

test("one answer can be removed without deleting the rest of the draft", async () => {
  const client = createTestClient(makeApp());
  await client.postJSON("/api/draft/answers", {
    questionId: "workspace",
    value: "quiet",
  });
  await client.postJSON("/api/draft/answers", {
    questionId: "visit-length",
    value: 60,
  });

  const removed = await client.request("/api/draft/answers/workspace", {
    method: "DELETE",
  });
  assert.equal(removed.status, 204);

  const read = await client.request("/api/draft");
  assert.deepEqual((await read.json()).data.answers.map((answer) => answer.questionId), [
    "visit-length",
  ]);
});

test("clearing a populated draft destroys its session and expires its cookie", async () => {
  const client = createTestClient(makeApp());
  await client.postJSON("/api/draft/answers", {
    questionId: "needs-outlet",
    value: true,
  });
  assert.notEqual(client.cookie, "");

  const cleared = await client.request("/api/draft", { method: "DELETE" });
  assert.equal(cleared.status, 204);
  assert.match(cleared.headers.get("set-cookie") ?? "", /^checkin\.sid=;/);
  assert.equal(client.cookie, "");

  const read = await client.request("/api/draft");
  assert.deepEqual(await read.json(), { data: { answers: [] } });
});

test("API failures use stable JSON responses and no-store caching", async (t) => {
  await t.test("malformed JSON", async () => {
    const response = await createTestClient(makeApp()).request("/api/draft/answers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });
    assert.equal(response.status, 400);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal((await response.json()).error.code, "INVALID_INPUT");
  });

  await t.test("unknown API route", async () => {
    const response = await createTestClient(makeApp()).request("/api/missing");
    assert.equal(response.status, 404);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal((await response.json()).error.code, "NOT_FOUND");
  });
});
