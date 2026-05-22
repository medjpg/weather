// Renders the DOM from the state object. One render() entry point; smaller
// helpers per section so each one is easy to scan.
//
// `sel` (selectedDayIndex) — when null or 0, the Today panel shows live
// current weather. When >= 1, it previews daily[sel]: icon, max/min temps,
// condition label, that day's chips, that day's hourly slice, and the
// background theme reflects the previewed day's weather code.

import { describeWeather }      from "./weather-codes.js";
import { iconPath }              from "./weather-icons.js";
import { themeFor }              from "./weather-theme.js";
import { fmtTemp, fmtWind }      from "./units.js";
import { getCityWeather }        from "./history-weather.js";

const $ = (id) => document.getElementById(id);

const DAY_NAMES_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES_LONG  = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const MONTH_NAMES     = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export function render(state) {
  renderHeader(state);
  syncUnitToggles(state.units);
  renderHistoryPage(state.history, state.location, state.units);
  renderHistoryList(state.history);

  if (state.status !== "ready" || !state.weather) return;

  // Index 0 (today) behaves like null — keep the live now view.
  const sel = (state.selectedDayIndex && state.selectedDayIndex > 0)
    ? state.selectedDayIndex
    : null;

  applyTheme(state.weather, sel);
  renderDayStrip(state.weather, state.selectedDayIndex, state.units);
  renderHero(state.weather, sel, state.units);
  renderStatChips(state.weather, sel, state.units);
  renderHourly(state.weather, sel, state.units);
}

// ---------- Background theme ----------
function applyTheme(weather, sel) {
  if (sel == null) {
    const c = weather.current;
    document.body.dataset.theme = themeFor(c.weather_code, { isNight: c.is_day === 0 });
  } else {
    const code = weather.daily.weather_code[sel];
    document.body.dataset.theme = themeFor(code, { isNight: false });
  }
}

// ---------- Header ----------
function renderHeader(state) {
  $("location-name").textContent = state.location.name;

  const pill = $("status-pill");
  if (state.status === "loading") {
    pill.dataset.status = "loading";
    pill.textContent = "Updating";
  } else if (state.status === "error") {
    pill.dataset.status = "error";
    pill.textContent = state.errorMessage ? "Offline" : "Error";
  } else if (state.lastFetched) {
    pill.dataset.status = "ready";
    pill.textContent = `Updated ${relativeTime(state.lastFetched)}`;
  } else {
    pill.dataset.status = "idle";
    pill.textContent = "Ready";
  }

  const app = document.getElementById("app");
  app?.classList.toggle("is-loading", state.status === "loading");
  app?.classList.toggle("is-error",   state.status === "error");
}

// ---------- Unit toggles (popover state) ----------
function syncUnitToggles(units) {
  document.querySelectorAll(".unit-toggle").forEach((group) => {
    const kind = group.dataset.unitKind;
    const active = units?.[kind];
    group.querySelectorAll(".unit-toggle-btn").forEach((btn) => {
      const on = btn.dataset.value === active;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-checked", on ? "true" : "false");
    });
  });
}

// ---------- Day strip ----------
function renderDayStrip(weather, selectedIdx, units) {
  const strip = $("day-strip");
  const d = weather.daily;
  strip.innerHTML = "";

  for (let i = 0; i < d.time.length; i++) {
    const date = new Date(d.time[i]);
    const code = d.weather_code[i];
    const { iconName } = describeWeather(code, { isNight: false });

    const isToday    = i === 0;
    const isSelected = (selectedIdx === i) || (selectedIdx == null && isToday);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "day-card" + (isToday ? " day-card--today" : "");
    btn.dataset.dayIndex = String(i);
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", isSelected ? "true" : "false");
    btn.innerHTML = `
      <span class="day-card-label">${isToday ? "Today" : DAY_NAMES_SHORT[date.getDay()]}</span>
      <img class="day-card-icon" src="${iconPath(iconName)}" alt="" width="44" height="44" />
      <span class="day-card-temps">
        <span class="hi">${fmtTemp(d.temperature_2m_max[i], units.temp)}</span>
        <span class="lo">${fmtTemp(d.temperature_2m_min[i], units.temp)}</span>
      </span>
    `;
    strip.appendChild(btn);
  }
}

