import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import zhCN from '../../client/locales/zh-CN.js';
import CreatorVideoDetailPage from '../../client/pages/creator-video-detail-page.js';
import CreatorVideoListPage from '../../client/pages/creator-video-list-page.js';
import creator from '../../client/plugin.js';

const NS = '@nocoreach/app-plugin-creator';

function mockApi(handler: (call: ApiCall) => unknown) {
  const api = vi.fn(handler);
  return { api, fetch: answerApi(api) };
}

const plan = {
  id: '1',
  projectId: '1',
  workId: null,
  taskId: null,
  title: '羽绒服选购短视频',
  format: 'video',
  language: 'zh-CN',
  stage: 'storyboard',
  durationSec: 45,
  ratio: '9:16',
  script: '别急着买贵的羽绒服\n看含绒量和充绒量',
  storyboardJson: JSON.stringify([
    {
      index: 1,
      heading: '开场钩子',
      durationSec: 22,
      visual: '羽绒服挂拍近景',
      narration: '别急着买贵的羽绒服',
      onScreenText: '羽绒服选购',
      captionText: '别急着买贵的羽绒服',
      emphasisWords: ['羽绒服'],
      motionHint: '推近镜头',
      sourceLine: '别急着买贵的羽绒服',
    },
  ]),
  captionsJson: JSON.stringify([
    {
      index: 1,
      startSec: 0,
      endSec: 22,
      text: '别急着买贵的羽绒服',
      emphasisWords: ['羽绒服'],
      kind: 'hook',
    },
  ]),
  motionJson: JSON.stringify([
    {
      sceneIndex: 1,
      layerKind: 'title-card',
      text: '羽绒服选购',
      emphasisWords: ['羽绒服'],
      startSec: 0,
      durationSec: 4,
      transition: 'fade-up',
      easing: 'spring',
      backgroundStyle: 'clean solid card',
      safeArea: '9:16 center safe area',
    },
  ]),
  scriptHash: 'hash',
  stale: false,
  source: 'manual',
  notes: null,
  modelService: null,
  model: null,
  createdBy: 'u-member',
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:00:00.000Z',
};

describe('CreatorVideo pages', () => {
  it('renders the video plan list with honest scope and real items', async () => {
    const { api, fetch } = mockApi((call) => {
      if (call.method === 'GET' && call.path === 'creator/projects') {
        return { data: [{ id: '1', name: '远山如.智能服装店' }] };
      }
      if (
        call.method === 'GET' &&
        call.path === 'creator/video-plans/overview'
      ) {
        return {
          data: {
            projectId: '1',
            aiConfigured: true,
            totals: {
              plans: 1,
              scripts: 1,
              storyboards: 1,
              captions: 1,
              motion: 1,
              scenes: 1,
            },
            stages: [
              {
                stage: 'storyboard',
                count: 1,
                latestTitle: '羽绒服选购短视频',
                latestId: '1',
              },
            ],
            pipelineStages: [],
            items: [plan],
          },
        };
      }
      throw new Error(`Unexpected API call: ${call.method} ${call.path}`);
    });

    await renderWithApp(<CreatorVideoListPage />, {
      plugins: [creator()],
      route: '/creator/video',
      namespace: NS,
      locale: 'zh-CN',
      fetch,
    });

    expect(await screen.findAllByText('羽绒服选购短视频')).not.toHaveLength(0);
    expect(screen.getByText(zhCN.video.honestTitle)).toBeInTheDocument();
    expect(screen.getByText(zhCN.video.honestBody)).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: new RegExp(zhCN.video.newPlan) })
        .length,
    ).toBeGreaterThan(0);
    expect(api.mock.calls.map(([call]) => call.path)).toEqual(
      expect.arrayContaining([
        'creator/projects',
        'creator/video-plans/overview',
      ]),
    );
  });

  it('renders the video detail with per-scene rerun and tabs', async () => {
    const { fetch } = mockApi((call) => {
      if (call.method === 'GET' && call.path === 'creator/video-plans/1') {
        return { data: plan };
      }
      throw new Error(`Unexpected API call: ${call.method} ${call.path}`);
    });

    await renderWithApp(<CreatorVideoDetailPage />, {
      plugins: [creator()],
      route: '/creator/video/1',
      namespace: NS,
      locale: 'zh-CN',
      fetch,
    });

    expect(
      await screen.findByLabelText(zhCN.video.scriptLabel),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('tab', { name: zhCN.video.tabs.storyboard }),
    );
    expect(
      await screen.findByDisplayValue('别急着买贵的羽绒服'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: new RegExp(zhCN.video.regenerateScene),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: zhCN.video.tabs.captions }),
    ).toBeInTheDocument();
  });
});
