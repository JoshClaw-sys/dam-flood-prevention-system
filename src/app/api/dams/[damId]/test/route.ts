import { fail, ok, optionsResponse } from '@/lib/http';
import { getDamwatchRuntime } from '@/lib/damwatch/runtime';
import { DamNotFoundError } from '@/lib/damwatch/validation';

type RouteContext = { params: Promise<{ damId: string }> };

export function OPTIONS(): Response {
  return optionsResponse();
}

export async function POST(_request: Request, context: RouteContext): Promise<Response> {
  try {
    const { damId } = await context.params;
    return ok(await getDamwatchRuntime().service.testController(damId));
  } catch (error) {
    if (error instanceof DamNotFoundError) return fail(error.code, error.message, 404);
    return fail('CONTROLLER_TEST_FAILED', error instanceof Error ? error.message : 'Controller test failed.', 502);
  }
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
