import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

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

const tsxCli = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
const child = spawn(nodeBinary, [tsxCli, 'scripts/worker.ts'], {
  cwd: process.cwd(),
  env: process.env,
  stdio: 'inherit',
});

child.on('error', (error) => {
  process.stderr.write(`Unable to start worker: ${error.message}\n`);
  process.exitCode = 1;
});

child.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
