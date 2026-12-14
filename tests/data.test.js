import test from "node:test";
import assert from "node:assert/strict";
import { locations } from "../js/locations.js";
import { parseWeather, weatherUrl, fetchWeather } from "../js/weather.js";
import { parseTides, tideUrl, fetchTides } from "../js/tides.js";
import { compassDirection, floridaDate, formatTemperature, formatTideHeight, formatWindSpeed, formatNoaaTime } from "../js/formatters.js";
import { createRefreshController } from "../js/refresh.js";

const units = { temperature_2m: "°F", wind_speed_10m: "mp/h", wind_direction_10m: "°", pressure_msl: "hPa" };
const stamp = (text) => Date.parse(text) / 1000;
const sampleWeather = () => ({ timezone: "America/New_York", current_units: units, hourly_units: units,
  current: { time: stamp("2026-12-13T15:00:00Z"), temperature_2m: null, wind_speed_10m: 0, wind_direction_10m: 0, pressure_msl: null },
  hourly: { time: [stamp("2026-12-13T16:00:00Z"), stamp("2026-12-13T14:00:00Z"), stamp("2026-12-13T14:00:00Z")], temperature_2m: [75, 74, 73], wind_speed_10m: [0, null, 10], wind_direction_10m: [90, null, 100], pressure_msl: [1015, null, 1016] } });

test("five distinct public station assignments and provider parameters", () => {
  assert.equal(locations.length, 5);
  assert.equal(new Set(locations.map((item) => item.station.id)).size, 5);
  for (const location of locations) {
    const weather = weatherUrl(location, "2026-12-13").searchParams;
    const tide = tideUrl(location.station.id, "2026-12-13").searchParams;
    assert.equal(weather.get("timezone"), "America/New_York");
    assert.equal(weather.get("timeformat"), "unixtime");
    assert.equal(weather.get("start_date"), "2026-12-13");
    assert.equal(weather.get("end_date"), "2026-12-13");
    assert.equal(tide.get("station"), location.station.id);
    assert.equal(tide.get("interval"), "hilo");
    assert.equal(tide.get("datum"), "MLLW");
  }
});

test("weather preserves zeros, missing fields, order, and unique instants", () => {
  const result = parseWeather(sampleWeather(), "2026-12-13");
  assert.equal(result.current.temperature, null);
  assert.equal(result.current.windSpeed, 0);
  assert.equal(result.hourly.length, 2);
  assert.ok(result.hourly[0].timestamp < result.hourly[1].timestamp);
  assert.equal(result.hourly[0].windSpeed, null);
  assert.equal(result.hourly[1].windSpeed, 0);
  assert.equal(formatTemperature(null), "Data unavailable");
  assert.equal(formatWindSpeed(0), "0.0 mph");
  assert.equal(compassDirection(360), "N");
});

test("weather rejects empty data, wrong units, and malformed JSON", async () => {
  assert.throws(() => parseWeather({}, "2026-12-13"));
  const wrong = sampleWeather(); wrong.current_units = { ...units, wind_speed_10m: "km/h" };
  assert.throws(() => parseWeather(wrong, "2026-12-13"), /units/);
  await assert.rejects(fetchWeather(locations[0], "2026-12-13", { fetcher: async () => ({ ok: true, json: async () => { throw new SyntaxError(); } }) }), /Malformed/);
  await assert.rejects(fetchWeather(locations[0], "2026-12-13", { fetcher: async () => ({ ok: false, status: 429 }) }), /rate limit/);
  await assert.rejects(fetchWeather(locations[0], "2026-12-13", { fetcher: async () => { throw new TypeError("Network failure"); } }), /Network failure/);
});

test("tides allow varying event counts, negative and zero heights, and sorting", () => {
  const result = parseTides({ predictions: [
    { t: "2026-12-13 20:00", v: "-0.4", type: "L" },
    { t: "2026-12-13 02:00", v: "0", type: "H" },
    { t: "2026-12-13 02:00", v: "0", type: "H" },
  ] }, locations[4].station, "2026-12-13");
  assert.equal(result.events.length, 2);
  assert.equal(result.events[0].height, 0);
  assert.equal(result.events[1].height, -0.4);
  assert.equal(formatTideHeight(0), "0.00 ft");
  assert.equal(formatTideHeight(-0.4), "-0.40 ft");
  assert.equal(formatNoaaTime(result.events[1].localTimestamp), "8:00 PM");
});

test("NOAA errors and malformed JSON stay errors", async () => {
  assert.throws(() => parseTides({ error: { message: "Unsupported product" } }, locations[0].station, "2026-12-13"), /Unsupported/);
  await assert.rejects(fetchTides(locations[0].station, "2026-12-13", { fetcher: async () => ({ ok: true, json: async () => { throw new SyntaxError(); } }) }), /Malformed/);
  await assert.rejects(fetchTides(locations[0].station, "2026-12-13", { fetcher: async () => ({ ok: false, status: 429 }) }), /rate limit/);
  assert.throws(() => parseTides({ predictions: [] }, locations[0].station, "2026-12-13"), /No high\/low/);
});

test("DST day membership uses Florida timezone rather than a fixed offset", () => {
  assert.equal(floridaDate(new Date("2026-03-08T04:30:00Z")), "2026-03-07");
  assert.equal(floridaDate(new Date("2026-03-08T07:30:00Z")), "2026-03-08");
  assert.equal(floridaDate(new Date("2026-11-01T05:30:00Z")), "2026-11-01");
  assert.equal(floridaDate(new Date("2026-11-01T06:30:00Z")), "2026-11-01");
  for (const [day, start, hours] of [["2026-03-08", "2026-03-08T05:00:00Z", 23], ["2026-11-01", "2026-11-01T04:00:00Z", 25]]) {
    const sample = sampleWeather();
    sample.hourly.time = Array.from({ length: hours }, (_, index) => stamp(start) + index * 3600);
    for (const field of Object.keys(units)) sample.hourly[field] = Array(hours).fill(0);
    assert.equal(parseWeather(sample, day).hourly.length, hours);
  }
});

test("refresh serializes location changes and rejects stale completion", async () => {
  const runs = []; let release;
  const controller = createRefreshController(async (context) => { runs.push(context); await new Promise((resolve) => { release = resolve; }); }, { intervalMs: 1000000 });
  controller.start();
  await Promise.resolve();
  assert.equal(runs.length, 1);
  controller.locationChanged();
  assert.equal(runs.length, 1);
  assert.equal(runs[0].isCurrent(), false);
  release();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(runs.length, 2);
  assert.equal(runs[1].isCurrent(), true);
  controller.stop(); release();
});
