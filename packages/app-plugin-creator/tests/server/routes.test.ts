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
import * as linkFetch from '../../server/services/link-fetch.js';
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

const generated: { system: string; prompt: string }[] = [];

async function createHarness(withModel = false) {
  generated.length = 0;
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
    new DefaultCreatorService(
      fixture.database as never,
      withModel
        ? () =>
            ({
              models: {
                services: {
                  defaults: async () => ({
                    chat: { modelService: 'test-service', model: 'test-model' },
                    effectiveChat: {
                      modelService: 'test-service',
                      model: 'test-model',
                      serviceTitle: 'Test',
                      modelLabel: 'Test',
                    },
                  }),
                },
                gateway: {
                  generate: async (input: {
                    system: string;
                    prompt: string;
                  }) => {
                    generated.push({
                      system: input.system,
                      prompt: input.prompt,
                    });
                    if (input.system.includes('JSON array')) {
                      return {
                        text: JSON.stringify([
                          {
                            index: 1,
                            heading: '开场钩子',
                            narration: '别急着买羽绒服，先看这三个细节。',
                            onScreenText: '买羽绒服先看3点',
                            visual: '近景面料特写',
                            motionHint: '推近镜头',
                          },
                        ]),
                      };
                    }
                    if (input.system.includes('HyperFrames scene director')) {
                      return {
                        text: JSON.stringify({
                          heading: '重跑开场',
                          narration: '为什么羽绒服总买贵？',
                          onScreenText: '羽绒服怎么选',
                          visual: '衣架对比',
                          motionHint: '左右摇镜',
                          emphasisWords: ['羽绒服'],
                        }),
                      };
                    }
                    return {
                      text: '## Revised draft\nPolished text.\n\n## Notes\n- Clearer opening.',
                    };
                  },
                },
              },
            }) as never
        : undefined,
    ),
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
  await builder.createCollection('nrCreatorLinkAnalyses', (c) => {
    c.increments('id');
    c.string('projectId', { length: 32, nullable: false });
    c.string('url', { length: 2048, nullable: false });
    c.string('sourceType', { length: 32, nullable: false });
    c.string('status', {
      length: 32,
      nullable: false,
      defaultValue: 'completed',
    });
    c.text('analysis', { nullable: false });
    c.integer('inputChars', { nullable: false });
    c.integer('outputChars', { nullable: false });
    c.string('modelService', { length: 64, nullable: false });
    c.string('model', { length: 128, nullable: false });
    c.string('createdBy', { length: 64, nullable: false });
    c.datetime('createdAt', { nullable: false });
    c.index(['projectId', 'createdAt']);
  });
  await builder.createCollection('nrCreatorVideoPlans', (c) => {
    c.increments('id');
    c.string('projectId', { length: 32, nullable: false });
    c.string('workId', { length: 64, nullable: true });
    c.string('taskId', { length: 64, nullable: true });
    c.string('title', { length: 255, nullable: false });
    c.string('format', { length: 20, nullable: false, defaultValue: 'video' });
    c.string('language', {
      length: 16,
      nullable: false,
      defaultValue: 'zh-CN',
    });
    c.string('stage', {
      length: 32,
      nullable: false,
      defaultValue: 'storyboard',
    });
    c.integer('durationSec', { nullable: false, defaultValue: 60 });
    c.string('ratio', { length: 16, nullable: false, defaultValue: '9:16' });
    c.text('script', { nullable: false });
    c.text('storyboardJson', { nullable: false });
    c.text('captionsJson', { nullable: false });
    c.text('motionJson', { nullable: false });
    c.string('scriptHash', { length: 64, nullable: false, defaultValue: '' });
    c.string('source', { length: 16, nullable: false, defaultValue: 'manual' });
    c.text('notes', { nullable: true });
    c.string('modelService', { length: 64, nullable: true });
    c.string('model', { length: 128, nullable: true });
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
    const { application, fixture } = await createHarness(false);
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

      const coauthor = await call('POST', '/api/creator/works/ai', 'admin', {
        projectId: '1',
        mode: 'coauthor',
        title: 'First draft',
        content: 'Original paragraph.',
        instruction: 'Keep my voice',
      });
      expect(coauthor.status).toBe(409);
      expect(coauthor.body.error.reason).toBe('CREATOR_MODEL_NOT_CONFIGURED');
    } finally {
      await fixture.destroy();
    }
  });

  it('runs coauthor polish through the configured chat model', async () => {
    const { application, fixture } = await createHarness(true);
    try {
      const response = await application.request('/api/creator/works/ai', {
        method: 'POST',
        headers: {
          'x-test-user': 'member',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          projectId: '1',
          mode: 'coauthor',
          title: 'First draft',
          content: 'Original paragraph.',
          instruction: 'Keep my voice',
        }),
      });
      expect(response.status).toBe(200);
      expect((await response.json()).data).toMatchObject({
        mode: 'coauthor',
        text: '## Revised draft\nPolished text.\n\n## Notes\n- Clearer opening.',
      });
      expect(generated.at(-1)?.system).toContain('doc-coauthoring');
      expect(generated.at(-1)?.prompt).toContain('Original paragraph.');
      expect(generated.at(-1)?.prompt).toContain('Keep my voice');
    } finally {
      await fixture.destroy();
    }
  });

  it('analyzes a public link with OpenViking style sections and stores it', async () => {
    const fetchSpy = vi.spyOn(linkFetch, 'fetchPublicLink').mockResolvedValue({
      url: 'https://ysr.dqg.cc.cd/',
      title: '远山如',
      text: '让买衣不再靠猜。智能服装店提供穿搭建议。',
    });
    const { application, fixture } = await createHarness(true);
    try {
      const response = await application.request('/api/creator/link-analyses', {
        method: 'POST',
        headers: {
          'x-test-user': 'member',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          projectId: '1',
          url: 'https://ysr.dqg.cc.cd/',
        }),
      });
      expect(response.status).toBe(201);
      const body = (await response.json()).data;
      expect(body).toMatchObject({
        projectId: '1',
        url: 'https://ysr.dqg.cc.cd/',
        sourceType: 'website',
        status: 'completed',
        inputChars: 20,
      });
      expect(body.analysis).toContain('## Revised draft');
      expect(generated.at(-1)?.system).toContain('OpenViking style');
      expect(generated.at(-1)?.prompt).toContain('让买衣不再靠猜');
      expect(fetchSpy).toHaveBeenCalledWith('https://ysr.dqg.cc.cd/');

      const list = await application.request(
        '/api/creator/link-analyses?projectId=1',
        { headers: { 'x-test-user': 'member' } },
      );
      expect(list.status).toBe(200);
      expect((await list.json()).data).toHaveLength(1);
    } finally {
      fetchSpy.mockRestore();
      await fixture.destroy();
    }
  });

  it('aggregates real dispatch records and enforces project membership', async () => {
    const { application, fixture, conn } = await createHarness(false);
    try {
      const as = (user?: string) => ({
        headers: user ? { 'x-test-user': user } : {},
      });
      const anonymous = await application.request(
        '/api/creator/dispatch?projectId=1',
      );
      expect(anonymous.status).toBe(401);

      const outsider = await application.request(
        '/api/creator/dispatch?projectId=1',
        as('outsider'),
      );
      expect(outsider.status).toBe(403);
      expect((await outsider.json()).error.reason).toBe(
        'CREATOR_MEMBERSHIP_REQUIRED',
      );

      const crossProject = await application.request(
        '/api/creator/dispatch?projectId=2',
        as('member'),
      );
      expect(crossProject.status).toBe(403);
      expect((await crossProject.json()).error.reason).toBe(
        'CREATOR_PROJECT_FORBIDDEN',
      );

      const now = '2026-12-25T12:00:00.000Z';
      await conn.query
        .insertInto('nrCreatorWorks')
        .values([
          {
            id: 2,
            projectId: '1',
            title: '冬季穿搭测试',
            format: 'article',
            language: 'zh-CN',
            opportunityId: null,
            taskId: 'task-1',
            brief: null,
            outline: null,
            content: '正文',
            status: 'approved',
            version: 2,
            reviewNote: '审核通过',
            reviewedBy: 'u-admin',
            reviewedAt: now,
            createdBy: 'u-member',
            createdAt: now,
            updatedAt: now,
          },
          {
            id: 3,
            projectId: '2',
            title: '其他项目稿件',
            format: 'article',
            language: 'zh-CN',
            opportunityId: null,
            taskId: 'task-2',
            brief: null,
            outline: null,
            content: null,
            status: 'draft',
            version: 1,
            reviewNote: null,
            reviewedBy: null,
            reviewedAt: null,
            createdBy: 'u-member',
            createdAt: now,
            updatedAt: now,
          },
        ])
        .execute();
      await conn.query
        .insertInto('nrCreatorLinkAnalyses')
        .values({
          id: 1,
          projectId: '1',
          url: 'https://ysr.dqg.cc.cd/',
          sourceType: 'website',
          status: 'completed',
          analysis: '## Hook & angle\n让买衣不再靠猜',
          inputChars: 20,
          outputChars: 100,
          modelService: 'test-service',
          model: 'test-model',
          createdBy: 'u-member',
          createdAt: now,
        })
        .execute();
      await conn.query
        .insertInto('nrCreatorVersions')
        .values({
          id: 1,
          workId: 2,
          projectId: '1',
          version: 2,
          title: '冬季穿搭测试',
          outline: null,
          content: '正文',
          note: '版本快照',
          createdBy: 'u-member',
          createdAt: now,
        })
        .execute();

      const response = await application.request(
        '/api/creator/dispatch?projectId=1',
        as('member'),
      );
      expect(response.status).toBe(200);
      const body = (await response.json()).data;
      expect(body).toMatchObject({
        projectId: '1',
        aiConfigured: false,
        counts: {
          draft: 0,
          review: 0,
          approved: 1,
          changes_requested: 0,
          archived: 0,
          linkAnalyses: 1,
          versions: 1,
          relatedTasks: 1,
        },
      });
      expect(body.stages.map((stage: { key: string }) => stage.key)).toEqual([
        'inspiration',
        'draft',
        'review',
        'approved',
      ]);
      expect(body.queue).toEqual([
        {
          id: '2',
          title: '冬季穿搭测试',
          status: 'approved',
          version: 2,
          updatedAt: now,
          taskId: 'task-1',
          reviewNote: '审核通过',
        },
      ]);
      expect(body.activities).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: 'analysis:1',
            kind: 'link_analysis',
            title: 'https://ysr.dqg.cc.cd/',
          }),
          expect.objectContaining({
            id: 'work:2:2',
            kind: 'work',
            title: '冬季穿搭测试',
            taskId: 'task-1',
          }),
          expect.objectContaining({
            id: 'version:1',
            kind: 'version',
            summary: '版本快照',
            taskId: 'task-1',
          }),
        ]),
      );
      expect(body.relatedTasks).toEqual([
        {
          taskId: 'task-1',
          workCount: 1,
          latestWorkId: '2',
          latestWorkTitle: '冬季穿搭测试',
        },
      ]);
      expect(JSON.stringify(body)).not.toContain('其他项目稿件');
      expect(findUndeclaredApiRoutes(application)).toEqual([]);
      const document = await generateApiDocument(application, {
        info: { title: 'creator test', version: '0' },
      });
      expect(findApiDocumentSchemaProblems(document)).toEqual([]);
      expect(JSON.stringify(document)).toContain('creatorGetDispatch');
    } finally {
      await fixture.destroy();
    }
  });

  it('protects video plans and enforces model configuration and access scope', async () => {
    const { application, fixture } = await createHarness(false);
    try {
      const anon = await application.request(
        '/api/creator/video-plans?projectId=1',
      );
      expect(anon.status).toBe(401);

      const outsider = await application.request(
        '/api/creator/video-plans?projectId=1',
        { headers: { 'x-test-user': 'outsider' } },
      );
      expect(outsider.status).toBe(403);

      const noModel = await application.request('/api/creator/video-plans', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-test-user': 'member',
        },
        body: JSON.stringify({
          projectId: '1',
          title: '测试视频',
          script: '第一句钩子',
          generate: true,
        }),
      });
      expect(noModel.status).toBe(409);

      const crossProject = await application.request(
        '/api/creator/video-plans?projectId=2',
        { headers: { 'x-test-user': 'member' } },
      );
      expect(crossProject.status).toBe(403);
    } finally {
      await fixture.destroy();
    }
  });

  it('creates, rebuilds, single-scene regenerates and guards video plans with optimistic lock', async () => {
    const { application, fixture } = await createHarness(true);
    const as = (method = 'GET', body?: unknown) => ({
      method,
      headers: { 'content-type': 'application/json', 'x-test-user': 'member' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    try {
      const createRes = await application.request(
        '/api/creator/video-plans',
        as('POST', {
          projectId: '1',
          title: '羽绒服选购短视频',
          durationSec: 45,
          ratio: '9:16',
          script:
            '## 开场\n别急着买贵的羽绒服\n## 细节\n看含绒量和充绒量\n## 结尾\n收藏起来慢慢对比',
        }),
      );
      expect(createRes.status).toBe(201);
      const created = (await createRes.json()).data;
      expect(created.stale).toBe(false);
      const scenes = JSON.parse(created.storyboardJson);
      expect(scenes.length).toBeGreaterThanOrEqual(3);
      expect(JSON.parse(created.captionsJson).length).toBe(scenes.length);
      expect(JSON.parse(created.motionJson).length).toBe(scenes.length);

      // stale optimistic lock token must be rejected with 409
      await new Promise((r) => setTimeout(r, 20));
      const patchRes = await application.request(
        `/api/creator/video-plans/${created.id}`,
        as('PATCH', {
          expectedUpdatedAt: created.updatedAt,
          notes: '改备注',
        }),
      );
      expect(patchRes.status).toBe(200);
      const patched = (await patchRes.json()).data;

      const stalePatch = await application.request(
        `/api/creator/video-plans/${created.id}`,
        as('PATCH', {
          expectedUpdatedAt: created.updatedAt,
          title: '过期版本标题',
        }),
      );
      expect(stalePatch.status).toBe(409);

      const rerun = await application.request(
        `/api/creator/video-plans/${created.id}/ai`,
        as('POST', {
          expectedUpdatedAt: patched.updatedAt,
          target: 'storyboard',
          sceneIndex: 1,
        }),
      );
      expect(rerun.status).toBe(200);
      const rerunData = (await rerun.json()).data;
      expect(rerunData.script).toContain('为什么羽绒服总买贵？');
      expect(rerunData.script).toContain('看含绒量和充绒量');
      expect(rerunData.source).toBe('ai');

      const overview = await application.request(
        '/api/creator/video-plans/overview?projectId=1',
        as(),
      );
      expect(overview.status).toBe(200);
      expect((await overview.json()).data.totals.plans).toBe(1);

      expect(findUndeclaredApiRoutes(application)).toEqual([]);
      const document = await generateApiDocument(application, {
        info: { title: 'creator test', version: '0' },
      });
      expect(findApiDocumentSchemaProblems(document)).toEqual([]);
      expect(JSON.stringify(document)).toContain(
        'creatorGenerateVideoPlanPart',
      );
    } finally {
      await fixture.destroy();
    }
  });
});
