import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('packaging boundaries', () => {
  it('configures the product identity and server URL without controller access', () => {
    const packageJson = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as Record<string, unknown>;
    const capacitor = readFileSync(resolve(process.cwd(), 'capacitor.config.ts'), 'utf8');
    const electron = readFileSync(resolve(process.cwd(), 'electron/main.cjs'), 'utf8');

    expect(packageJson.productName ?? (packageJson.build as Record<string, unknown>).productName).toBeTruthy();
    expect(capacitor).toContain('com.joshclaw.damflood');
    expect(capacitor).toContain('DAM_SERVER_URL');
    expect(electron).toContain('DAM_SERVER_URL');
    expect(electron).not.toContain('/api/dam/open');
    expect(electron).not.toContain('/api/status');
  });
});
