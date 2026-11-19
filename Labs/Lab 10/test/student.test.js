import test from "node:test";
import assert from "node:assert/strict";
import { createTestClient, fixture, makeApp } from "./helpers.js";

// typed-value boundary: replace with an original test
// Risk: a falsy check like `if (!value)` would drop a real false answer, or a
// loose check would let the string "false" through as if it were a Boolean.
test("Boolean false is saved as an answer but the string \"false\" is rejected", async () => {
  const client = createTestClient(makeApp());

  const asString = await client.postJSON("/api/draft/answers", {
    questionId: "needs-outlet",
    value: "false",
  });
  assert.equal(asString.status, 400);
  assert.equal(asString.headers.get("set-cookie"), null);
  assert.equal((await asString.json()).error.code, "INVALID_INPUT");

  const asBoolean = await client.postJSON("/api/draft/answers", {
    questionId: "needs-outlet",
    value: false,
  });
  assert.equal(asBoolean.status, 201);
  assert.deepEqual((await asBoolean.json()).data, {
    questionId: "needs-outlet",
    prompt: "Do you need access to a power outlet?",
    value: false,
  });

  const read = await client.request("/api/draft");
  const answers = (await read.json()).data.answers;
  assert.equal(answers.length, 1);
  assert.strictEqual(answers[0].value, false);
});

// two-client isolation sequence: replace with an original test
// Risk: storing drafts in one shared object instead of per session would let
// one browser see or clear another browser's answers.
test("two clients keep separate drafts and clearing one leaves the other alone", async () => {
  const app = makeApp();
  const first = createTestClient(app);
  const second = createTestClient(app);

  assert.equal((await first.postJSON("/api/draft/answers", {
    questionId: "workspace",
    value: "quiet",
  })).status, 201);
  assert.equal((await second.postJSON("/api/draft/answers", {
    questionId: "workspace",
    value: "collaborative",
  })).status, 201);
  assert.equal((await second.postJSON("/api/draft/answers", {
    questionId: "visit-length",
    value: 30,
  })).status, 201);

  assert.notEqual(first.cookie, second.cookie);

  const firstRead = await (await first.request("/api/draft")).json();
  const secondRead = await (await second.request("/api/draft")).json();
  assert.deepEqual(firstRead.data.answers.map((a) => a.value), ["quiet"]);
  assert.deepEqual(secondRead.data.answers.map((a) => a.value), ["collaborative", 30]);

  const cleared = await first.request("/api/draft", { method: "DELETE" });
  assert.equal(cleared.status, 204);
  assert.equal(first.cookie, "");

  const firstAfter = await (await first.request("/api/draft")).json();
  const secondAfter = await (await second.request("/api/draft")).json();
  assert.deepEqual(firstAfter, { data: { answers: [] } });
  assert.deepEqual(secondAfter, secondRead);
});

// cookie-lifecycle or recovery sequence: replace with an original test
// Risk: a question loader failure could leave the app stuck, leak the real
// error, or create a session even though nothing was saved.
test("a temporary question loader failure returns 503 and the same app recovers", async () => {
  let calls = 0;
  const app = makeApp({
    logError: () => {},
    loadQuestions: async () => {
      calls += 1;
      if (calls === 1) throw new Error("questions file locked at /srv/data");
      return fixture.map((question) => ({ ...question }));
    },
  });
  const client = createTestClient(app);
  const body = { questionId: "workspace", value: "quiet" };

  const failed = await client.postJSON("/api/draft/answers", body);
  const failedBody = await failed.json();
  assert.equal(failed.status, 503);
  assert.equal(failed.headers.get("cache-control"), "no-store");
  assert.equal(failed.headers.get("set-cookie"), null);
  assert.equal(failedBody.error.code, "QUESTIONS_UNAVAILABLE");
  assert.doesNotMatch(JSON.stringify(failedBody), /locked|srv/);

  const recovered = await client.postJSON("/api/draft/answers", body);
  assert.equal(recovered.status, 201);
  assert.match(recovered.headers.get("set-cookie") ?? "", /^checkin\.sid=/);

  const read = await (await client.request("/api/draft")).json();
  assert.deepEqual(read.data.answers.map((a) => a.questionId), ["workspace"]);
  assert.equal(calls, 3);
});
