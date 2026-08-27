import { describe, expect, it } from 'vitest';
import {
  DamValidationError,
  normalizeDamInput,
  parseControllerStatus,
  thresholdsForLevel,
} from '@/lib/damwatch/validation';

describe('damwatch validation', () => {
  it('accepts a configured HTTP controller and normalizes its URL', () => {
    expect(normalizeDamInput({
      name: 'North basin',
      location: 'Upper valley',
      controllerUrl: 'http://controller.local/',
      enabled: true,
    })).toMatchObject({
      name: 'North basin',
      location: 'Upper valley',
      controllerUrl: 'http://controller.local',
      enabled: true,
    });
  });

  it('rejects controller URLs containing credentials, query strings, or fragments', () => {
    for (const controllerUrl of [
      'http://operator:secret@controller.local',
      'http://controller.local/status?token=secret',
      'http://controller.local/status#private',
      'ftp://controller.local',
    ]) {
      expect(() => normalizeDamInput({ name: 'Dam', controllerUrl, enabled: true }))
        .toThrow(DamValidationError);
    }
  });

  it('rejects water levels outside the inclusive 0..100 range', () => {
    expect(() => parseControllerStatus({ waterLevel: -1 }, '2026-08-27T00:00:00.000Z'))
      .toThrow(DamValidationError);
    expect(() => parseControllerStatus({ waterLevel: 101 }, '2026-08-27T00:00:00.000Z'))
      .toThrow(DamValidationError);
  });

  it('normalizes aliases and timestamps while deriving threshold flags', () => {
    const status = parseControllerStatus({
      level: 42,
      gate: 'CLOSED',
      automatic: false,
      timestamp: '2026-08-27T05:30:00+05:30',
    }, '2026-08-27T00:01:00.000Z');

    expect(status).toMatchObject({
      waterLevel: 42,
      gateState: 'closed',
      mode: 'manual',
      observedAt: '2026-08-27T00:00:00.000Z',
      receivedAt: '2026-08-27T00:01:00.000Z',
      connectionState: 'online',
    });
    expect(status.thresholds.filter((marker) => marker.active).map((marker) => marker.threshold))
      .toEqual([20, 40]);
  });

  it('classifies threshold markers in increasing operational severity', () => {
    const markers = thresholdsForLevel(100);
    expect(markers.map((marker) => marker.severity)).toEqual([
      'info', 'warning', 'warning', 'critical', 'critical',
    ]);
    expect(markers.every((marker) => marker.active)).toBe(true);
  });
});
