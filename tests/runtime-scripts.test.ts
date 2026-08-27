import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

describe('runtime scripts', () => {
  it('provides a Next launcher that honors the shared host and port configuration', () => {
    const scriptPath = resolve(process.cwd(), 'scripts/run-next.mjs');
    expect(existsSync(scriptPath)).toBe(true);
    const source = readFileSync(scriptPath, 'utf8');
    expect(source).toContain('APP_PORT');
    expect(source).toContain('HOST');
    expect(source).toContain('SIGTERM');
  });

  it('provides a project verification entrypoint', () => {
    const scriptPath = resolve(process.cwd(), 'scripts/verify-project.mjs');
    expect(existsSync(scriptPath)).toBe(true);
    expect(() => execFileSync(process.execPath, [scriptPath], { cwd: process.cwd(), encoding: 'utf8' })).not.toThrow();
  });
});
