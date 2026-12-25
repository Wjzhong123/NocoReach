import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import zhCN from '../../client/locales/zh-CN.js';
import creator from '../../client/plugin.js';
import CreatorListPage from '../../client/pages/creator-list-page.js';

const NS = '@nocoreach/app-plugin-creator';

function mockApi(handler: (call: ApiCall) => unknown) {
  const api = vi.fn(handler);
  return { api, fetch: answerApi(api) };
}

describe('CreatorListPage', () => {
  it('renders the Chinese workbench heading and an empty project list', async () => {
    const { api, fetch } = mockApi((call) =>
      call.method === 'GET' && call.path === 'creator/projects'
        ? { data: [] }
        : undefined,
    );

    await renderWithApp(<CreatorListPage />, {
      plugins: [creator()],
      namespace: NS,
      locale: 'zh-CN',
      fetch,
    });

    expect(await screen.findByText(zhCN.list.title)).toBeInTheDocument();
    expect(screen.getByText(zhCN.list.noProject)).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', path: 'creator/projects' }),
    );
  });

  it('shows the forbidden message when membership is missing', async () => {
    const { fetch } = mockApi(
      () =>
        new Response(
          JSON.stringify({
            error: {
              reason: 'CREATOR_MEMBERSHIP_REQUIRED',
              message: 'NocoReach membership is required.',
            },
          }),
          { status: 403, headers: { 'content-type': 'application/json' } },
        ),
    );

    await renderWithApp(<CreatorListPage />, {
      plugins: [creator()],
      namespace: NS,
      locale: 'zh-CN',
      fetch,
    });

    expect(await screen.findByText(zhCN.list.forbidden)).toBeInTheDocument();
  });

  it('renders a loaded empty work list in Chinese', async () => {
    const { fetch } = mockApi((call) => {
      if (call.method === 'GET' && call.path === 'creator/projects') {
        return { data: [{ id: '1', name: 'Project One' }] };
      }
      if (call.method === 'GET' && call.path === 'creator/context') {
        return {
          data: {
            projectId: '1',
            role: 'admin',
            canReview: true,
            aiConfigured: false,
          },
        };
      }
      if (call.method === 'GET' && call.path === 'creator/works') {
        return { data: [], meta: { page: 1, pageSize: 20, total: 0 } };
      }
      return undefined;
    });

    await renderWithApp(<CreatorListPage />, {
      plugins: [creator()],
      namespace: NS,
      locale: 'zh-CN',
      fetch,
    });

    expect(await screen.findByText(zhCN.list.empty)).toBeInTheDocument();
    expect(screen.getByText('Project One')).toBeInTheDocument();
    expect(screen.getByText(zhCN.status.all)).toBeInTheDocument();
  });
});
