import test from "node:test";
import assert from "node:assert/strict";
import { createDashboard } from "../js/dashboard.js";
import { floridaDate } from "../js/formatters.js";

class Element {
  constructor(tag = "div") { this.tag = tag; this.children = []; this.style = {}; this.listeners = new Map(); this._text = ""; this.value = ""; this.disabled = false; }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map((child) => child.textContent).join(""); }
  append(...nodes) { for (const node of nodes) { if (node.tag === "fragment") this.children.push(...node.children); else this.children.push(node); } if (this.tag === "select" && !this.value && this.children.length) this.value = this.children[0].value; }
  replaceChildren(...nodes) { this._text = ""; this.children = []; this.append(...nodes); }
  addEventListener(name, callback) { this.listeners.set(name, callback); }
  dispatch(name) { this.listeners.get(name)?.(); }
}

function fakeDocument() {
  const ids = ["location", "refresh", "selected-location", "station-link", "station-setting", "date-label", "overall-status", "temperature", "wind-speed", "wind-direction", "pressure", "model-time", "weather-retrieved", "tide-retrieved", "hourly-body", "tide-body", "weather-status", "tide-status", "wind-origin-indicator"];
  const elements = Object.fromEntries(ids.map((id) => [id, new Element(id === "location" ? "select" : "div")]));
  const listeners = new Map();
  return { hidden: false, getElementById: (id) => elements[id], createElement: (tag) => new Element(tag), createDocumentFragment: () => new Element("fragment"), addEventListener: (name, callback) => listeners.set(name, callback), dispatch: (name) => listeners.get(name)?.(), elements };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));
const response = (data, status = 200) => ({ ok: status === 200, status, json: async () => data });
function mockApi(calls, { stall = () => false, fail = () => false } = {}) {
  const pending = [];
  const fetcher = (input) => {
    const url = new URL(input);
    const weather = url.hostname === "api.open-meteo.com";
    const date = weather ? url.searchParams.get("start_date") : url.searchParams.get("begin_date").replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
    calls.push({ provider: weather ? "weather" : "tide", date, station: url.searchParams.get("station") });
    if (fail(weather ? "weather" : "tide", date)) return Promise.resolve(response({}, 429));
    const time = Date.parse(`${date}T16:00:00Z`) / 1000;
    const isNewDay = date !== "2026-12-13";
    const units = { temperature_2m: "°F", wind_speed_10m: "mp/h", wind_direction_10m: "°", pressure_msl: "hPa" };
    const data = weather ? { timezone: "America/New_York", current_units: units, hourly_units: units,
      current: { time, temperature_2m: 78, wind_speed_10m: 0, wind_direction_10m: 90, pressure_msl: 1014 },
      hourly: { time: [time], temperature_2m: [isNewDay ? 79 : 77], wind_speed_10m: [2], wind_direction_10m: [90], pressure_msl: [1014] } }
      : { predictions: [{ t: `${date} 07:15`, v: isNewDay ? "-0.4" : "0.1", type: "L" }, { t: `${date} 13:30`, v: "1.2", type: "H" }] };
    if (stall(weather ? "weather" : "tide", date)) return new Promise((resolve) => pending.push(() => resolve(response(data))));
    return Promise.resolve(response(data));
  };
  return { fetcher, pending };
}

function setup(instant, apiOptions = {}) {
  const doc = fakeDocument();
  const calls = [];
  const api = mockApi(calls, apiOptions);
  let now = new Date(instant);
  let tick;
  let interval;
  const controller = createDashboard(doc, { clock: () => now, fetcher: api.fetcher,
    refreshOptions: { setIntervalFn: (callback, ms) => { tick = callback; interval = ms; return 1; }, clearIntervalFn: () => {} } });
  return { doc, calls, api, controller, get tick() { return tick; }, get interval() { return interval; }, setTime: (value) => { now = new Date(value); } };
}