// ---------- History (search overlay list + desktop sidebar) ----------
function renderHistoryList(history) {
  const ul = $("search-history");
  if (!ul) return;
  ul.innerHTML = "";
  if (!history || history.length === 0) {
    $("search-empty-label").textContent = "Try a city";
    $("search-hint").hidden = false;
    return;
  }
  $("search-empty-label").textContent = "Recent";
  $("search-hint").hidden = true;
  for (const loc of history) {
    const li = document.createElement("li");
    li.className = "history-item";
    li.dataset.loc = JSON.stringify(loc);
    li.setAttribute("role", "option");
    li.innerHTML = `
      <svg class="history-pin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 22s7-7.4 7-12a7 7 0 1 0-14 0c0 4.6 7 12 7 12Z"/>
        <circle cx="12" cy="10" r="2.5"/>
      </svg>
      <span class="history-name">${escapeHtml(loc.name)}</span>
      <span class="history-meta">${escapeHtml([loc.admin1, loc.country].filter(Boolean).join(" · "))}</span>
    `;
    ul.appendChild(li);
  }
}

function renderHistoryPage(history, currentLocation, units) {
  const page  = $("history-page");
  const list  = $("history-list");
  const count = $("history-count");
  const dots  = $("page-dots");
  if (!page || !list) return;

  const hasItems = Array.isArray(history) && history.length > 0;
  page.hidden = !hasItems;
  if (dots) dots.hidden = !hasItems;

  if (!hasItems) {
    list.innerHTML = "";
    if (count) count.textContent = "";
    return;
  }

  if (count) count.textContent = `${history.length} saved`;

  const currentSig = locSignature(currentLocation);
  list.innerHTML = "";
  for (const loc of history) {
    const isCurrent = locSignature(loc) === currentSig;
    const w = getCityWeather(loc);
    // Effective timezone: prefer the saved one, fall back to whatever the
    // weather fetch resolved (this backfills cards saved before timezone
    // was stored in localStorage).
    const tz = loc.timezone || w?.timezone || null;

    const iconHtml = w
      ? `<img class="history-card-weather-icon" src="${iconPath(describeWeather(w.weatherCode, { isNight: !w.isDay }).iconName)}" alt="" />`
      : `<span class="history-card-weather-icon history-card-weather-icon--empty"></span>`;
    const tempHtml = w ? `${escapeHtml(fmtTemp(w.temperatureC, units.temp))}` : "—";
    const hiLoHtml = w
      ? `${escapeHtml(fmtTemp(w.todayMaxC, units.temp))} / <span class="lo">${escapeHtml(fmtTemp(w.todayMinC, units.temp))}</span>`
      : "—";
    const alertHtml = w?.alert
      ? `<div class="history-card-alert history-card-alert--${w.alert.severity}">
           <span class="history-card-alert-icon" aria-hidden="true">${escapeHtml(w.alert.icon)}</span>
           <span class="history-card-alert-text">${escapeHtml(w.alert.text)}</span>
         </div>`
      : "";

    const li = document.createElement("li");
    li.className = "history-card" + (isCurrent ? " is-current" : "");
    li.dataset.loc = JSON.stringify(loc);
    li.setAttribute("role", "button");
    li.tabIndex = 0;
    li.innerHTML = `
      <div class="history-card-head">
        <span class="history-card-flag" aria-hidden="true">${countryFlag(loc.country_code)}</span>
        <div class="history-card-titles">
          <span class="history-card-name">${escapeHtml(loc.name ?? "—")}</span>
          <span class="history-card-meta">${escapeHtml([loc.admin1, loc.country].filter(Boolean).join(", "))}</span>
        </div>
        <div class="history-card-now">
          ${iconHtml}
          <span class="history-card-now-temp">${tempHtml}</span>
        </div>
      </div>
      <div class="history-card-stats">
        <div class="history-card-stat">
          <span class="history-card-stat-label">Local time</span>
          <span class="history-card-stat-value">${localTimeFor(tz)}</span>
        </div>
        <div class="history-card-stat">
          <span class="history-card-stat-label">High/Low</span>
          <span class="history-card-stat-value">${hiLoHtml}</span>
        </div>
      </div>
      <div class="history-card-foot">
        ${alertHtml}
        <span class="history-card-visited">${loc.lastVisited ? "Visited " + relativeTime(loc.lastVisited) : ""}</span>
      </div>
    `;
    list.appendChild(li);
  }
}

