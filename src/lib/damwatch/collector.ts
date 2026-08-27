import type { DamController, DamRecord, DamStatus, ThresholdSeverity, WorkerHeartbeat } from './types';
import type { DamControllerFactory, DamRepositoryPort } from './service';

export interface PollingWorkerOptions {
  workerId?: string;
  intervalMs?: number;
}

export interface PollResult {
  inspected: number;
  succeeded: number;
  failed: number;
  skipped: number;
}

const severityLabel: Record<ThresholdSeverity, string> = {
  info: 'watch',
  warning: 'warning',
  critical: 'critical',
};

function safeError(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 240) : 'Unknown controller error.';
}

export class PollingWorker {
  private readonly workerId: string;
  private readonly intervalMs: number;
  private readonly inFlight = new Set<string>();
  private readonly activeThresholds = new Map<string, Set<number>>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly startedAt = new Date().toISOString();
  private lastError: string | null = null;

  constructor(
    private readonly repository: DamRepositoryPort,
    private readonly controllerFactory: DamControllerFactory,
    options: PollingWorkerOptions = {},
  ) {
    this.workerId = options.workerId ?? process.env.WORKER_ID ?? 'damwatch-worker';
    this.intervalMs = Math.max(1000, options.intervalMs ?? Number(process.env.POLL_INTERVAL_MS ?? 4000));
  }

  start(): void {
    if (this.timer) return;
    this.writeHeartbeat('running');
    void this.tick();
    this.timer = setInterval(() => { void this.tick(); }, this.intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.writeHeartbeat('stopping');
    this.writeHeartbeat('stopped');
  }

  async tick(): Promise<PollResult> {
    const dams = this.repository.listDams().filter((dam) => dam.enabled);
    const result: PollResult = { inspected: dams.length, succeeded: 0, failed: 0, skipped: 0 };
    const jobs: Promise<void>[] = [];

    for (const dam of dams) {
      if (this.inFlight.has(dam.id)) {
        result.skipped += 1;
        continue;
      }
      this.inFlight.add(dam.id);
      jobs.push(this.pollDam(dam).then((succeeded) => {
        if (succeeded) result.succeeded += 1;
        else result.failed += 1;
      }).finally(() => {
        this.inFlight.delete(dam.id);
      }));
    }

    this.writeHeartbeat('running', new Date().toISOString());
    await Promise.all(jobs);
    this.writeHeartbeat('running', new Date().toISOString());
    return result;
  }

  private async pollDam(dam: DamRecord): Promise<boolean> {
    const polledAt = new Date().toISOString();
    try {
      const controller = this.controllerFactory(dam);
      const status = await controller.readStatus();
      this.repository.recordSuccess(dam.id, status);
      this.recordConnectionTransition(dam, status, true);
      this.recordThresholdTransitions(dam, status);
      this.lastError = null;
      this.writeHeartbeat('running', polledAt);
      return true;
    } catch (error) {
      const message = safeError(error);
      this.repository.recordFailure(dam.id, message, polledAt);
      if (dam.connectionState !== 'offline') {
        this.repository.recordEvent({
          damId: dam.id,
          type: 'offline',
          threshold: null,
          severity: 'critical',
          message: `Controller offline: ${message}`,
          occurredAt: polledAt,
          resolvedAt: null,
        });
      }
      this.lastError = message;
      this.writeHeartbeat('error', polledAt);
      return false;
    }
  }

  private recordConnectionTransition(dam: DamRecord, status: DamStatus, success: boolean): void {
    if (success && dam.connectionState === 'offline') {
      this.repository.recordEvent({
        damId: dam.id,
        type: 'online',
        threshold: null,
        severity: 'info',
        message: 'Controller connection restored.',
        occurredAt: status.receivedAt,
        resolvedAt: null,
      });
    }
  }

  private recordThresholdTransitions(dam: DamRecord, status: DamStatus): void {
    const previous = this.activeThresholds.get(dam.id) ?? new Set<number>();
    const current = new Set(status.thresholds.filter((marker) => marker.active).map((marker) => marker.threshold));
    for (const marker of status.thresholds) {
      if (!marker.active || previous.has(marker.threshold)) continue;
      this.repository.recordEvent({
        damId: dam.id,
        type: 'threshold',
        threshold: marker.threshold,
        severity: marker.severity,
        message: `Water level reached the ${severityLabel[marker.severity]} threshold at ${marker.threshold}%.`,
        occurredAt: status.receivedAt,
        resolvedAt: null,
      });
    }
    this.activeThresholds.set(dam.id, current);
  }

  private writeHeartbeat(phase: WorkerHeartbeat['phase'], lastPollAt: string | null = null): void {
    this.repository.recordWorkerHeartbeat({
      workerId: this.workerId,
      startedAt: this.startedAt,
      heartbeatAt: new Date().toISOString(),
      phase,
      lastPollAt,
      lastError: this.lastError,
    });
  }
}
