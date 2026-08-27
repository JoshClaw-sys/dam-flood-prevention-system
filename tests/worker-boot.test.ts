import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import Database from 'better-sqlite3';

const children: ChildProcess[] = [];
const tempDirectories: string[] = [];

// Mirror the launcher logic from scripts/run-next.mjs / scripts/run-worker.mjs.
// better-sqlite3 is built against Node 24.x (ABI 137). On hosts with multiple
// Node installations (linuxbrew, nvm, system), the spawning process may resolve
// to a different major version than the one used during `npm install`, which
// makes better-sqlite3 fail with ERR_DLOPEN_FAILED at runtime. Prefer an
// explicit Node 24.x binary when present, otherwise trust process.execPath.
const nvmRoot = process.env.NVM_DIR || resolve(process.env.HOME || '', '.nvm');
const nodeCandidatePaths = [
  resolve(nvmRoot, 'versions/node/v24.18.0/bin/node'),
  resolve(nvmRoot, 'versions/node/v24.15.0/bin/node'),
  resolve(nvmRoot, 'versions/node/v24.0.0/bin/node'),
];
const pinnedNode = nodeCandidatePaths.find((candidate) => existsSync(candidate));
const nodeBinary = pinnedNode && process.execPath.endsWith('linuxbrew/Cellar/node/26.5.0/bin/node')
  ? pinnedNode
  : process.execPath;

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
    const child = spawn(nodeBinary, [tsxCli, 'scripts/worker.ts'], {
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
