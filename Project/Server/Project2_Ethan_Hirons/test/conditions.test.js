import { test } from "node:test";
import assert from "node:assert/strict";
import { fixtureFetch, startTestServer } from "./helpers.js";
import { loadConfig } from "../src/config.js";

async function withServer(options, run) {
  const server = await startTestServer(options);
  try {
    await run(server);
  } finally {
    await server.close();
  }
}

function assertErrorShape(body, code) {
  assert.deepEqual(Object.keys(body), ["error"]);
  assert.equal(body.error.code, code);
  assert.equal(typeof body.error.message, "string");
}

test("success returns the transformed application contract", async () => {
  const { fetchImpl, calls } = fixtureFetch();
  await withServer({ fetchImpl }, async ({ request }) => {
    const res = await request("/api/conditions");
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /application\/json/);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const body = await res.json();

    assert.equal(body.data.length, 7);
    assert.equal(body.meta.count, 7);
    assert.equal(body.meta.updatedAt, "2026-11-30T21:30:00.000Z");
    assert.equal(body.meta.stale, false);
    assert.deepEqual(body.meta.filters, { search: "", condition: "all" });

    const houston = body.data.find((item) => item.id === "hou");
    assert.deepEqual(houston, {
      id: "hou",
      name: "Houston",
      region: "Texas, US",
      condition: "storm",
      temperatureC: 21.3,
      feelsLikeC: 22,
      humidity: 84,
      windKph: 31.5,
      precipitationMm: 3.6,
      observedAt: "2026-11-30T21:30:00.000Z"
    });
    assert.equal("weather_code" in houston, false);

    assert.equal(calls.length, 1);
    assert.equal(calls[0].searchParams.get("latitude").split(",").length, 7);
    assert.match(calls[0].searchParams.get("current"), /weather_code/);
  });
});

test("search narrows the locations sent to the provider", async () => {
  const { fetchImpl, calls } = fixtureFetch();
  await withServer({ fetchImpl }, async ({ request }) => {
    const res = await request("/api/conditions?search=%20Croatia%20");
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.data.map((item) => item.id), ["zag"]);
    assert.equal(body.data[0].condition, "clear");
    assert.equal(body.meta.filters.search, "Croatia");
    assert.equal(calls[0].searchParams.get("latitude"), "45.815");
  });
});

test("condition filter returns only matching cities", async () => {
  const { fetchImpl } = fixtureFetch();
  await withServer({ fetchImpl }, async ({ request }) => {
    const res = await request("/api/conditions?condition=RAIN");
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.data.map((item) => item.id), ["bos"]);
    assert.equal(body.meta.count, 1);
    assert.equal(body.meta.filters.condition, "rain");
  });
});

test("valid search with no match returns 200 and empty data without calling the provider", async () => {
  const { fetchImpl, calls } = fixtureFetch();
  await withServer({ fetchImpl }, async ({ request }) => {
    const res = await request("/api/conditions?search=atlantis");
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.data, []);
    assert.equal(body.meta.count, 0);
    assert.equal(body.meta.updatedAt, null);
    assert.equal(calls.length, 0);
  });
});

test("valid filters that match nothing in live data return 200 and empty data", async () => {
  const { fetchImpl } = fixtureFetch();
  await withServer({ fetchImpl }, async ({ request }) => {
    const res = await request("/api/conditions?search=miami&condition=snow");
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.data, []);
    assert.equal(body.meta.updatedAt, "2026-11-30T21:30:00.000Z");
  });
});

test("invalid input returns 400 and never reaches the provider", async () => {
  const { fetchImpl, calls } = fixtureFetch();
  await withServer({ fetchImpl }, async ({ request }) => {
    const cases = [
      "/api/conditions?condition=hail",
      "/api/conditions?search=" + "a".repeat(41),
      "/api/conditions?search=%3Cscript%3E",
      "/api/conditions?search=a&search=b",
      "/api/conditions?city=boston"
    ];
    for (const path of cases) {
      const res = await request(path);
      assert.equal(res.status, 400, path);
      assertErrorShape(await res.json(), "INVALID_QUERY");
    }
    assert.equal(calls.length, 0);
  });
});

