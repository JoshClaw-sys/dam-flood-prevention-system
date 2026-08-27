import { fail, ok, optionsResponse, readJson } from '@/lib/http';
import { getDamwatchRuntime } from '@/lib/damwatch/runtime';
import { DamNotFoundError, DamValidationError } from '@/lib/damwatch/validation';

type RouteContext = { params: { damId: string } };

export function OPTIONS(): Response {
  return optionsResponse();
}

export async function GET(_request: Request, context: RouteContext): Promise<Response> {
  try {
    const dam = getDamwatchRuntime().service.getDam(context.params.damId);
    return ok({ dam, status: dam.lastStatus });
  } catch (error) {
    return routeError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext): Promise<Response> {
  try {
    const input = await readJson(request);
    return ok({ dam: getDamwatchRuntime().service.updateDam(context.params.damId, input) });
  } catch (error) {
    if (error instanceof DamValidationError) return fail(error.code, error.message, 422);
    if (error instanceof Error && error.name === 'HttpInputError') return fail('INVALID_JSON', error.message, 400);
    return routeError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext): Promise<Response> {
  try {
    getDamwatchRuntime().service.deleteDam(context.params.damId);
    return ok({ deleted: true });
  } catch (error) {
    return routeError(error);
  }
}

function routeError(error: unknown): Response {
  if (error instanceof DamNotFoundError) return fail(error.code, error.message, 404);
  if (error instanceof DamValidationError) return fail(error.code, error.message, 422);
  return fail('INTERNAL_ERROR', error instanceof Error ? error.message : 'Unexpected server error.', 500);
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
