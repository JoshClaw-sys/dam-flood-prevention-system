import { describe, expect, it, vi } from 'vitest';
import { DamwatchService } from '@/lib/damwatch/service';
import type { DamController, DamRecord, DamRepositoryPort } from '@/lib/damwatch/service';
import type { DamStatus } from '@/lib/damwatch/types';

const makeStatus = (overrides: Partial<DamStatus> = {}): DamStatus => ({
  waterLevel: 42,
  gateState: 'closed',
  mode: 'manual',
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
  ...overrides,
});

const dam: DamRecord = {
  id: 'dam-1',
  name: 'North basin',
  location: 'Upper valley',
  controllerUrl: 'http://controller.local',
  enabled: true,
  connectionState: 'online',
  lastSuccessAt: null,
  lastFailureAt: null,
  lastError: null,
  lastStatus: makeStatus(),
  createdAt: '2026-08-27T00:00:00.000Z',
  updatedAt: '2026-08-27T00:00:00.000Z',
};

function makeRepository(): DamRepositoryPort {
  return {
    ensureDefaultDam: vi.fn(() => dam),
    listDams: vi.fn(() => [dam]),
    getDam: vi.fn(() => dam),
    createDam: vi.fn(() => dam),
    updateDam: vi.fn(() => dam),
    deleteDam: vi.fn(),
    recordSuccess: vi.fn(),
    recordFailure: vi.fn(),
    recordEvent: vi.fn(),
    listEvents: vi.fn(() => []),
    listHistory: vi.fn(() => ({ points: [], offlineGaps: [], hours: 24 })),
    getStats: vi.fn(() => ({
      hours: 24,
      sampleCount: 0,
      averageLevel: null,
      minimumLevel: null,
      maximumLevel: null,
      onlinePercent: null,
      thresholdBreaches: 0,
      lastSampleAt: null,
    })),
    recordCommand: vi.fn((input) => ({ id: 1, ...input })),
    listCommands: vi.fn(() => []),
    recordWorkerHeartbeat: vi.fn(),
    getWorkerHeartbeat: vi.fn(() => null),
    close: vi.fn(),
  };
}

function makeController(status: DamStatus): DamController {
  return {
    readStatus: vi.fn(async () => status),
    sendCommand: vi.fn(async () => ({ accepted: true, httpStatus: 200, message: 'accepted' })),
  };
}

describe('DamwatchService', () => {
  it('performs a read-only controller test without sending a command or recording one', async () => {
    const repository = makeRepository();
    const controller = makeController(makeStatus({ gateState: 'open' }));
    const service = new DamwatchService(repository, () => controller);

    const result = await service.testController(dam.id);

    expect(result.status.gateState).toBe('open');
    expect(controller.sendCommand).not.toHaveBeenCalled();
    expect(repository.recordCommand).not.toHaveBeenCalled();
  });

  it('allows a configured but disabled dam to run a read-only controller test', async () => {
    const repository = makeRepository();
    vi.mocked(repository.getDam).mockReturnValue({ ...dam, enabled: false });
    const controller = makeController(makeStatus({ gateState: 'open' }));
    const service = new DamwatchService(repository, () => controller);

    const result = await service.testController(dam.id);

    expect(result.status.gateState).toBe('open');
    expect(controller.readStatus).toHaveBeenCalledTimes(1);
    expect(controller.sendCommand).not.toHaveBeenCalled();
  });

  it('rejects unconfirmed manual open and close actions', async () => {
    const repository = makeRepository();
    const controller = makeController(makeStatus());
    const service = new DamwatchService(repository, () => controller);

    await expect(service.controlDam(dam.id, 'open', false)).rejects.toMatchObject({ code: 'CONFIRMATION_REQUIRED' });
    await expect(service.controlDam(dam.id, 'close', false)).rejects.toMatchObject({ code: 'CONFIRMATION_REQUIRED' });
    expect(controller.sendCommand).not.toHaveBeenCalled();
    expect(repository.recordCommand).toHaveBeenCalledTimes(2);
    expect(repository.recordCommand).toHaveBeenCalledWith(expect.objectContaining({
      action: 'open',
      transportStatus: 'failed',
      confirmationStatus: 'rejected',
    }));
  });

  it('confirms a command only after the follow-up status agrees', async () => {
    const repository = makeRepository();
    const controller: DamController = {
      sendCommand: vi.fn(async () => ({ accepted: true, httpStatus: 200, message: 'accepted' })),
      readStatus: vi.fn()
        .mockResolvedValueOnce(makeStatus({ gateState: 'open', mode: 'manual' }))
        .mockResolvedValueOnce(makeStatus({ gateState: 'open', mode: 'manual' })),
    };
    const service = new DamwatchService(repository, () => controller);

    const result = await service.controlDam(dam.id, 'open', true);

    expect(result.command.confirmationStatus).toBe('confirmed');
    expect(controller.readStatus).toHaveBeenCalledTimes(1);
    expect(repository.recordCommand).toHaveBeenCalledWith(expect.objectContaining({
      confirmationStatus: 'confirmed',
    }));
  });

  it('returns transmitted_unconfirmed when the follow-up disagrees or fails', async () => {
    const repository = makeRepository();
    const controller: DamController = {
      sendCommand: vi.fn(async () => ({ accepted: true, httpStatus: 200, message: 'accepted' })),
      readStatus: vi.fn().mockResolvedValue(makeStatus({ gateState: 'closed', mode: 'manual' })),
    };
    const service = new DamwatchService(repository, () => controller);

    const result = await service.controlDam(dam.id, 'open', true);

    expect(result.command.confirmationStatus).toBe('transmitted_unconfirmed');
    expect(result.command.message).toContain('did not confirm');
  });

  it('allows automatic mode without manual confirmation and verifies the mode', async () => {
    const repository = makeRepository();
    const controller: DamController = {
      sendCommand: vi.fn(async () => ({ accepted: true, httpStatus: 200, message: 'automatic accepted' })),
      readStatus: vi.fn().mockResolvedValue(makeStatus({ mode: 'automatic' })),
    };
    const service = new DamwatchService(repository, () => controller);

    const result = await service.controlDam(dam.id, 'automatic', false);

    expect(result.command.confirmationStatus).toBe('confirmed');
    expect(controller.sendCommand).toHaveBeenCalledWith('automatic');
  });
});
