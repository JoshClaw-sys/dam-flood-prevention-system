import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { DamRepository } from '@/lib/damwatch/repository';
import type { DamStatus } from '@/lib/damwatch/types';

const status: DamStatus = {
  waterLevel: 42,
  gateState: 'closed',
  mode: 'automatic',
  connectionState: 'online',
  thresholds: [
    { threshold: 20, label: 'Watch', severity: 'info', active: true },
    { threshold: 40, label: 'Elevated', severity: 'warning', active: true },
    { threshold: 60, label: 'High', severity: 'warning', active: false },
    { threshold: 80, label: 'Critical', severity: 'critical', active: false },
    { threshold: 100, label: 'Maximum', severity: 'critical', active: false },
  ],
  observedAt: '2026-08-27T00:00:00.000Z',
  receivedAt: '2026-08-27T00:00:01.000Z',
};

describe('DamRepository', () => {
  const databases: Database.Database[] = [];
  afterEach(() => {
    for (const database of databases.splice(0)) database.close();
  });

  function createRepository() {
    const database = new Database(':memory:');
    databases.push(database);
    return new DamRepository(database);
  }

  it('creates a disabled default dam with an idempotent seed', () => {
    const repository = createRepository();
    const first = repository.ensureDefaultDam();
    const second = repository.ensureDefaultDam();

    expect(first.id).toBe('main-dam');
    expect(first.enabled).toBe(false);
    expect(repository.listDams()).toHaveLength(1);
    expect(second.id).toBe(first.id);
  });

  it('persists status samples, events, commands, history, and statistics', () => {
    const repository = createRepository();
    const dam = repository.ensureDefaultDam();

    repository.recordSuccess(dam.id, status);
    repository.recordEvent({
      damId: dam.id,
      type: 'threshold',
      threshold: 40,
      severity: 'warning',
      message: 'Water level reached 40%.',
      occurredAt: status.receivedAt,
    });
    const command = repository.recordCommand({
      damId: dam.id,
      action: 'automatic',
      requestedAt: status.receivedAt,
      transportStatus: 'accepted',
      confirmationStatus: 'confirmed',
      message: 'Automatic mode confirmed.',
      verifiedAt: status.receivedAt,
      followUpStatus: status,
    });

    expect(repository.getDam(dam.id)?.lastStatus?.waterLevel).toBe(42);
    expect(repository.listHistory(dam.id, 24).points).toHaveLength(1);
    expect(repository.listEvents(dam.id, 50)[0]?.threshold).toBe(40);
    expect(command.confirmationStatus).toBe('confirmed');
    expect(repository.getStats(dam.id, 24)).toMatchObject({
      sampleCount: 1,
      averageLevel: 42,
      minimumLevel: 42,
      maximumLevel: 42,
    });
  });

  it('keeps read-only operation free of command records', () => {
    const repository = createRepository();
    const dam = repository.ensureDefaultDam();
    repository.recordSuccess(dam.id, status);

    expect(repository.listCommands(dam.id)).toHaveLength(0);
  });

  it('returns the latest worker heartbeat when no worker id is specified', () => {
    const repository = createRepository();
    repository.recordWorkerHeartbeat({
      workerId: 'custom-worker',
      startedAt: '2026-08-27T00:00:00.000Z',
      heartbeatAt: '2026-08-27T00:00:02.000Z',
      phase: 'running',
      lastPollAt: '2026-08-27T00:00:01.000Z',
      lastError: null,
    });

    expect(repository.getWorkerHeartbeat()).toMatchObject({
      workerId: 'custom-worker',
      phase: 'running',
    });
  });
});
