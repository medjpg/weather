// Recently-loaded city history, backed by localStorage. Dedupes by name +
// rounded lat/lon so "Cairo" and "Cairo" at slightly different precisions
// don't pile up as separate entries.

const KEY = "weather:history";
const LIMIT = 8;

export function getHistory() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function pushHistory(loc) {
  if (!loc || typeof loc.lat !== "number" || typeof loc.lon !== "number") return;
  const id = signature(loc);
  const prev = getHistory().filter((e) => signature(e) !== id);
  const next = [loc, ...prev].slice(0, LIMIT);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  return next;
}

export function clearHistory() {
  try { localStorage.removeItem(KEY); } catch {}
}

function signature(loc) {
  return `${(loc.name ?? "").toLowerCase()}|${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}`;
}
