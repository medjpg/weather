// Maps a current weather_code (+ isNight) to a short theme name.
// CSS handles the actual palette via `body[data-theme="<name>"]`.

export function themeFor(weatherCode, { isNight = false } = {}) {
  if (isNight) {
    // Storms still feel stormy at night; fog stays muted. Everything else falls
    // back to the deep-navy night palette.
    if (isStorm(weatherCode))      return "stormy";
    if (isHeavyRain(weatherCode))  return "rainy";
    return "night";
  }

  if (weatherCode === 0 || weatherCode === 1)            return "sunny";
  if (weatherCode === 2)                                  return "partly";
  if (weatherCode === 3)                                  return "cloudy";
  if (weatherCode === 45 || weatherCode === 48)           return "cloudy";
  if (isSnow(weatherCode))                                return "snowy";
  if (isStorm(weatherCode))                               return "stormy";
  if (isRain(weatherCode) || isHeavyRain(weatherCode))    return "rainy";

  return "night"; // safe fallback
}

function isRain(c)       { return (c >= 51 && c <= 67) || (c >= 80 && c <= 82); }
function isHeavyRain(c)  { return c === 65 || c === 82; }
function isSnow(c)       { return (c >= 71 && c <= 77) || c === 85 || c === 86; }
function isStorm(c)      { return c === 95 || c === 96 || c === 99; }
