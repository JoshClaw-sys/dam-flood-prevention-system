import { ok, optionsResponse } from '@/lib/http';
import { getDamwatchRuntime } from '@/lib/damwatch/runtime';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function OPTIONS(): Response {
  return optionsResponse();
}

export async function GET(_request: Request): Promise<Response> {
  const { repository } = getDamwatchRuntime();
  return ok({
    service: 'dam-flood-prevention-system',
    status: 'ok',
    worker: repository.getWorkerHeartbeat(),
    now: new Date().toISOString(),
  });
}
