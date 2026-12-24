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
import type { StrategyState } from '../../shared/strategy-model.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    secrets: { keys: [{ version: 1, key: randomBytes(32).toString('hex') }] },
  },
});

test('LEPS opportunities project StrategyState cards with lifecycle and evidence flags', async ({
  testApp,
}) => {
  const runtime = testApp.application.container.resolve(nocoReachToken);
  await runtime.ready;
  await runtime.plugin.projects.create({
    name: 'Growth',
    domain: 'growth.example.test',
  });
  const state: StrategyState = {
    revision: 3,
    goal: null,
    proposals: [],
    insights: {
      generatedAt: '2026-12-02T00:00:00.000Z',
      items: [
        {
          id: 'O-1',
          title: 'Refresh the pricing page',
          observation: 'Pricing copy is dated.',
          meaning: 'Buyers cannot compare plans.',
          evidenceText: 'Cited signal.',
          limitation: 'Single source.',
          suggestion: 'Rewrite the comparison table.',
          objective: 'Improve conversion.',
          source: 'analysis',
          signalIds: ['signal-1', 'missing-signal'],
          sources: ['https://example.test/pricing', 'Internal note'],
          firstSeenAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-02T00:00:00.000Z',
        },
      ],
      evidence: {
        capturedAt: '2026-12-02T00:00:00.000Z',
        availableThrough: null,
        periodDays: 28,
        searchQueries: [],
        pages: [],
        industryCandidates: [],
        limitations: [],
        signals: {
          computedAt: '2026-12-02T00:00:00.000Z',
          coverage: {},
          missing: [],
          items: [
            {
              key: 'signal-1',
              type: 'change',
              source: 'web',
              title: 'Pricing changed',
              facts: ['Competitor lowered price'],
              url: 'https://example.test/change',
              strength: 0.8,
              actionable: true,
              action: 'Update pricing',
              isNew: true,
            },
          ],
        },
      },
    },
  };
  await runtime.legacy.db.getRepository('nrSnapshots').create({
    values: { key: 'strategy:1', payload: state },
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
        name: 'LEPS opportunities',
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

  const list = await call('/opportunities?projectId=1');
  expect(list.status).toBe(200);
  const body = (await list.json()) as {
    data: {
      opportunityId: string;
      externalStatus: string;
      evidenceIncomplete: boolean;
      strategyRevision: number;
      projectionVersion: string;
      evidenceRefs: unknown[];
    }[];
    meta: { total: number; projectionVersion: string };
  };
  expect(body.meta.total).toBe(1);
  expect(body.data[0]).toMatchObject({
    opportunityId: 'O-1',
    externalStatus: 'pending',
    evidenceIncomplete: true,
    strategyRevision: 3,
    projectionVersion: '1.0',
  });
  expect(body.data[0].evidenceRefs).toHaveLength(1);

  expect((await call('/opportunities/O-1?projectId=1')).status).toBe(200);
  expect((await call('/opportunities/O-1?projectId=2')).status).toBe(403);
  expect(
    (await call('/opportunities?projectId=1&status=archived')).status,
  ).toBe(200);
});
