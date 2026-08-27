import { fail, ok, optionsResponse, readJson } from '@/lib/http';
import { getDamwatchRuntime } from '@/lib/damwatch/runtime';
import type { DamAction } from '@/lib/damwatch/types';
import { DamNotFoundError } from '@/lib/damwatch/validation';

type RouteContext = { params: Promise<{ damId: string }> };

export function OPTIONS(): Response {
  return optionsResponse();
}

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  try {
    const { damId } = await context.params;
    const body = await readJson(request);
    const action = body.action;
    if (action !== 'open' && action !== 'close' && action !== 'automatic') {
      return fail('VALIDATION_ERROR', 'Action must be open, close, or automatic.', 422);
    }
    const result = await getDamwatchRuntime().service.controlDam(
      damId,
      action as DamAction,
      body.confirm === true,
    );
    const status = result.command.confirmationStatus === 'failed' || result.command.confirmationStatus === 'rejected'
      ? 502
      : 200;
    return ok(result, status);
  } catch (error) {
    if (error instanceof DamNotFoundError) return fail(error.code, error.message, 404);
    const code = typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : 'CONTROL_FAILED';
    const status = code === 'CONFIRMATION_REQUIRED'
      ? 400
      : code === 'DAM_DISABLED'
        ? 409
        : code === 'CONTROLLER_NOT_CONFIGURED'
          ? 422
          : 502;
    return fail(code, error instanceof Error ? error.message : 'Control command failed.', status);
  }
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
