import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { searchPlaces } from "../api/meteo.js";
import { useWeekend } from "../context/WeekendContext.jsx";
import { MAX_PLACES, placeKey } from "../lib/weekend.js";

const POPULAR_KZ_PLACES = [
  { name: "Медеу", admin1: "Алматы", lat: 43.16, lon: 77.06 },
  { name: "Шымбулак", admin1: "Алматы", lat: 43.13, lon: 77.08 },
  { name: "Конаев (Капчагай)", admin1: "Алматинская область", lat: 43.87, lon: 77.06 },
  { name: "Бурабай", admin1: "Акмолинская область", lat: 53.08, lon: 70.31 },
  { name: "Кольсай", admin1: "Алматинская область", lat: 42.99, lon: 78.33 },
  { name: "Туркестан", admin1: "Туркестанская область", lat: 43.3, lon: 68.25 },
];

export function PlacesPage() {
  const { state, dispatch } = useWeekend();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  async function handleSearch(e) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setError("");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError("");
    try {
      const list = await searchPlaces(trimmed, { signal: controller.signal });
      setResults(list);
      if (list.length === 0) {
        setError("Ничего не найдено в Казахстане. Попробуйте другое название.");
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        setError(err.message || "Ошибка поиска мест");
      }
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }

  const savedKeys = new Set(state.places.map((p) => placeKey(p)));
  const homeKey = placeKey(state.home);
  const isFull = state.places.length >= MAX_PLACES;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Места и дом</h1>
          <p className="muted">
            Дом по умолчанию для варианта 1: <strong>{state.home.name}</strong> ({homeKey}). Можно выбрать до{" "}
            {MAX_PLACES} мест.
          </p>
        </div>
        <Link to="/" className="btn btn-primary">
          К рейтингу →
        </Link>
      </div>

      <section className="card">
        <h2>Поиск места (Open-Meteo Geocoding, KZ)</h2>
        <form className="search-form" onSubmit={handleSearch}>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Например: Медеу, Аксу, Бурабай, Астана..."
            aria-label="Название места"
          />
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? "Ищем..." : "Найти"}
          </button>
        </form>

        {error && <p className="alert alert-error">{error}</p>}

        {results.length > 0 && (
          <ul className="place-list">
            {results.map((item) => {
              const key = placeKey(item);
              const added = savedKeys.has(key);
              const isHome = homeKey === key;
              return (
                <li key={`${item.id}-${key}`} className="place-item">
                  <div>
                    <strong>{item.name}</strong>
                    {item.admin1 && <span className="muted"> · {item.admin1}</span>}
                    <div className="muted small">
                      {Number(item.lat).toFixed(2)}, {Number(item.lon).toFixed(2)}
                    </div>
                  </div>
                  <div className="actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={added || isFull}
                      onClick={() => dispatch({ type: "ADD", place: item })}
                    >
                      {added ? "Добавлено" : isFull ? "Лимит 10" : "Добавить"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={isHome}
                      onClick={() => dispatch({ type: "SET_HOME", place: item })}
                    >
                      {isHome ? "Ваш дом" : "Сделать домом"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Быстрое добавление популярных мест</h2>
        <div className="preset-grid">
          {POPULAR_KZ_PLACES.map((item) => {
            const key = placeKey(item);
            const added = savedKeys.has(key);
            return (
              <button
                key={key}
                type="button"
                className="btn btn-outline"
                disabled={added || isFull}
                onClick={() => dispatch({ type: "ADD", place: item })}
              >
                {added ? `✓ ${item.name}` : `+ ${item.name}`}
              </button>
            );
          })}
        </div>
      </section>

      <section className="card">
        <h2>
          Выбранные места ({state.places.length} / {MAX_PLACES})
        </h2>
        {state.places.length === 0 ? (
          <p className="muted">Список пока пуст. Найдите место выше или выберите из популярных.</p>
        ) : (
          <ul className="place-list">
            {state.places.map((item) => {
              const key = placeKey(item);
              const isHome = homeKey === key;
              return (
                <li key={key} className="place-item">
                  <div>
                    <Link to={`/place/${key}`}>
                      <strong>{item.name}</strong>
                    </Link>
                    {item.admin1 && <span className="muted"> · {item.admin1}</span>}
                    <div className="muted small">{key}</div>
                  </div>
                  <div className="actions">
                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={isHome}
                      onClick={() => dispatch({ type: "SET_HOME", place: item })}
                    >
                      {isHome ? "Дом" : "Сделать домом"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => dispatch({ type: "REMOVE", key })}
                    >
                      Убрать
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
