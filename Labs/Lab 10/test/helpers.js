import { createApp } from "../src/app.js";

export const fixture = [
  {
    id: "workspace",
    prompt: "Which type of workspace would help today?",
    type: "choice",
    options: ["quiet", "collaborative"],
    required: true,
  },
  {
    id: "visit-length",
    prompt: "How many minutes do you plan to stay?",
    type: "choice",
    options: [30, 60, 90],
    required: true,
  },
  {
    id: "needs-outlet",
    prompt: "Do you need access to a power outlet?",
    type: "boolean",
    required: true,
  },
];

export function makeApp(overrides = {}) {
  return createApp({
    loadQuestions: async () => fixture.map((question) => ({
      ...question,
      options: question.options ? [...question.options] : undefined,
    })),
    sessionSecret: "test-session-secret-with-at-least-32-characters",
    ...overrides,
  });
}

async function requestFromTemporaryServer(app, path, options = {}) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();

  try {
    return await fetch(`http://127.0.0.1:${port}${path}`, options);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

export function createTestClient(app) {
  let cookie = "";

  return {
    get cookie() {
      return cookie;
    },

    async request(path, options = {}) {
      const headers = new Headers(options.headers);
      if (cookie) headers.set("Cookie", cookie);

      const response = await requestFromTemporaryServer(app, path, {
        ...options,
        headers,
      });

      const setCookie = response.headers.get("set-cookie");
      if (setCookie) {
        const cookiePair = setCookie.split(";", 1)[0];
        const value = cookiePair.slice(cookiePair.indexOf("=") + 1);
        cookie = value ? cookiePair : "";
      }

      return response;
    },

    postJSON(path, body) {
      return this.request(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    },
  };
}
