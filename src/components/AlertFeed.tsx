import type { DamEvent } from '@/lib/damwatch/types';

interface AlertFeedProps {
  events: DamEvent[];
}

function formatDate(timestamp: string): string {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? 'Unknown time' : date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

export default function AlertFeed({ events }: AlertFeedProps) {
  return (
    <section className="card alert-card" id="alerts" aria-labelledby="alerts-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Operational feed</p>
          <h2 id="alerts-title">Alerts and events</h2>
        </div>
        <span className="count-badge">{events.length}</span>
      </div>
      {events.length === 0 ? (
        <div className="feed-empty">
          <span className="empty-mark success" aria-hidden="true">✓</span>
          <div><strong>No active alerts</strong><span>Events from the controller will appear here.</span></div>
        </div>
      ) : (
        <ul className="alert-list">
          {events.slice(0, 8).map((event) => (
            <li key={event.id} className={`alert-item ${event.severity}`}>
              <span className="alert-symbol" aria-hidden="true">{event.type === 'offline' ? '!' : event.type === 'online' ? '✓' : '◈'}</span>
              <div><strong>{event.message}</strong><span>{formatDate(event.occurredAt)}</span></div>
              <span className="alert-severity">{event.severity}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
