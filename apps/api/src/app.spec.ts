import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app';

describe('Express API routes', () => {
  const app = createApp();

  it('returns service metadata on root path', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      service: 'issuepilot-express-api',
      status: 'running',
      health: '/api/health',
    });
  });

  it('returns auth config with mobile redirect scheme', async () => {
    const res = await request(app).get('/api/auth/config');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      oauthConfigured: false,
      patEnabled: true,
      mobileRedirectScheme: 'issuepilot',
    });
  });

  it('rejects malformed PAT login body with 400', async () => {
    const res = await request(app).post('/api/auth/pat').send({ token: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.statusCode).toBe(400);
  });

  it('protects repository endpoints when unauthenticated', async () => {
    const res = await request(app).get('/api/repositories');
    expect(res.status).toBe(401);
    expect(res.body.statusCode).toBe(401);
  });

  it('protects contribution endpoints when unauthenticated', async () => {
    const res = await request(app).get('/api/contributions');
    expect(res.status).toBe(401);
    expect(res.body.statusCode).toBe(401);

    const trackRes = await request(app).post('/api/contributions/track').send({});
    expect(trackRes.status).toBe(401);
  });

  it('returns 404 JSON on unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ statusCode: 404, message: 'Route not found.' });
  });
});
