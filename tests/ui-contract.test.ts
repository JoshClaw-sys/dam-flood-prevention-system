import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('dashboard UI contract', () => {
  it('contains the monitoring landmarks and no direct controller endpoints', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/DamDashboard.tsx'), 'utf8');
    expect(source).toContain('Water level');
    expect(source).toContain('Connection');
    expect(source).toContain('Thresholds');
    expect(source).toContain('History');
    expect(source).toContain('Alerts');
    expect(source).not.toContain('/api/status');
    expect(source).not.toContain('/api/dam/open');
  });

  it('renders an accessible gauge and explicit confirmation state', () => {
    const gauge = readFileSync(resolve(process.cwd(), 'src/components/WaterGauge.tsx'), 'utf8');
    const dashboard = readFileSync(resolve(process.cwd(), 'src/components/DamDashboard.tsx'), 'utf8');
    expect(gauge).toContain('aria-label');
    expect(gauge).toContain('threshold');
    expect(dashboard).toContain('window.confirm');
    expect(dashboard).toContain('transmitted_unconfirmed');
  });
});
