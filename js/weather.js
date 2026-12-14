import { finiteNumber, floridaDate } from "./formatters.js";

export const WEATHER_ENDPOINT = "https://api.open-meteo.com/v1/forecast";
const FIELDS = ["temperature_2m", "wind_speed_10m", "wind_direction_10m", "pressure_msl"];

export function weatherUrl(location, selectedDate) {
  const url = new URL(WEATHER_ENDPOINT);
  url.search = new URLSearchParams({
    latitude: String(location.latitude), longitude: String(location.longitude),
    current: FIELDS.join(","), hourly: FIELDS.join(","),
    temperature_unit: "fahrenheit", wind_speed_unit: "mph",
    timezone: "America/New_York", timeformat: "unixtime",
    start_date: selectedDate, end_date: selectedDate,
  });
  return url;
}

function measurements(source) {
  return {
    temperature: finiteNumber(source?.temperature_2m),
    windSpeed: finiteNumber(source?.wind_speed_10m),
    windDirection: finiteNumber(source?.wind_direction_10m),
    pressure: finiteNumber(source?.pressure_msl),
  };
}

export function parseWeather(data, selectedDate) {
  if (!data || data.error || data.timezone !== "America/New_York") throw new Error(data?.reason || "Weather response unavailable");
  const units = data.current_units;
  const hourlyUnits = data.hourly_units;
  if (!units || !hourlyUnits || units.temperature_2m !== "°F" || units.wind_speed_10m !== "mp/h" || units.wind_direction_10m !== "°" || units.pressure_msl !== "hPa" || hourlyUnits.temperature_2m !== "°F" || hourlyUnits.wind_speed_10m !== "mp/h" || hourlyUnits.wind_direction_10m !== "°" || hourlyUnits.pressure_msl !== "hPa") throw new Error("Unexpected weather units");
  if (!Array.isArray(data.hourly?.time) || !data.current || !Number.isFinite(data.current.time)) throw new Error("Incomplete weather response");
  const seen = new Set();
  const hourly = data.hourly.time.flatMap((seconds, index) => {
    if (!Number.isFinite(seconds) || seen.has(seconds)) return [];
    seen.add(seconds);
    const time = new Date(seconds * 1000);
    if (floridaDate(time) !== selectedDate) return [];
    return [{ timestamp: seconds, time, ...measurements(Object.fromEntries(FIELDS.map((field) => [field, data.hourly[field]?.[index]]))) }];
  }).sort((a, b) => a.timestamp - b.timestamp);
  if (!hourly.length) throw new Error("No hourly forecast for the Florida day");
  return { current: { timestamp: data.current.time, time: new Date(data.current.time * 1000), ...measurements(data.current) }, hourly, units: { ...units }, hourlyUnits: { ...hourlyUnits }, timezone: data.timezone, retrievedAt: new Date() };
}

export async function fetchWeather(location, selectedDate, { signal, fetcher = fetch } = {}) {
  const response = await fetcher(weatherUrl(location, selectedDate), { signal });
  if (!response.ok) throw new Error(response.status === 429 ? "Weather rate limit reached" : `Weather HTTP ${response.status}`);
  let data;
  try { data = await response.json(); } catch { throw new Error("Malformed weather JSON"); }
  return parseWeather(data, selectedDate);
}
