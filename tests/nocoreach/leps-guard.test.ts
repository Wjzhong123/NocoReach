// @vitest-environment node
import { randomBytes } from 'node:crypto';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { ApiKeyService } from '@nocobase/app-plugin-api-keys/server';
import { authenticationToken } from '@nocobase/app-plugin-authentication/server';
import { expect } from 'vitest';
import { createStandaloneServer } from '../../server/standalone.js';
import { nocoReachToken } from '../../server/providers/nocoreach.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    secrets: { keys: [{ version: 1, key: randomBytes(32).toString('hex') }] },
  },
});

test('LEPS guard rejects legacy keys, out-of-scope projects and mutations', async ({
  testApp,
}) => {
  const container = testApp.application.container;
  const runtime = container.resolve(nocoReachToken);
  await runtime.ready;
  await runtime.plugin.projects.create({
    name: 'First',
    domain: 'first.example.test',
  });
  await runtime.plugin.projects.create({
    name: 'Second',
    domain: 'second.example.test',
  });
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const created = await testApp.fetch(
    new Request(`http://localhost${testApp.publicBasePath}/api/nocoreachKeys`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
        cookie: admin.cookie,
      },
      body: JSON.stringify({
        name: 'Scoped LEPS',
        type: 'personal',
        scope: {
          groups: { 'nocoreach.business': { level: 'read', objects: ['1'] } },
        },
      }),
    }),
  );
  const { data: issued } = (await created.json()) as {
    data: { secret: string };
  };
  const legacy = await new ApiKeyService(
    container.resolve(authenticationToken),
    'default',
  ).create({
    userId: (await (await admin.fetch('/auth/get-session')).json()).user.id,
    name: 'Legacy',
  });
  const call = (method: string, path: string, apiKey: string) =>
    testApp.fetch(
      new Request(`http://localhost${testApp.publicBasePath}/api${path}`, {
        method,
        headers: { 'x-api-key': apiKey },
      }),
    );

  expect((await call('GET', '/leps/v1/projects/1', legacy.secret)).status).toBe(
    401,
  );
  expect((await call('GET', '/leps/v1/projects/2', issued.secret)).status).toBe(
    403,
  );
  expect(
    (await call('GET', '/leps/v1/opportunities?projectId=2', issued.secret))
      .status,
  ).toBe(403);
  expect(
    (await call('GET', '/leps/v1/tasks?projectId=2', issued.secret)).status,
  ).toBe(403);
  expect((await call('POST', '/leps/v1/tasks', issued.secret)).status).not.toBe(
    200,
  );
  expect(
    (await call('POST', '/leps/v1/research-requests', issued.secret)).status,
  ).not.toBe(200);
});
