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

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    secrets: { keys: [{ version: 1, key: randomBytes(32).toString('hex') }] },
  },
});

test('LEPS projects expose only scoped projects and support opaque paging', async ({
  testApp,
}) => {
  const runtime = testApp.application.container.resolve(nocoReachToken);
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
        name: 'First project only',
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
  const call = (path: string) =>
    testApp.fetch(
      new Request(
        `http://localhost${testApp.publicBasePath}/api/leps/v1${path}`,
        {
          headers: { 'x-api-key': issued.secret },
        },
      ),
    );

  const list = await call('/projects');
  expect(list.status).toBe(200);
  const body = (await list.json()) as {
    data: { id: string }[];
    meta: { total: number };
  };
  expect(body.data).toHaveLength(1);
  expect(body.data[0].id).toBe('1');
  expect(body.meta.total).toBe(1);

  expect((await call('/projects/1')).status).toBe(200);
  expect((await call('/projects/2')).status).toBe(403);

  const paged = await call('/projects?pageSize=1');
  const pagedBody = (await paged.json()) as {
    data: unknown[];
    meta: { nextPageToken?: string };
  };
  expect(pagedBody.data).toHaveLength(1);
  expect(pagedBody.meta.nextPageToken).toBeUndefined();
  expect((await call('/projects?pageToken=invalid')).status).toBe(400);
});
