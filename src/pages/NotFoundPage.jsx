import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <div className="page">
      <div className="card empty-state">
        <h1>404 — Страница не найдена</h1>
        <p className="muted">Такого маршрута в приложении нет.</p>
        <Link to="/" className="btn btn-primary">
          Вернуться к рейтингу
        </Link>
      </div>
    </div>
  );
}
