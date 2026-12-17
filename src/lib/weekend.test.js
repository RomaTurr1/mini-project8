import { describe, expect, it } from "vitest";
import forecastMulti from "./fixtures/forecast-multi.json";
import forecastSingle from "./fixtures/forecast-single.json";
import {
  MAX_PLACES,
  buildForecastUrl,
  dayScore,
  formatSun,
  haversineKm,
  initialPlaces,
  isValidCustomProfile,
  nextWeekend,
  normalizeResponse,
  placeKey,
  placesReducer,
  rankPlaces,
  toDays,
  verdict,
  weekendScore,
} from "./weekend.js";

describe("nextWeekend", () => {
  it("returns [Sat, Sun] for Mon-Fri", () => {
    expect(nextWeekend("2026-12-02")).toEqual(["2026-12-05", "2026-12-06"]);
    expect(nextWeekend("2026-12-17")).toEqual(["2026-12-19", "2026-12-20"]);
  });

  it("returns [today, tomorrow] on Saturday", () => {
    expect(nextWeekend("2026-12-05")).toEqual(["2026-12-05", "2026-12-06"]);
  });

  it("returns [today] on Sunday", () => {
    expect(nextWeekend("2026-12-06")).toEqual(["2026-12-06"]);
  });
});

describe("buildForecastUrl", () => {
  it("returns null for empty places", () => {
    expect(buildForecastUrl([], "2026-12-05", "2026-12-06")).toBeNull();
  });

  it("builds Open-Meteo URL with exact parameter order", () => {
    const url = buildForecastUrl(
      [
        { lat: 43.25, lon: 76.92 },
        { lat: 42.87, lon: 74.59 },
      ],
      "2026-12-05",
      "2026-12-06"
    );
    expect(url).toBe(
      "https://api.open-meteo.com/v1/forecast?latitude=43.25,42.87&longitude=76.92,74.59&daily=temperature_2m_max,precipitation_probability_max,sunshine_duration,wind_speed_10m_max&timezone=Asia/Almaty&start_date=2026-12-05&end_date=2026-12-06"
    );
  });
});

describe("normalizeResponse", () => {
  it("wraps single object into array, keeps array, turns null into []", () => {
    expect(normalizeResponse(null)).toEqual([]);
    expect(normalizeResponse(forecastSingle)).toEqual([forecastSingle]);
    expect(normalizeResponse(forecastMulti)).toEqual(forecastMulti);
  });
});

describe("toDays", () => {
  it("extracts requested dates in order and skips missing dates", () => {
    const days = toDays(forecastSingle, ["2026-12-19", "2026-12-20", "2026-12-21"]);
    expect(days).toHaveLength(2);
    expect(days[0]).toEqual({
      date: "2026-12-19",
      tmax: 2.3,
      rainProb: 6,
      sunSec: 28761.08,
      windMax: 4.5,
    });
  });

  it("maps null/missing values to null", () => {
    const loc = {
      daily: {
        time: ["2026-12-19"],
        temperature_2m_max: [null],
        precipitation_probability_max: [undefined],
        sunshine_duration: [3600],
        wind_speed_10m_max: [10],
      },
    };
    expect(toDays(loc, ["2026-12-19"])).toEqual([
      { date: "2026-12-19", tmax: null, rainProb: null, sunSec: 3600, windMax: 10 },
    ]);
  });
});

