# Skycheck Project 2

Skycheck shows the current weather in a few cities so you can decide where it is nice to be outside right now. In Project 2 I kept my Project 1 page and swapped the sample data for an Express server that gets live weather from Open Meteo.

**User:** a student or commuter who checks the weather in a few cities.
**Main task:** find out where conditions are good for being outside right now.

## How it works

The page asks my server for weather at `/api/conditions`. The server checks the request, asks Open Meteo for the cities, checks what comes back, keeps only the fields the page needs, and sends that back to the page.

Project 1: load sample data → filter → show cards
Project 2: ask my server → filter → show cards

**Files**

1. `src/server.js` loads the settings and starts the server.
2. `src/app.js` sets up Express, serves the page, and handles errors.
3. `src/config.js` reads and checks the settings.
4. `src/routes/conditions.js` checks the query and builds the response.
5. `src/services/openMeteo.js` calls Open Meteo with a timeout, checks the data, and converts it.
6. `src/services/locations.js` holds the list of cities.
7. `src/services/weatherCodes.js` turns weather codes into clear, cloudy, rain, snow or storm.
8. `src/errors/AppError.js` holds the error types.
9. `public/` is my Project 1 page, now calling my server.
10. `tools/stub-provider.js` is a fake Open Meteo for testing failures.
11. `test/` has the automated tests and a small sample response.

## Weather API

I use the Open Meteo Forecast API. It does not need a key for non commercial use, so there is no secret to protect.

Docs: https://open-meteo.com/en/docs
Endpoint: `GET https://api.open-meteo.com/v1/forecast`

The server sends the latitude and longitude of every matching city in one request and asks for temperature, feels like temperature, humidity, weather code, wind speed and precipitation.

## My endpoint

`GET /api/conditions`

It takes two optional query values:

**search** matches a city or region. Up to 40 characters, only letters, spaces and a few punctuation marks.
**condition** is all, clear, cloudy, rain, snow or storm. The default is all.

Anything else in the query gets a 400.

A successful response looks like this:

````json
{
  "data": [
    {
      "id": "bos",
      "name": "Boston",
      "region": "Massachusetts, US",
      "condition": "rain",
      "temperatureC": 4.8,
      "feelsLikeC": 1,
      "humidity": 78,
      "windKph": 22.7,
      "precipitationMm": 1.2,
      "observedAt": "2026-11-30T21:30:00.000Z"
    }
  ],
  "meta": {
    "count": 1,
    "updatedAt": "2026-11-30T21:30:00.000Z",
    "stale": false,
    "source": "Open-Meteo",
    "filters": { "search": "boston", "condition": "all" }
  }
}


If nothing matches, it still returns 200 with an empty data list.

Every error uses the same shape:

```json
{ "error": { "code": "INVALID_QUERY", "message": "condition must be one of: all, clear, cloudy, rain, snow, storm." } }
````

**Status codes**

200 for results or no matches
400 for a bad query
404 for an API path that does not exist
405 for the wrong method, with an Allow header
500 for an unexpected server error
502 when Open Meteo times out, fails, or sends bad data

## How I convert the data

`temperature_2m` becomes `temperatureC`
`apparent_temperature` becomes `feelsLikeC`
`relative_humidity_2m` becomes `humidity`
`wind_speed_10m` becomes `windKph`
`precipitation` becomes `precipitationMm`
`weather_code` becomes `condition`
`time` becomes `observedAt` in UTC

Numbers are rounded. The city name and region come from my own city list. If any field is missing or the wrong type, the server rejects the whole response with a 502. Everything else Open Meteo sends is dropped.

## Running it

You need Node.js 22 or newer.

```bash
npm install
npm start
```

Then open http://localhost:3000.

## Settings

All settings are optional and have defaults. You can copy `.env.example` to `.env` to change them.

**PORT** is the port to run on. Default 3000.
**OPEN_METEO_BASE_URL** is the weather API address. Point it at the stub for testing.
**PROVIDER_TIMEOUT_MS** is how long to wait for the API. Default 5000.
**STALE_AFTER_MINUTES** is when data counts as old. Default 60.

A bad value stops the server at startup with a clear message.

## Tests

```bash
npm test
```

There are 16 tests. They use a fake fetch, so they never call the real API. They cover:

1. A successful response and the field conversion
2. Search sending only the matching cities
3. The condition filter
4. A search with no match returning 200 and empty data
5. Filters that match nothing returning 200 and empty data
6. Bad input returning 400
7. An API error returning a safe 502
8. A timeout returning 502
9. Broken JSON returning 502
10. A missing field returning 502
11. The next request working again after a failure
12. Old data being marked stale
13. An unknown API path returning 404
14. POST and DELETE returning 405 with an Allow header
15. The page being served from the same server with no CORS
16. Bad settings being rejected

## Testing failures by hand

The stub is a fake weather API you can break on purpose. In one terminal:

```bash
npm run stub
```

In another terminal:

```bash
OPEN_METEO_BASE_URL=http://localhost:4010/v1/forecast PROVIDER_TIMEOUT_MS=1500 npm start
```

Then change the stub by opening one of these in a browser tab:

`http://localhost:4010/mode?set=ok` works normally
`http://localhost:4010/mode?set=error` returns a 503
`http://localhost:4010/mode?set=timeout` never answers
`http://localhost:4010/mode?set=malformed` sends broken JSON
`http://localhost:4010/mode?set=schema` leaves out the temperature

Press Refresh or Try again in Skycheck to see the error. Switch back to ok and press Try again to see it recover. My results are in `Testing-Evidence.md`.

## Security

The browser only talks to my server, never to Open Meteo.
There are no keys, and `.env` is in `.gitignore`.
The query is checked before any API call, and search can only pick from my city list.
The API response is checked field by field, and only the fields the page needs are sent back.
Errors never show stack traces, API addresses or raw API responses.
Logs only show the method, path, status, time and a short reason for failures.
There is no CORS because the page and the API are on the same server.
The page uses textContent and checks the response before showing it.
API responses are not cached by the browser.

## Limitations

The city list is fixed. Adding a city means editing `locations.js`.
Open Meteo values update every 15 minutes, so they are not live readings.
The page shows precipitation in mm instead of chance of rain like in Project 1.
Saved cities and notes still reset when the page reloads.
If Open Meteo is down, the page shows an error and there is no backup data.
The server does not retry, so the user has to press Try again.

## Plan for Project 3

Saved cities and notes belong to the user, so they will go in a database. Weather data comes from Open Meteo, so I will keep fetching it fresh and not store it as user data.

A saved city record will have an id, a user id, the city id, the note, the time it was saved and the time it was last changed. Project 3 will add endpoints to get, add, edit and remove saved cities, and the page will use those instead of the list it keeps in memory now.

## AI use

I used Claude AI same as last project for debugging reasons and had some API issues and I had no clue why and couldn't figure it out at all but got some help from claude
