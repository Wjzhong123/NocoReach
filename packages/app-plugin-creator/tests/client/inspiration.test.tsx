import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import zhCN from '../../client/locales/zh-CN.js';
import creator from '../../client/plugin.js';
import CreatorInspirationPage from '../../client/pages/creator-inspiration-page.js';

const NS = '@nocoreach/app-plugin-creator';

function mockApi(handler: (call: ApiCall) => unknown) {
  const api = vi.fn(handler);
  return { api, fetch: answerApi(api) };
}

describe('CreatorInspirationPage', () => {
  it('renders the Chinese link teardown page and project history', async () => {
    const { fetch } = mockApi((call) => {
      if (call.method === 'GET' && call.path === 'creator/projects') {
        return { data: [{ id: '1', name: '远山如.智能服装店' }] };
      }
      if (
        call.method === 'GET' &&
        call.path === 'creator/context' &&
        (call.query as Record<string, string> | undefined)?.projectId === '1'
      ) {
        return {
          data: {
            projectId: '1',
            role: 'admin',
            canReview: true,
            aiConfigured: true,
          },
        };
      }
      if (
        call.method === 'GET' &&
        call.path === 'creator/link-analyses' &&
        (call.query as Record<string, string> | undefined)?.projectId === '1'
      ) {
        return {
          data: [
            {
              id: '1',
              projectId: '1',
              url: 'https://ysr.dqg.cc.cd/',
              sourceType: 'website',
              status: 'completed',
              analysis:
                '## Hook & angle\n让买衣不再靠猜\n\n## Structure\n- 开场\n\n## Why it works\n- 有明确承诺\n\n## Reusable topic ideas\n- 冬季穿搭\n\n## Cautions\n- 仅基于公开文本',
              inputChars: 20,
              outputChars: 100,
              modelService: 'agnes-2-5-flash',
              model: 'agnes-2.5-flash',
              createdBy: '1',
              createdAt: '2026-12-25T12:00:00.000Z',
            },
          ],
          meta: { total: 1 },
        };
      }
      return undefined;
    });

    await renderWithApp(<CreatorInspirationPage />, {
      plugins: [creator()],
      namespace: NS,
      locale: 'zh-CN',
      fetch,
    });

    expect(await screen.findByText(zhCN.inspiration.title)).toBeInTheDocument();
    expect(
      await screen.findByText('https://ysr.dqg.cc.cd/'),
    ).toBeInTheDocument();
    expect(screen.getByText('Hook & angle')).toBeInTheDocument();
    expect(screen.getByText('让买衣不再靠猜')).toBeInTheDocument();
  });
});
