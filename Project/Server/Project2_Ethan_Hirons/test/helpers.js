import { readFileSync } from "node:fs";
import { createApp } from "../src/app.js";
import { createOpenMeteoService } from "../src/services/openMeteo.js";

export const FIXTURE = JSON.parse(
  readFileSync(new URL("./fixtures/open-meteo-current.json", import.meta.url), "utf8")
);

const fixtureFor = (lat) => FIXTURE.find((item) => Math.abs(item.latitude - Number(lat)) < 0.05);

export function fixtureFetch(overrides = {}) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(new URL(url));
    const lats = new URL(url).searchParams.get("latitude").split(",");
    const body = lats.map((lat) => structuredClone(fixtureFor(lat)));
    if (overrides.mutate) overrides.mutate(body);
    return new Response(JSON.stringify(body.length === 1 ? body[0] : body), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  return { fetchImpl, calls };
}

export function silentLogger() {
  const lines = [];
  const record = (line) => lines.push(line);
  return { lines, info: record, warn: record, error: record };
}

export async function startTestServer({ fetchImpl, timeoutMs = 1000, now, staleAfterMinutes = 60 }) {
  const weatherService = createOpenMeteoService({
    baseUrl: "https://provider.test/v1/forecast",
    timeoutMs,
    fetchImpl
  });
  const logger = silentLogger();
  const app = createApp({
    weatherService,
    staleAfterMinutes,
    now: now ?? (() => Date.parse("2026-11-30T21:45:00Z")),
    logger
  });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    logger,
    request: (path, options) => fetch(base + path, options),
    close: () => new Promise((resolve) => server.close(resolve))
  };
}
