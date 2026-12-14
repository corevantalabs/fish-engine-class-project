import { finiteNumber } from "./formatters.js";

export const TIDE_ENDPOINT = "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter";

export function tideUrl(stationId, selectedDate) {
  const date = selectedDate.replaceAll("-", "");
  const url = new URL(TIDE_ENDPOINT);
  url.search = new URLSearchParams({ begin_date: date, end_date: date, station: stationId,
    product: "predictions", datum: "MLLW", time_zone: "lst_ldt", interval: "hilo",
    units: "english", application: "UMN_CA1040_Class_Project", format: "json" });
  return url;
}

export function parseTides(data, station, selectedDate) {
  if (data?.error) throw new Error(data.error.message || "NOAA tide API error");
  if (!Array.isArray(data?.predictions)) throw new Error("Tide predictions unavailable");
  const seen = new Set();
  const events = data.predictions.flatMap((item) => {
    const timestamp = item?.t;
    const type = item?.type;
    if (typeof timestamp !== "string" || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(timestamp) || !["H", "L"].includes(type) || timestamp.slice(0, 10) !== selectedDate) return [];
    const key = `${timestamp}|${type}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const value = item.v === null || item.v === undefined || item.v === "" ? null : Number(item.v);
    return [{ localTimestamp: timestamp, type, height: finiteNumber(value) }];
  }).sort((a, b) => a.localTimestamp.localeCompare(b.localTimestamp));
  if (!events.length) throw new Error("No high/low predictions for this station and day");
  return { station: { ...station }, date: selectedDate, datum: "MLLW", units: "ft", timeZone: "lst_ldt", events, retrievedAt: new Date() };
}

export async function fetchTides(station, selectedDate, { signal, fetcher = fetch } = {}) {
  if (!station?.id) throw new Error("Tide station unavailable");
  const response = await fetcher(tideUrl(station.id, selectedDate), { signal });
  if (!response.ok) throw new Error(response.status === 429 ? "NOAA rate limit reached" : `NOAA HTTP ${response.status}`);
  let data;
  try { data = await response.json(); } catch { throw new Error("Malformed NOAA JSON"); }
  return parseTides(data, station, selectedDate);
}
