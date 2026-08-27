import { openDatabase } from './database';
import { DamRepository } from './repository';
import { DamwatchService } from './service';

type DamwatchRuntime = {
  repository: DamRepository;
  service: DamwatchService;
};

declare global {
  // eslint-disable-next-line no-var
  var __damFloodRuntime: DamwatchRuntime | undefined;
}

export function getDamwatchRuntime(): DamwatchRuntime {
  if (!globalThis.__damFloodRuntime) {
    const repository = new DamRepository(openDatabase());
    globalThis.__damFloodRuntime = {
      repository,
      service: new DamwatchService(repository),
    };
  }
  return globalThis.__damFloodRuntime;
}

export function closeDamwatchRuntime(): void {
  const runtime = globalThis.__damFloodRuntime;
  if (!runtime) return;
  runtime.repository.close();
  globalThis.__damFloodRuntime = undefined;
}
