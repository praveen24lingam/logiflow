import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { listRegisteredRoutes } from '../src/app.js';
import { createTestApp } from './createTestApp.js';

function toOpenApiPath(expressPath: string): string {
  return expressPath.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
}

describe('OpenAPI documentation', () => {
  it('serves a valid OpenAPI 3.1 document covering every registered API route', async () => {
    const app = createTestApp();
    const res = await request(app).get('/api/openapi.json');

    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(res.body.info.title).toBe('LogiFlow API');

    const paths = res.body.paths as Record<string, Record<string, unknown>>;
    const registered = listRegisteredRoutes(app).filter((r) => r.path !== '/api/openapi.json');

    const missing: string[] = [];
    for (const route of registered) {
      const openApiPath = toOpenApiPath(route.path);
      const method = route.method.toLowerCase();
      if (!paths[openApiPath]?.[method]) {
        missing.push(`${route.method} ${route.path}`);
      }
    }

    expect(missing).toEqual([]);
  });
});
