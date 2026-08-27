import type { HistoryPoint } from '@/lib/damwatch/types';

interface WaterlineChartProps {
  points: HistoryPoint[];
}

function chartPath(points: HistoryPoint[]): string {
  if (points.length === 0) return '';
  const width = 720;
  const height = 190;
  return points.map((point, index) => {
    const x = points.length === 1 ? width / 2 : (index / (points.length - 1)) * width;
    const value = point.waterLevel ?? 0;
    const y = height - (Math.max(0, Math.min(value, 100)) / 100) * height;
    return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(' ');
}

function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function WaterlineChart({ points }: WaterlineChartProps) {
  const visiblePoints = points.slice(-48);
  const path = chartPath(visiblePoints);
  const latest = visiblePoints.at(-1)?.waterLevel;

  return (
    <section className="card chart-card" id="history" aria-labelledby="history-title">
      <div className="section-heading chart-heading">
        <div>
          <p className="eyebrow">24 hour view</p>
          <h2 id="history-title">Water history</h2>
        </div>
        <span className="chart-summary">Latest {latest === undefined || latest === null ? '—' : `${latest}%`}</span>
      </div>
      {visiblePoints.length === 0 ? (
        <div className="chart-empty">
          <span className="empty-mark" aria-hidden="true">⌁</span>
          <p>No readings yet</p>
          <span>History will appear after the first successful controller poll.</span>
        </div>
      ) : (
        <>
          <div className="chart-frame">
            <div className="chart-axis" aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div>
            <svg className="line-chart" viewBox="0 0 720 190" role="img" aria-label="Water level history chart">
              <line className="chart-grid-line" x1="0" x2="720" y1="0" y2="0" />
              <line className="chart-grid-line" x1="0" x2="720" y1="95" y2="95" />
              <line className="chart-grid-line" x1="0" x2="720" y1="190" y2="190" />
              <line className="chart-threshold-line" x1="0" x2="720" y1="38" y2="38" />
              <path className="chart-line" d={path} />
              {visiblePoints.map((point, index) => {
                if (index !== visiblePoints.length - 1) return null;
                const x = visiblePoints.length === 1 ? 360 : 720;
                const y = 190 - ((point.waterLevel ?? 0) / 100) * 190;
                return <circle className="chart-point" key={`${point.timestamp}-${index}`} cx={x} cy={y} r="6" />;
              })}
            </svg>
          </div>
          <div className="chart-labels"><span>{formatTime(visiblePoints[0].timestamp)}</span><span>{formatTime(visiblePoints.at(-1)!.timestamp)}</span></div>
        </>
      )}
    </section>
  );
}
