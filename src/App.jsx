import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import { WeekendProvider } from "./context/WeekendContext.jsx";
import { NotFoundPage } from "./pages/NotFoundPage.jsx";
import { PlaceDetailPage } from "./pages/PlaceDetailPage.jsx";
import { PlacesPage } from "./pages/PlacesPage.jsx";
import { RatingPage } from "./pages/RatingPage.jsx";

export default function App() {
  return (
    <WeekendProvider>
      <BrowserRouter>
        <div className="app-shell">
          <header className="topbar">
            <div className="topbar-inner">
              <NavLink to="/" className="brand">
                Выходные.KZ
              </NavLink>
              <nav className="nav-links">
                <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
                  Рейтинг
                </NavLink>
                <NavLink to="/places" className={({ isActive }) => (isActive ? "active" : "")}>
                  Места и дом
                </NavLink>
              </nav>
            </div>
          </header>

          <main className="main-content">
            <Routes>
              <Route path="/" element={<RatingPage />} />
              <Route path="/places" element={<PlacesPage />} />
              <Route path="/place/:key" element={<PlaceDetailPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </WeekendProvider>
  );
}
