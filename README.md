# Florida Keys Environmental Dashboard

An independent University of Minnesota CA 1040 academic website. It shows modeled Open-Meteo weather and NOAA CO-OPS high/low tide predictions for five named Florida Keys locations. It does not estimate fishing activity or use private data.

## Files

- `index.html` and `css/styles.css`: accessible, responsive dashboard.
- `js/locations.js`: fixed, verified NOAA station assignments and coordinates.
- `js/weather.js`: Open-Meteo request and response validation.
- `js/tides.js`: NOAA prediction request and response validation.
- `js/formatters.js`: Florida time and display units.
- `js/dashboard.js`: page rendering and independent source errors.
- `js/refresh.js`: browser session retrieval control.
- `tests/data.test.js`: provider parsing, missing data, time, and refresh tests.

## Start locally

Use a local HTTP server so browser ES modules load correctly. From this directory run `node tests/local-server.cjs`, then visit `http://127.0.0.1:8000`. Run automated tests with `node --test tests/data.test.js` on Node 22 or newer. No build step or external dependency is needed.

## Public providers and endpoints

- [Open-Meteo Forecast API](https://open-meteo.com/en/docs): `https://api.open-meteo.com/v1/forecast`. Requests 2 m temperature, 10 m wind speed and direction, and mean sea-level pressure for current modeled conditions and hourly forecast. The request specifies Fahrenheit, mph, `America/New_York`, and Unix timestamps. Open-Meteo values are **modeled estimates**, not measured observations. The page keeps the provider's units and timestamps and formats hourly instants using the Florida time zone.
- [NOAA CO-OPS Data API](https://api.tidesandcurrents.noaa.gov/api/prod/): `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter`. Requests `product=predictions`, `interval=hilo`, `datum=MLLW`, `units=english`, and `time_zone=lst_ldt` for the selected Florida calendar day. Heights are feet above or below MLLW. Event times are NOAA's station local civil time; on a fall daylight saving transition a repeated clock time has no supplied UTC offset.
- [NOAA CO-OPS Metadata API](https://api.tidesandcurrents.noaa.gov/mdapi/prod/): station names and coordinates were checked against `.../webapi/stations/{id}.json` on 2026-12-13. The dashboard itself uses the fixed verified station point and does not call metadata on every page load.

## Locations and station scope

Weather coordinates are the listed NOAA station points, **not town centers**. Tide behavior can vary between ocean, channel, and Florida Bay sites; a named station describes only its own setting. No station is silently substituted.

| Displayed location | NOAA station | Station setting | Weather point (lat, lon) |
| --- | --- | --- | --- |
| Key Largo | [8723519 Ocean Reef Harbor](https://tidesandcurrents.noaa.gov/stationhome.html?id=8723519) | North end of Key Largo | 25.3083, -80.2767 |
| Islamorada | [8723797 Whale Harbor Channel](https://tidesandcurrents.noaa.gov/stationhome.html?id=8723797) | Whale Harbor Channel | 24.9383, -80.6100 |
| Marathon | [8723970 Vaca Key, Florida Bay](https://tidesandcurrents.noaa.gov/stationhome.html?id=8723970) | Florida Bay side | 24.7110, -81.1065 |
| Big Pine Key | [8724193 Bogie Channel Landing](https://tidesandcurrents.noaa.gov/stationhome.html?id=8724193) | Bogie Channel | 24.6967, -81.3483 |
| Key West | [8724580 Key West](https://tidesandcurrents.noaa.gov/stationhome.html?id=8724580) | Harbor | 24.5557, -81.8079 |

All five station IDs returned a high/low `predictions` response for 2026-12-13 with feet/MLLW request parameters. NOAA returned three events for Key West that day and four for the others. This is a single-day compatibility check, not a guarantee of permanent station support.

## Refresh and limitations

The page retrieves both providers on opening, on manual refresh, on location changes, and every 15 minutes while open. It checks the Florida calendar day on the interval and when the tab becomes visible. It serializes refresh cycles and ignores aborted, stale results. It does not acquire data after the browser closes. Failures are independent; missing values display “Data unavailable,” including during retrieval. The last successful retrieval label reflects the latest successfully displayed response for the selected location.

Open-Meteo's current value can be a model estimate at a timestamp distinct from the hourly values. Its forecast may differ from local observations, especially where land and water conditions change quickly. NOAA tides are predictions for a specific station and vertical datum, not observed water levels, currents, or a safety assessment. API availability, rate limits, and browser network policy can prevent live updates.

Modern Chrome, Edge, Firefox, and Safari with ES modules, `fetch`, `Intl.DateTimeFormat`, `AbortController`, and `URLSearchParams` are expected. The layout has desktop, tablet, and mobile breakpoints. Browser-specific rendering and interaction checks were blocked because the local browser automation host was unavailable during validation on 2026-12-13; those remain unresolved.
