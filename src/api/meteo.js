import { buildForecastUrl, normalizeResponse, placeKey } from "../lib/weekend.js";

const CACHE_TTL_MS = 30 * 60 * 1000;
const FORECAST_CACHE_PREFIX = "weekend_forecast_v1:";
const HISTORY_CACHE_PREFIX = "weekend_history_v1:";

function readCache(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== "number" || !("data" in parsed)) {
      return null;
    }
    if (Date.now() - parsed.ts > CACHE_TTL_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // Ignore storage quota errors
  }
}

async function fetchJsonWithFriendlyErrors(url, signal) {
  let response;
  try {
    response = await fetch(url, { signal });
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    throw new Error("Не удалось связаться с Open-Meteo. Проверьте подключение к интернету.");
  }

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    if (response.status === 400) {
      const reason = body?.reason ? ` (${body.reason})` : "";
      throw new Error(
        `Запрос отклонён сервером (HTTP 400): прогноз доступен только на ближайшие 16 дней${reason}.`
      );
    }
    throw new Error(`Ошибка Open-Meteo (HTTP ${response.status}). Попробуйте позже.`);
  }

  return body;
}

/**
 * Searches places via Open-Meteo Geocoding API (Kazakhstan, Russian).
 */
export async function searchPlaces(name, { signal } = {}) {
  const trimmed = name.trim();
  if (!trimmed) return [];

  const url =
    `https://geocoding-api.open-meteo.com/v1/search` +
    `?name=${encodeURIComponent(trimmed)}&count=10&language=ru&countryCode=KZ`;

  const json = await fetchJsonWithFriendlyErrors(url, signal);
  const results = Array.isArray(json?.results) ? json.results : [];

  return results.map((item) => ({
    id: item.id,
    name: item.name,
    admin1: item.admin1 || "",
    country: item.country || "",
    lat: item.latitude,
    lon: item.longitude,
  }));
}

/**
 * Fetches weekend forecast for all places in a single request with 30-min localStorage cache.
 */
export async function getForecast(places, dates, { signal } = {}) {
  if (!Array.isArray(places) || places.length === 0 || !Array.isArray(dates) || dates.length === 0) {
    return [];
  }

  const startISO = dates[0];
  const endISO = dates[dates.length - 1];
  const placesSignature = places.map((p) => placeKey(p)).join("|");
  const cacheKey = `${FORECAST_CACHE_PREFIX}${placesSignature}:${startISO}:${endISO}`;

  const cached = readCache(cacheKey);
  if (cached) {
    return normalizeResponse(cached);
  }

  const url = buildForecastUrl(places, startISO, endISO);
  if (!url) return [];

  const json = await fetchJsonWithFriendlyErrors(url, signal);
  const normalized = normalizeResponse(json);
  writeCache(cacheKey, normalized);
  return normalized;
}

function shiftYearISO(isoDate, deltaYears) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return `${y + deltaYears}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Fetches last year's historical weather for the same calendar dates (Advanced level).
 */
export async function getHistoricalNorm(place, dates, { signal } = {}) {
  if (!place || !Array.isArray(dates) || dates.length === 0) {
    return [];
  }

  const prevDates = dates.map((d) => shiftYearISO(d, -1));
  const startPrev = prevDates[0];
  const endPrev = prevDates[prevDates.length - 1];
  const cacheKey = `${HISTORY_CACHE_PREFIX}${placeKey(place)}:${startPrev}:${endPrev}`;

  const cached = readCache(cacheKey);
  if (cached) return cached;

  const url =
    `https://archive-api.open-meteo.com/v1/archive` +
    `?latitude=${place.lat}&longitude=${place.lon}` +
    `&start_date=${startPrev}&end_date=${endPrev}` +
    `&daily=temperature_2m_max,precipitation_sum,sunshine_duration,wind_speed_10m_max` +
    `&timezone=Asia/Almaty`;

  const json = await fetchJsonWithFriendlyErrors(url, signal);
  const daily = json?.daily;
  if (!daily || !Array.isArray(daily.time)) return [];

  const rows = prevDates.map((prevDate, i) => {
    const idx = daily.time.indexOf(prevDate);
    if (idx === -1) {
      return { date: dates[i], prevDate, tmax: null, precipMm: null, sunSec: null, windMax: null };
    }
    return {
      date: dates[i],
      prevDate,
      tmax: daily.temperature_2m_max?.[idx] ?? null,
      precipMm: daily.precipitation_sum?.[idx] ?? null,
      sunSec: daily.sunshine_duration?.[idx] ?? null,
      windMax: daily.wind_speed_10m_max?.[idx] ?? null,
    };
  });

  writeCache(cacheKey, rows);
  return rows;
}
