// @vitest-environment node
import { randomBytes } from 'node:crypto';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { expect } from 'vitest';

import { createStandaloneServer } from '../../server/standalone.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    secrets: { keys: [{ version: 1, key: randomBytes(32).toString('hex') }] },
  },
});

test('creator workbench is registered with authenticated project routes', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const session = (await (await admin.fetch('/auth/get-session')).json()) as {
    user: { id: string };
  };
  expect(session.user.id).toBeTruthy();
  const call = (path: string, cookie?: string) =>
    testApp.fetch(
      new Request(`http://localhost${testApp.publicBasePath}/api${path}`, {
        headers: cookie ? { cookie, origin: 'http://localhost' } : {},
      }),
    );

  expect((await call('/creator/projects')).status).toBe(401);
  const projects = await call('/creator/projects', admin.cookie);
  expect(projects.status).toBe(200);
  const body = (await projects.json()) as {
    data: unknown[];
    meta: { total: number };
  };
  expect(Array.isArray(body.data)).toBe(true);
  expect(body.meta.total).toBe(body.data.length);
});
