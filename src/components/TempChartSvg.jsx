/**
 * Pure SVG chart of maximum temperature by day (Variant 1 requirement, no chart libraries).
 */
export function TempChartSvg({ days, historicalDays = [] }) {
  if (!Array.isArray(days) || days.length === 0) {
    return null;
  }

  const width = 460;
  const height = 220;
  const padLeft = 48;
  const padRight = 28;
  const padTop = 28;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allTemps = [
    ...days.map((d) => d.tmax),
    ...historicalDays.map((d) => d.tmax),
  ].filter((v) => typeof v === "number" && Number.isFinite(v));

  const minRaw = allTemps.length ? Math.min(...allTemps) : 0;
  const maxRaw = allTemps.length ? Math.max(...allTemps) : 20;
  const minT = Math.floor(minRaw - 3);
  const maxT = Math.ceil(maxRaw + 3);
  const span = Math.max(1, maxT - minT);

  const xFor = (i) =>
    days.length === 1
      ? padLeft + plotW / 2
      : padLeft + (i / (days.length - 1)) * plotW;

  const yFor = (t) => padTop + ((maxT - t) / span) * plotH;

  const forecastPoints = days
    .map((d, i) => (typeof d.tmax === "number" ? { x: xFor(i), y: yFor(d.tmax), d } : null))
    .filter(Boolean);

  const histPoints = days
    .map((_, i) => {
      const h = historicalDays[i];
      return h && typeof h.tmax === "number" ? { x: xFor(i), y: yFor(h.tmax), h } : null;
    })
    .filter(Boolean);

  const yTicks = [minT, Math.round((minT + maxT) / 2), maxT];

  return (
    <div className="chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="temp-svg"
        role="img"
        aria-label="График максимальной температуры по дням"
      >
        {/* Horizontal gridlines */}
        {yTicks.map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray="4 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill="#64748b"
              >
                {tick}°C
              </text>
            </g>
          );
        })}

        {/* Historical norm polyline */}
        {histPoints.length > 1 && (
          <polyline
            fill="none"
            stroke="#94a3b8"
            strokeWidth="2"
            strokeDasharray="5 4"
            points={histPoints.map((p) => `${p.x},${p.y}`).join(" ")}
          />
        )}

        {/* Forecast polyline */}
        {forecastPoints.length > 1 && (
          <polyline
            fill="none"
            stroke="#2563eb"
            strokeWidth="3"
            points={forecastPoints.map((p) => `${p.x},${p.y}`).join(" ")}
          />
        )}

        {/* Historical points */}
        {histPoints.map((p) => (
          <g key={`hist-${p.h.date}`}>
            <circle cx={p.x} cy={p.y} r="4" fill="#94a3b8" />
            <text
              x={p.x}
              y={p.y + 16}
              textAnchor="middle"
              fontSize="11"
              fill="#64748b"
            >
              {p.h.tmax}° (прошл. год)
            </text>
          </g>
        ))}

        {/* Forecast points + labels */}
        {forecastPoints.map((p) => (
          <g key={`fc-${p.d.date}`}>
            <circle cx={p.x} cy={p.y} r="5.5" fill="#2563eb" stroke="#ffffff" strokeWidth="2" />
            <text
              x={p.x}
              y={p.y - 10}
              textAnchor="middle"
              fontSize="12"
              fontWeight="600"
              fill="#1e293b"
            >
              {p.d.tmax}°C
            </text>
          </g>
        ))}

        {/* X-axis date labels */}
        {days.map((d, i) => (
          <text
            key={d.date}
            x={xFor(i)}
            y={height - 12}
            textAnchor="middle"
            fontSize="12"
            fill="#475569"
          >
            {d.date}
          </text>
        ))}
      </svg>
    </div>
  );
}
