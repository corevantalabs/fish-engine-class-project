export const FLORIDA_TIME_ZONE = "America/New_York";
export const UNAVAILABLE = "Data unavailable";

export function finiteNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function floridaDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: FLORIDA_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const value = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function floridaDateLabel(date = new Date()) {
  return new Intl.DateTimeFormat("en-US", { timeZone: FLORIDA_TIME_ZONE, weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(date);
}

export function floridaTime(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return UNAVAILABLE;
  return new Intl.DateTimeFormat("en-US", { timeZone: FLORIDA_TIME_ZONE, hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(date);
}

export function floridaTimestamp(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return UNAVAILABLE;
  return `${floridaDateLabel(date)}, ${floridaTime(date)}`;
}

export function isFloridaDaylightSaving(date = new Date()) {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: FLORIDA_TIME_ZONE, timeZoneName: "short" }).formatToParts(date).find((item) => item.type === "timeZoneName");
  return part?.value === "EDT";
}

export function compassDirection(degrees) {
  const value = finiteNumber(degrees);
  if (value === null || value < 0 || value > 360) return UNAVAILABLE;
  return ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"][Math.round((value % 360) / 22.5) % 16];
}

function quantity(value, decimals, suffix) {
  const number = finiteNumber(value);
  return number === null ? UNAVAILABLE : `${number.toFixed(decimals)} ${suffix}`;
}

export const formatTemperature = (value) => quantity(value, 1, "°F");
export const formatWindSpeed = (value) => quantity(value, 1, "mph");
export const formatPressure = (value) => quantity(value, 1, "hPa");
export const formatTideHeight = (value) => quantity(value, 2, "ft");
export const formatWindDirection = (value) => compassDirection(value) === UNAVAILABLE ? UNAVAILABLE : `${Math.round(value)}° ${compassDirection(value)}`;

// NOAA's lst_ldt event time is already local civil time. Keep its source text;
// a repeated fall-back hour cannot be mapped to a unique instant without an offset.
export function formatNoaaTime(localTimestamp) {
  const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(localTimestamp ?? "");
  if (!match) return UNAVAILABLE;
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (hour > 23 || minute > 59) return UNAVAILABLE;
  return `${hour % 12 || 12}:${match[5]} ${hour < 12 ? "AM" : "PM"}`;
}
