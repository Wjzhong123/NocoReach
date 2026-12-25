import { Auth, authenticationToken } from '@nocobase/app-plugin-authentication';
import { AppConfig, createAppPaths } from '@nocobase/app-server/config';
import {
  findApiDocumentSchemaProblems,
  findUndeclaredApiRoutes,
  generateApiDocument,
} from '@nocobase/app-server/router';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import { createTestDatabase } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceContainer } from '@nocobase/service-provider';
import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';

import { apiRoutes } from '../../server/routes/api.js';
import { DefaultCreatorService } from '../../server/services/creator.js';
import { creatorServiceToken } from '../../server/tokens.js';

const USERS: Record<string, { id: string; disabledAt: string | null }> = {
  admin: { id: 'u-admin', disabledAt: null },
  member: { id: 'u-member', disabledAt: null },
  outsider: { id: 'u-outsider', disabledAt: null },
};

const ROLES: Record<string, string[]> = {
  'u-admin': ['nr.admin'],
  'u-member': ['nr.member'],
  'u-outsider': ['viewer'],
};

async function createHarness() {
  const fixture = await createTestDatabase();
  const auth = new Auth({
    connection: fixture.database.connection(),
    baseURL: 'http://example.test',
    secret: 'creator-route-test-secret-at-least-32-characters',
  });
  vi.spyOn(auth, 'getSession').mockImplementation(async (headers) => {
    const header = new Headers(headers).get('x-test-user');
    if (!header) return null;
    const record = USERS[header];
    if (!record) return null;
    return {
      user: { id: record.id, name: header, disabledAt: record.disabledAt },
      session: { id: `session-${header}`, userId: record.id },
    } as never;
  });

  const container = new ServiceContainer();
  container.instance(authenticationToken, auth);
  container.instance(databaseManagerToken, fixture.database as never);
  container.instance(
    creatorServiceToken,
    new DefaultCreatorService(fixture.database as never, undefined),
  );

  const application = new Hono();
  const config = new AppConfig();
  await config.loadAll();
  config.mergeDefaults({ app: { name: 'main', publicBasePath: '' } });
  const app: AppPluginApplication = {
    appName: 'main',
    publicBasePath: '',
    config,
    paths: createAppPaths({ rootDir: '/tmp/creator-route-example' }),
    router: application,
    container,
  };
  application.route('/api', await apiRoutes.createRouter(app));

  const builder = fixture.database.builder();
  await builder.createCollection('user', (c) => {
    c.string('id', { length: 64, primaryKey: true });
    c.string('name');
    c.datetime('disabledAt');
  });
  await builder.createCollection(
    'authorizationPermissionSetAssignments',
    (c) => {
      c.string('id', { length: 64, primaryKey: true });
      c.string('subjectType');
      c.string('subjectId');
      c.string('permissionSetKey');
    },
  );
  await builder.createCollection('nrProjectMembers', (c) => {
    c.string('id', { length: 64, primaryKey: true });
    c.string('projectId');
    c.string('userId');
  });
  await builder.createCollection('nrSnapshots', (c) => {
    c.string('id', { length: 64, primaryKey: true });
    c.string('key');
    c.text('payload');
  });
  await builder.createCollection('nrCreatorWorks', (c) => {
    c.increments('id');
    c.string('projectId', { length: 32, nullable: false });
    c.string('title', { length: 255, nullable: false });
    c.string('format', {
      length: 20,
      nullable: false,
      defaultValue: 'article',
    });
    c.string('language', {
      length: 16,
      nullable: false,
      defaultValue: 'zh-CN',
    });
    c.string('opportunityId', { length: 64, nullable: true });
    c.string('taskId', { length: 64, nullable: true });
    c.text('brief', { nullable: true });
    c.text('outline', { nullable: true });
    c.text('content', { nullable: true });
    c.string('status', { length: 32, nullable: false, defaultValue: 'draft' });
    c.integer('version', { nullable: false, defaultValue: 1 });
    c.text('reviewNote', { nullable: true });
    c.string('reviewedBy', { length: 64, nullable: true });
    c.datetime('reviewedAt', { nullable: true });
    c.string('createdBy', { length: 64, nullable: false });
    c.datetime('createdAt', { nullable: false });
    c.datetime('updatedAt', { nullable: false });
  });
  await builder.createCollection('nrCreatorVersions', (c) => {
    c.increments('id');
    c.integer('workId', { nullable: false });
    c.string('projectId', { length: 32, nullable: false });
    c.integer('version', { nullable: false });
    c.string('title', { length: 255, nullable: false });
    c.text('outline', { nullable: true });
    c.text('content', { nullable: true });
    c.string('note', { length: 255, nullable: true });
    c.string('createdBy', { length: 64, nullable: false });
    c.datetime('createdAt', { nullable: false });
    c.unique(['workId', 'version']);
  });

  const conn = fixture.database.connection();
  await conn.query
    .insertInto('user')
    .values(
      Object.values(USERS).map((user) => ({
        id: user.id,
        name: user.id,
        disabledAt: user.disabledAt,
      })),
    )
    .execute();
  await conn.query
    .insertInto('authorizationPermissionSetAssignments')
    .values(
      Object.entries(ROLES).flatMap(([subjectId, keys]) =>
        keys.map((permissionSetKey) => ({
          subjectType: 'user',
          subjectId,
          permissionSetKey,
        })),
      ),
    )
    .execute();
  await conn.query
    .insertInto('nrProjectMembers')
    .values({ projectId: '1', userId: 'u-member' })
    .execute();
  await conn.query
    .insertInto('nrSnapshots')
    .values([
      {
        key: 'project',
        payload: JSON.stringify({ id: 1, name: 'Project One' }),
      },
      {
        key: 'project:2',
        payload: JSON.stringify({ id: 2, name: 'Project Two' }),
      },
    ])
    .execute();

  return { application, fixture, conn };
}

