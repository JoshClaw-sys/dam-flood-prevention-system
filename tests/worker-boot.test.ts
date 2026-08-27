import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { spawn, type ChildProcess } from 'node:child_process';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import Database from 'better-sqlite3';

const children: ChildProcess[] = [];
const tempDirectories: string[] = [];

async function waitForHeartbeat(databasePath: string, timeoutMs = 8_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const database = new Database(databasePath, { readonly: true });
      const row = database.prepare('SELECT phase FROM worker_heartbeats WHERE worker_id = ?').get('worker-boot-test') as { phase?: string } | undefined;
      database.close();
      if (row?.phase === 'running') return true;
    } catch {
      // The worker may not have created the database yet.
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 100));
  }
  return false;
}

afterEach(async () => {
  for (const child of children.splice(0)) {
    if (!child.killed) child.kill('SIGTERM');
  }
  for (const directory of tempDirectories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

describe('worker boot', () => {
  it('starts as a separate process and records a running heartbeat', async () => {
    const directory = await mkdtemp(resolve(tmpdir(), 'damwatch-worker-'));
    tempDirectories.push(directory);
    const databasePath = resolve(directory, 'worker.db');
    const tsxCli = resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
    const child = spawn(process.execPath, [tsxCli, 'scripts/worker.ts'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DATABASE_PATH: databasePath,
        POLL_INTERVAL_MS: '4000',
        WORKER_ID: 'worker-boot-test',
      },
      stdio: 'ignore',
    });
    children.push(child);

    await expect.poll(() => waitForHeartbeat(databasePath, 250)).toBe(true);
  });
});
