const DEFAULTS = {
  PORT: "3000",
  OPEN_METEO_BASE_URL: "https://api.open-meteo.com/v1/forecast",
  PROVIDER_TIMEOUT_MS: "5000",
  STALE_AFTER_MINUTES: "60"
};

function readInteger(env, name, min, max) {
  const raw = env[name] ?? DEFAULTS[name];
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}.`);
  }
  return value;
}

function readUrl(env, name) {
  const raw = env[name] ?? DEFAULTS[name];
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${name} must be a valid URL.`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(`${name} must use http or https.`);
  }
  return url.toString();
}

export function loadConfig(env = process.env) {
  return Object.freeze({
    port: readInteger(env, "PORT", 1, 65535),
    providerBaseUrl: readUrl(env, "OPEN_METEO_BASE_URL"),
    providerTimeoutMs: readInteger(env, "PROVIDER_TIMEOUT_MS", 1, 30000),
    staleAfterMinutes: readInteger(env, "STALE_AFTER_MINUTES", 1, 1440)
  });
}
