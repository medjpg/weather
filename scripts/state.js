// Single source of truth for the app's runtime state.
// Components read; only setLocation() / setStatus() / setWeather() write.

import { fetchWeather }                       from "./weather-api.js";
import { getHistory, pushHistory }            from "./history.js";
import { setCityWeatherFromPayload }          from "./history-weather.js";

const LOCATION_KEY = "weather:location";
const UNITS_KEY    = "weather:units";

const DEFAULT_LOCATION = {
  name:         "Cairo",
  country:      "Egypt",
  country_code: "EG",
  admin1:       "Cairo Governorate",
  lat:          30.0444,
  lon:          31.2357,
  timezone:     "Africa/Cairo",
  population:   7734614,
};

const DEFAULT_UNITS = { temp: "C", wind: "kmh" };

export const state = {
  location:         loadSavedLocation() ?? DEFAULT_LOCATION,
  weather:          null,
  status:           "idle",   // idle | loading | ready | error
  errorMessage:     null,
  lastFetched:      null,
  selectedDayIndex: null,     // null = live current; 0..6 = preview daily[i]
  units:            loadSavedUnits(),
  history:          getHistory().map(enrichIfDefault),
};

// Make sure the current location appears in history from the very first paint,
// without bumping its "Visited X ago" timestamp on every page load.
{
  const sig = `${(state.location.name ?? "").toLowerCase()}|${state.location.lat.toFixed(2)},${state.location.lon.toFixed(2)}`;
  const seen = state.history.some(
    (h) => `${(h.name ?? "").toLowerCase()}|${h.lat.toFixed(2)},${h.lon.toFixed(2)}` === sig
  );
  if (!seen) {
    const stamped = { ...state.location, lastVisited: state.location.lastVisited ?? Date.now() };
    state.location = stamped;
    state.history  = pushHistory(stamped) ?? state.history;
  }
}

const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) fn(state);
}

export function setLocation(loc) {
  const stamped = { ...loc, lastVisited: Date.now() };
  state.location = stamped;
  state.history  = pushHistory(stamped) ?? state.history;
  try { localStorage.setItem(LOCATION_KEY, JSON.stringify(stamped)); } catch {}
  emit();
  refresh();
}

export function setUnit(kind, value) {
  if (!state.units[kind] || state.units[kind] === value) return;
  state.units = { ...state.units, [kind]: value };
  try { localStorage.setItem(UNITS_KEY, JSON.stringify(state.units)); } catch {}
  emit();
}

export function setSelectedDay(idx) {
  if (state.selectedDayIndex === idx) return;  // no-op guard; prevents render loops
  state.selectedDayIndex = idx;
  emit();
}

export async function refresh() {
  state.status = "loading";
  state.errorMessage = null;
  state.selectedDayIndex = null;   // any preview is now stale — back to live
  emit();
  try {
    state.weather = await fetchWeather(state.location);
    state.status = "ready";
    state.lastFetched = Date.now();
    setCityWeatherFromPayload(state.location, state.weather);   // feed history cache
  } catch (err) {
    state.status = "error";
    state.errorMessage = err?.message ?? "Couldn't load weather";
  }
  emit();
}

function loadSavedLocation() {
  try {
    const raw = localStorage.getItem(LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.lat === "number" && typeof parsed.lon === "number") {
      return enrichIfDefault(parsed);
    }
  } catch {}
  return null;
}

// Older saved entries (from before iter-5) may be missing any subset of
// country_code, timezone, population, etc. If the saved location matches our
// default Cairo by name/coords, backfill *any* missing fields from defaults
// (so e.g. an entry that has country_code but no timezone still gets one).
function enrichIfDefault(loc) {
  const matchesCairo =
    loc.name === DEFAULT_LOCATION.name &&
    Math.abs(loc.lat - DEFAULT_LOCATION.lat) < 0.05 &&
    Math.abs(loc.lon - DEFAULT_LOCATION.lon) < 0.05;
  if (!matchesCairo) return loc;
  return { ...DEFAULT_LOCATION, ...loc };
}

function loadSavedUnits() {
  try {
    const raw = localStorage.getItem(UNITS_KEY);
    if (!raw) return { ...DEFAULT_UNITS };
    const parsed = JSON.parse(raw);
    return {
      temp: parsed?.temp === "F"   ? "F"   : "C",
      wind: parsed?.wind === "mph" ? "mph" : "kmh",
    };
  } catch {
    return { ...DEFAULT_UNITS };
  }
}
