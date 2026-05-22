// Pure unit conversions + display formatters. Weather data is always stored
// internally in °C and km/h (what Open-Meteo gives us with our default params).
// These helpers convert at render time, so changing units never re-fetches.

export function fmtTemp(celsius, unit, { withDeg = true } = {}) {
  if (celsius == null || Number.isNaN(celsius)) return "—";
  const v = unit === "F" ? celsius * 9 / 5 + 32 : celsius;
  const rounded = Math.round(v);
  return withDeg ? `${rounded}°` : `${rounded}`;
}

export function fmtWind(kmh, unit) {
  if (kmh == null || Number.isNaN(kmh)) return "—";
  const v = unit === "mph" ? kmh * 0.621371 : kmh;
  return `${Math.round(v)} ${unit === "mph" ? "mph" : "km/h"}`;
}
