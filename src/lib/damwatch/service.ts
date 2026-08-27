import { HttpDamController } from './controller-client';
import type {
  ControllerTransportResult,
  DamAction,
  DamCommand,
  DamController,
  DamEvent,
  DamInput,
  DamRecord,
  DamStatus,
  HistoryResponse,
  StatsResponse,
  WorkerHeartbeat,
} from './types';
import type { DamCommandInput, DamEventInput } from './repository';
import { DamNotFoundError, isStatusConfirmed, normalizeDamInput } from './validation';

export type { DamController, DamRecord } from './types';

export interface DamRepositoryPort {
  ensureDefaultDam(): DamRecord;
  listDams(): DamRecord[];
  getDam(damId: string): DamRecord | null;
  createDam(input: Partial<DamInput>, id?: string): DamRecord;
  updateDam(damId: string, input: Partial<DamInput>): DamRecord;
  deleteDam(damId: string): void;
  recordSuccess(damId: string, status: DamStatus): unknown;
  recordFailure(damId: string, error: string, failedAt?: string): void;
  recordEvent(input: DamEventInput): DamEvent;
  listEvents(damId: string, limit?: number): DamEvent[];
  listHistory(damId: string, hours?: number): HistoryResponse;
  getStats(damId: string, hours?: number): StatsResponse;
  recordCommand(input: DamCommandInput): DamCommand;
  listCommands(damId: string, limit?: number): DamCommand[];
  recordWorkerHeartbeat(input: WorkerHeartbeat): void;
  getWorkerHeartbeat(workerId?: string): WorkerHeartbeat | null;
  close(): void;
}

export type DamControllerFactory = (dam: DamRecord) => DamController;

export class DamServiceError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'CONFIRMATION_REQUIRED'
      | 'CONTROLLER_NOT_CONFIGURED'
      | 'DAM_DISABLED'
      | 'CONTROLLER_REJECTED'
      | 'COMMAND_UNCONFIRMED',
    readonly statusCode = 400,
  ) {
    super(message);
    this.name = 'DamServiceError';
  }
}

export interface ControllerTestResult {
  dam: DamRecord;
  status: DamStatus;
  testedAt: string;
}

export interface ControlResult {
  command: DamCommand;
  status: DamStatus | null;
  transport: ControllerTransportResult;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 240) : 'Unknown controller error.';
}

function commandMessage(action: DamAction, confirmed: boolean): string {
  if (confirmed) {
    if (action === 'automatic') return 'Automatic mode confirmed by the controller.';
    return `Gate ${action} confirmed by the controller.`;
  }
  return 'Command was transmitted, but the follow-up status did not confirm the requested state.';
}

export class DamwatchService {
  constructor(
    private readonly repository: DamRepositoryPort,
    private readonly controllerFactory: DamControllerFactory = (dam) => new HttpDamController(dam.controllerUrl),
  ) {}

  listDams(): DamRecord[] {
    const dams = this.repository.listDams();
    return dams.length > 0 ? dams : [this.repository.ensureDefaultDam()];
  }

  getDam(damId: string): DamRecord {
    const dam = this.repository.getDam(damId);
    if (!dam) throw new DamNotFoundError(damId);
    return dam;
  }

  createDam(input: Partial<DamInput>): DamRecord {
    return this.repository.createDam(normalizeDamInput(input));
  }

  updateDam(damId: string, input: Partial<DamInput>): DamRecord {
    this.getDam(damId);
    return this.repository.updateDam(damId, input);
  }

  deleteDam(damId: string): void {
    this.getDam(damId);
    this.repository.deleteDam(damId);
  }

  async testController(damId: string): Promise<ControllerTestResult> {
    const dam = this.getDam(damId);
    const controller = this.requireConfiguredController(dam);
    const testedAt = new Date().toISOString();
    const status = await controller.readStatus();
    return { dam: this.getDam(damId), status, testedAt };
  }

  async controlDam(damId: string, action: DamAction, confirm: boolean): Promise<ControlResult> {
    const dam = this.getDam(damId);
    if ((action === 'open' || action === 'close') && confirm !== true) {
      this.repository.recordCommand({
        damId,
        action,
        requestedAt: new Date().toISOString(),
        transportStatus: 'failed',
        confirmationStatus: 'rejected',
        message: `Manual ${action} requires explicit confirmation.`,
        verifiedAt: null,
        followUpStatus: null,
      });
      throw new DamServiceError(
        `Manual ${action} requires explicit confirmation.`,
        'CONFIRMATION_REQUIRED',
        400,
      );
    }
    const controller = this.requireController(dam);
    const requestedAt = new Date().toISOString();
    let transport: ControllerTransportResult;

    try {
      transport = await controller.sendCommand(action);
    } catch (error) {
      const message = `Controller command failed: ${errorMessage(error)}`;
      const command = this.repository.recordCommand({
        damId,
        action,
        requestedAt,
        transportStatus: 'failed',
        confirmationStatus: 'failed',
        message,
        verifiedAt: null,
        followUpStatus: null,
      });
      return {
        command,
        status: null,
        transport: { accepted: false, httpStatus: null, message },
      };
    }

    if (!transport.accepted) {
      const message = transport.message || 'Controller rejected the command.';
      const command = this.repository.recordCommand({
        damId,
        action,
        requestedAt,
        transportStatus: 'failed',
        confirmationStatus: 'rejected',
        message,
        verifiedAt: null,
        followUpStatus: null,
      });
      return { command, status: null, transport };
    }

    let followUpStatus: DamStatus | null = null;
    let confirmationStatus: DamCommand['confirmationStatus'] = 'transmitted_unconfirmed';
    let message = commandMessage(action, false);
    let verifiedAt: string | null = null;

    try {
      followUpStatus = await controller.readStatus();
      this.repository.recordSuccess(damId, followUpStatus);
      if (isStatusConfirmed(followUpStatus, action)) {
        confirmationStatus = 'confirmed';
        verifiedAt = followUpStatus.receivedAt;
        message = commandMessage(action, true);
      }
    } catch (error) {
      message = `Command was transmitted, but the follow-up status did not confirm the requested state: ${errorMessage(error)}`;
    }

    const command = this.repository.recordCommand({
      damId,
      action,
      requestedAt,
      transportStatus: 'accepted',
      confirmationStatus,
      message,
      verifiedAt,
      followUpStatus,
    });
    return { command, status: followUpStatus, transport };
  }

  history(damId: string, hours?: number): HistoryResponse {
    this.getDam(damId);
    return this.repository.listHistory(damId, hours);
  }

  events(damId: string, limit?: number): DamEvent[] {
    this.getDam(damId);
    return this.repository.listEvents(damId, limit);
  }

  stats(damId: string, hours?: number): StatsResponse {
    this.getDam(damId);
    return this.repository.getStats(damId, hours);
  }

  commands(damId: string, limit?: number): DamCommand[] {
    this.getDam(damId);
    return this.repository.listCommands(damId, limit);
  }

  private requireController(dam: DamRecord): DamController {
    if (!dam.enabled) {
      throw new DamServiceError('Enable this dam before connecting to its controller.', 'DAM_DISABLED', 409);
    }
    return this.requireConfiguredController(dam);
  }

  private requireConfiguredController(dam: DamRecord): DamController {
    if (!dam.controllerUrl) {
      throw new DamServiceError('Configure a controller URL before connecting to this dam.', 'CONTROLLER_NOT_CONFIGURED', 422);
    }
    return this.controllerFactory(dam);
  }
}
