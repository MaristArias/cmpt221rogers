import { createApp } from "./app.js";

const port = Number(process.env.PORT) || 3212;
const app = createApp({
  sessionSecret: process.env.SESSION_SECRET
    || "local-lab-session-secret-with-at-least-32-characters",
  secureCookies: process.env.NODE_ENV === "production",
});

app.listen(port, "127.0.0.1", () => {
  console.log(`Check-in draft API: http://127.0.0.1:${port}`);
});
