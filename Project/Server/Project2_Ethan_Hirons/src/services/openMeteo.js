import { ProviderError } from "../errors/AppError.js";
import { conditionFromCode } from "./weatherCodes.js";

const CURRENT_FIELDS = [
  "temperature_2m",
  "apparent_temperature",
  "relative_humidity_2m",
  "weather_code",
  "wind_speed_10m",
  "precipitation"
];

const NUMERIC_FIELDS = [
  "temperature_2m",
  "apparent_temperature",
  "relative_humidity_2m",
  "wind_speed_10m",
  "precipitation"
];

export function buildProviderUrl(baseUrl, locations) {
  const url = new URL(baseUrl);
  url.searchParams.set("latitude", locations.map((l) => l.latitude).join(","));
  url.searchParams.set("longitude", locations.map((l) => l.longitude).join(","));
  url.searchParams.set("current", CURRENT_FIELDS.join(","));
  url.searchParams.set("temperature_unit", "celsius");
  url.searchParams.set("wind_speed_unit", "kmh");
  url.searchParams.set("precipitation_unit", "mm");
  url.searchParams.set("timezone", "GMT");
  return url;
}

function toObservedAt(time, offsetSeconds) {
  if (typeof time !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(time)) {
    return null;
  }
  const withSeconds = time.length === 16 ? time + ":00" : time;
  const ms = Date.parse(withSeconds + "Z") - offsetSeconds * 1000;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function transformLocation(location, providerItem) {
  if (!providerItem || typeof providerItem !== "object") {
    throw new ProviderError("schema: location entry is not an object");
  }
  const current = providerItem.current;
  if (!current || typeof current !== "object") {
    throw new ProviderError("schema: current block missing");
  }
  for (const field of NUMERIC_FIELDS) {
    if (typeof current[field] !== "number" || !Number.isFinite(current[field])) {
      throw new ProviderError(`schema: ${field} missing or not a number`);
    }
  }
  if (!Number.isInteger(current.weather_code)) {
    throw new ProviderError("schema: weather_code missing or not an integer");
  }
  const condition = conditionFromCode(current.weather_code);
  if (!condition) {
    throw new ProviderError("schema: unknown weather_code");
  }
  const offset = Number.isFinite(providerItem.utc_offset_seconds) ? providerItem.utc_offset_seconds : 0;
  const observedAt = toObservedAt(current.time, offset);
  if (!observedAt) {
    throw new ProviderError("schema: current.time missing or invalid");
  }
  return {
    id: location.id,
    name: location.name,
    region: location.region,
    condition,
    temperatureC: Math.round(current.temperature_2m * 10) / 10,
    feelsLikeC: Math.round(current.apparent_temperature * 10) / 10,
    humidity: Math.round(current.relative_humidity_2m),
    windKph: Math.round(current.wind_speed_10m * 10) / 10,
    precipitationMm: Math.round(current.precipitation * 10) / 10,
    observedAt
  };
}

export function transformResponse(locations, body) {
  const items = Array.isArray(body) ? body : [body];
  if (items.length !== locations.length) {
    throw new ProviderError("schema: location count does not match request");
  }
  return locations.map((location, i) => transformLocation(location, items[i]));
}

export function createOpenMeteoService({ baseUrl, timeoutMs, fetchImpl = fetch }) {
  async function getCurrentConditions(locations) {
    if (locations.length === 0) return [];
    const url = buildProviderUrl(baseUrl, locations);

    let response;
    try {
      response = await fetchImpl(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (error) {
      const reason = error?.name === "TimeoutError" || error?.name === "AbortError" ? "timeout" : "network failure";
      throw new ProviderError(reason);
    }

    if (!response.ok) {
      throw new ProviderError(`status ${response.status}`);
    }

    let body;
    try {
      body = JSON.parse(await response.text());
    } catch (error) {
      if (error?.name === "TimeoutError" || error?.name === "AbortError") {
        throw new ProviderError("timeout");
      }
      throw new ProviderError("malformed JSON");
    }

    return transformResponse(locations, body);
  }

  return { getCurrentConditions };
}
