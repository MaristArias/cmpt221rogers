# Testing Evidence

## Setup

All manual tests were run on my laptop on Nov 30, 2026.

Browser: the built in browser in the Claude desktop app. Claude drove the clicks and typing, and the Network column is that browser's own network log.
Live test: `npm start` with the default settings, calling the real Open Meteo API.
Stub tests: `npm run stub` in one terminal and `OPEN_METEO_BASE_URL=http://localhost:4010/v1/forecast PROVIDER_TIMEOUT_MS=1500 npm start` in another.
Server log lines come from the app terminal.

## Automated tests

`npm test` gives 16 tests, 16 passed, 0 failed. No test calls the live API.

## Live API check

Request: load `http://localhost:3000/` with the real Open Meteo API
Expected: 200 with live values for all 7 cities
Actual: 200, 7 cities, observed at 5:00 PM EST (`2026-11-30T22:00:00.000Z`), for example Boston 8.8°C clear, Zagreb −1.1°C cloudy
Network: `GET /api/conditions → 200 OK`
Server log: not captured, the terminal had scrolled past it before the stub run

## Stub tests

**1. Default load**
Request: load `http://localhost:3000/`
Expected: 200, 7 cards
Actual: 200, 7 cards, "7 cities shown"
Network: `GET /api/conditions → 200 OK`

**2. Search**
Request: type `croatia` in search
Expected: 200, Zagreb only
Actual: 200, Zagreb only
Network: `GET /api/conditions?search=croatia → 200 OK`

**3. Condition filter**
Request: clear search, set Condition to Rain
Expected: 200, Boston only
Actual: 200, Boston only
Network: `GET /api/conditions?condition=rain → 200 OK`

**4. Empty result**
Request: search `miami` with Condition Snow
Expected: 200 with empty data and the empty message
Actual: 200, "No matching cities" shown, Clear button brought back all 7 cities
Network: `GET /api/conditions?search=miami&condition=snow → 200 OK`

**5. Invalid input**
Request: type `<b>` in search
Expected: 400 and an error message on the page
Actual: 400, "search may contain only letters, spaces, and . , ' -". Clearing the search loaded 7 cities again.
Network: `GET /api/conditions?search=%3Cb%3E → 400 Bad Request`

**6. Unknown API path**
Request: `GET /api/nope`
Expected: JSON 404
Actual: 404 `{"error":{"code":"NOT_FOUND","message":"No API endpoint exists at this path."}}`
Network: `GET /api/nope → 404 Not Found`

**7. Wrong method**
Request: `POST /api/conditions`
Expected: 405 with `Allow: GET, HEAD`
Actual: 405, `Allow: GET, HEAD`, `{"error":{"code":"METHOD_NOT_ALLOWED","message":"POST is not supported for this path."}}`
Network: `POST /api/conditions → 405 Method Not Allowed`

**8. Provider error**
Request: saved Boston with the note "bring umbrella", set stub to `error`, pressed Refresh
Expected: 502, error box, note kept
Actual: 502, "Weather data is unavailable right now. Please try again.", Boston note still there
Network: `GET /api/conditions → 502 Bad Gateway`

**9. Provider timeout**
Request: set stub to `timeout`, pressed Try again
Expected: loading shown, Refresh disabled, then 502
Actual: loading spinner shown and Refresh disabled during the wait, then 502 and the error box, with Refresh enabled again
Network: `GET /api/conditions → 502 Bad Gateway`

**10. Malformed JSON**
Request: set stub to `malformed`, pressed Try again
Expected: 502
Actual: 502 and the error box
Network: `GET /api/conditions → 502 Bad Gateway`

**11. Bad schema**
Request: set stub to `schema`, pressed Try again
Expected: 502
Actual: 502 and the error box
Network: `GET /api/conditions → 502 Bad Gateway`

**12. Recovery**
Request: set stub back to `ok`, pressed Try again
Expected: 200, 7 cards, no page reload
Actual: 200, 7 cards, error box hidden, Boston note still "bring umbrella"
Network: `GET /api/conditions → 200 OK`

**13. Keyboard**
Request: pressed Tab through the page
Expected: every control reachable with a visible focus ring
Actual: focus moved through the controls into the cards. The focused "Save Chicago" button showed a solid 2.4px outline.

**14. Narrow screen**
Request: set the viewport to 320 px wide
Expected: no sideways scrolling
Actual: no horizontal scroll at 320 px

**15. Bad configuration**
Request: `PORT=abc npm start`
Expected: server refuses to start
Actual: "Configuration error: PORT must be a whole number from 1 to 65535." and exit code 1

## Server log from the stub run

App terminal:

```
Skycheck running at http://localhost:3000
GET /api/conditions 200 76ms
GET /api/conditions 200 6ms
GET /api/conditions 200 4ms
GET /api/conditions 200 4ms
GET /api/conditions 200 15ms
GET /api/conditions 200 3ms
GET /api/conditions 400 3ms
GET /api/nope 404 1ms
POST /api/conditions 405 1ms
GET /api/conditions 200 6ms
provider failure: status 503
GET /api/conditions 502 5ms
provider failure: timeout
GET /api/conditions 502 1510ms
provider failure: malformed JSON
GET /api/conditions 502 6ms
provider failure: schema: temperature_2m missing or not a number
GET /api/conditions 502 13ms
GET /api/conditions 200 8ms
```

Stub terminal shows the matching mode for each request: ok for the first seven, then error, timeout, malformed, schema, and ok again for the recovery.

The log never shows the provider address, the raw provider response or any secret. Failures only log a short reason.

## Secret check

`git status` shows no `.env` and no `node_modules`.
This API has no key, so no credential appears in the code, logs, screenshots or this file.
