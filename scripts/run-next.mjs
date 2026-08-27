import { spawn } from 'node:child_process';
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
const child = spawn(process.execPath, [nextCli, command, '--port', port, '--hostname', host], {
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
