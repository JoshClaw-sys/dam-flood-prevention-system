'use client';

import type { ThresholdMarker } from '@/lib/damwatch/types';

interface WaterGaugeProps {
  level: number | null;
  thresholds: ThresholdMarker[];
  riskLabel: string;
  connectionState: string;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(value, 100));
}

export default function WaterGauge({ level, thresholds, riskLabel, connectionState }: WaterGaugeProps) {
  const safeLevel = level === null ? 0 : clamp(level);
  const fillHeight = 252 * (safeLevel / 100);
  const statusClass = safeLevel >= 80 ? 'gauge-fill critical' : safeLevel >= 40 ? 'gauge-fill elevated' : 'gauge-fill calm';

  return (
    <section className="card gauge-card" aria-labelledby="water-level-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Live measurement</p>
          <h2 id="water-level-title">Water level</h2>
        </div>
        <span className={`state-pill ${connectionState}`}>
          <span className="state-dot" aria-hidden="true" />
          {connectionState}
        </span>
      </div>
      <div
        className="gauge-wrap"
        role="img"
        aria-label={level === null ? 'Water level is unavailable' : `Water level ${safeLevel}% — ${riskLabel}`}
      >
        <svg className="water-gauge" viewBox="0 0 240 300" aria-hidden="true">
          <rect className="gauge-track" x="52" y="18" width="136" height="252" rx="68" />
          <rect className={statusClass} x="52" y={270 - fillHeight} width="136" height={fillHeight} rx="68" />
          {thresholds.map((marker) => {
            const y = 270 - 252 * (marker.threshold / 100);
            return (
              <g key={marker.threshold} className={`threshold-mark ${marker.severity}`}>
                <line x1="32" x2="48" y1={y} y2={y} />
                <text x="22" y={y + 4} textAnchor="end">{marker.threshold}%</text>
                <line x1="192" x2="208" y1={y} y2={y} />
              </g>
            );
          })}
          <line className="gauge-level-line" x1="50" x2="190" y1={270 - fillHeight} y2={270 - fillHeight} />
        </svg>
        <div className="gauge-readout">
          <strong>{level === null ? '—' : `${safeLevel}%`}</strong>
          <span>{level === null ? 'Awaiting first reading' : riskLabel}</span>
        </div>
      </div>
      <div className="gauge-footer">
        <span>Threshold markers</span>
        <span>0% <i aria-hidden="true" /> 100%</span>
      </div>
    </section>
  );
}
