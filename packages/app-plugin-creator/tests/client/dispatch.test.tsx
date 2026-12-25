import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import zhCN from '../../client/locales/zh-CN.js';
import CreatorDispatchPage from '../../client/pages/creator-dispatch-page.js';
import creator from '../../client/plugin.js';

const NS = '@nocoreach/app-plugin-creator';

function mockApi(handler: (call: ApiCall) => unknown) {
  const api = vi.fn(handler);
  return { api, fetch: answerApi(api) };
}

describe('CreatorDispatchPage', () => {
  it('renders the Chinese dispatch view with real queue, actions and tasks', async () => {
    const { api, fetch } = mockApi((call) => {
      if (call.method === 'GET' && call.path === 'creator/projects') {
        return { data: [{ id: '1', name: '远山如.智能服装店' }] };
      }
      if (
        call.method === 'GET' &&
        call.path === 'creator/dispatch' &&
        (call.query as Record<string, string> | undefined)?.projectId === '1'
      ) {
        return {
          data: {
            projectId: '1',
            aiConfigured: true,
            counts: {
              draft: 1,
              review: 1,
              approved: 0,
              changes_requested: 0,
              archived: 0,
              linkAnalyses: 1,
              versions: 1,
              relatedTasks: 1,
            },
            stages: [
              {
                key: 'inspiration',
                count: 1,
                latestTitle: 'https://ysr.dqg.cc.cd/',
                latestAt: '2026-12-25T12:00:00.000Z',
                latestWorkId: null,
                latestTaskId: null,
              },
              {
                key: 'draft',
                count: 1,
                latestTitle: '冬季穿搭草稿',
                latestAt: '2026-12-25T12:01:00.000Z',
                latestWorkId: '2',
                latestTaskId: 'task-1',
              },
              {
                key: 'review',
                count: 1,
                latestTitle: '冬季穿搭待审',
                latestAt: '2026-12-25T12:02:00.000Z',
                latestWorkId: '3',
                latestTaskId: 'task-1',
              },
              {
                key: 'approved',
                count: 0,
                latestTitle: null,
                latestAt: null,
                latestWorkId: null,
                latestTaskId: null,
              },
            ],
            queue: [
              {
                id: '3',
                title: '冬季穿搭待审',
                status: 'review',
                version: 3,
                updatedAt: '2026-12-25T12:02:00.000Z',
                taskId: 'task-1',
                reviewNote: '等待审核',
              },
              {
                id: '2',
                title: '冬季穿搭草稿',
                status: 'draft',
                version: 2,
                updatedAt: '2026-12-25T12:01:00.000Z',
                taskId: 'task-1',
                reviewNote: null,
              },
            ],
            activities: [
              {
                id: 'analysis:1',
                kind: 'link_analysis',
                title: 'https://ysr.dqg.cc.cd/',
                status: 'completed',
                summary: 'OpenViking style link teardown (website)',
                createdAt: '2026-12-25T12:00:00.000Z',
                createdBy: 'u-member',
                workId: null,
                taskId: null,
                version: null,
              },
              {
                id: 'work:3:3',
                kind: 'work',
                title: '冬季穿搭待审',
                status: 'review',
                summary: '等待审核',
                createdAt: '2026-12-25T12:02:00.000Z',
                createdBy: 'u-member',
                workId: '3',
                taskId: 'task-1',
                version: 3,
              },
              {
                id: 'version:1',
                kind: 'version',
                title: '冬季穿搭草稿',
                status: 'snapshot',
                summary: 'Version 2 snapshot',
                createdAt: '2026-12-25T12:03:00.000Z',
                createdBy: 'u-member',
                workId: '2',
                taskId: 'task-1',
                version: 2,
              },
            ],
            relatedTasks: [
              {
                taskId: 'task-1',
                workCount: 2,
                latestWorkId: '3',
                latestWorkTitle: '冬季穿搭待审',
              },
            ],
          },
        };
      }
      throw new Error(`Unexpected API call: ${call.method} ${call.path}`);
    });

    await renderWithApp(<CreatorDispatchPage />, {
      plugins: [creator()],
      namespace: NS,
      locale: 'zh-CN',
      fetch,
    });

    expect(await screen.findByText(zhCN.dispatch.title)).toBeInTheDocument();
    expect(
      await screen.findByText(zhCN.dispatch.honestTitle),
    ).toBeInTheDocument();
    expect(api.mock.calls.map(([call]) => call.path)).toEqual(
      expect.arrayContaining(['creator/projects', 'creator/dispatch']),
    );
    expect(screen.getByText(zhCN.dispatch.honestBody)).toBeInTheDocument();
    expect(screen.getByText(zhCN.dispatch.queueTitle)).toBeInTheDocument();
    expect(screen.getAllByText('冬季穿搭待审').length).toBeGreaterThan(0);
    expect(screen.getAllByText('冬季穿搭草稿').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('https://ysr.dqg.cc.cd/').length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('Version 2 snapshot')).toBeInTheDocument();
    expect(
      screen.getByText(zhCN.dispatch.relatedTasksTitle),
    ).toBeInTheDocument();
    expect(screen.getByText('#task-1 · 冬季穿搭待审')).toBeInTheDocument();
  });
});
