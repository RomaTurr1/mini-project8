import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getForecast } from "../api/meteo.js";
import {
  encodeShareParams,
  parseShareParams,
  useWeekend,
} from "../context/WeekendContext.jsx";
import {
  formatSun,
  haversineKm,
  isValidCustomProfile,
  localTodayISO,
  nextWeekend,
  placeKey,
  rankPlaces,
  toDays,
  verdict,
  weekendScore,
} from "../lib/weekend.js";

const PROFILE_LABELS = {
  mountains: "Горы (12–22 °C)",
  city: "Город (18–26 °C)",
  beach: "Пляж (26–34 °C)",
  custom: "Свой профиль",
};

function badgeClass(text) {
  if (text === "Едем!") return "badge badge-go";
  if (text === "Можно") return "badge badge-ok";
  if (text === "Далеко ради такой погоды") return "badge badge-far";
  return "badge badge-stay";
}

export function RatingPage() {
  const {
    state,
    profileKey,
    setProfileKey,
    customProfile,
    setCustomProfile,
    activeProfile,
  } = useWeekend();
  const [searchParams] = useSearchParams();

  const shared = useMemo(() => parseShareParams(searchParams), [searchParams]);
  const effectivePlaces = shared ? shared.places : state.places;
  const effectiveHome = shared?.home || state.home;

  const dates = useMemo(() => nextWeekend(localTodayISO()), []);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const placesSignature = useMemo(
    () => effectivePlaces.map((p) => placeKey(p)).join("|"),
    [effectivePlaces]
  );

  useEffect(() => {
    if (effectivePlaces.length === 0) {
      setLocations([]);
      setError("");
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError("");

    getForecast(effectivePlaces, dates, { signal: controller.signal })
      .then((data) => {
        setLocations(data);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        setError(err.message || "Не удалось загрузить прогноз погоды.");
        setLoading(false);
      });

    return () => controller.abort();
  }, [placesSignature, dates]);

  const ranked = useMemo(() => {
    if (effectivePlaces.length === 0 || locations.length === 0) return [];
    const raw = effectivePlaces.map((place, idx) => {
      const loc = locations[idx];
      const days = toDays(loc, dates);
      const score = weekendScore(days, activeProfile);
      const km = haversineKm(effectiveHome, place);
      return {
        key: placeKey(place),
        name: place.name,
        score,
        km,
        verdictText: verdict(score, km),
        days,
      };
    });
    return rankPlaces(raw);
  }, [effectivePlaces, effectiveHome, locations, dates, activeProfile]);

  const shareQuery = useMemo(
    () => encodeShareParams(effectivePlaces, effectiveHome),
    [effectivePlaces, effectiveHome]
  );

  async function handleCopyShare() {
    const url = `${window.location.origin}/?${shareQuery}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Скопируйте ссылку на подборку:", url);
    }
  }

  function updateWeight(field, val) {
    const num = Number(val);
    setCustomProfile((prev) => ({
      ...prev,
      weights: { ...prev.weights, [field]: Number.isFinite(num) ? num : 0 },
    }));
  }

  const weightsSum =
    customProfile.weights.temp +
    customProfile.weights.rain +
    customProfile.weights.sun +
    customProfile.weights.wind;
  const customValid = isValidCustomProfile(customProfile);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Куда поехать на выходные</h1>
          <p className="muted">
            Даты: <strong>{dates.join(" — ")}</strong> · Дом: <strong>{effectiveHome.name}</strong>
            {shared && <span className="pill">Открыта общая подборка</span>}
          </p>
        </div>
        <div className="actions">
          {effectivePlaces.length > 0 && (
            <button type="button" className="btn btn-outline" onClick={handleCopyShare}>
              {copied ? "Ссылка скопирована ✓" : "Поделиться подборкой"}
            </button>
          )}
          <Link to="/places" className="btn btn-primary">
            Управлять местами
          </Link>
        </div>
      </div>

      <section className="card">
        <div className="profile-bar">
          <span className="muted">Профиль отдыха (пересчёт без запроса к API):</span>
          <div className="profile-tabs" role="tablist" aria-label="Профиль отдыха">
            {Object.entries(PROFILE_LABELS).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={profileKey === key}
                className={`tab-btn ${profileKey === key ? "active" : ""}`}
                onClick={() => setProfileKey(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {profileKey === "custom" && (
          <div className="custom-profile-box">
            <div className="custom-grid">
              <label>
                T min (°C)
                <input
                  type="number"
                  value={customProfile.tempMin}
                  onChange={(e) =>
                    setCustomProfile((p) => ({ ...p, tempMin: Number(e.target.value) }))
                  }
                />
              </label>
              <label>
                T max (°C)
                <input
                  type="number"
                  value={customProfile.tempMax}
                  onChange={(e) =>
                    setCustomProfile((p) => ({ ...p, tempMax: Number(e.target.value) }))
                  }
                />
              </label>
              <label>
                Вес темп.
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={customProfile.weights.temp}
                  onChange={(e) => updateWeight("temp", e.target.value)}
                />
              </label>
              <label>
                Вес осадков
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={customProfile.weights.rain}
                  onChange={(e) => updateWeight("rain", e.target.value)}
                />
              </label>
              <label>
                Вес солнца
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={customProfile.weights.sun}
                  onChange={(e) => updateWeight("sun", e.target.value)}
                />
              </label>
              <label>
                Вес ветра
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={customProfile.weights.wind}
                  onChange={(e) => updateWeight("wind", e.target.value)}
                />
              </label>
            </div>
            <p className={customValid ? "muted small" : "alert alert-error"}>
              Сумма весов: <strong>{weightsSum}</strong> / 100
              {!customValid && " — сумма весов должна быть 100, а T min ≤ T max."}
            </p>
          </div>
        )}
      </section>

      {effectivePlaces.length === 0 ? (
        <section className="card empty-state">
          <h2>Добавьте места</h2>
          <p className="muted">
            Выберите до 10 мест, куда можно поехать на выходные, и мы построим рейтинг по прогнозу
            Open-Meteo.
          </p>
          <Link to="/places" className="btn btn-primary">
            Добавить места
          </Link>
        </section>
      ) : loading ? (
        <section className="card">
          <p>Загружаем прогноз на выходные...</p>
        </section>
      ) : error ? (
        <section className="card alert alert-error">
          <p>{error}</p>
        </section>
      ) : (
        <section className="card table-card">
          <div className="table-scroll">
            <table className="rating-table">
              <thead>
                <tr>
                  <th>Место</th>
                  <th>Оценка</th>
                  <th>Расстояние</th>
                  <th>Вердикт</th>
                  {dates.map((d) => (
                    <th key={d}>{d}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ranked.map((item) => (
                  <tr key={item.key}>
                    <td>
                      <Link
                        to={`/place/${item.key}${shareQuery ? `?${shareQuery}` : ""}`}
                        className="place-link"
                      >
                        {item.name}
                      </Link>
                    </td>
                    <td>
                      <strong>{item.score}</strong> / 100
                    </td>
                    <td>{item.km} км</td>
                    <td>
                      <span className={badgeClass(item.verdictText)}>{item.verdictText}</span>
                    </td>
                    {dates.map((d) => {
                      const day = item.days.find((x) => x.date === d);
                      if (!day) {
                        return <td key={d}>—</td>;
                      }
                      return (
                        <td key={d} className="day-cell">
                          <div>
                            <strong>{day.tmax ?? "—"} °C</strong> · дождь {day.rainProb ?? "—"}%
                          </div>
                          <div className="muted small">
                            ☀ {formatSun(day.sunSec)} · ветер {day.windMax ?? "—"} км/ч
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
