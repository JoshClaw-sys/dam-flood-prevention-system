import type Database from 'better-sqlite3';
import type {
  DamCommand,
  DamEvent,
  DamInput,
  DamMode,
  DamRecord,
  DamSample,
  DamStatus,
  GateState,
  HistoryResponse,
  StatsResponse,
  ThresholdSeverity,
  WorkerHeartbeat,
} from './types';
import { SCHEMA_SQL } from './database';
import { normalizeDamInput } from './validation';

export interface DamCommandInput {
  damId: string;
  action: 'open' | 'close' | 'automatic';
  requestedAt: string;
  transportStatus: 'accepted' | 'failed';
  confirmationStatus: 'confirmed' | 'transmitted_unconfirmed' | 'failed' | 'rejected';
  message: string;
  verifiedAt: string | null;
  followUpStatus: DamStatus | null;
}

export interface DamEventInput {
  damId: string;
  type: DamEvent['type'];
  threshold: number | null;
  severity: ThresholdSeverity;
  message: string;
  occurredAt: string;
  resolvedAt?: string | null;
}

interface DamRow {
  id: string;
  name: string;
  location: string;
  controller_url: string;
  enabled: number;
  connection_state: DamRecord['connectionState'];
  last_success_at: string | null;
  last_failure_at: string | null;
  last_error: string | null;
  last_status_json: string | null;
  created_at: string;
  updated_at: string;
}

interface SampleRow {
  id: number;
  dam_id: string;
  water_level: number;
  gate_state: GateState;
  mode: DamMode;
  observed_at: string;
  received_at: string;
}

interface EventRow {
  id: number;
  dam_id: string;
  type: DamEvent['type'];
  threshold: number | null;
  severity: ThresholdSeverity;
  message: string;
  occurred_at: string;
  resolved_at: string | null;
}

function jsonParse<T>(value: string | null): T | null {
  if (!value) return null;
  try { return JSON.parse(value) as T; } catch { return null; }
}

