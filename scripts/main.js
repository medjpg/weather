// Boot: subscribe the renderer to the state store, wire UI events,
// fetch first weather payload, and re-render the header every minute
// so the "Updated Nm ago" pill stays current.

import { state, subscribe, refresh, setLocation, setSelectedDay, setUnit }    from "./state.js";
import { render, renderSearchResults, showSearchEmpty }                       from "./render.js";
import { searchCities }                                                       from "./weather-api.js";
import { getCityWeather, isCityWeatherStale, refreshCityWeather }             from "./history-weather.js";

subscribe(render);
render(state);
refresh();
warmHistoryWeather();   // populate cached temp + icon + alert for each saved city

// Fetch weather for every history entry whose cache is stale, then re-render
// so the cards fill in. Runs in parallel; failures are silently ignored.
async function warmHistoryWeather() {
  const list = state.history;
  if (!Array.isArray(list) || list.length === 0) return;
  await Promise.all(list.map(async (loc) => {
    const cached = getCityWeather(loc);
    if (cached && !isCityWeatherStale(cached)) return;
    try {
      await refreshCityWeather(loc);
      render(state);
    } catch {}
  }));
}

// ---------- Search overlay ----------
const locationButton = document.getElementById("location-button");
const searchOverlay  = document.getElementById("search-overlay");
const searchInput    = document.getElementById("search-input");
const searchClose    = document.getElementById("search-close");
const searchResults  = document.getElementById("search-results");
const searchHistory  = document.getElementById("search-history");

function openSearch() {
  if (!searchOverlay) return;
  searchOverlay.hidden = false;
  locationButton?.setAttribute("aria-expanded", "true");
  searchInput?.focus();
  searchInput?.select();
}
function closeSearch() {
  if (!searchOverlay) return;
  searchOverlay.hidden = true;
  locationButton?.setAttribute("aria-expanded", "false");
  if (searchInput) searchInput.value = "";
  showSearchEmpty();
}
function toggleSearch() {
  searchOverlay?.hidden ? openSearch() : closeSearch();
}

locationButton?.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleSearch();
});
searchClose?.addEventListener("click", closeSearch);

// Debounced search-as-you-type.
let searchTimer = null;
let searchSeq = 0;
searchInput?.addEventListener("input", () => {
  const q = searchInput.value.trim();
  clearTimeout(searchTimer);
  if (!q) {
    showSearchEmpty();
    return;
  }
  const mySeq = ++searchSeq;
  searchTimer = setTimeout(async () => {
    try {
      const results = await searchCities(q);
      if (mySeq !== searchSeq) return;   // a newer query is in flight; drop this one
      renderSearchResults(results);
    } catch (err) {
      if (mySeq !== searchSeq) return;
      renderSearchResults([]);
    }
  }, 250);
});

// Click a search result or a history entry → setLocation.
function pickFromList(target) {
  const li = target.closest("[data-loc]");
  if (!li) return false;
  try {
    const loc = JSON.parse(li.dataset.loc);
    setLocation(loc);
    closeSearch();
    return true;
  } catch {
    return false;
  }
}
searchResults?.addEventListener("click", (e) => pickFromList(e.target));
searchHistory?.addEventListener("click", (e) => pickFromList(e.target));

// Desktop history sidebar click.
document.getElementById("history-list")?.addEventListener("click", (e) => pickFromList(e.target));
document.getElementById("history-list")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    if (pickFromList(e.target)) e.preventDefault();
  }
});

// Close overlay on ESC or outside click.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!searchOverlay?.hidden) closeSearch();
  if (!settingsPopover?.hidden) closeSettings();
});
document.addEventListener("click", (e) => {
  if (!searchOverlay?.hidden && !searchOverlay.contains(e.target) && !locationButton.contains(e.target)) {
    closeSearch();
  }
  if (!settingsPopover?.hidden && !settingsPopover.contains(e.target) && !settingsButton.contains(e.target)) {
    closeSettings();
  }
});

// ---------- Settings popover (units) ----------
// Animates from cog click into a centered modal: backdrop fades, card scales
// + fades in. Backdrop click or ESC closes (exit ~75% the entrance duration).
const settingsButton  = document.getElementById("settings-button");
const settingsPopover = document.getElementById("settings-popover");
const SETTINGS_EXIT_MS = 220;
let lastFocusedBeforeSettings = null;

function openSettings() {
  if (!settingsPopover) return;
  if (settingsPopover.classList.contains("is-open")) return;
  lastFocusedBeforeSettings = document.activeElement;
  settingsPopover.hidden = false;
  // Two rAFs: first lets the browser apply the un-hidden state, second
  // applies .is-open so the transition has a starting state to animate from.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      settingsPopover.classList.add("is-open");
      const firstBtn = settingsPopover.querySelector(".unit-toggle-btn.is-active")
        ?? settingsPopover.querySelector(".unit-toggle-btn");
      firstBtn?.focus({ preventScroll: true });
    });
  });
  settingsButton?.setAttribute("aria-expanded", "true");
}

