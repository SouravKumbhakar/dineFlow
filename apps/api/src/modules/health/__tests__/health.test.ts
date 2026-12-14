import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApiApp } from '../../../app.ts';

describe('API v1 Foundation', () => {
  const app = createApiApp();

  it('GET /api/v1/health returns liveness envelope', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      service: 'DineFlow API',
      status: 'ok',
      version: '0.1.0',
    });
    expect(typeof response.body.timestamp).toBe('string');
  });

  it('GET /api/v1 returns API metadata', async () => {
    const response = await request(app).get('/api/v1');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.version).toBe('v1');
  });

  it('GET /api/v1/non-existent returns standardized 404 envelope', async () => {
    const response = await request(app).get('/api/v1/non-existent');

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('allows same-origin mutations matching X-Forwarded-Host or Host and trusted Cloud/AI Studio origins', async () => {
    const customDomainRes = await request(app)
      .post('/api/v1/tables/qr/royal-bistro/nonexistent-token/confirm')
      .set('Origin', 'https://dining.royalbistro.in')
      .set('X-Forwarded-Host', 'dining.royalbistro.in')
      .send({ guestCount: 2 });

    expect(customDomainRes.status).not.toBe(403);

    const usercontentRes = await request(app)
      .post('/api/v1/tables/qr/royal-bistro/nonexistent-token/confirm')
      .set('Origin', 'https://preview-123.scf.usercontent.goog')
      .set('Host', 'localhost:3000')
      .send({ guestCount: 2 });

    expect(usercontentRes.status).not.toBe(403);
  });

  it('blocks untrusted cross-origin requests with 403 CORS_FORBIDDEN', async () => {
    const blockedRes = await request(app)
      .post('/api/v1/tables/qr/royal-bistro/nonexistent-token/confirm')
      .set('Origin', 'https://untrusted-site.example.com')
      .set('Host', 'ais-pre-app.run.app')
      .send({ guestCount: 2 });

    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.error.code).toBe('CORS_FORBIDDEN');
    expect(blockedRes.body.error.message).toBe('Origin not allowed');
  });
});

