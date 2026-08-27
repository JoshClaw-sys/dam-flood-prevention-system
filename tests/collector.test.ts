import { describe, expect, it, vi } from 'vitest';
import { PollingWorker } from '@/lib/damwatch/collector';
import type { DamController, DamRecord, DamRepositoryPort } from '@/lib/damwatch/service';
import type { DamStatus } from '@/lib/damwatch/types';

const status: DamStatus = {
  waterLevel: 82,
  gateState: 'closed',
  mode: 'automatic',
  connectionState: 'online',
  thresholds: [
    { threshold: 20, label: 'Watch', severity: 'info', active: true },
    { threshold: 40, label: 'Elevated', severity: 'warning', active: true },
    { threshold: 60, label: 'High', severity: 'warning', active: true },
    { threshold: 80, label: 'Critical', severity: 'critical', active: true },
    { threshold: 100, label: 'Maximum', severity: 'critical', active: false },
  ],
  observedAt: '2026-08-27T00:00:00.000Z',
  receivedAt: '2026-08-27T00:00:01.000Z',
};

const dam: DamRecord = {
  id: 'dam-1', name: 'North basin', location: '', controllerUrl: 'http://controller.local',
  enabled: true, connectionState: 'unknown', lastSuccessAt: null, lastFailureAt: null,
  lastError: null, lastStatus: null, createdAt: status.receivedAt, updatedAt: status.receivedAt,
};

function repository(): DamRepositoryPort {
  return {
    ensureDefaultDam: vi.fn(() => dam), listDams: vi.fn(() => [dam]), getDam: vi.fn(() => dam),
    createDam: vi.fn(() => dam), updateDam: vi.fn(() => dam), deleteDam: vi.fn(),
    recordSuccess: vi.fn(), recordFailure: vi.fn(), recordEvent: vi.fn(), listEvents: vi.fn(() => []),
    listHistory: vi.fn(() => ({ points: [], offlineGaps: [], hours: 24 })), getStats: vi.fn(() => ({
      hours: 24, sampleCount: 0, averageLevel: null, minimumLevel: null, maximumLevel: null,
      onlinePercent: null, thresholdBreaches: 0, lastSampleAt: null,
    })), recordCommand: vi.fn(), listCommands: vi.fn(() => []),
    recordWorkerHeartbeat: vi.fn(), getWorkerHeartbeat: vi.fn(() => null), close: vi.fn(),
  };
}

describe('PollingWorker', () => {
  it('polls enabled dams, records threshold events, and updates its heartbeat', async () => {
    const repo = repository();
    const controller: DamController = { readStatus: vi.fn(async () => status), sendCommand: vi.fn() };
    const worker = new PollingWorker(repo, () => controller, { workerId: 'test-worker', intervalMs: 4000 });

    const result = await worker.tick();

    expect(result).toMatchObject({ inspected: 1, succeeded: 1, failed: 0 });
    expect(repo.recordSuccess).toHaveBeenCalledWith(dam.id, status);
    expect(repo.recordEvent).toHaveBeenCalledWith(expect.objectContaining({ threshold: 80 }));
    expect(repo.recordWorkerHeartbeat).toHaveBeenCalled();
    expect(controller.sendCommand).not.toHaveBeenCalled();
  });

  it('does not overlap a second poll for the same dam while one is in flight', async () => {
    const repo = repository();
    let release!: () => void;
    const pending = new Promise<DamStatus>((resolve) => { release = () => resolve(status); });
    const controller: DamController = { readStatus: vi.fn(() => pending), sendCommand: vi.fn() };
    const worker = new PollingWorker(repo, () => controller, { workerId: 'test-worker', intervalMs: 4000 });

    const first = worker.tick();
    const second = await worker.tick();
    release();
    await first;

    expect(second.skipped).toBe(1);
    expect(controller.readStatus).toHaveBeenCalledTimes(1);
  });
});