test("provider error status maps to a safe 502", async () => {
  const fetchImpl = async () =>
    new Response(JSON.stringify({ error: true, reason: "secret internal detail" }), { status: 500 });
  await withServer({ fetchImpl }, async ({ request, logger }) => {
    const res = await request("/api/conditions");
    assert.equal(res.status, 502);
    const text = await res.text();
    assert.equal(text.includes("provider.test"), false);
    assert.equal(text.includes("secret internal detail"), false);
    assertErrorShape(JSON.parse(text), "PROVIDER_UNAVAILABLE");
    assert.ok(logger.lines.some((line) => line.includes("status 500")));
  });
});

test("provider timeout maps to 502", async () => {
  const fetchImpl = (url, { signal }) =>
    new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason));
    });
  await withServer({ fetchImpl, timeoutMs: 25 }, async ({ request, logger }) => {
    const res = await request("/api/conditions");
    assert.equal(res.status, 502);
    assertErrorShape(await res.json(), "PROVIDER_UNAVAILABLE");
    assert.ok(logger.lines.some((line) => line.includes("timeout")));
  });
});

test("malformed provider JSON maps to 502", async () => {
  const fetchImpl = async () => new Response("<html>not json", { status: 200 });
  await withServer({ fetchImpl }, async ({ request, logger }) => {
    const res = await request("/api/conditions");
    assert.equal(res.status, 502);
    assertErrorShape(await res.json(), "PROVIDER_UNAVAILABLE");
    assert.ok(logger.lines.some((line) => line.includes("malformed JSON")));
  });
});

test("provider response missing required fields maps to 502", async () => {
  const { fetchImpl } = fixtureFetch({
    mutate: (body) => {
      delete body[2].current.temperature_2m;
    }
  });
  await withServer({ fetchImpl }, async ({ request, logger }) => {
    const res = await request("/api/conditions");
    assert.equal(res.status, 502);
    assertErrorShape(await res.json(), "PROVIDER_UNAVAILABLE");
    assert.ok(logger.lines.some((line) => line.includes("temperature_2m")));
  });
});

test("server recovers on the next request after a provider failure", async () => {
  let failing = true;
  const good = fixtureFetch().fetchImpl;
  const fetchImpl = (url, options) => (failing ? Promise.reject(new TypeError("fetch failed")) : good(url, options));
  await withServer({ fetchImpl }, async ({ request }) => {
    assert.equal((await request("/api/conditions")).status, 502);
    failing = false;
    const res = await request("/api/conditions");
    assert.equal(res.status, 200);
    assert.equal((await res.json()).data.length, 7);
  });
});

test("old observations are flagged as stale", async () => {
  const { fetchImpl } = fixtureFetch();
  const now = () => Date.parse("2026-12-01T03:00:00Z");
  await withServer({ fetchImpl, now }, async ({ request }) => {
    const body = await (await request("/api/conditions")).json();
    assert.equal(body.meta.stale, true);
  });
});

test("unknown API path returns JSON 404", async () => {
  const { fetchImpl } = fixtureFetch();
  await withServer({ fetchImpl }, async ({ request }) => {
    const res = await request("/api/forecast");
    assert.equal(res.status, 404);
    assert.match(res.headers.get("content-type"), /application\/json/);
    assertErrorShape(await res.json(), "NOT_FOUND");
  });
});

test("unsupported method returns 405 with Allow header", async () => {
  const { fetchImpl, calls } = fixtureFetch();
  await withServer({ fetchImpl }, async ({ request }) => {
    for (const method of ["POST", "DELETE"]) {
      const res = await request("/api/conditions", { method });
      assert.equal(res.status, 405);
      assert.equal(res.headers.get("allow"), "GET, HEAD");
      assertErrorShape(await res.json(), "METHOD_NOT_ALLOWED");
    }
    assert.equal(calls.length, 0);
  });
});

test("Project 1 client is served from the same origin", async () => {
  const { fetchImpl } = fixtureFetch();
  await withServer({ fetchImpl }, async ({ request }) => {
    const res = await request("/");
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /text\/html/);
    assert.match(await res.text(), /<script type="module" src="app.js">/);
    assert.equal(res.headers.get("access-control-allow-origin"), null);
  });
});

test("configuration is validated at startup", () => {
  assert.equal(loadConfig({}).port, 3000);
  assert.throws(() => loadConfig({ PORT: "abc" }), /PORT/);
  assert.throws(() => loadConfig({ PROVIDER_TIMEOUT_MS: "0" }), /PROVIDER_TIMEOUT_MS/);
  assert.throws(() => loadConfig({ OPEN_METEO_BASE_URL: "not a url" }), /OPEN_METEO_BASE_URL/);
});
