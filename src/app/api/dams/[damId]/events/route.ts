import { fail, numberParam, ok, optionsResponse } from '@/lib/http';
import { getDamwatchRuntime } from '@/lib/damwatch/runtime';
import { DamNotFoundError } from '@/lib/damwatch/validation';

type RouteContext = { params: Promise<{ damId: string }> };

export function OPTIONS(): Response {
  return optionsResponse();
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    const { damId } = await context.params;
    const limit = numberParam(new URL(request.url).searchParams.get('limit'), 50);
    return ok({ events: getDamwatchRuntime().service.events(damId, limit) });
  } catch (error) {
    if (error instanceof DamNotFoundError) return fail(error.code, error.message, 404);
    return fail('EVENTS_FAILED', error instanceof Error ? error.message : 'Unable to read events.', 500);
  }
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
