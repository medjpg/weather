// Maps WMO weather_code → { label, iconName, iconNameNight? }
// Codes documented at https://open-meteo.com/en/docs (weather variable).
// iconName matches a file in assets/icons/ (without .svg).

const TABLE = {
  0:  { label: "Clear",          day: "clear-day",           night: "clear-night" },
  1:  { label: "Mostly clear",   day: "clear-day",           night: "clear-night" },
  2:  { label: "Partly cloudy",  day: "partly-cloudy-day",   night: "partly-cloudy-night" },
  3:  { label: "Overcast",       day: "overcast-day",        night: "overcast-day" },

  45: { label: "Fog",            day: "fog",                 night: "fog" },
  48: { label: "Icy fog",        day: "fog",                 night: "fog" },

  51: { label: "Drizzle",        day: "drizzle",             night: "drizzle" },
  53: { label: "Drizzle",        day: "drizzle",             night: "drizzle" },
  55: { label: "Heavy drizzle",  day: "drizzle",             night: "drizzle" },

  56: { label: "Freezing drizzle", day: "drizzle",           night: "drizzle" },
  57: { label: "Freezing drizzle", day: "drizzle",           night: "drizzle" },

  61: { label: "Light rain",     day: "rain",                night: "rain" },
  63: { label: "Rainy",          day: "rain",                night: "rain" },
  65: { label: "Heavy rain",     day: "rain",                night: "rain" },

  66: { label: "Freezing rain",  day: "rain",                night: "rain" },
  67: { label: "Freezing rain",  day: "rain",                night: "rain" },

  71: { label: "Light snow",     day: "snow",                night: "snow" },
  73: { label: "Snow",           day: "snow",                night: "snow" },
  75: { label: "Heavy snow",     day: "snow",                night: "snow" },
  77: { label: "Snow grains",    day: "snow",                night: "snow" },

  80: { label: "Showers",        day: "partly-cloudy-day-rain", night: "partly-cloudy-night-rain" },
  81: { label: "Showers",        day: "rain",                night: "rain" },
  82: { label: "Heavy showers",  day: "rain",                night: "rain" },

  85: { label: "Snow showers",   day: "snow",                night: "snow" },
  86: { label: "Snow showers",   day: "snow",                night: "snow" },

  95: { label: "Thunderstorm",   day: "thunderstorms",       night: "thunderstorms" },
  96: { label: "Thunderstorm",   day: "thunderstorms-rain",  night: "thunderstorms-rain" },
  99: { label: "Thunderstorm",   day: "thunderstorms-rain",  night: "thunderstorms-rain" },
};

const FALLBACK = { label: "—", day: "cloudy", night: "cloudy" };

export function describeWeather(code, { isNight = false } = {}) {
  const entry = TABLE[code] ?? FALLBACK;
  return {
    label: entry.label,
    iconName: isNight ? entry.night : entry.day,
  };
}
