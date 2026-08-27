import { fail, ok, optionsResponse, readJson } from '@/lib/http';
import { getDamwatchRuntime } from '@/lib/damwatch/runtime';
import { DamValidationError } from '@/lib/damwatch/validation';

export function OPTIONS(): Response {
  return optionsResponse();
}

export async function GET(_request: Request): Promise<Response> {
  return ok({ dams: getDamwatchRuntime().service.listDams() });
}

export async function POST(request: Request): Promise<Response> {
  try {
    const input = await readJson(request);
    return ok({ dam: getDamwatchRuntime().service.createDam(input) }, 201);
  } catch (error) {
    if (error instanceof DamValidationError) return fail(error.code, error.message, 422);
    return fail('INVALID_JSON', error instanceof Error ? error.message : 'Invalid request.', 400);
  }
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
