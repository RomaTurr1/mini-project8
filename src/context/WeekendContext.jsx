import { createContext, useContext, useEffect, useReducer, useState } from "react";
import {
  VARIANT_CONFIG,
  initialPlaces,
  isValidCustomProfile,
  placesReducer,
} from "../lib/weekend.js";

const PLACES_STORAGE_KEY = "weekend_places_state_v1";
const PROFILE_STORAGE_KEY = "weekend_profile_v1";
const CUSTOM_PROFILE_STORAGE_KEY = "weekend_custom_profile_v1";

const DEFAULT_CUSTOM_PROFILE = {
  tempMin: 15,
  tempMax: 25,
  weights: { temp: 40, rain: 30, sun: 20, wind: 10 },
};

function loadInitialPlaces() {
  try {
    const raw = localStorage.getItem(PLACES_STORAGE_KEY);
    if (!raw) return initialPlaces;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.home &&
      typeof parsed.home.lat === "number" &&
      typeof parsed.home.lon === "number" &&
      Array.isArray(parsed.places)
    ) {
      return parsed;
    }
    return initialPlaces;
  } catch {
    return initialPlaces;
  }
}

function loadInitialProfile() {
  try {
    const saved = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (saved === "city" || saved === "mountains" || saved === "beach" || saved === "custom") {
      return saved;
    }
    return VARIANT_CONFIG.defaultProfile;
  } catch {
    return VARIANT_CONFIG.defaultProfile;
  }
}

function loadInitialCustomProfile() {
  try {
    const raw = localStorage.getItem(CUSTOM_PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_CUSTOM_PROFILE;
    const parsed = JSON.parse(raw);
    if (isValidCustomProfile(parsed)) return parsed;
    return DEFAULT_CUSTOM_PROFILE;
  } catch {
    return DEFAULT_CUSTOM_PROFILE;
  }
}

const WeekendContext = createContext(null);

export function WeekendProvider({ children }) {
  const [state, dispatch] = useReducer(placesReducer, initialPlaces, loadInitialPlaces);
  const [profileKey, setProfileKey] = useState(loadInitialProfile);
  const [customProfile, setCustomProfile] = useState(loadInitialCustomProfile);

  useEffect(() => {
    try {
      localStorage.setItem(PLACES_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, profileKey);
    } catch {
      // Ignore storage errors
    }
  }, [profileKey]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_PROFILE_STORAGE_KEY, JSON.stringify(customProfile));
    } catch {
      // Ignore storage errors
    }
  }, [customProfile]);

  const activeProfile =
    profileKey === "custom" && isValidCustomProfile(customProfile)
      ? customProfile
      : profileKey === "custom"
      ? VARIANT_CONFIG.defaultProfile
      : profileKey;

  return (
    <WeekendContext.Provider
      value={{
        state,
        dispatch,
        profileKey,
        setProfileKey,
        customProfile,
        setCustomProfile,
        activeProfile,
      }}
    >
      {children}
    </WeekendContext.Provider>
  );
}

export function useWeekend() {
  const ctx = useContext(WeekendContext);
  if (!ctx) throw new Error("useWeekend must be used inside WeekendProvider");
  return ctx;
}

/**
 * Encodes places and home into URL query string (?places=...&home=...).
 */
export function encodeShareParams(places, home) {
  const params = new URLSearchParams();
  if (places && places.length > 0) {
    params.set(
      "places",
      places.map((p) => `${p.name}:${Number(p.lat).toFixed(4)},${Number(p.lon).toFixed(4)}`).join(";")
    );
  }
  if (home) {
    params.set("home", `${home.name}:${Number(home.lat).toFixed(4)},${Number(home.lon).toFixed(4)}`);
  }
  return params.toString();
}

/**
 * Parses ?places=...&home=... from URLSearchParams. Returns null if ?places= is absent.
 */
export function parseShareParams(searchParams) {
  const rawPlaces = searchParams.get("places");
  if (!rawPlaces) return null;

  const parseItem = (token) => {
    const colonIdx = token.lastIndexOf(":");
    if (colonIdx === -1) return null;
    const name = token.slice(0, colonIdx).trim();
    const [latStr, lonStr] = token.slice(colonIdx + 1).split(",");
    const lat = Number(latStr);
    const lon = Number(lonStr);
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return { name, lat, lon };
  };

  const places = rawPlaces
    .split(";")
    .map(parseItem)
    .filter(Boolean)
    .slice(0, 10);

  const rawHome = searchParams.get("home");
  const home = rawHome ? parseItem(rawHome) : null;

  return { places, home };
}
