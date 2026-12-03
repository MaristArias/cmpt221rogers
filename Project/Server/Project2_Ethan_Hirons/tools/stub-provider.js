import http from "node:http";
import { readFileSync } from "node:fs";

const PORT = Number(process.env.STUB_PORT ?? 4010);
const MODES = ["ok", "error", "timeout", "malformed", "schema"];
const fixture = JSON.parse(
  readFileSync(new URL("../test/fixtures/open-meteo-current.json", import.meta.url), "utf8")
);
let mode = "ok";

function currentTime() {
  const d = new Date();
  d.setUTCMinutes(Math.floor(d.getUTCMinutes() / 15) * 15, 0, 0);
  return d.toISOString().slice(0, 16);
}

function buildBody(url) {
  const lats = (url.searchParams.get("latitude") ?? "").split(",").filter(Boolean);
  const items = lats.map((lat) => {
    const item = structuredClone(fixture.find((f) => Math.abs(f.latitude - Number(lat)) < 0.05) ?? fixture[0]);
    item.current.time = currentTime();
    if (mode === "schema") delete item.current.temperature_2m;
    return item;
  });
  return items.length === 1 ? items[0] : items;
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);

    if (url.pathname === "/mode") {
      const next = url.searchParams.get("set");
      if (MODES.includes(next)) mode = next;
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ mode, modes: MODES }));
    }

    if (url.pathname !== "/v1/forecast") {
      res.writeHead(404, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ error: true, reason: "Not found" }));
    }

    console.log(`stub ${mode}: ${url.searchParams.get("latitude")?.split(",").length ?? 0} location(s)`);

    if (mode === "timeout") return;
    if (mode === "error") {
      res.writeHead(503, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ error: true, reason: "Service temporarily unavailable" }));
    }
    if (mode === "malformed") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end("{ not valid json");
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(buildBody(url)));
  })
  .listen(PORT, () => {
    console.log(`Stub provider at http://localhost:${PORT}/v1/forecast`);
    console.log(`Change mode: http://localhost:${PORT}/mode?set=${MODES.join("|")}`);
  });
