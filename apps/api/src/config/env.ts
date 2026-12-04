import { config as loadDotenv } from 'dotenv';
import * as path from 'path';
import { z } from 'zod';

loadDotenv({ path: path.resolve(process.cwd(), '../../.env') });
loadDotenv({ path: path.resolve(process.cwd(), '.env'), override: true });

function normalizeUrlWithScheme(value: string, defaultScheme = 'http'): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `${defaultScheme}://${trimmed}`;
}

export function resolveEnvInput(
  rawEnv: Record<string, string | undefined>,
): Record<string, string | undefined> {
  const apiUrlRaw =
    rawEnv.API_URL?.trim() ||
    rawEnv.RENDER_EXTERNAL_URL?.trim() ||
    'http://localhost:4000';
  const normalizedApiUrl = normalizeUrlWithScheme(apiUrlRaw, 'https').replace(
    /\/+$/,
    '',
  );

  const aiServiceRaw = rawEnv.AI_SERVICE_URL?.trim() || 'http://localhost:8000';
  const normalizedAiUrl = normalizeUrlWithScheme(aiServiceRaw, 'http').replace(
    /\/+$/,
    '',
  );

  const callbackUrl =
    rawEnv.GITHUB_CALLBACK_URL?.trim() ||
    `${normalizedApiUrl}/api/auth/github/callback`;

  return {
    ...rawEnv,
    API_URL: normalizedApiUrl,
    AI_SERVICE_URL: normalizedAiUrl,
    GITHUB_CALLBACK_URL: callbackUrl,
  };
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  API_URL: z.string().url().default('http://localhost:4000'),
  AI_SERVICE_URL: z.string().url().default('http://localhost:8000'),
  AI_SERVICE_SECRET: z.string().default('dev_ai_internal_secret_change_me'),
  MOBILE_REDIRECT_SCHEME: z.string().min(1).default('issuepilot'),
  ALLOWED_OAUTH_REDIRECT_PREFIXES: z
    .string()
    .default('issuepilot://,http://localhost:,http://127.0.0.1:'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://issuepilot:issuepilot_dev_password@localhost:5432/issuepilot'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  JWT_SECRET: z
    .string()
    .min(16)
    .default('dev_jwt_secret_change_me_at_least_32_characters_long'),
  TOKEN_ENCRYPTION_KEY: z
    .string()
    .min(16)
    .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  GITHUB_CLIENT_ID: z.string().optional().default(''),
  GITHUB_CLIENT_SECRET: z.string().optional().default(''),
  GITHUB_CALLBACK_URL: z
    .string()
    .url()
    .default('http://localhost:4000/api/auth/github/callback'),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function parseEnv(rawEnv: Record<string, string | undefined>): AppEnv {
  const parsed = envSchema.parse(resolveEnvInput(rawEnv));

  if (parsed.NODE_ENV === 'production') {
    if (parsed.JWT_SECRET.startsWith('dev_')) {
      throw new Error('JWT_SECRET must be set to a strong secret in production.');
    }
    if (
      parsed.TOKEN_ENCRYPTION_KEY ===
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
    ) {
      throw new Error('TOKEN_ENCRYPTION_KEY must be set to a unique secret in production.');
    }
    if (parsed.AI_SERVICE_SECRET.startsWith('dev_')) {
      throw new Error('AI_SERVICE_SECRET must be set to a strong secret in production.');
    }
  }

  return parsed;
}

export function getEnv(): AppEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  cachedEnv = parseEnv(process.env);
  return cachedEnv;
}

export function isGitHubOAuthConfigured(env: AppEnv = getEnv()): boolean {
  return Boolean(env.GITHUB_CLIENT_ID.trim() && env.GITHUB_CLIENT_SECRET.trim());
}

export function getAllowedOAuthRedirectPrefixes(env: AppEnv = getEnv()): string[] {
  return env.ALLOWED_OAUTH_REDIRECT_PREFIXES.split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}
