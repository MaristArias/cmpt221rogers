# API Contract Worksheet

## 1. Provider check

**Provider:** Open Meteo Forecast API, the same one I used in Project 1.
**Documentation:** https://open-meteo.com/en/docs
**Endpoint:** `GET https://api.open-meteo.com/v1/forecast`
**Input needed:** latitude and longitude (several cities can go in one request, separated by commas) and a list of current weather values.
**Fields I need:** temperature, feels like temperature, humidity, wind speed, precipitation, weather code and the observation time. I ran the live request and all of them came back as current values.
**Allowed use:** the terms allow the free API for non commercial use, and educational content is one of their examples. My project is a class project with no ads or subscriptions.
**Authentication:** none. The terms say no API key is required.
**Attribution:** using the free API means accepting the CC BY 4.0 licence. The page footer links to Open Meteo.
**Limits:** up to 600 calls per minute, 5,000 per hour and 10,000 per day. My app makes one Open Meteo call per page request for all the cities at once, and the search box waits 350 ms after typing, so it stays well under the limits.
**Works from Node:** yes. It is a plain HTTPS GET that returns JSON, and Node's built in `fetch` can call it.
**Credentials in the browser:** there is no key to protect. The browser still never calls Open Meteo, only my server does.
**Backup for testing:** `test/fixtures/open-meteo-current.json` and `tools/stub-provider.js`.
**Risk:** low. No personal data is sent, and the page says the data is not for safety decisions.
**Changes since Project 1:** same provider and same endpoint. One field changed. Project 1 showed chance of rain. The docs say hourly values can be used as current values, but precipitation probability is not in their list of current values, so I show the amount of precipitation in mm instead. I tested that one live.

## 2. My endpoint

`GET /api/conditions?search=text&condition=value`

**search** is optional. Extra spaces are removed. It can be up to 40 characters, with letters, spaces and a few punctuation marks. Anything else gives a 400 with the code `INVALID_QUERY`.
**condition** is optional and the default is `all`. It is turned to lowercase, then it must be `all`, `clear`, `cloudy`, `rain`, `snow` or `storm`. Anything else gives a 400.
Any other parameter, or the same parameter twice, also gives a 400.

## 3. Response

A successful response is an object with `data` (a list) and `meta`.

Each item in `data` has:
`id` (text)
`name` (text)
`region` (text)
`condition` (clear, cloudy, rain, snow or storm)
`temperatureC` (number)
`feelsLikeC` (number)
`humidity` (number, percent)
`windKph` (number)
`precipitationMm` (number)
`observedAt` (UTC time as text)

`meta` has:
`count` (number)
`updatedAt` (UTC time as text, or null when no city matched)
`stale` (true or false)
`source` (always "Open-Meteo")
`filters` (the search and condition that were used)

An error looks like this:

```json
{ "error": { "code": "INVALID_QUERY", "message": "condition must be one of: all, clear, cloudy, rain, snow, storm." } }
```

## 4. Open Meteo fields to my fields

`current.temperature_2m` becomes `temperatureC`
`current.apparent_temperature` becomes `feelsLikeC`
`current.relative_humidity_2m` becomes `humidity`
`current.wind_speed_10m` becomes `windKph`
`current.precipitation` becomes `precipitationMm`
`current.weather_code` becomes `condition`
`current.time` and `utc_offset_seconds` become `observedAt` in UTC

The five number fields must be real numbers. The weather code must be a whole number that I know. The time must look like `2026-11-30T21:30`. I ask Open Meteo for GMT times so they match. When several cities are sent, I expect one result for each city. My code accepts either a list or a single object.

Weather codes (WMO):
0 and 1 are clear
2, 3, 45 and 48 are cloudy (fog counts as cloudy)
51 to 67 and 80 to 82 are rain (drizzle and showers count as rain)
71 to 77 and 85 to 86 are snow
95 to 99 are storm

Anything else is rejected.

## 5. What happens when something goes wrong

Open Meteo answers and has data: my server sends 200.
Open Meteo answers but nothing matches the search or condition: 200 with an empty `data` list.
Open Meteo takes longer than the timeout: 502.
The network fails: 502.
Open Meteo sends a status that is not a success, which includes its own 400 error: 502.
The answer is not JSON: 502.
A field is missing or the wrong type: 502.

The page always shows the same safe message for a 502. The real reason only goes in my server log.