test("Florida midnight updates production dashboard and requests each new-day provider once", async () => {
  const app = setup("2026-12-14T04:59:50Z", { stall: (provider, date) => date === "2026-12-13" && provider === "weather" && app?.calls.length > 4 });
  await settle(); await settle();
  assert.equal(app.interval, 15 * 60 * 1000);
  assert.match(app.doc.elements["date-label"].textContent, /December 13, 2026/);
  assert.match(app.doc.elements["hourly-body"].textContent, /77.0 °F/);
  app.doc.elements.location.value = "marathon"; app.doc.elements.location.dispatch("change");
  await settle(); await settle();
  assert.equal(app.doc.elements["selected-location"].textContent, "Marathon");
  assert.equal(app.doc.elements["wind-origin-indicator"].style.transform, "rotate(90deg)");
  app.doc.elements.refresh.dispatch("click");
  await settle();
  app.setTime("2026-12-14T05:00:10Z");
  assert.equal(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date("2026-12-14T05:00:10Z")), "2026-12-13");
  assert.match(app.doc.elements["date-label"].textContent, /December 13, 2026/); // Negative control: a disabled timer would leave yesterday visible.
  app.tick();
  assert.match(app.doc.elements["date-label"].textContent, /December 14, 2026/);
  assert.equal(app.doc.elements["hourly-body"].textContent, "Data unavailable");
  assert.equal(app.doc.elements["tide-body"].textContent, "Data unavailable");
  assert.equal(app.doc.elements["selected-location"].textContent, "Marathon");
  for (const release of app.api.pending) release();
  await settle(); await settle(); await settle();
  assert.match(app.doc.elements["hourly-body"].textContent, /79.0 °F/);
  assert.doesNotMatch(app.doc.elements["hourly-body"].textContent, /77.0 °F/);
  assert.match(app.doc.elements["tide-body"].textContent, /-0.40 ft/);
  assert.deepEqual(app.calls.filter((call) => call.date === "2026-12-14").map((call) => call.provider).sort(), ["tide", "weather"]);
  assert.deepEqual(app.calls.filter((call) => call.date === "2026-12-14").map((call) => call.station).filter(Boolean), ["8723970"]);
  app.controller.stop();
});

test("new-day provider failure cannot leave old weather displayed", async () => {
  const app = setup("2026-12-14T04:59:50Z", { fail: (provider, date) => provider === "weather" && date === "2026-12-14" });
  await settle(); await settle();
  app.setTime("2026-12-14T05:00:10Z"); app.tick();
  await settle(); await settle();
  assert.equal(app.doc.elements.temperature.textContent, "Data unavailable");
  assert.equal(app.doc.elements["hourly-body"].textContent, "Data unavailable");
  assert.match(app.doc.elements["tide-body"].textContent, /-0.40 ft/);
  assert.equal(app.doc.elements["wind-origin-indicator"].style.display, "none");
  app.controller.stop();
});

test("month, year, and daylight saving transitions follow Florida dates", async () => {
  for (const [before, after, expected] of [
    ["2027-01-01T04:59:50Z", "2027-01-01T05:00:10Z", "2027-01-01"],
    ["2026-02-01T04:59:50Z", "2026-02-01T05:00:10Z", "2026-02-01"],
    ["2026-03-08T04:59:50Z", "2026-03-08T05:00:10Z", "2026-03-08"],
    ["2026-11-01T03:59:50Z", "2026-11-01T04:00:10Z", "2026-11-01"],
  ]) {
    const app = setup(before);
    await settle(); await settle();
    app.setTime(after); app.tick();
    await settle(); await settle();
    assert.equal(floridaDate(new Date(after)), expected);
    assert.deepEqual(app.calls.filter((call) => call.date === expected).map((call) => call.provider).sort(), ["tide", "weather"]);
    app.controller.stop();
  }
});

test("visibility recovery and first load after midnight use the new Florida day", async () => {
  const app = setup("2026-12-14T04:59:50Z");
  await settle(); await settle();
  app.setTime("2026-12-14T07:00:00Z");
  app.doc.dispatch("visibilitychange");
  await settle(); await settle();
  assert.match(app.doc.elements["date-label"].textContent, /December 14, 2026/);
  assert.deepEqual(app.calls.filter((call) => call.date === "2026-12-14").map((call) => call.provider).sort(), ["tide", "weather"]);
  app.controller.stop();
  const fresh = setup("2026-12-14T05:00:10Z");
  await settle(); await settle();
  assert.deepEqual(fresh.calls.map((call) => call.date), ["2026-12-14", "2026-12-14"]);
  fresh.controller.stop();
});