describe("dayScore & weekendScore", () => {
  it("matches PDF example for city profile", () => {
    expect(dayScore({ tmax: 24, rainProb: 20, sunSec: 27000, windMax: 15 }, "city")).toBe(89);
  });

  it("handles mountains and beach profiles and boundary wind/temp", () => {
    expect(dayScore({ tmax: 12, rainProb: 0, sunSec: 36000, windMax: 20 }, "mountains")).toBe(100);
    expect(dayScore({ tmax: 36, rainProb: 0, sunSec: 36000, windMax: 50 }, "beach")).toBe(82);
  });

  it("gives 0 points for null fields without crashing", () => {
    expect(dayScore({ tmax: null, rainProb: null, sunSec: null, windMax: null }, "city")).toBe(0);
  });

  it("calculates weekendScore as rounded average and 0 for empty", () => {
    expect(weekendScore([], "city")).toBe(0);
    expect(
      weekendScore(
        [
          { tmax: 20, rainProb: 0, sunSec: 36000, windMax: 10 },
          { tmax: 20, rainProb: 100, sunSec: 0, windMax: 50 },
        ],
        "city"
      )
    ).toBe(70);
  });

  it("validates custom profile weights summing to 100", () => {
    const valid = { tempMin: 10, tempMax: 20, weights: { temp: 50, rain: 25, sun: 15, wind: 10 } };
    const invalid = { tempMin: 10, tempMax: 20, weights: { temp: 50, rain: 25, sun: 15, wind: 5 } };
    expect(isValidCustomProfile(valid)).toBe(true);
    expect(isValidCustomProfile(invalid)).toBe(false);
    expect(dayScore({ tmax: 15, rainProb: 0, sunSec: 36000, windMax: 10 }, valid)).toBe(100);
  });
});

describe("haversineKm, verdict, rankPlaces, formatSun", () => {
  it("computes integer haversine distance", () => {
    const almaty = { lat: 43.25, lon: 76.92 };
    const astana = { lat: 51.16, lon: 71.47 };
    const km = haversineKm(almaty, astana);
    expect(Number.isInteger(km)).toBe(true);
    expect(km).toBeGreaterThan(900);
    expect(km).toBeLessThan(1050);
  });

  it("returns exact verdicts including far away rule", () => {
    expect(verdict(74, 501)).toBe("Далеко ради такой погоды");
    expect(verdict(75, 501)).toBe("Едем!");
    expect(verdict(50, 100)).toBe("Можно");
    expect(verdict(49, 100)).toBe("Лучше дома");
  });

  it("ranks by score desc, km asc, name ru asc", () => {
    const input = [
      { name: "Ялта", score: 80, km: 50 },
      { name: "Алматы", score: 80, km: 50 },
      { name: "Медеу", score: 80, km: 15 },
      { name: "Бурабай", score: 90, km: 950 },
    ];
    expect(rankPlaces(input).map((p) => p.name)).toEqual(["Бурабай", "Медеу", "Алматы", "Ялта"]);
  });

  it("formats sunshine duration and handles non-numbers", () => {
    expect(formatSun(27000)).toBe("7 ч 30 мин");
    expect(formatSun(null)).toBe("—");
    expect(formatSun(undefined)).toBe("—");
    expect(formatSun(NaN)).toBe("—");
  });
});

describe("placesReducer & placeKey", () => {
  it("formats placeKey with 2 decimals", () => {
    expect(placeKey({ lat: 43.2512, lon: 76.9249 })).toBe("43.25,76.92");
  });

  it("adds, deduplicates, enforces MAX_PLACES=10, removes, and sets home", () => {
    expect(MAX_PLACES).toBe(10);
    let state = initialPlaces;
    const medeu = { name: "Медеу", lat: 43.16, lon: 77.06 };
    state = placesReducer(state, { type: "ADD", place: medeu });
    expect(state.places).toHaveLength(1);

    // Duplicate key returns same reference
    const dup = placesReducer(state, { type: "ADD", place: { name: "Медеу 2", lat: 43.161, lon: 77.061 } });
    expect(dup).toBe(state);

    // Fill up to 10
    for (let i = 1; i < 10; i++) {
      state = placesReducer(state, { type: "ADD", place: { name: `P${i}`, lat: 40 + i, lon: 70 + i } });
    }
    expect(state.places).toHaveLength(10);

    // 11th is ignored (same reference)
    const over = placesReducer(state, { type: "ADD", place: { name: "Overflow", lat: 55, lon: 75 } });
    expect(over).toBe(state);

    // Remove non-existent returns same reference
    const noRemove = placesReducer(state, { type: "REMOVE", key: "0.00,0.00" });
    expect(noRemove).toBe(state);

    // Remove existing
    const removed = placesReducer(state, { type: "REMOVE", key: placeKey(medeu) });
    expect(removed.places).toHaveLength(9);

    // Set home
    const withHome = placesReducer(removed, { type: "SET_HOME", place: medeu });
    expect(withHome.home).toEqual(medeu);
  });
});
