interface StatusCardProps {
  label: string;
  value: string;
  detail: string;
  tone?: 'default' | 'success' | 'warning' | 'critical' | 'muted';
  icon: string;
}

export default function StatusCard({ label, value, detail, tone = 'default', icon }: StatusCardProps) {
  return (
    <article className={`status-card ${tone}`}>
      <div className="status-card-top">
        <span className="status-icon" aria-hidden="true">{icon}</span>
        <span className="status-label">{label}</span>
      </div>
      <strong>{value}</strong>
      <span className="status-detail">{detail}</span>
    </article>
  );
}