// ---------- City helpers ----------
const GLOBE_SVG = `<svg class="history-card-globe" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <circle cx="12" cy="12" r="9.25"/>
  <path d="M2.75 12h18.5"/>
  <path d="M12 2.75c2.6 2.7 4 6 4 9.25s-1.4 6.55-4 9.25c-2.6-2.7-4-6-4-9.25S9.4 5.45 12 2.75Z"/>
</svg>`;

function countryFlag(code) {
  if (!code || typeof code !== "string" || code.length !== 2) return GLOBE_SVG;
  const A = 0x1f1e6;            // Regional Indicator Symbol "A"
  return String.fromCodePoint(
    ...[...code.toUpperCase()].map((c) => A + (c.charCodeAt(0) - 65))
  );
}

function localTimeFor(tz) {
  if (!tz) return "—";
  try {
    return new Date().toLocaleTimeString([], {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

// (Offset and Day-phase helpers were removed when those stats were swapped
// out for live weather data — current temp, high/low, weather alert.)

function locSignature(loc) {
  if (!loc || typeof loc.lat !== "number") return "";
  return `${(loc.name ?? "").toLowerCase()}|${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}`;
}

// ---------- Hero ----------
function renderHero(weather, sel, units) {
  const feelsEl = $("hero-feels");

  if (sel == null) {
    const c = weather.current;
    const isNight = c.is_day === 0;
    const { label, iconName } = describeWeather(c.weather_code, { isNight });

    $("hero-icon").src = iconPath(iconName);
    $("hero-icon").alt = label;
    $("hero-temp").textContent = fmtTemp(c.temperature_2m, units.temp, { withDeg: false });
    $("hero-temp").dataset.preview = "false";
    if (c.apparent_temperature != null) {
      feelsEl.textContent = `Feels like ${fmtTemp(c.apparent_temperature, units.temp)}`;
      feelsEl.hidden = false;
    } else {
      feelsEl.hidden = true;
    }
    $("hero-condition").textContent = label;
    $("hero-date").textContent = formatLongDate(new Date(c.time));
    return;
  }

  const d = weather.daily;
  const code = d.weather_code[sel];
  const { label, iconName } = describeWeather(code, { isNight: false });
  const date = new Date(d.time[sel]);

  $("hero-icon").src = iconPath(iconName);
  $("hero-icon").alt = label;
  $("hero-temp").innerHTML =
    `${fmtTemp(d.temperature_2m_max[sel], units.temp, { withDeg: false })}<span class="deg">°</span>` +
    `<span class="hero-temp-sep">/</span>` +
    `${fmtTemp(d.temperature_2m_min[sel], units.temp, { withDeg: false })}<span class="deg">°</span>`;
  $("hero-temp").dataset.preview = "true";
  feelsEl.hidden = true;        // skip real-feel in preview mode (max/min is already two numbers)
  $("hero-condition").textContent = label;
  $("hero-date").textContent = `${dayEyebrow(sel, date)} · ${formatLongDate(date)}`;
}

// ---------- Stat chips (today) ----------
function renderStatChips(weather, sel, units) {
  if (sel == null) {
    const c = weather.current;
    $("chip-wind").textContent     = fmtWind(c.wind_speed_10m, units.wind);
    $("chip-humidity").textContent = `${Math.round(c.relative_humidity_2m)}%`;
    $("chip-rain").textContent     = `${Math.round(c.precipitation_probability ?? 0)}%`;
    return;
  }
  const d = weather.daily;
  $("chip-wind").textContent     = fmtWind(d.wind_speed_10m_max[sel], units.wind);
  $("chip-humidity").textContent = `${Math.round(d.relative_humidity_2m_mean[sel])}%`;
  $("chip-rain").textContent     = `${Math.round(d.precipitation_probability_max[sel] ?? 0)}%`;
}

// ---------- Hourly scroller ----------
function renderHourly(weather, sel, units) {
  const scroller    = $("hourly-scroller");
  const titleEl     = document.querySelector(".hourly-head .section-title");
  const subtitleEl  = document.querySelector(".hourly-head .section-link");

  scroller.innerHTML = "";

  let slice;
  let highlightFirst;
  if (sel == null) {
    const hours    = weather.hourly;
    const now      = new Date(weather.current.time);
    const startIdx = findCurrentHourIndex(hours.time, now);
    slice          = sliceWindow(hours, startIdx, 24);
    highlightFirst = true;
    if (titleEl)    titleEl.textContent    = "Today";
    if (subtitleEl) subtitleEl.textContent = "24 hours";
  } else {
    slice = sliceDay(weather.hourly, weather.daily.time[sel]);
    highlightFirst = false;
    const date = new Date(weather.daily.time[sel]);
    if (titleEl)    titleEl.textContent    = dayEyebrow(sel, date);
    if (subtitleEl) subtitleEl.textContent = formatShortDate(date);
  }

  slice.forEach((h, i) => {
    const isNow = highlightFirst && i === 0;
    const { iconName } = describeWeather(h.weather_code, { isNight: h.is_day === 0 });
    const card = document.createElement("div");
    card.className = "hour-card" + (isNow ? " hour-card--now" : "");
    card.setAttribute("role", "listitem");
    card.innerHTML = `
      <img src="${iconPath(iconName)}" alt="" width="36" height="36" />
      <div class="hour-temp">${fmtTemp(h.temperature_2m, units.temp)}</div>
      <div class="hour-time">${formatHourLabel(h.time, isNow)}</div>
    `;
    scroller.appendChild(card);
  });

  scroller.scrollLeft = 0;
}

// ---------- Helpers ----------
function findCurrentHourIndex(times, now) {
  const target = now.getTime();
  let best = 0;
  let bestDelta = Infinity;
  for (let i = 0; i < times.length; i++) {
    const d = Math.abs(new Date(times[i]).getTime() - target);
    if (d < bestDelta) { bestDelta = d; best = i; }
  }
  return best;
}

function sliceWindow(hourly, start, length) {
  const out = [];
  for (let i = 0; i < length; i++) {
    const idx = start + i;
    if (idx >= hourly.time.length) break;
    out.push({
      time: hourly.time[idx],
      temperature_2m: hourly.temperature_2m[idx],
      weather_code:   hourly.weather_code[idx],
      is_day:         hourly.is_day?.[idx],
    });
  }
  return out;
}

function sliceDay(hourly, dayISO) {
  const prefix = dayISO.slice(0, 10);
  const out = [];
  for (let i = 0; i < hourly.time.length; i++) {
    if (!hourly.time[i].startsWith(prefix)) continue;
    out.push({
      time:           hourly.time[i],
      temperature_2m: hourly.temperature_2m[i],
      weather_code:   hourly.weather_code[i],
      is_day:         hourly.is_day?.[i],
    });
  }
  return out;
}

function formatHourLabel(iso, isNow) {
  if (isNow) return "Now";
  const d = new Date(iso);
  const h = d.getHours();
  const hh = String(h).padStart(2, "0");
  return `${hh}:00`;
}

function dayEyebrow(index, date) {
  if (index === 0) return "Today";
  if (index === 1) return "Tomorrow";
  return DAY_NAMES_LONG[date.getDay()];
}

function formatLongDate(d) {
  return `${DAY_NAMES_LONG[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
}

function formatShortDate(d) {
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3)}`;
}

function relativeTime(ts) {
  const seconds = Math.round((Date.now() - ts) / 1000);
  if (seconds < 30) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  return `${hours}h ago`;
}

// Render results from searchCities() into the dropdown.
// Exported so main.js can call it after a debounced search resolves.
export function renderSearchResults(results) {
  const ul       = $("search-results");
  const empty    = $("search-empty");
  const noResult = $("search-no-results");
  ul.innerHTML = "";

  if (!Array.isArray(results) || results.length === 0) {
    ul.hidden = true;
    empty.hidden = true;
    noResult.hidden = false;
    return;
  }

  empty.hidden = true;
  noResult.hidden = true;
  ul.hidden = false;

  for (const r of results) {
    const li = document.createElement("li");
    li.className = "search-result";
    li.setAttribute("role", "option");
    li.dataset.loc = JSON.stringify({
      name:         r.name,
      country:      r.country,
      country_code: r.country_code,
      admin1:       r.admin1,
      admin2:       r.admin2,
      lat:          r.latitude,
      lon:          r.longitude,
      timezone:     r.timezone,
      population:   r.population,
    });
    li.innerHTML = `
      <span class="search-result-name">${escapeHtml(r.name)}</span>
      <span class="search-result-meta">${escapeHtml([r.admin1, r.country].filter(Boolean).join(", "))}</span>
    `;
    ul.appendChild(li);
  }
}

export function showSearchEmpty() {
  $("search-results").hidden = true;
  $("search-no-results").hidden = true;
  $("search-empty").hidden = false;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}
