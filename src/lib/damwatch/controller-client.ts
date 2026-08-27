import { parseControllerStatus } from './validation';
import type { DamAction, DamController, ControllerTransportResult, DamStatus } from './types';

export class ControllerClientError extends Error {
  constructor(
    message: string,
    readonly code: 'CONTROLLER_UNAVAILABLE' | 'CONTROLLER_INVALID_RESPONSE' | 'CONTROLLER_TIMEOUT',
    readonly httpStatus: number | null = null,
  ) {
    super(message);
    this.name = 'ControllerClientError';
  }
}

type Fetcher = typeof fetch;

export interface HttpDamControllerOptions {
  fetcher?: Fetcher;
  timeoutMs?: number;
}

function endpoint(baseUrl: string, path: string): string {
  return new URL(path, `${baseUrl.replace(/\/$/, '')}/`).toString();
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new ControllerClientError(
      'Controller returned a response that was not valid JSON.',
      'CONTROLLER_INVALID_RESPONSE',
      response.status,
    );
  }
}

export class HttpDamController implements DamController {
  private readonly fetcher: Fetcher;
  private readonly timeoutMs: number;

  constructor(private readonly baseUrl: string, options: HttpDamControllerOptions = {}) {
    this.fetcher = options.fetcher ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 3_000;
  }

  async readStatus(): Promise<DamStatus> {
    const response = await this.request('/api/status');
    const payload = await readJson(response);
    try {
      return parseControllerStatus(payload, new Date().toISOString());
    } catch {
      throw new ControllerClientError(
        'Controller returned an invalid status payload.',
        'CONTROLLER_INVALID_RESPONSE',
        response.status,
      );
    }
  }

  async sendCommand(action: DamAction): Promise<ControllerTransportResult> {
    const path = action === 'automatic' ? '/api/dam/auto' : `/api/dam/${action}`;
    const response = await this.request(path);
    let payload: unknown = null;
    try {
      payload = await readJson(response);
    } catch (error) {
      if (error instanceof ControllerClientError && response.ok) {
        return { accepted: true, httpStatus: response.status, message: 'Controller accepted the command.' };
      }
      throw error;
    }

    const body = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
    const accepted = body.accepted !== false && response.ok;
    const message = typeof body.message === 'string'
      ? body.message.slice(0, 240)
      : accepted ? 'Controller accepted the command.' : 'Controller rejected the command.';
    return { accepted, httpStatus: response.status, message };
  }

  private async request(path: string): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetcher(endpoint(this.baseUrl, path), {
        method: 'GET',
        headers: { accept: 'application/json' },
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new ControllerClientError(
          `Controller request failed with HTTP ${response.status}.`,
          'CONTROLLER_UNAVAILABLE',
          response.status,
        );
      }
      return response;
    } catch (error) {
      if (error instanceof ControllerClientError) throw error;
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new ControllerClientError('Controller request timed out.', 'CONTROLLER_TIMEOUT');
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ControllerClientError('Controller request timed out.', 'CONTROLLER_TIMEOUT');
      }
      throw new ControllerClientError('Controller could not be reached.', 'CONTROLLER_UNAVAILABLE');
    } finally {
      clearTimeout(timer);
    }
  }
}
