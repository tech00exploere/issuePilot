import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

describe('Environment config parsing', () => {
  it('derives API_URL and GITHUB_CALLBACK_URL from RENDER_EXTERNAL_URL when unset', () => {
    const parsed = parseEnv({
      NODE_ENV: 'production',
      RENDER_EXTERNAL_URL: 'https://issuepilot-api.onrender.com/',
      JWT_SECRET: 'prod_jwt_secret_1234567890abcdef',
      TOKEN_ENCRYPTION_KEY: 'prod_encryption_key_1234567890abcdef',
      AI_SERVICE_SECRET: 'prod_ai_secret_1234567890abcdef',
      DATABASE_URL: 'postgresql://user:pass@neon.tech/neondb?sslmode=require',
      REDIS_URL: 'redis://red-123:6379',
    });

    expect(parsed.API_URL).toBe('https://issuepilot-api.onrender.com');
    expect(parsed.GITHUB_CALLBACK_URL).toBe(
      'https://issuepilot-api.onrender.com/api/auth/github/callback',
    );
  });

  it('normalizes scheme-less AI_SERVICE_URL hostport values', () => {
    const parsed = parseEnv({
      NODE_ENV: 'development',
      AI_SERVICE_URL: 'issuepilot-ai:10000',
    });

    expect(parsed.AI_SERVICE_URL).toBe('http://issuepilot-ai:10000');
  });

  it('rejects default dev secrets in production mode', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'dev_jwt_secret_not_allowed_here',
      }),
    ).toThrow(/JWT_SECRET/);
  });
});
