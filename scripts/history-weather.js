// Per-city weather cache for the recent-cities list. Each history card shows
// a current temp, weather icon, today's high/low, and a soft alert ("Rain in
// 2h", "Very hot", etc.) — without re-fetching on every render.
//
// Storage shape: localStorage["weather:city-weather"] = { [latlonKey]: snapshot }
// TTL: 15 minutes.

import { fetchWeather } from "./weather-api.js";

const CACHE_KEY = "weather:city-weather";
const TTL_MS    = 15 * 60 * 1000;

function cacheKey(loc) {
  return `${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}`;
}

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeCache(cache) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch {}
}

export function getCityWeather(loc) {
  if (!loc) return null;
  const cache = readCache();
  return cache[cacheKey(loc)] ?? null;
}

export function isCityWeatherStale(snapshot) {
  if (!snapshot?.fetchedAt) return true;
  return Date.now() - snapshot.fetchedAt > TTL_MS;
}

// Store a snapshot from a fully-fetched weather payload (so the current
// location's just-loaded forecast feeds the history list too).
export function setCityWeatherFromPayload(loc, weather) {
  if (!loc || !weather) return;
  const snapshot = summarize(weather);
  const cache = readCache();
  cache[cacheKey(loc)] = snapshot;
  writeCache(cache);
  return snapshot;
}

// Fetch + cache a city's weather. Used by main.js to warm the cache for
// every history entry on app load.
export async function refreshCityWeather(loc) {
  const weather = await fetchWeather(loc);
  return setCityWeatherFromPayload(loc, weather);
}

function summarize(w) {
  const c = w.current;
  const d = w.daily;
  const h = w.hourly;
  return {
    fetchedAt:    Date.now(),
    timezone:     w.timezone,        // backfills missing tz on history entries
    temperatureC: c.temperature_2m,
    apparentC:    c.apparent_temperature,
    weatherCode:  c.weather_code,
    isDay:        c.is_day === 1,
    humidity:     c.relative_humidity_2m,
    windKmh:      c.wind_speed_10m,
    todayMaxC:    d.temperature_2m_max[0],
    todayMinC:    d.temperature_2m_min[0],
    alert:        buildAlert(c, h),
  };
}

// Returns the most relevant short-form warning for the next ~6 hours, or null.
// One alert only — pick the most pressing.
function buildAlert(c, h) {
  // Storm coming?
  const stormIdx = findInNextHours(h, 6, (code) => code >= 95 && code <= 99);
  if (stormIdx !== null) {
    return alertOf("storm", "⛈", stormIdx === 0 ? "Storm now" : `Storm in ${stormIdx}h`, "alert");
  }

  // Rain coming?
  const rainIdx = findRainIdx(h, 6);
  if (rainIdx !== null) {
    return alertOf("rain", "🌧", rainIdx === 0 ? "Rain now" : `Rain in ${rainIdx}h`, "warn");
  }

  // Snow coming?
  const snowIdx = findInNextHours(h, 6, (code) => (code >= 71 && code <= 77) || code === 85 || code === 86);
  if (snowIdx !== null) {
    return alertOf("snow", "❄", snowIdx === 0 ? "Snow now" : `Snow in ${snowIdx}h`, "warn");
  }

  // Extreme heat?
  if (c.apparent_temperature >= 38) {
    return alertOf("heat", "🔥", "Very hot — stay cool", "warn");
  }

  // Extreme cold?
  if (c.apparent_temperature <= -10) {
    return alertOf("cold", "🥶", "Very cold — bundle up", "warn");
  }

  // Strong wind?
  if (c.wind_speed_10m >= 50) {
    return alertOf("wind", "💨", `${Math.round(c.wind_speed_10m)} km/h winds`, "warn");
  }

  // Fog?
  if (c.weather_code === 45 || c.weather_code === 48) {
    return alertOf("fog", "🌫", "Low visibility", "info");
  }

  return null;
}

function alertOf(kind, icon, text, severity) {
  return { kind, icon, text, severity };
}

function findInNextHours(hourly, n, codePred) {
  if (!hourly?.time?.length) return null;
  const startIdx = nowHourIndex(hourly.time);
  for (let i = 0; i < n; i++) {
    const idx = startIdx + i;
    if (idx >= hourly.weather_code.length) break;
    if (codePred(hourly.weather_code[idx])) return i;
  }
  return null;
}

function findRainIdx(hourly, n) {
  if (!hourly?.time?.length) return null;
  const startIdx = nowHourIndex(hourly.time);
  for (let i = 0; i < n; i++) {
    const idx = startIdx + i;
    if (idx >= hourly.time.length) break;
    const prob = hourly.precipitation_probability?.[idx] ?? 0;
    const code = hourly.weather_code?.[idx] ?? 0;
    const isRainCode = (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
    if (prob >= 60 || isRainCode) return i;
  }
  return null;
}

function nowHourIndex(times) {
  const now = Date.now();
  let best = 0;
  let bestDelta = Infinity;
  for (let i = 0; i < times.length; i++) {
    const d = Math.abs(new Date(times[i]).getTime() - now);
    if (d < bestDelta) { bestDelta = d; best = i; }
  }
  return best;
}