function closeSettings() {
  if (!settingsPopover) return;
  if (!settingsPopover.classList.contains("is-open")) return;
  settingsPopover.classList.remove("is-open");
  settingsButton?.setAttribute("aria-expanded", "false");
  // Return focus to the cog so keyboard users land back where they were.
  if (lastFocusedBeforeSettings instanceof HTMLElement) {
    lastFocusedBeforeSettings.focus({ preventScroll: true });
  } else {
    settingsButton?.focus({ preventScroll: true });
  }
  lastFocusedBeforeSettings = null;
  // After the exit transition completes, fully hide the element so it leaves
  // the accessibility tree and tab order.
  setTimeout(() => {
    if (!settingsPopover.classList.contains("is-open")) {
      settingsPopover.hidden = true;
    }
  }, SETTINGS_EXIT_MS);
}

settingsButton?.addEventListener("click", (e) => {
  e.stopPropagation();
  settingsPopover?.classList.contains("is-open") ? closeSettings() : openSettings();
});

// Backdrop click closes; clicks inside the card don't bubble through to close.
settingsPopover?.addEventListener("click", (e) => {
  if (e.target === settingsPopover) {
    closeSettings();
    return;
  }
  const btn = e.target.closest(".unit-toggle-btn");
  if (!btn) return;
  const group = btn.closest(".unit-toggle");
  const kind = group?.dataset.unitKind;
  const value = btn.dataset.value;
  if (kind && value) setUnit(kind, value);
});

// ---------- Refresh ----------
document.getElementById("refresh-button")?.addEventListener("click", () => {
  refresh();
});

// ---------- Day strip ----------
document.getElementById("day-strip")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".day-card");
  if (!btn) return;
  const idx = Number(btn.dataset.dayIndex);
  if (!Number.isInteger(idx)) return;

  // Clicking the currently-selected card clears the selection (back to live now).
  if (state.selectedDayIndex === idx) {
    setSelectedDay(null);
  } else {
    setSelectedDay(idx);
  }
});

// ---------- Hourly scroller: edge-fade, wheel-to-horizontal, drag-to-pan ----------
const scroller = document.getElementById("hourly-scroller");
if (scroller) {
  const updateScrollState = () => {
    const max = scroller.scrollWidth - scroller.clientWidth;
    const x = scroller.scrollLeft;
    if (max <= 1)           scroller.dataset.scrolled = "none";
    else if (x <= 4)        scroller.dataset.scrolled = "start";
    else if (x >= max - 4)  scroller.dataset.scrolled = "end";
    else                    delete scroller.dataset.scrolled;
  };
  scroller.addEventListener("scroll", updateScrollState, { passive: true });
  new MutationObserver(updateScrollState).observe(scroller, { childList: true });
  window.addEventListener("resize", updateScrollState);
  updateScrollState();

  scroller.addEventListener("wheel", (e) => {
    const max = scroller.scrollWidth - scroller.clientWidth;
    if (max <= 0) return;
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.preventDefault();
    scroller.scrollLeft += e.deltaY;
  }, { passive: false });

  let dragState = null;
  scroller.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse") return;
    if (e.button !== 0) return;
    dragState = {
      pointerId: e.pointerId,
      startX:    e.clientX,
      startLeft: scroller.scrollLeft,
      moved:     false,
    };
    scroller.setPointerCapture(e.pointerId);
    scroller.classList.add("is-dragging");
  });
  scroller.addEventListener("pointermove", (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const dx = e.clientX - dragState.startX;
    if (Math.abs(dx) > 4) dragState.moved = true;
    scroller.scrollLeft = dragState.startLeft - dx;
  });
  function endDrag(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    scroller.classList.remove("is-dragging");
    try { scroller.releasePointerCapture(dragState.pointerId); } catch {}
    if (dragState.moved) {
      const blocker = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      scroller.addEventListener("click", blocker, { once: true, capture: true });
    }
    dragState = null;
  }
  scroller.addEventListener("pointerup",     endDrag);
  scroller.addEventListener("pointercancel", endDrag);
  scroller.addEventListener("pointerleave",  endDrag);
}

// ---------- Page-dot indicator (mobile pager) ----------
const appEl   = document.getElementById("app");
const pageDots = document.querySelectorAll(".page-dot");
if (appEl && pageDots.length) {
  const updateDots = () => {
    const w = appEl.clientWidth;
    if (w <= 0) return;
    const idx = Math.round(appEl.scrollLeft / w);
    pageDots.forEach((d, i) => d.classList.toggle("is-active", i === idx));
  };
  appEl.addEventListener("scroll", updateDots, { passive: true });
  window.addEventListener("resize", updateDots);
  updateDots();

  // Tapping a dot pages to it (purely a hint that they're tappable would require
  // pointer-events; left as a passive indicator for now).
}

// Keep the "Updated Nm ago" pill fresh without forcing a network call.
setInterval(() => render(state), 60_000);
