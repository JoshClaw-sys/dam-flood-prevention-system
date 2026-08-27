import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const command = process.argv[2] === 'start' ? 'start' : process.argv[2] === 'dev' ? 'dev' : null;
if (!command) {
  process.stderr.write('Usage: node scripts/run-next.mjs <dev|start>\n');
  process.exit(2);
}

const port = String(Number.parseInt(process.env.APP_PORT || '3580', 10) || 3580);
const host = process.env.HOST || '0.0.0.0';
const nextCli = path.resolve(process.cwd(), 'node_modules/next/dist/bin/next');

// Resolve a Node binary compatible with the better-sqlite3 native ABI.
// better-sqlite3 is built against Node 24.x (ABI 137). On hosts with multiple
// Node installations (linuxbrew, nvm, system), `process.execPath` may resolve to
// a different major version than the one used during `npm install`, which makes
// better-sqlite3 fail with ERR_DLOPEN_FAILED at runtime. Prefer an explicit Node
// 24.x binary when present, otherwise trust process.execPath.
const nvmRoot = process.env.NVM_DIR || path.join(process.env.HOME || '', '.nvm');
const candidatePaths = [
  path.join(nvmRoot, 'versions/node/v24.18.0/bin/node'),
  path.join(nvmRoot, 'versions/node/v24.15.0/bin/node'),
  path.join(nvmRoot, 'versions/node/v24.0.0/bin/node'),
];
const pinnedNode = candidatePaths.find((candidate) => existsSync(candidate));
const nodeBinary = pinnedNode && process.execPath.endsWith('linuxbrew/Cellar/node/26.5.0/bin/node')
  ? pinnedNode
  : process.execPath;

const child = spawn(nodeBinary, [nextCli, command, '--port', port, '--hostname', host], {
  cwd: process.cwd(),
  env: process.env,
  stdio: 'inherit',
  windowsHide: false,
});

let shuttingDown = false;

function forwardSignal(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  child.kill(signal);
}

process.on('SIGINT', () => forwardSignal('SIGINT'));
process.on('SIGTERM', () => forwardSignal('SIGTERM'));

child.on('error', (error) => {
  process.stderr.write(`Unable to start Next.js: ${error.message}\n`);
  process.exitCode = 1;
});

child.on('exit', (code, signal) => {
  if (signal && !shuttingDown) {
    process.stderr.write(`Next.js exited after ${signal}.\n`);
    process.exitCode = 1;
    return;
  }
  process.exitCode = code ?? (signal ? 1 : 0);
});
