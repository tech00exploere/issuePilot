import { BadGatewayError, ServiceUnavailableError } from './errors';
import { getEnv } from '../config/env';

export async function callAiService<T>(
  endpointPath: string,
  body: unknown,
  timeoutMs = 45_000,
): Promise<T> {
  const env = getEnv();
  let response: Response;
  try {
    response = await fetch(`${env.AI_SERVICE_URL.replace(/\/+$/, '')}${endpointPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-AI-Service-Secret': env.AI_SERVICE_SECRET,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ServiceUnavailableError(
      'IssuePilot AI service is unreachable. Start it with `docker compose up -d ai` or configure AI_SERVICE_URL.',
    );
  }

  if (!response.ok) {
    let detail = `AI service returned ${response.status}`;
    try {
      const errJson = (await response.json()) as { detail?: string };
      if (errJson.detail) {
        detail = errJson.detail;
      }
    } catch {
      // Ignore parse failure.
    }
    if (response.status === 503) {
      throw new ServiceUnavailableError(detail);
    }
    throw new BadGatewayError(detail);
  }

  return (await response.json()) as T;
}
