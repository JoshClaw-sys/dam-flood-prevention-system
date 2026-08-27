import { describe, expect, it, vi } from 'vitest';
import { HttpDamController } from '@/lib/damwatch/controller-client';

describe('HttpDamController', () => {
  it('reads and normalizes status from the controller status endpoint', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      waterLevel: 42,
      gate: 'closed',
      mode: 'automatic',
      timestamp: '2026-08-27T00:00:00.000Z',
    }), { status: 200, headers: { 'content-type': 'application/json' } }));

    const controller = new HttpDamController('http://controller.local', { fetcher });
    const status = await controller.readStatus();

    expect(fetcher).toHaveBeenCalledWith(
      'http://controller.local/api/status',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(status.waterLevel).toBe(42);
    expect(status.connectionState).toBe('online');
  });

  it('maps control actions to the read-only controller command endpoints', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      accepted: true,
      message: 'Command accepted',
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const controller = new HttpDamController('http://controller.local', { fetcher });

    await controller.sendCommand('open');
    await controller.sendCommand('close');
    await controller.sendCommand('automatic');

    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      'http://controller.local/api/dam/open',
      'http://controller.local/api/dam/close',
      'http://controller.local/api/dam/auto',
    ]);
  });

  it('classifies HTTP failures without returning raw response bodies', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('secret=do-not-leak', { status: 503 }));
    const controller = new HttpDamController('http://controller.local', { fetcher });

    await expect(controller.readStatus()).rejects.toMatchObject({
      code: 'CONTROLLER_UNAVAILABLE',
    });
    await expect(controller.readStatus()).rejects.not.toThrow('secret=do-not-leak');
  });
});
