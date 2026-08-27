'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import AlertFeed from './AlertFeed';
import StatusCard from './StatusCard';
import WaterGauge from './WaterGauge';
import WaterlineChart from './WaterlineChart';
import type {
  ApiResult,
  DamAction,
  DamEvent,
  DamInput,
  DamRecord,
  DamStatus,
  HistoryResponse,
  StatsResponse,
} from '@/lib/damwatch/types';
import type { ControlResult } from '@/lib/damwatch/service';

interface DamsResult {
  dams: DamRecord[];
}

interface DamDetailResult {
  dam: DamRecord;
  status: DamStatus | null;
}

interface ControllerTestResult {
  dam: DamRecord;
  status: DamStatus;
  testedAt: string;
}

interface FormState {
  name: string;
  location: string;
  controllerUrl: string;
  enabled: boolean;
}

const EMPTY_FORM: FormState = {
  name: '',
  location: '',
  controllerUrl: '',
  enabled: false,
};

function emptyHistory(): HistoryResponse {
  return { points: [], offlineGaps: [], hours: 24 };
}

function emptyStats(): StatsResponse {
  return {
    hours: 24,
    sampleCount: 0,
    averageLevel: null,
    minimumLevel: null,
    maximumLevel: null,
    onlinePercent: null,
    thresholdBreaches: 0,
    lastSampleAt: null,
  };
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: 'no-store',
    headers: {
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const body = await response.json() as ApiResult<T>;
  if (!response.ok || !body.ok) {
    throw new Error(body.ok ? `Request failed with HTTP ${response.status}.` : body.error.message);
  }
  return body.result;
}

function formatTimestamp(value: string | null | undefined, fallback = 'No reading yet'): string {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatShortTimestamp(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function riskForStatus(status: DamStatus | null): string {
  if (!status) return 'Awaiting first reading';
  if (status.waterLevel >= 80) return 'Critical level';
  if (status.waterLevel >= 60) return 'High level';
  if (status.waterLevel >= 40) return 'Elevated level';
  if (status.waterLevel >= 20) return 'Watch level';
  return 'Normal range';
}

function displayState(value: string): string {
  return value.replaceAll('_', ' ');
}

function formFromDam(dam: DamRecord | null): FormState {
  if (!dam) return EMPTY_FORM;
  return {
    name: dam.name,
    location: dam.location,
    controllerUrl: dam.controllerUrl,
    enabled: dam.enabled,
  };
}

export default function DamDashboard() {
  const [dams, setDams] = useState<DamRecord[]>([]);
  const [selectedDamId, setSelectedDamId] = useState('');
  const [selectedDam, setSelectedDam] = useState<DamRecord | null>(null);
  const [status, setStatus] = useState<DamStatus | null>(null);
  const [history, setHistory] = useState<HistoryResponse>(emptyHistory);
  const [events, setEvents] = useState<DamEvent[]>([]);
  const [stats, setStats] = useState<StatsResponse>(emptyStats);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastRefresh, setLastRefresh] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [controlBusy, setControlBusy] = useState<DamAction | null>(null);
  const [controlResult, setControlResult] = useState<ControlResult | null>(null);
  const [testResult, setTestResult] = useState<ControllerTestResult | null>(null);
  const [testBusy, setTestBusy] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingNew, setEditingNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [configurationMessage, setConfigurationMessage] = useState('');

  const loadDashboard = useCallback(async () => {
    setRefreshing(true);
    try {
      const previousSelectedDamId = selectedDamId;
      const { dams: nextDams } = await api<DamsResult>('/api/dams');
      setDams(nextDams);
      const currentId = selectedDamId && nextDams.some((dam) => dam.id === selectedDamId)
        ? selectedDamId
        : nextDams[0]?.id ?? '';
      setSelectedDamId(currentId);

      if (!currentId) {
        setSelectedDam(null);
        setStatus(null);
        setHistory(emptyHistory());
        setEvents([]);
        setStats(emptyStats());
        setForm(EMPTY_FORM);
        setEditingNew(false);
        setLastRefresh(new Date().toISOString());
        setError('');
        return;
      }

      const [detail, nextHistory, nextEvents, nextStats] = await Promise.all([
        api<DamDetailResult>(`/api/dams/${encodeURIComponent(currentId)}`),
        api<HistoryResponse>(`/api/dams/${encodeURIComponent(currentId)}/history?hours=24`),
        api<{ events: DamEvent[] }>(`/api/dams/${encodeURIComponent(currentId)}/events?limit=50`),
        api<StatsResponse>(`/api/dams/${encodeURIComponent(currentId)}/stats?hours=24`),
      ]);
      setSelectedDam(detail.dam);
      setStatus(detail.status ?? detail.dam.lastStatus);
      setHistory(nextHistory);
      setEvents(nextEvents.events);
      setStats(nextStats);
      if (currentId !== previousSelectedDamId) {
        setForm(formFromDam(detail.dam));
        setEditingNew(false);
        setConfigurationMessage('');
      }
      setError('');
      setLastRefresh(new Date().toISOString());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to reach the open dam API.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedDamId]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => { void loadDashboard(); }, 0);
    const timer = window.setInterval(() => { void loadDashboard(); }, 5000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(timer);
    };
  }, [loadDashboard]);

  const riskLabel = useMemo(() => riskForStatus(status), [status]);
  const thresholdState = status?.thresholds.find((marker) => marker.active && marker.severity === 'critical')
    ?? status?.thresholds.find((marker) => marker.active && marker.severity === 'warning')
    ?? status?.thresholds.find((marker) => marker.active);
  const connectionState = selectedDam?.connectionState ?? status?.connectionState ?? 'unknown';
  const gateState = status?.gateState ?? selectedDam?.lastStatus?.gateState ?? 'unknown';
  const mode = status?.mode ?? selectedDam?.lastStatus?.mode ?? 'unknown';
  const statusTimestamp = status?.receivedAt ?? selectedDam?.lastSuccessAt;
  const onlinePercent = stats.onlinePercent === null ? '—' : `${stats.onlinePercent}%`;
  const averageLevel = stats.averageLevel === null ? '—' : `${stats.averageLevel}%`;

  async function handleControl(action: DamAction): Promise<void> {
    if (!selectedDam) return;
    if ((action === 'open' || action === 'close') && !window.confirm(
      `Confirm manual ${action} command for ${selectedDam.name}? The controller will be queried again before confirmation.`,
    )) return;

    setControlBusy(action);
    setControlResult(null);
    setError('');
    try {
      const result = await api<ControlResult>(`/api/dams/${encodeURIComponent(selectedDam.id)}/control`, {
        method: 'POST',
        body: JSON.stringify(action === 'automatic' ? { action } : { action, confirm: true }),
      });
      setControlResult(result);
      await loadDashboard();
    } catch (controlError) {
      setError(controlError instanceof Error ? controlError.message : 'Control command failed.');
    } finally {
      setControlBusy(null);
    }
  }

  async function handleControllerTest(): Promise<void> {
    if (!selectedDam) return;
    setTestBusy(true);
    setTestResult(null);
    setError('');
    try {
      const result = await api<ControllerTestResult>(`/api/dams/${encodeURIComponent(selectedDam.id)}/test`, {
        method: 'POST',
      });
      setTestResult(result);
      await loadDashboard();
    } catch (testError) {
      setError(testError instanceof Error ? testError.message : 'Read-only controller test failed.');
    } finally {
      setTestBusy(false);
    }
  }

  async function handleConfigurationSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setConfigurationMessage('');
    setError('');
    try {
      const payload: DamInput = form;
      const result = editingNew
        ? await api<{ dam: DamRecord }>('/api/dams', { method: 'POST', body: JSON.stringify(payload) })
        : selectedDam
          ? await api<{ dam: DamRecord }>(`/api/dams/${encodeURIComponent(selectedDam.id)}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
          : null;
      if (!result) return;
      setConfigurationMessage(editingNew ? 'Dam added to the monitoring roster.' : 'Dam configuration saved.');
      setEditingNew(false);
      setSelectedDamId(result.dam.id);
      await loadDashboard();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save dam configuration.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(): Promise<void> {
    if (!selectedDam || !window.confirm(`Delete ${selectedDam.name} and its local history?`)) return;
    setSaving(true);
    try {
      await api<{ deleted: boolean }>(`/api/dams/${encodeURIComponent(selectedDam.id)}`, { method: 'DELETE' });
      setSelectedDamId('');
      setConfigurationMessage('Dam removed.');
      await loadDashboard();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete dam.');
    } finally {
      setSaving(false);
    }
  }

  function beginNewDam(): void {
    setEditingNew(true);
    setForm(EMPTY_FORM);
    setConfigurationMessage('Add a dam and controller endpoint to begin monitoring.');
    document.getElementById('settings')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#overview" aria-label="Dam Flood Prevention System home">
          <span className="brand-mark" aria-hidden="true">⌁</span>
          <span>
            <strong>Damwatch</strong>
            <small>Flood prevention system</small>
          </span>
        </a>
        <button
          className="nav-toggle"
          type="button"
          aria-expanded={mobileNavOpen}
          aria-controls="primary-navigation"
          onClick={() => setMobileNavOpen((open) => !open)}
        >
          <span className="sr-only">Toggle navigation</span>
          <span aria-hidden="true">☰</span>
        </button>
        <nav id="primary-navigation" className={`primary-nav ${mobileNavOpen ? 'is-open' : ''}`} aria-label="Primary navigation">
          <a href="#overview" onClick={() => setMobileNavOpen(false)}>Overview</a>
          <a href="#history" onClick={() => setMobileNavOpen(false)}>History</a>
          <a href="#alerts" onClick={() => setMobileNavOpen(false)}>Alerts</a>
          <a href="#controls" onClick={() => setMobileNavOpen(false)}>Controls</a>
          <a href="#settings" onClick={() => setMobileNavOpen(false)}>Settings</a>
        </nav>
        <div className="api-state" aria-label="Open API status">
          <span className="live-dot" aria-hidden="true" />
          <span>Open API</span>
        </div>
      </header>

      <section className="page-intro" id="overview">
        <div>
          <p className="eyebrow">Water level / live monitoring</p>
          <h1>Keep water levels visible before they become a flood event.</h1>
          <p className="intro-copy">A focused control center for dam telemetry, threshold awareness, and accountable gate operations.</p>
        </div>
        <div className="intro-meta">
          <span className="meta-label">Last server refresh</span>
          <strong>{formatShortTimestamp(lastRefresh)}</strong>
          <span className="meta-detail">Server-side controller polling remains independent of this view.</span>
        </div>
      </section>

      <section className="monitor-toolbar" aria-label="Monitoring controls">
        <div className="dam-selector">
          <label htmlFor="selected-dam">Selected dam</label>
          <select
            id="selected-dam"
            value={editingNew ? '' : selectedDamId}
            onChange={(event) => {
              setEditingNew(false);
              setSelectedDamId(event.target.value);
            }}
            disabled={loading || dams.length === 0}
          >
            {dams.length === 0 && <option value="">No dams configured</option>}
            {dams.map((dam) => <option key={dam.id} value={dam.id}>{dam.name}</option>)}
          </select>
        </div>
        <div className="toolbar-actions">
          <button className="button button-secondary" type="button" onClick={() => void loadDashboard()} disabled={refreshing}>
            <span aria-hidden="true">↻</span> {refreshing ? 'Refreshing' : 'Refresh data'}
          </button>
          <button className="button button-primary" type="button" onClick={beginNewDam}>
            <span aria-hidden="true">＋</span> Add dam
          </button>
        </div>
      </section>

      {loading && <div className="notice notice-info" role="status">Loading monitoring data from the open API…</div>}
      {error && <div className="notice notice-error" role="alert"><strong>Connection issue</strong><span>{error}</span></div>}

      {dams.length === 0 && !loading && (
        <section className="empty-state card" role="status" aria-live="polite">
          <div className="empty-state-icon" aria-hidden="true">◇</div>
          <p className="eyebrow">No dam connected</p>
          <h2>Add a controller to begin monitoring</h2>
          <p className="empty-state-copy">
            All values, alerts, and gate controls are read live from your configured dam controller.
            The dashboard is empty until you add at least one controller endpoint in <strong>Dam settings</strong>.
            Nothing on this page is mock data — every reading you see comes from a real controller polled by the server worker.
          </p>
          <ul className="empty-state-list">
            <li>Water level, gate, mode, and connection state are <strong>—</strong> until a dam is configured.</li>
            <li>Alerts and audit events are <strong>empty</strong> until the worker records a real sample.</li>
            <li>Gate controls are <strong>disabled</strong> until a reachable controller is added.</li>
          </ul>
          <div className="empty-state-actions">
            <button className="button button-primary" type="button" onClick={beginNewDam}>
              <span aria-hidden="true">＋</span> Add your first dam
            </button>
            <button className="button button-secondary" type="button" onClick={() => void loadDashboard()} disabled={refreshing}>
              <span aria-hidden="true">↻</span> {refreshing ? 'Refreshing' : 'Re-check'}
            </button>
          </div>
          <p className="empty-state-footnote">
            Live data updates every 5 seconds once a controller is configured.
          </p>
        </section>
      )}

      <div className="dashboard-layout">
        <div className="main-column">
          <div className="overview-grid">
            <WaterGauge
              level={status?.waterLevel ?? null}
              thresholds={status?.thresholds ?? []}
              riskLabel={riskLabel}
              connectionState={connectionState}
            />
            <section className="card status-panel" aria-labelledby="status-title">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">Operational state</p>
                  <h2 id="status-title">System status</h2>
                </div>
                <span className={`state-pill ${connectionState}`}><span className="state-dot" aria-hidden="true" />{connectionState}</span>
              </div>
              <div className="status-grid">
                <StatusCard label="Gate" value={displayState(gateState)} detail="Latest confirmed state" tone={gateState === 'unknown' ? 'muted' : 'default'} icon="▣" />
                <StatusCard label="Mode" value={displayState(mode)} detail="Controller operating mode" tone={mode === 'automatic' ? 'success' : mode === 'manual' ? 'warning' : 'muted'} icon="◌" />
                <StatusCard label="Connection" value={displayState(connectionState)} detail={selectedDam?.lastError ?? 'Polling through server'} tone={connectionState === 'online' ? 'success' : connectionState === 'offline' ? 'critical' : 'muted'} icon="⌁" />
                <StatusCard label="Thresholds" value={thresholdState ? `${thresholdState.threshold}%` : 'Clear'} detail={thresholdState?.label ?? 'No active threshold'} tone={thresholdState?.severity === 'critical' ? 'critical' : thresholdState ? 'warning' : 'success'} icon="△" />
              </div>
              <div className="status-footnote">
                <span>Received {formatTimestamp(statusTimestamp)}</span>
                <span>Observed {formatTimestamp(status?.observedAt)}</span>
              </div>
            </section>
          </div>

          <section className="metrics-strip" aria-label="24 hour statistics">
            <div><span>Average level</span><strong>{averageLevel}</strong></div>
            <div><span>Range</span><strong>{stats.minimumLevel === null || stats.maximumLevel === null ? '—' : `${stats.minimumLevel}% – ${stats.maximumLevel}%`}</strong></div>
            <div><span>Samples</span><strong>{stats.sampleCount}</strong></div>
            <div><span>Online time</span><strong>{onlinePercent}</strong></div>
          </section>

          <WaterlineChart points={history.points} />

          <section className="card timeline-card" aria-labelledby="timeline-title">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Audit trail</p>
                <h2 id="timeline-title">Recent operational details</h2>
              </div>
              <span className="small-muted">Local time</span>
            </div>
            <div className="timeline-list">
              <div className="timeline-row"><span className="timeline-marker blue" /><div><strong>Last successful sample</strong><span>{formatTimestamp(selectedDam?.lastSuccessAt)}</span></div><b>{selectedDam?.lastStatus?.waterLevel === undefined ? '—' : `${selectedDam.lastStatus.waterLevel}%`}</b></div>
              <div className="timeline-row"><span className="timeline-marker amber" /><div><strong>Last controller failure</strong><span>{formatTimestamp(selectedDam?.lastFailureAt, 'No recorded failures')}</span></div><b>{selectedDam?.lastFailureAt ? 'Review' : 'Clear'}</b></div>
              <div className="timeline-row"><span className="timeline-marker slate" /><div><strong>Offline gaps in period</strong><span>{history.offlineGaps.length === 0 ? 'No offline gap recorded' : `${history.offlineGaps.length} gap(s) recorded`}</span></div><b>{history.offlineGaps.length}</b></div>
            </div>
          </section>
        </div>

        <aside className="side-column">
          <AlertFeed events={events} />

          <section className="card control-card" id="controls" aria-labelledby="controls-title">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Command center</p>
                <h2 id="controls-title">Gate controls</h2>
              </div>
              <span className="lock-label"><span aria-hidden="true">✓</span> Audited</span>
            </div>
            <p className="card-copy">Commands are sent by the server. Open and close require explicit confirmation and a follow-up status read.</p>
            <div className="control-mode">
              <span>Current mode</span>
              <strong>{displayState(mode)}</strong>
            </div>
            <div className="control-buttons">
              <button className="button button-control button-open" type="button" onClick={() => void handleControl('open')} disabled={!selectedDam || controlBusy !== null || connectionState !== 'online'}>
                <span aria-hidden="true">↑</span> {controlBusy === 'open' ? 'Sending…' : 'Open gate'}
              </button>
              <button className="button button-control button-close" type="button" onClick={() => void handleControl('close')} disabled={!selectedDam || controlBusy !== null || connectionState !== 'online'}>
                <span aria-hidden="true">↓</span> {controlBusy === 'close' ? 'Sending…' : 'Close gate'}
              </button>
              <button className="button button-secondary button-auto" type="button" onClick={() => void handleControl('automatic')} disabled={!selectedDam || controlBusy !== null || connectionState !== 'online'}>
                <span aria-hidden="true">↺</span> {controlBusy === 'automatic' ? 'Selecting…' : 'Select automatic mode'}
              </button>
            </div>
            {controlResult && (
              <div className={`command-result ${controlResult.command.confirmationStatus}`} role="status">
                <strong>{displayState(controlResult.command.confirmationStatus)}</strong>
                <span>{controlResult.command.message}</span>
                {controlResult.command.confirmationStatus === 'transmitted_unconfirmed' && <small>Transmission accepted; physical state still needs confirmation.</small>}
              </div>
            )}
          </section>

          <section className="card test-card" aria-labelledby="test-title">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Diagnostics</p>
                <h2 id="test-title">Read-only controller test</h2>
              </div>
              <span className="read-only-label">No commands</span>
            </div>
            <p className="card-copy">Read the current controller status without opening, closing, or changing automatic mode.</p>
            <button className="button button-secondary full-width" type="button" onClick={() => void handleControllerTest()} disabled={!selectedDam || testBusy}>
              {testBusy ? 'Reading status…' : 'Test connection'}
            </button>
            {testResult && <div className="test-result" role="status"><strong>Read at {formatShortTimestamp(testResult.testedAt)}</strong><span>{testResult.status.waterLevel}% water · {displayState(testResult.status.gateState)} gate · {displayState(testResult.status.mode)} mode</span></div>}
          </section>
        </aside>
      </div>

      <section className="card settings-card" id="settings" aria-labelledby="settings-title">
        <div className="section-heading settings-heading">
          <div>
            <p className="eyebrow">Configuration</p>
            <h2 id="settings-title">Dam settings</h2>
            <p className="section-description">Configure the server-side controller connection. Keep this endpoint reachable from the monitoring server.</p>
          </div>
          {selectedDam && !editingNew && <button className="button button-danger-outline" type="button" onClick={() => void handleDelete()} disabled={saving}>Delete dam</button>}
        </div>
        <form className="settings-form" onSubmit={(event) => void handleConfigurationSubmit(event)}>
          <div className="field"><label htmlFor="dam-name">Dam name</label><input id="dam-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Main dam" required /></div>
          <div className="field"><label htmlFor="dam-location">Location</label><input id="dam-location" value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} placeholder="River basin or district" /></div>
          <div className="field field-wide"><label htmlFor="controller-url">Controller URL</label><input id="controller-url" type="url" value={form.controllerUrl} onChange={(event) => setForm({ ...form, controllerUrl: event.target.value })} placeholder="http://controller.local" aria-describedby="controller-help" /><small id="controller-help">The server uses this URL for status and command requests. Credentials and query strings are not accepted.</small></div>
          <label className="toggle-field"><input type="checkbox" checked={form.enabled} onChange={(event) => setForm({ ...form, enabled: event.target.checked })} /><span className="toggle-track" aria-hidden="true" /><span><strong>Enable server polling</strong><small>Poll this controller every four seconds from the worker.</small></span></label>
          <div className="settings-actions"><button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : editingNew ? 'Add dam' : 'Save settings'}</button>{editingNew && <button className="button button-secondary" type="button" onClick={() => { setEditingNew(false); setForm(formFromDam(selectedDam)); }}>Cancel</button>}</div>
        </form>
        {configurationMessage && <p className="inline-success" role="status">{configurationMessage}</p>}
      </section>

      <footer className="app-footer"><span>Damwatch monitoring console</span><span>Open API · Server-side polling · UTC storage / local display</span></footer>
    </main>
  );
}

export { formatTimestamp, riskForStatus };

export const __dashboardContract = {
  apiOnly: true,
  pollIntervalMs: 5000,
  hardwarePolling: 'server-only',
};
