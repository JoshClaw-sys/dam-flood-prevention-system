import { describe, expect, it } from 'vitest';
import { GET as health } from '@/app/api/health/route';
import { GET as listDams } from '@/app/api/dams/route';

describe('open API contract', () => {
  it('returns health JSON without an authentication challenge', async () => {
    const response = await health(new Request('http://localhost/api/health'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('www-authenticate')).toBeNull();
    expect(body.ok).toBe(true);
  });

  it('lists the default dam for an ordinary unauthenticated request', async () => {
    const response = await listDams(new Request('http://localhost/api/dams'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(Array.isArray(body.result.dams)).toBe(true);
  });
});