function toDam(row: DamRow): DamRecord {
  return {
    id: row.id,
    name: row.name,
    location: row.location,
    controllerUrl: row.controller_url,
    enabled: row.enabled === 1,
    connectionState: row.connection_state,
    lastSuccessAt: row.last_success_at,
    lastFailureAt: row.last_failure_at,
    lastError: row.last_error,
    lastStatus: jsonParse<DamStatus>(row.last_status_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toEvent(row: EventRow): DamEvent {
  return {
    id: row.id,
    damId: row.dam_id,
    type: row.type,
    threshold: row.threshold,
    severity: row.severity,
    message: row.message,
    occurredAt: row.occurred_at,
    resolvedAt: row.resolved_at,
  };
}

export class DamRepository {
  constructor(private readonly database: Database.Database) {
    this.database.exec(SCHEMA_SQL);
  }

  ensureDefaultDam(): DamRecord {
    const existing = this.database.prepare('SELECT * FROM dams ORDER BY created_at ASC LIMIT 1').get() as DamRow | undefined;
    if (existing) return toDam(existing);
    const now = new Date().toISOString();
    this.database.prepare(`
      INSERT INTO dams (id, name, location, controller_url, enabled, connection_state, created_at, updated_at)
      VALUES (@id, @name, @location, @controller_url, 0, 'unknown', @created_at, @updated_at)
    `).run({
      id: 'main-dam', name: 'Main dam', location: '', controller_url: '', created_at: now, updated_at: now,
    });
    return this.getDam('main-dam')!;
  }

  listDams(): DamRecord[] {
    return (this.database.prepare('SELECT * FROM dams ORDER BY created_at ASC').all() as DamRow[]).map(toDam);
  }

  getDam(damId: string): DamRecord | null {
    const row = this.database.prepare('SELECT * FROM dams WHERE id = ?').get(damId) as DamRow | undefined;
    return row ? toDam(row) : null;
  }

  createDam(input: Partial<DamInput>, id = crypto.randomUUID()): DamRecord {
    const normalized = normalizeDamInput(input);
    const now = new Date().toISOString();
    this.database.prepare(`
      INSERT INTO dams (id, name, location, controller_url, enabled, connection_state, created_at, updated_at)
      VALUES (@id, @name, @location, @controller_url, @enabled, 'unknown', @created_at, @updated_at)
    `).run({
      id, name: normalized.name, location: normalized.location, controller_url: normalized.controllerUrl,
      enabled: normalized.enabled ? 1 : 0, created_at: now, updated_at: now,
    });
    return this.getDam(id)!;
  }

  updateDam(damId: string, input: Partial<DamInput>): DamRecord {
    const current = this.getDam(damId);
    if (!current) throw new Error(`Dam not found: ${damId}`);
    const normalized = normalizeDamInput({
      name: input.name ?? current.name,
      location: input.location ?? current.location,
      controllerUrl: input.controllerUrl ?? current.controllerUrl,
      enabled: input.enabled ?? current.enabled,
    });
    const now = new Date().toISOString();
    this.database.prepare(`
      UPDATE dams SET name=@name, location=@location, controller_url=@controller_url,
        enabled=@enabled, updated_at=@updated_at WHERE id=@id
    `).run({
      id: damId, name: normalized.name, location: normalized.location, controller_url: normalized.controllerUrl,
      enabled: normalized.enabled ? 1 : 0, updated_at: now,
    });
    return this.getDam(damId)!;
  }

  deleteDam(damId: string): void {
    this.database.prepare('DELETE FROM dams WHERE id = ?').run(damId);
  }

  recordSuccess(damId: string, status: DamStatus): DamSample {
    const sample = this.database.prepare(`
      INSERT INTO samples (dam_id, water_level, gate_state, mode, observed_at, received_at)
      VALUES (@dam_id, @water_level, @gate_state, @mode, @observed_at, @received_at)
      RETURNING id, dam_id, water_level, gate_state, mode, observed_at, received_at
    `).get({
      dam_id: damId, water_level: status.waterLevel, gate_state: status.gateState, mode: status.mode,
      observed_at: status.observedAt, received_at: status.receivedAt,
    }) as SampleRow;
    this.database.prepare(`
      UPDATE dams SET connection_state='online', last_success_at=@at, last_error=NULL,
        last_status_json=@status, updated_at=@at WHERE id=@damId
    `).run({ damId, at: status.receivedAt, status: JSON.stringify(status) });
    return {
      id: sample.id, damId: sample.dam_id, waterLevel: sample.water_level, gateState: sample.gate_state,
      mode: sample.mode, observedAt: sample.observed_at, receivedAt: sample.received_at,
    };
  }

  recordFailure(damId: string, error: string, failedAt = new Date().toISOString()): void {
    const safeError = error.slice(0, 240);
    this.database.prepare(`
      UPDATE dams SET connection_state='offline', last_failure_at=@at, last_error=@error, updated_at=@at
      WHERE id=@damId
    `).run({ damId, at: failedAt, error: safeError });
  }

  recordEvent(input: DamEventInput): DamEvent {
    const result = this.database.prepare(`
      INSERT INTO events (dam_id, type, threshold, severity, message, occurred_at, resolved_at)
      VALUES (@damId, @type, @threshold, @severity, @message, @occurredAt, @resolvedAt)
    `).run({
      damId: input.damId, type: input.type, threshold: input.threshold, severity: input.severity,
      message: input.message.slice(0, 300), occurredAt: input.occurredAt, resolvedAt: input.resolvedAt ?? null,
    });
    const row = this.database.prepare('SELECT * FROM events WHERE id = ?').get(result.lastInsertRowid) as EventRow;
    return toEvent(row);
  }

  listEvents(damId: string, limit = 50): DamEvent[] {
    const rows = this.database.prepare(`
      SELECT * FROM events WHERE dam_id = ? ORDER BY occurred_at DESC, id DESC LIMIT ?
    `).all(damId, Math.max(1, Math.min(limit, 200))) as EventRow[];
    return rows.map(toEvent);
  }

  listHistory(damId: string, hours = 24): HistoryResponse {
    const normalizedHours = Math.max(1, Math.min(Math.floor(hours), 720));
    const cutoff = new Date(Date.now() - normalizedHours * 60 * 60 * 1000).toISOString();
    const samples = this.database.prepare(`
      SELECT * FROM samples WHERE dam_id = ? AND received_at >= ? ORDER BY received_at ASC, id ASC
    `).all(damId, cutoff) as SampleRow[];
    const events = this.database.prepare(`
      SELECT * FROM events WHERE dam_id = ? AND type IN ('offline', 'online')
        AND occurred_at >= ? ORDER BY occurred_at ASC, id ASC
    `).all(damId, cutoff) as EventRow[];
    const points = samples.map((sample) => ({
      timestamp: sample.received_at,
      waterLevel: sample.water_level,
      gateState: sample.gate_state,
      mode: sample.mode,
      isOffline: false,
    }));
    const offlineGaps: HistoryResponse['offlineGaps'] = [];
    let openGap: HistoryResponse['offlineGaps'][number] | null = null;
    for (const event of events) {
      if (event.type === 'offline' && !openGap) {
        openGap = { startedAt: event.occurred_at, endedAt: null };
        offlineGaps.push(openGap);
      }
      if (event.type === 'online' && openGap) {
        openGap.endedAt = event.occurred_at;
        openGap = null;
      }
    }
    return { points, offlineGaps, hours: normalizedHours };
  }

  getStats(damId: string, hours = 24): StatsResponse {
    const normalizedHours = Math.max(1, Math.min(Math.floor(hours), 720));
    const cutoff = new Date(Date.now() - normalizedHours * 60 * 60 * 1000).toISOString();
    const row = this.database.prepare(`
      SELECT COUNT(*) AS sample_count, AVG(water_level) AS average_level,
        MIN(water_level) AS minimum_level, MAX(water_level) AS maximum_level,
        MAX(received_at) AS last_sample_at
      FROM samples WHERE dam_id = ? AND received_at >= ?
    `).get(damId, cutoff) as {
      sample_count: number; average_level: number | null; minimum_level: number | null;
      maximum_level: number | null; last_sample_at: string | null;
    };
    const thresholdBreaches = this.database.prepare(`
      SELECT COUNT(*) AS count FROM samples WHERE dam_id = ? AND received_at >= ? AND water_level >= 80
    `).get(damId, cutoff) as { count: number };
    const eventCount = this.database.prepare(`
      SELECT COUNT(*) AS count FROM events WHERE dam_id = ? AND occurred_at >= ? AND type IN ('online', 'offline')
    `).get(damId, cutoff) as { count: number };
    const offlineCount = this.database.prepare(`
      SELECT COUNT(*) AS count FROM events WHERE dam_id = ? AND occurred_at >= ? AND type = 'offline'
    `).get(damId, cutoff) as { count: number };
    const onlinePercent = eventCount.count === 0 ? null : Math.max(0, ((eventCount.count - offlineCount.count) / eventCount.count) * 100);
    return {
      hours: normalizedHours,
      sampleCount: row.sample_count,
      averageLevel: row.average_level === null ? null : Math.round(row.average_level * 100) / 100,
      minimumLevel: row.minimum_level,
      maximumLevel: row.maximum_level,
      onlinePercent: onlinePercent === null ? null : Math.round(onlinePercent * 10) / 10,
      thresholdBreaches: thresholdBreaches.count,
      lastSampleAt: row.last_sample_at,
    };
  }

  recordCommand(input: DamCommandInput): DamCommand {
    const result = this.database.prepare(`
      INSERT INTO commands (dam_id, action, requested_at, transport_status, confirmation_status,
        message, verified_at, follow_up_status_json)
      VALUES (@damId, @action, @requestedAt, @transportStatus, @confirmationStatus,
        @message, @verifiedAt, @followUpStatusJson)
    `).run({
      damId: input.damId, action: input.action, requestedAt: input.requestedAt,
      transportStatus: input.transportStatus, confirmationStatus: input.confirmationStatus,
      message: input.message.slice(0, 300), verifiedAt: input.verifiedAt,
      followUpStatusJson: input.followUpStatus ? JSON.stringify(input.followUpStatus) : null,
    });
    return {
      id: Number(result.lastInsertRowid), damId: input.damId, action: input.action,
      requestedAt: input.requestedAt, transportStatus: input.transportStatus,
      confirmationStatus: input.confirmationStatus, message: input.message,
      verifiedAt: input.verifiedAt, followUpStatus: input.followUpStatus,
    };
  }

  listCommands(damId: string, limit = 50): DamCommand[] {
    const rows = this.database.prepare(`
      SELECT * FROM commands WHERE dam_id = ? ORDER BY requested_at DESC, id DESC LIMIT ?
    `).all(damId, Math.max(1, Math.min(limit, 200))) as Array<{
      id: number; dam_id: string; action: DamCommand['action']; requested_at: string;
      transport_status: DamCommand['transportStatus']; confirmation_status: DamCommand['confirmationStatus'];
      message: string; verified_at: string | null; follow_up_status_json: string | null;
    }>;
    return rows.map((row) => ({
      id: row.id, damId: row.dam_id, action: row.action, requestedAt: row.requested_at,
      transportStatus: row.transport_status, confirmationStatus: row.confirmation_status,
      message: row.message, verifiedAt: row.verified_at,
      followUpStatus: jsonParse<DamStatus>(row.follow_up_status_json),
    }));
  }

  recordWorkerHeartbeat(input: WorkerHeartbeat): void {
    this.database.prepare(`
      INSERT INTO worker_heartbeats (worker_id, started_at, heartbeat_at, phase, last_poll_at, last_error)
      VALUES (@workerId, @startedAt, @heartbeatAt, @phase, @lastPollAt, @lastError)
      ON CONFLICT(worker_id) DO UPDATE SET started_at=excluded.started_at,
        heartbeat_at=excluded.heartbeat_at, phase=excluded.phase,
        last_poll_at=excluded.last_poll_at, last_error=excluded.last_error
    `).run(input);
  }

  getWorkerHeartbeat(workerId?: string): WorkerHeartbeat | null {
    const row = workerId === undefined
      ? this.database.prepare('SELECT * FROM worker_heartbeats ORDER BY heartbeat_at DESC LIMIT 1').get()
      : this.database.prepare('SELECT * FROM worker_heartbeats WHERE worker_id = ?').get(workerId) as unknown;
    const typedRow = row as {
      worker_id: string; started_at: string | null; heartbeat_at: string | null; phase: WorkerHeartbeat['phase'];
      last_poll_at: string | null; last_error: string | null;
    } | undefined;
    if (!typedRow) return null;
    return {
      workerId: typedRow.worker_id, startedAt: typedRow.started_at, heartbeatAt: typedRow.heartbeat_at,
      phase: typedRow.phase, lastPollAt: typedRow.last_poll_at, lastError: typedRow.last_error,
    };
  }

  close(): void {
    if (this.database.open) this.database.close();
  }
}
