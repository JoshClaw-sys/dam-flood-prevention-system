import { HttpDamController } from '../src/lib/damwatch/controller-client';
import { PollingWorker } from '../src/lib/damwatch/collector';
import { openDatabase } from '../src/lib/damwatch/database';
import { DamRepository } from '../src/lib/damwatch/repository';

const database = openDatabase();
const repository = new DamRepository(database);
repository.ensureDefaultDam();

const worker = new PollingWorker(
  repository,
  (dam) => new HttpDamController(dam.controllerUrl),
);

let stopping = false;

function log(message: string, details: Record<string, unknown> = {}): void {
  process.stdout.write(`${JSON.stringify({
    timestamp: new Date().toISOString(),
    service: 'damwatch-worker',
    message,
    ...details,
  })}\n`);
}

function shutdown(signal: NodeJS.Signals): void {
  if (stopping) return;
  stopping = true;
  log('shutdown requested', { signal });
  worker.stop();
  repository.close();
  log('shutdown complete');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

process.on('uncaughtException', (error) => {
  log('uncaught exception', { error: error.message });
  shutdown('SIGTERM');
});

process.on('unhandledRejection', (reason) => {
  log('unhandled rejection', { error: reason instanceof Error ? reason.message : String(reason) });
  shutdown('SIGTERM');
});

worker.start();
log('worker started', {
  workerId: process.env.WORKER_ID ?? 'damwatch-worker',
  intervalMs: Number(process.env.POLL_INTERVAL_MS ?? 4000),
  appPort: Number(process.env.APP_PORT ?? 3580),
});
