export type GateState = 'open' | 'closed' | 'unknown';
export type DamMode = 'automatic' | 'manual' | 'unknown';
export type ConnectionState = 'online' | 'offline' | 'unknown';
export type ThresholdSeverity = 'info' | 'warning' | 'critical';
export type DamAction = 'open' | 'close' | 'automatic';
export type CommandStatus = 'confirmed' | 'transmitted_unconfirmed' | 'failed' | 'rejected';

export interface ThresholdMarker {
  threshold: number;
  label: string;
  severity: ThresholdSeverity;
  active: boolean;
}

export interface DamStatus {
  waterLevel: number;
  gateState: GateState;
  mode: DamMode;
  connectionState: ConnectionState;
  thresholds: ThresholdMarker[];
  observedAt: string;
  receivedAt: string;
}

export interface DamRecord {
  id: string;
  name: string;
  location: string;
  controllerUrl: string;
  enabled: boolean;
  connectionState: ConnectionState;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastError: string | null;
  lastStatus: DamStatus | null;
  createdAt: string;
  updatedAt: string;
}

export interface DamInput {
  name: string;
  location: string;
  controllerUrl: string;
  enabled: boolean;
}

export interface ControllerTransportResult {
  accepted: boolean;
  httpStatus: number | null;
  message: string;
}

export interface DamController {
  readStatus(): Promise<DamStatus>;
  sendCommand(action: DamAction): Promise<ControllerTransportResult>;
}

export interface DamSample {
  id: number;
  damId: string;
  waterLevel: number;
  gateState: GateState;
  mode: DamMode;
  observedAt: string;
  receivedAt: string;
}

export interface DamEvent {
  id: number;
  damId: string;
  type: 'threshold' | 'offline' | 'online' | 'system';
  threshold: number | null;
  severity: ThresholdSeverity;
  message: string;
  occurredAt: string;
  resolvedAt: string | null;
}

export interface DamCommand {
  id: number;
  damId: string;
  action: DamAction;
  requestedAt: string;
  transportStatus: 'accepted' | 'failed';
  confirmationStatus: CommandStatus;
  message: string;
  verifiedAt: string | null;
  followUpStatus: DamStatus | null;
}

export interface HistoryPoint {
  timestamp: string;
  waterLevel: number | null;
  gateState: GateState | null;
  mode: DamMode | null;
  isOffline: boolean;
}

export interface OfflineGap {
  startedAt: string;
  endedAt: string | null;
}

export interface HistoryResponse {
  points: HistoryPoint[];
  offlineGaps: OfflineGap[];
  hours: number;
}

export interface StatsResponse {
  hours: number;
  sampleCount: number;
  averageLevel: number | null;
  minimumLevel: number | null;
  maximumLevel: number | null;
  onlinePercent: number | null;
  thresholdBreaches: number;
  lastSampleAt: string | null;
}

export interface WorkerHeartbeat {
  workerId: string;
  startedAt: string | null;
  heartbeatAt: string | null;
  phase: 'starting' | 'running' | 'stopping' | 'stopped' | 'error' | 'unknown';
  lastPollAt: string | null;
  lastError: string | null;
}

export interface DamDetail {
  dam: DamRecord;
  history: HistoryResponse;
  events: DamEvent[];
  stats: StatsResponse;
}

export interface ServiceResult<T> {
  ok: true;
  result: T;
}

export interface ServiceError {
  ok: false;
  error: {
    code: string;
    message: string;
  };
}

export type ApiResult<T> = ServiceResult<T> | ServiceError;
