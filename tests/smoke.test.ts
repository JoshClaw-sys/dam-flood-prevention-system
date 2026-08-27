import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('standalone project foundation', () => {
  it('has an independent product manifest and expected commands', () => {
    const packageJson = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as {
      name: string;
      scripts: Record<string, string>;
    };

    expect(packageJson.name).toBe('dam-flood-prevention-system');
    expect(packageJson.scripts.dev).toBeTruthy();
    expect(packageJson.scripts.worker).toBeTruthy();
    expect(packageJson.scripts['package:windows']).toBeTruthy();
  });
});
