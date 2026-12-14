import { locations, getLocation } from "./locations.js";
import { fetchWeather } from "./weather.js";
import { fetchTides } from "./tides.js";
import { createRefreshController } from "./refresh.js";
import { UNAVAILABLE, compassDirection, floridaDateLabel, floridaTime, floridaTimestamp, formatTemperature, formatWindSpeed, formatWindDirection, formatPressure, formatTideHeight, formatNoaaTime } from "./formatters.js";

// The same entry point runs in the browser and in controlled-clock DOM tests.
export function createDashboard(documentRef, { clock = () => new Date(), fetcher = fetch, refreshOptions = {} } = {}) {
  const $ = (id) => documentRef.getElementById(id);
  const locationSelect = $("location");
  for (const location of locations) {
    const option = documentRef.createElement("option");
    option.value = location.id;
    option.textContent = location.name;
    locationSelect.append(option);
  }

  function cell(row, value) { const td = documentRef.createElement("td"); td.textContent = value; row.append(td); }
  function emptyTable(id, columns) { const row = documentRef.createElement("tr"); const td = documentRef.createElement("td"); td.colSpan = columns; td.textContent = UNAVAILABLE; row.append(td); $(id).replaceChildren(row); }
  function setCompass(degrees) {
    const indicator = $("wind-origin-indicator");
    const valid = compassDirection(degrees) !== UNAVAILABLE;
    indicator.style.display = valid ? "" : "none";
    indicator.style.transform = valid ? `rotate(${degrees}deg)` : "";
  }
  function resetForLocation(location) {
    $("selected-location").textContent = location.name;
    $("station-link").textContent = `${location.station.name} (${location.station.id})`;
    $("station-link").href = `https://tidesandcurrents.noaa.gov/stationhome.html?id=${location.station.id}`;
    $("station-setting").textContent = `Station setting: ${location.station.setting}. Weather coordinates use this NOAA station point (${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}).`;
    for (const id of ["temperature", "wind-speed", "wind-direction", "pressure", "model-time", "weather-retrieved", "tide-retrieved"]) $(id).textContent = UNAVAILABLE;
    setCompass(null);
    emptyTable("hourly-body", 5); emptyTable("tide-body", 3);
    $("weather-status").textContent = "Loading…"; $("tide-status").textContent = "Loading…";
  }
  function renderWeather(data) {
    $("temperature").textContent = formatTemperature(data.current.temperature);
    $("wind-speed").textContent = formatWindSpeed(data.current.windSpeed);
    $("wind-direction").textContent = formatWindDirection(data.current.windDirection);
    $("pressure").textContent = formatPressure(data.current.pressure);
    setCompass(data.current.windDirection);
    $("model-time").textContent = floridaTimestamp(data.current.time);
    $("weather-retrieved").textContent = floridaTimestamp(data.retrievedAt);
    const body = documentRef.createDocumentFragment();
    for (const hour of data.hourly) {
      const row = documentRef.createElement("tr");
      for (const value of [floridaTime(hour.time), formatTemperature(hour.temperature), formatWindSpeed(hour.windSpeed), formatWindDirection(hour.windDirection), formatPressure(hour.pressure)]) cell(row, value);
      body.append(row);
    }
    $("hourly-body").replaceChildren(body);
    $("weather-status").textContent = "Current modeled conditions and hourly forecast loaded";
  }
  function renderTides(data) {
    const body = documentRef.createDocumentFragment();
    for (const event of data.events) {
      const row = documentRef.createElement("tr");
      for (const value of [formatNoaaTime(event.localTimestamp), event.type === "H" ? "High" : "Low", formatTideHeight(event.height)]) cell(row, value);
      body.append(row);
    }
    $("tide-body").replaceChildren(body);
    $("tide-retrieved").textContent = floridaTimestamp(data.retrievedAt);
    $("tide-status").textContent = `${data.events.length} predicted events loaded`;
  }

  const refresh = createRefreshController(async ({ signal, date, isCurrent }) => {
    const location = getLocation(locationSelect.value);
    resetForLocation(location);
    $("date-label").textContent = floridaDateLabel(clock());
    $("overall-status").textContent = "Retrieving public data…";
    $("refresh").disabled = true;
    const results = await Promise.allSettled([
      fetchWeather(location, date, { signal, fetcher }),
      fetchTides(location.station, date, { signal, fetcher }),
    ]);
    if (!isCurrent()) return;
    if (results[0].status === "fulfilled") renderWeather(results[0].value);
    else { $("weather-status").textContent = `Weather: ${results[0].reason?.message || UNAVAILABLE}`; for (const id of ["temperature", "wind-speed", "wind-direction", "pressure", "model-time"]) $(id).textContent = UNAVAILABLE; setCompass(null); emptyTable("hourly-body", 5); }
    if (results[1].status === "fulfilled") renderTides(results[1].value);
    else { $("tide-status").textContent = `Tides: ${results[1].reason?.message || UNAVAILABLE}`; emptyTable("tide-body", 3); }
    $("overall-status").textContent = results.every((result) => result.status === "fulfilled") ? "Weather and tide predictions updated" : "Some data unavailable; each source is shown independently";
    $("refresh").disabled = false;
  }, { ...refreshOptions, clock, onDateChange: () => {
    resetForLocation(getLocation(locationSelect.value));
    $("date-label").textContent = floridaDateLabel(clock());
    $("overall-status").textContent = "Florida date changed; retrieving new-day data…";
  } });

  locationSelect.addEventListener("change", () => { resetForLocation(getLocation(locationSelect.value)); refresh.locationChanged(); });
  $("refresh").addEventListener("click", () => refresh.refresh());
  documentRef.addEventListener("visibilitychange", () => { if (!documentRef.hidden) refresh.checkDay(); });
  refresh.start();
  return refresh;
}

if (typeof document !== "undefined") createDashboard(document);