describe('creator API routes', () => {
  it('rejects anonymous requests and declares valid OpenAPI routes', async () => {
    const { application, fixture } = await createHarness();
    try {
      const response = await application.request('/api/creator/projects');
      expect(response.status).toBe(401);
      expect(findUndeclaredApiRoutes(application)).toEqual([]);
      const document = await generateApiDocument(application, {
        info: { title: 'creator test', version: '0' },
      });
      expect(findApiDocumentSchemaProblems(document)).toEqual([]);
      expect(document.paths).toBeDefined();
      expect(JSON.stringify(document)).toContain('creatorContext');
    } finally {
      await fixture.destroy();
    }
  });

  it('enforces membership and project boundaries', async () => {
    const { application, fixture } = await createHarness();
    try {
      const as = (user?: string) => ({
        headers: user ? { 'x-test-user': user } : {},
      });
      const outsider = await application.request(
        '/api/creator/projects',
        as('outsider'),
      );
      expect(outsider.status).toBe(403);
      expect((await outsider.json()).error.reason).toBe(
        'CREATOR_MEMBERSHIP_REQUIRED',
      );

      const forbidden = await application.request(
        '/api/creator/works?projectId=2',
        as('member'),
      );
      expect(forbidden.status).toBe(403);
      expect((await forbidden.json()).error.reason).toBe(
        'CREATOR_PROJECT_FORBIDDEN',
      );

      const allowed = await application.request(
        '/api/creator/works?projectId=1',
        as('member'),
      );
      expect(allowed.status).toBe(200);
      expect((await allowed.json()).data).toEqual([]);
    } finally {
      await fixture.destroy();
    }
  });

  it('runs the create, edit, review, restore, and AI precondition flow', async () => {
    const { application, fixture } = await createHarness();
    try {
      const as = (user: string) => ({ headers: { 'x-test-user': user } });
      const call = async (
        method: 'GET' | 'POST' | 'PATCH',
        path: string,
        user: string,
        json?: unknown,
      ) => {
        const response = await application.request(path, {
          method,
          ...as(user),
          ...(json !== undefined
            ? {
                headers: {
                  ...as(user).headers,
                  'content-type': 'application/json',
                },
                body: JSON.stringify(json),
              }
            : {}),
        });
        return {
          status: response.status,
          body: (await response.json()) as any,
        };
      };

      const context = await call(
        'GET',
        '/api/creator/context?projectId=1',
        'member',
      );
      expect(context.status).toBe(200);
      expect(context.body.data).toMatchObject({
        projectId: '1',
        role: 'member',
        canReview: false,
        aiConfigured: false,
      });

      const created = await call('POST', '/api/creator/works', 'member', {
        projectId: '1',
        title: 'First draft',
        format: 'article',
        brief: 'Target readers',
      });
      expect(created.status).toBe(201);
      const id = created.body.data.id as string;
      expect(created.body.data).toMatchObject({
        projectId: '1',
        title: 'First draft',
        status: 'draft',
        version: 1,
      });

      const updated = await call(
        'PATCH',
        `/api/creator/works/${id}`,
        'member',
        {
          expectedVersion: 1,
          outline: '## Section',
          content: '# First draft\nBody',
        },
      );
      expect(updated.status).toBe(200);
      expect(updated.body.data.version).toBe(2);

      const conflict = await call(
        'PATCH',
        `/api/creator/works/${id}`,
        'member',
        {
          expectedVersion: 1,
          title: 'Stale write',
        },
      );
      expect(conflict.status).toBe(409);
      expect(conflict.body.error.reason).toBe('CREATOR_VERSION_CONFLICT');

      const submitted = await call(
        'POST',
        `/api/creator/works/${id}/transition`,
        'member',
        {
          action: 'submitReview',
          expectedVersion: 2,
        },
      );
      expect(submitted.status).toBe(200);
      expect(submitted.body.data.status).toBe('review');
      expect(submitted.body.data.version).toBe(3);

      const invalid = await call(
        'POST',
        `/api/creator/works/${id}/transition`,
        'admin',
        {
          action: 'submitReview',
          expectedVersion: 3,
        },
      );
      expect(invalid.status).toBe(409);
      expect(invalid.body.error.reason).toBe('CREATOR_INVALID_TRANSITION');

      const reviewerForbidden = await call(
        'POST',
        `/api/creator/works/${id}/transition`,
        'member',
        {
          action: 'approve',
          expectedVersion: 3,
        },
      );
      expect(reviewerForbidden.status).toBe(403);
      expect(reviewerForbidden.body.error.reason).toBe(
        'CREATOR_REVIEW_FORBIDDEN',
      );

      const approved = await call(
        'POST',
        `/api/creator/works/${id}/transition`,
        'admin',
        {
          action: 'approve',
          expectedVersion: 3,
          note: 'Looks good',
        },
      );
      expect(approved.status).toBe(200);
      expect(approved.body.data).toMatchObject({
        status: 'approved',
        version: 4,
        reviewNote: 'Looks good',
      });

      const crossProject = await call(
        'GET',
        `/api/creator/works/${id}`,
        'admin',
      );
      expect(crossProject.status).toBe(200);
      const versions = await call(
        'GET',
        `/api/creator/works/${id}/versions`,
        'admin',
      );
      expect(versions.status).toBe(200);
      expect(
        versions.body.data.map((v: { version: number }) => v.version),
      ).toEqual([4, 3, 2, 1]);

      const restored = await call(
        'POST',
        `/api/creator/works/${id}/restore`,
        'admin',
        {
          version: 1,
          expectedVersion: 4,
        },
      );
      expect(restored.status).toBe(200);
      expect(restored.body.data).toMatchObject({
        title: 'First draft',
        version: 5,
      });
      expect(restored.body.data.content).toBe('');

      const ai = await call('POST', '/api/creator/works/ai', 'admin', {
        projectId: '1',
        mode: 'outline',
        title: 'First draft',
        brief: 'Target readers',
      });
      expect(ai.status).toBe(409);
      expect(ai.body.error.reason).toBe('CREATOR_MODEL_NOT_CONFIGURED');
    } finally {
      await fixture.destroy();
    }
  });
});
