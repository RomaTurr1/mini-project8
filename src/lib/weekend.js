export const MAX_PLACES = 10;

export const PROFILE_RANGES = {
  city: { min: 18, max: 26 },
  mountains: { min: 12, max: 22 },
  beach: { min: 26, max: 34 },
};

export const DEFAULT_WEIGHTS = {
  temp: 40,
  rain: 30,
  sun: 20,
  wind: 10,
};

export const VARIANT_CONFIG = {
  variant: 1,
  defaultHome: { name: "Алматы", lat: 43.25, lon: 76.92, admin1: "Алматы" },
  defaultProfile: "mountains",
};

export const initialPlaces = {
  home: VARIANT_CONFIG.defaultHome,
  places: [],
};

/**
 * Returns local calendar date as "YYYY-MM-DD" without UTC shift.
 */
export function localTodayISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatUTCDate(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addUTCDays(date, days) {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

/**
 * Returns weekend dates ["YYYY-MM-DD", ...] for the given todayISO.
 * Mon-Fri -> [Sat, Sun] of this week; Sat -> [today, tomorrow]; Sun -> [today].
 */
export function nextWeekend(todayISO) {
  const [y, m, d] = todayISO.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = date.getUTCDay(); // 0 = Sun, 6 = Sat

  if (dow === 0) {
    return [formatUTCDate(date)];
  }
  if (dow === 6) {
    return [formatUTCDate(date), formatUTCDate(addUTCDays(date, 1))];
  }
  const daysUntilSat = 6 - dow;
  const sat = addUTCDays(date, daysUntilSat);
  const sun = addUTCDays(sat, 1);
  return [formatUTCDate(sat), formatUTCDate(sun)];
}

/**
 * Builds Open-Meteo forecast URL for one or more places.
 */
export function buildForecastUrl(places, startISO, endISO) {
  if (!Array.isArray(places) || places.length === 0) {
    return null;
  }
  const lats = places.map((p) => p.lat).join(",");
  const lons = places.map((p) => p.lon).join(",");
  return (
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lats}&longitude=${lons}` +
    `&daily=temperature_2m_max,precipitation_probability_max,sunshine_duration,wind_speed_10m_max` +
    `&timezone=Asia/Almaty&start_date=${startISO}&end_date=${endISO}`
  );
}

/**
 * Always returns an array of location forecast objects.
 */
export function normalizeResponse(json) {
  if (!json) return [];
  if (Array.isArray(json)) return json;
  return [json];
}

/**
 * Extracts normalized day objects for the requested dates in order.
 */
export function toDays(location, dates) {
  if (!location?.daily || !Array.isArray(location.daily.time) || !Array.isArray(dates)) {
    return [];
  }
  const {
    time,
    temperature_2m_max: tmaxArr = [],
    precipitation_probability_max: rainArr = [],
    sunshine_duration: sunArr = [],
    wind_speed_10m_max: windArr = [],
  } = location.daily;

  const result = [];
  for (const date of dates) {
    const idx = time.indexOf(date);
    if (idx === -1) continue;
    result.push({
      date,
      tmax: tmaxArr[idx] ?? null,
      rainProb: rainArr[idx] ?? null,
      sunSec: sunArr[idx] ?? null,
      windMax: windArr[idx] ?? null,
    });
  }
  return result;
}

/**
 * Validates a custom profile (temperature range and weights summing to 100).
 */
export function isValidCustomProfile(profile) {
  if (!profile || typeof profile !== "object") return false;
  const { tempMin, tempMax, weights } = profile;
  if (typeof tempMin !== "number" || typeof tempMax !== "number" || tempMin > tempMax) {
    return false;
  }
  if (!weights || typeof weights !== "object") return false;
  const { temp, rain, sun, wind } = weights;
  const vals = [temp, rain, sun, wind];
  if (vals.some((v) => typeof v !== "number" || !Number.isFinite(v) || v < 0)) {
    return false;
  }
  return Math.round(temp + rain + sun + wind) === 100;
}

function resolveProfile(profile) {
  if (typeof profile === "object" && isValidCustomProfile(profile)) {
    return {
      min: profile.tempMin,
      max: profile.tempMax,
      weights: profile.weights,
    };
  }
  const range = PROFILE_RANGES[profile] || PROFILE_RANGES.city;
  return { min: range.min, max: range.max, weights: DEFAULT_WEIGHTS };
}

/**
 * Computes detailed score breakdown for a single day.
 */
export function dayScoreBreakdown(day, profile) {
  const { min, max, weights } = resolveProfile(profile);

  let temp = 0;
  if (typeof day?.tmax === "number" && Number.isFinite(day.tmax)) {
    let factor = 1;
    if (day.tmax < min) {
      factor = Math.max(0, 1 - 0.1 * (min - day.tmax));
    } else if (day.tmax > max) {
      factor = Math.max(0, 1 - 0.1 * (day.tmax - max));
    }
    temp = weights.temp * factor;
  }

  let rain = 0;
  if (typeof day?.rainProb === "number" && Number.isFinite(day.rainProb)) {
    const factor = Math.max(0, Math.min(1, 1 - day.rainProb / 100));
    rain = weights.rain * factor;
  }

  let sun = 0;
  if (typeof day?.sunSec === "number" && Number.isFinite(day.sunSec)) {
    const hours = Math.max(0, day.sunSec / 3600);
    const factor = Math.min(1, hours / 10);
    sun = weights.sun * factor;
  }

  let wind = 0;
  if (typeof day?.windMax === "number" && Number.isFinite(day.windMax)) {
    let factor = 0;
    if (day.windMax <= 20) {
      factor = 1;
    } else if (day.windMax < 50) {
      factor = (50 - day.windMax) / 30;
    }
    wind = weights.wind * factor;
  }

  const total = Math.round(temp + rain + sun + wind);
  return { temp, rain, sun, wind, total };
}

/**
 * Computes rounded 0-100 score for a single day and profile.
 */
export function dayScore(day, profile) {
  return dayScoreBreakdown(day, profile).total;
}

/**
 * Computes rounded average dayScore across days. Empty list -> 0.
 */
export function weekendScore(days, profile) {
  if (!Array.isArray(days) || days.length === 0) return 0;
  const sum = days.reduce((acc, day) => acc + dayScore(day, profile), 0);
  return Math.round(sum / days.length);
}

/**
 * Haversine distance in integer km (R = 6371).
 */
export function haversineKm(a, b) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(R * c);
}

/**
 * Verdict based on score and distance in km.
 */
export function verdict(score, km) {
  if (km > 500 && score < 75) return "Далеко ради такой погоды";
  if (score >= 75) return "Едем!";
  if (score >= 50) return "Можно";
  return "Лучше дома";
}

/**
 * Returns a new sorted array: score desc, km asc, name asc ("ru").
 */
export function rankPlaces(results) {
  if (!Array.isArray(results)) return [];
  return results
    .map((item) => ({ ...item }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.km !== b.km) return a.km - b.km;
      return a.name.localeCompare(b.name, "ru");
    });
}

/**
 * Formats sunshine duration in seconds as "H ч M мин", or "—" if not a number.
 */
export function formatSun(seconds) {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) {
    return "—";
  }
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours} ч ${minutes} мин`;
}

/**
 * Canonical place key "lat,lon" rounded to 2 decimal places.
 */
export function placeKey(place) {
  return `${Number(place.lat).toFixed(2)},${Number(place.lon).toFixed(2)}`;
}

/**
 * Reducer managing { home, places } state. Returns same object reference on no-op.
 */
export function placesReducer(state, action) {
  switch (action?.type) {
    case "ADD": {
      const place = action.place;
      if (!place || state.places.length >= MAX_PLACES) {
        return state;
      }
      const key = placeKey(place);
      if (state.places.some((p) => placeKey(p) === key)) {
        return state;
      }
      return {
        ...state,
        places: [...state.places, place],
      };
    }
    case "REMOVE": {
      const key = action.key;
      const next = state.places.filter((p) => placeKey(p) !== key);
      if (next.length === state.places.length) {
        return state;
      }
      return {
        ...state,
        places: next,
      };
    }
    case "SET_HOME": {
      if (!action.place) return state;
      return {
        ...state,
        home: action.place,
      };
    }
    default:
      return state;
  }
}
