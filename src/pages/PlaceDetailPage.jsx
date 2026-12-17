import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { getForecast, getHistoricalNorm } from "../api/meteo.js";
import { TempChartSvg } from "../components/TempChartSvg.jsx";
import { parseShareParams, useWeekend } from "../context/WeekendContext.jsx";
import {
  dayScoreBreakdown,
  formatSun,
  haversineKm,
  localTodayISO,
  nextWeekend,
  placeKey,
  toDays,
  verdict,
  weekendScore,
} from "../lib/weekend.js";

function parseKeyFallback(key) {
  const parts = String(key || "").split(",");
  if (parts.length !== 2) return null;
  const lat = Number(parts[0]);
  const lon = Number(parts[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { name: `Точка ${lat.toFixed(2)}, ${lon.toFixed(2)}`, lat, lon };
}

export function PlaceDetailPage() {
  const { key } = useParams();
  const [searchParams] = useSearchParams();
  const { state, activeProfile } = useWeekend();

  const shared = useMemo(() => parseShareParams(searchParams), [searchParams]);
  const effectiveHome = shared?.home || state.home;

  const place = useMemo(() => {
    const candidates = [
      ...(shared?.places || []),
      ...state.places,
      state.home,
      effectiveHome,
    ];
    const found = candidates.find((p) => placeKey(p) === key);
    return found || parseKeyFallback(key);
  }, [key, shared, state.places, state.home, effectiveHome]);

  const dates = useMemo(() => nextWeekend(localTodayISO()), []);
  const [days, setDays] = useState([]);
  const [historical, setHistorical] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [histError, setHistError] = useState("");

  useEffect(() => {
    if (!place) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setHistError("");

    getForecast([place], dates, { signal: controller.signal })
      .then((locs) => {
        setDays(toDays(locs[0], dates));
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        setError(err.message || "Ошибка загрузки прогноза");
        setLoading(false);
      });

    getHistoricalNorm(place, dates, { signal: controller.signal })
      .then((rows) => setHistorical(rows))
      .catch((err) => {
        if (err?.name === "AbortError") return;
        setHistError(err.message || "Не удалось загрузить прошлогоднюю норму");
      });

    return () => controller.abort();
  }, [place, dates]);

  if (!place) {
    return (
      <div className="page">
        <div className="card">
          <h1>Место не найдено</h1>
          <p className="muted">Координаты «{key}» некорректны.</p>
          <Link to="/" className="btn btn-primary">
            На главную
          </Link>
        </div>
      </div>
    );
  }

  const score = weekendScore(days, activeProfile);
  const km = haversineKm(effectiveHome, place);
  const verdictText = verdict(score, km);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>{place.name}</h1>
          <p className="muted">
            Координаты: {placeKey(place)} · Расстояние от {effectiveHome.name}:{" "}
            <strong>{km} км</strong>
          </p>
        </div>
        <Link to="/" className="btn btn-outline">
          ← Назад к рейтингу
        </Link>
      </div>

      {loading ? (
        <section className="card">
          <p>Загружаем подробный прогноз...</p>
        </section>
      ) : error ? (
        <section className="card alert alert-error">
          <p>{error}</p>
        </section>
      ) : (
        <>
          <section className="card summary-banner">
            <div>
              <span className="muted">Итоговая оценка выходных</span>
              <div className="big-score">{score} / 100</div>
            </div>
            <div>
              <span className="muted">Вердикт</span>
              <div className="big-verdict">{verdictText}</div>
            </div>
          </section>

          <section className="card">
            <h2>График максимальной температуры по дням (SVG)</h2>
            <p className="muted small">
              Синяя линия — прогноз на выходные, пунктир — прошлый год (норма).
            </p>
            <TempChartSvg days={days} historicalDays={historical} />
          </section>

          <section className="card">
            <h2>Показатели и разбор оценки по дням</h2>
            <div className="days-grid">
              {days.map((day) => {
                const bd = dayScoreBreakdown(day, activeProfile);
                return (
                  <div key={day.date} className="day-card">
                    <div className="day-card-head">
                      <strong>{day.date}</strong>
                      <span className="score-pill">{bd.total} / 100</span>
                    </div>
                    <ul className="breakdown-list">
                      <li>
                        <span>Температура: {day.tmax ?? "—"} °C</span>
                        <strong>+{bd.temp.toFixed(1)} б.</strong>
                      </li>
                      <li>
                        <span>Вероятность осадков: {day.rainProb ?? "—"}%</span>
                        <strong>+{bd.rain.toFixed(1)} б.</strong>
                      </li>
                      <li>
                        <span>Солнце: {formatSun(day.sunSec)}</span>
                        <strong>+{bd.sun.toFixed(1)} б.</strong>
                      </li>
                      <li>
                        <span>Ветер: {day.windMax ?? "—"} км/ч</span>
                        <strong>+{bd.wind.toFixed(1)} б.</strong>
                      </li>
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card">
            <h2>Сравнение с нормой прошлого года (Historical API)</h2>
            {histError ? (
              <p className="muted">{histError}</p>
            ) : historical.length === 0 ? (
              <p className="muted">Загружаем исторические данные...</p>
            ) : (
              <div className="table-scroll">
                <table className="rating-table">
                  <thead>
                    <tr>
                      <th>Дата прогноза</th>
                      <th>Прогноз T max</th>
                      <th>Прошлый год ({historical[0]?.prevDate?.slice(0, 4)})</th>
                      <th>Отклонение от нормы</th>
                      <th>Ветер (прошл. год)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {days.map((day, idx) => {
                      const h = historical[idx];
                      const delta =
                        typeof day.tmax === "number" && typeof h?.tmax === "number"
                          ? (day.tmax - h.tmax).toFixed(1)
                          : null;
                      return (
                        <tr key={day.date}>
                          <td>{day.date}</td>
                          <td>{day.tmax ?? "—"} °C</td>
                          <td>{h?.tmax ?? "—"} °C</td>
                          <td>
                            {delta === null
                              ? "—"
                              : Number(delta) > 0
                              ? `+${delta} °C (теплее)`
                              : `${delta} °C`}
                          </td>
                          <td>{h?.windMax ?? "—"} км/ч</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
