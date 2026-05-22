// Open-Meteo API wrapper. No key required. CORS-enabled.

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const GEOCODE_URL  = "https://geocoding-api.open-meteo.com/v1/search";

export async function fetchWeather({ lat, lon }) {
  const params = new URLSearchParams({
    latitude:  String(lat),
    longitude: String(lon),
    current:   "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,precipitation_probability,is_day",
    hourly:    "temperature_2m,apparent_temperature,weather_code,precipitation_probability,is_day",
    daily:     "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,wind_speed_10m_max,relative_humidity_2m_mean,precipitation_probability_max",
    timezone:  "auto",
    forecast_days:     "7",
    wind_speed_unit:   "kmh",
    temperature_unit:  "celsius",
  });

  const res = await fetch(`${FORECAST_URL}?${params}`);
  if (!res.ok) throw new Error(`Weather request failed: ${res.status}`);
  return res.json();
}

// Used by the (upcoming) country/city picker. Returns an array of
// { name, country, country_code, latitude, longitude, admin1, ... }.
export async function searchCities(query) {
  const q = query.trim();
  if (!q) return [];
  const params = new URLSearchParams({
    name:     q,
    count:    "10",
    language: "en",
    format:   "json",
  });
  const res = await fetch(`${GEOCODE_URL}?${params}`);
  if (!res.ok) throw new Error(`Geocoding failed: ${res.status}`);
  const data = await res.json();
  return data.results ?? [];
}
