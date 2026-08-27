import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('toolchain contract', () => {
  it('pins the Node runtime used to compile native SQLite dependencies', () => {
    const nvmrc = resolve(process.cwd(), '.nvmrc');
    expect(existsSync(nvmrc)).toBe(true);
    expect(readFileSync(nvmrc, 'utf8').trim()).toMatch(/^24\.18\.0$/);
  });

  it('uses the pinned Node major in package workflows', () => {
    const workflowDirectory = resolve(process.cwd(), '.github/workflows');
    for (const name of ['package-android.yml', 'package-ios.yml', 'package-windows.yml']) {
      const source = readFileSync(resolve(workflowDirectory, name), 'utf8');
      expect(source).toContain("node-version: 24.18.0");
    }
  });
});

