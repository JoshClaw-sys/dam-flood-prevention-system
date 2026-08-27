import type {
  DamInput,
  DamMode,
  DamStatus,
  GateState,
  ThresholdMarker,
  ThresholdSeverity,
} from './types';

export class DamValidationError extends Error {
  readonly code = 'VALIDATION_ERROR';

  constructor(message: string) {
    super(message);
    this.name = 'DamValidationError';
  }
}

export class DamNotFoundError extends Error {
  readonly code = 'DAM_NOT_FOUND';

  constructor(damId: string) {
    super(`Dam not found: ${damId}`);
    this.name = 'DamNotFoundError';
  }
}

const THRESHOLDS: Array<{ threshold: number; label: string; severity: ThresholdSeverity }> = [
  { threshold: 20, label: 'Watch', severity: 'info' },
  { threshold: 40, label: 'Elevated', severity: 'warning' },
  { threshold: 60, label: 'High', severity: 'warning' },
  { threshold: 80, label: 'Critical', severity: 'critical' },
  { threshold: 100, label: 'Maximum', severity: 'critical' },
];

function cleanString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function normalizeControllerUrl(value: unknown, enabled: boolean): string {
  const controllerUrl = cleanString(value).replace(/\/$/, '');
  if (!controllerUrl) {
    if (enabled) {
      throw new DamValidationError('An enabled dam must have a controller URL.');
    }
    return '';
  }

  let parsed: URL;
  try {
    parsed = new URL(controllerUrl);
  } catch {
    throw new DamValidationError('Controller URL must be a valid HTTP or HTTPS URL.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new DamValidationError('Controller URL must use HTTP or HTTPS.');
  }
  if (parsed.username || parsed.password) {
    throw new DamValidationError('Controller URL must not contain credentials.');
  }
  if (parsed.search || parsed.hash) {
    throw new DamValidationError('Controller URL must not contain a query string or fragment.');
  }

  return parsed.toString().replace(/\/$/, '');
}

export function normalizeDamInput(input: Partial<DamInput>): DamInput {
  const name = cleanString(input.name);
  if (!name) {
    throw new DamValidationError('Dam name is required.');
  }
  if (name.length > 120) {
    throw new DamValidationError('Dam name must be 120 characters or fewer.');
  }

  const location = cleanString(input.location);
  if (location.length > 160) {
    throw new DamValidationError('Dam location must be 160 characters or fewer.');
  }

  const enabled = input.enabled === true;
  return {
    name,
    location,
    controllerUrl: normalizeControllerUrl(input.controllerUrl, enabled),
    enabled,
  };
}

export function thresholdsForLevel(level: number): ThresholdMarker[] {
  if (!Number.isFinite(level) || level < 0 || level > 100) {
    throw new DamValidationError('Water level must be a number from 0 to 100.');
  }
  return THRESHOLDS.map((marker) => ({
    ...marker,
    active: level >= marker.threshold,
  }));
}

function firstValue(raw: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (raw[key] !== undefined && raw[key] !== null) return raw[key];
  }
  return undefined;
}

function parseLevel(value: unknown): number {
  const level = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(level) || level < 0 || level > 100) {
    throw new DamValidationError('Controller water level must be a number from 0 to 100.');
  }
  return Math.round(level * 100) / 100;
}

function parseGate(value: unknown): GateState {
  if (typeof value === 'boolean') return value ? 'open' : 'closed';
  const normalized = cleanString(value).toLowerCase();
  if (['open', 'opened', 'up'].includes(normalized)) return 'open';
  if (['closed', 'close', 'down'].includes(normalized)) return 'closed';
  return 'unknown';
}

function parseMode(raw: Record<string, unknown>): DamMode {
  const modeValue = firstValue(raw, ['mode', 'damMode', 'operationMode']);
  const automaticValue = firstValue(raw, ['automatic', 'auto', 'isAutomatic']);
  const normalized = cleanString(modeValue).toLowerCase();
  if (['automatic', 'auto', 'automated'].includes(normalized)) return 'automatic';
  if (['manual', 'manually'].includes(normalized)) return 'manual';
  if (typeof automaticValue === 'boolean') return automaticValue ? 'automatic' : 'manual';
  if (['true', '1'].includes(cleanString(automaticValue).toLowerCase())) return 'automatic';
  if (['false', '0'].includes(cleanString(automaticValue).toLowerCase())) return 'manual';
  return 'unknown';
}

function parseObservedAt(value: unknown, fallback: string): string {
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toISOString();
}

export function parseControllerStatus(rawValue: unknown, receivedAt = new Date().toISOString()): DamStatus {
  if (!rawValue || typeof rawValue !== 'object') {
    throw new DamValidationError('Controller returned an invalid status payload.');
  }
  const raw = rawValue as Record<string, unknown>;
  const payload = raw.status && typeof raw.status === 'object' ? raw.status as Record<string, unknown> : raw;
  const level = parseLevel(firstValue(payload, ['waterLevel', 'water_level', 'level', 'percentage', 'percent']));
  const gateState = parseGate(firstValue(payload, ['gateState', 'gate_state', 'gate', 'damGate']));
  const mode = parseMode(payload);
  const normalizedReceivedAt = parseObservedAt(receivedAt, new Date().toISOString());
  const observedAt = parseObservedAt(
    firstValue(payload, ['observedAt', 'observed_at', 'controllerTimestamp', 'timestamp', 'time']),
    normalizedReceivedAt,
  );

  return {
    waterLevel: level,
    gateState,
    mode,
    connectionState: 'online',
    thresholds: thresholdsForLevel(level),
    observedAt,
    receivedAt: normalizedReceivedAt,
  };
}

export function isStatusConfirmed(status: DamStatus, action: 'open' | 'close' | 'automatic'): boolean {
  if (action === 'automatic') return status.mode === 'automatic';
  return status.mode === 'manual' && status.gateState === action;
}
