// @vitest-environment node
import { randomBytes } from 'node:crypto';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { expect } from 'vitest';
import { createStandaloneServer } from '../../server/standalone.js';
import { nocoReachToken } from '../../server/providers/nocoreach.js';
import { LepsHealth } from '../../server/routes/schemas.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    secrets: { keys: [{ version: 1, key: randomBytes(32).toString('hex') }] },
  },
});

async function issueKey(
  testApp: any,
  cookie: string,
  objects: string[],
): Promise<string> {
  const response = await testApp.fetch(
    new Request(`http://localhost${testApp.publicBasePath}/api/nocoreachKeys`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
        cookie,
      },
      body: JSON.stringify({
        name: 'LEPS read key',
        type: 'personal',
        scope: {
          groups: { 'nocoreach.business': { level: 'read', objects } },
        },
      }),
    }),
  );
  expect(response.status).toBe(200);
  return ((await response.json()) as { data: { secret: string } }).data.secret;
}

test('LEPS healthz requires a scoped key and reports versioned projections', async ({
  testApp,
}) => {
  const runtime = testApp.application.container.resolve(nocoReachToken);
  await runtime.ready;
  await runtime.plugin.projects.create({
    name: 'Growth',
    domain: 'growth.example.test',
  });
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const secret = await issueKey(testApp, admin.cookie, ['1']);
  const call = (headers: Record<string, string> = {}) =>
    testApp.fetch(
      new Request(
        `http://localhost${testApp.publicBasePath}/api/leps/v1/healthz`,
        {
          headers,
        },
      ),
    );

  expect((await call()).status).toBe(401);
  expect(
    (await call({ 'x-api-key': 'not-a-real-key' })).status,
  ).toBeGreaterThanOrEqual(400);

  const ok = await call({ 'x-api-key': secret });
  expect(ok.status).toBe(200);
  const body = (await ok.json()) as { data: unknown };
  expect(LepsHealth.parse(body.data).status).toBe('ok');
  expect(body.data).toMatchObject({
    apiVersion: '1.0',
    projectionVersion: '1.0',
    serverVersion: '1.0.0-beta.97',
  });
});
