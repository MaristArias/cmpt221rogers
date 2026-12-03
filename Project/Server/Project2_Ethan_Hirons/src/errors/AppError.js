export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export class ProviderError extends AppError {
  constructor(reason) {
    super(502, "PROVIDER_UNAVAILABLE", "Weather data is unavailable right now. Please try again.");
    this.name = "ProviderError";
    this.reason = reason;
  }
}

export function errorBody(code, message) {
  return { error: { code, message } };
}
