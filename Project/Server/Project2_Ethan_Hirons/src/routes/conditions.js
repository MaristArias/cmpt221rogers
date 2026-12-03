import { Router } from "express";
import { AppError, errorBody } from "../errors/AppError.js";
import { matchLocations } from "../services/locations.js";
import { CONDITIONS } from "../services/weatherCodes.js";

const ALLOWED_PARAMS = ["search", "condition"];
const SEARCH_PATTERN = /^[\p{L}\p{M} .,'-]*$/u;
const MAX_SEARCH_LENGTH = 40;

export function parseConditionsQuery(query) {
  const unknown = Object.keys(query).filter((key) => !ALLOWED_PARAMS.includes(key));
  if (unknown.length > 0) {
    throw new AppError(400, "INVALID_QUERY", `Unsupported query parameter: ${unknown[0]}.`);
  }
  for (const key of ALLOWED_PARAMS) {
    if (query[key] !== undefined && typeof query[key] !== "string") {
      throw new AppError(400, "INVALID_QUERY", `${key} must be given once as text.`);
    }
  }

  const search = (query.search ?? "").trim().replace(/\s+/g, " ");
  if (search.length > MAX_SEARCH_LENGTH) {
    throw new AppError(400, "INVALID_QUERY", `search must be ${MAX_SEARCH_LENGTH} characters or fewer.`);
  }
  if (!SEARCH_PATTERN.test(search)) {
    throw new AppError(400, "INVALID_QUERY", "search may contain only letters, spaces, and . , ' -");
  }

  const condition = (query.condition ?? "all").trim().toLowerCase();
  if (condition !== "all" && !CONDITIONS.includes(condition)) {
    throw new AppError(400, "INVALID_QUERY", `condition must be one of: all, ${CONDITIONS.join(", ")}.`);
  }

  return { search, condition };
}

function buildMeta(items, data, filters, staleAfterMinutes, now) {
  const times = items.map((item) => Date.parse(item.observedAt));
  const latest = times.length > 0 ? Math.max(...times) : null;
  return {
    count: data.length,
    updatedAt: latest === null ? null : new Date(latest).toISOString(),
    stale: latest === null ? false : now() - latest > staleAfterMinutes * 60 * 1000,
    source: "Open-Meteo",
    filters
  };
}

export function createConditionsRouter({ weatherService, staleAfterMinutes, now = Date.now }) {
  const router = Router();

  router
    .route("/conditions")
    .get(async (req, res, next) => {
      try {
        const filters = parseConditionsQuery(req.query);
        const locations = matchLocations(filters.search);
        const items = await weatherService.getCurrentConditions(locations);
        const data = items.filter((item) => filters.condition === "all" || item.condition === filters.condition);
        res.status(200).json({ data, meta: buildMeta(items, data, filters, staleAfterMinutes, now) });
      } catch (error) {
        next(error);
      }
    })
    .all((req, res) => {
      res.set("Allow", "GET, HEAD");
      res.status(405).json(errorBody("METHOD_NOT_ALLOWED", `${req.method} is not supported for this path.`));
    });

  return router;
}
