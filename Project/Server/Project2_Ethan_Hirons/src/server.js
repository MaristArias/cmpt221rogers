import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createOpenMeteoService } from "./services/openMeteo.js";

let config;
try {
  config = loadConfig();
} catch (error) {
  console.error(`Configuration error: ${error.message}`);
  process.exit(1);
}

const weatherService = createOpenMeteoService({
  baseUrl: config.providerBaseUrl,
  timeoutMs: config.providerTimeoutMs
});

const app = createApp({ weatherService, staleAfterMinutes: config.staleAfterMinutes });

app.listen(config.port, () => {
  console.log(`Skycheck running at http://localhost:${config.port}`);
});
