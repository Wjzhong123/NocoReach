import { describe, expect, it } from 'vitest';

import routes from '../../client/routes.js';

describe('@nocoreach/app-plugin-creator client routes', () => {
  it('declares the creator workbench menu and editor detail route', () => {
    const pages = Array.isArray(routes) ? routes : [routes];
    expect(pages).toHaveLength(1);
    const [root] = pages as Array<{
      name: string;
      path: string;
      auth: string;
      authz: string;
      routes: Array<{
        name: string;
        path: string;
        navigation?: { title: string };
        componentLoader: () => Promise<unknown>;
      }>;
    }>;
    expect(root).toMatchObject({ parent: 'app' });
    expect(root.routes).toHaveLength(6);
    expect(root.routes[0]).toMatchObject({
      name: 'creator',
      path: '/creator',
      auth: 'required',
      authz: 'skip',
      navigation: { title: 'navigation.creator' },
    });
    expect(root.routes[1]).toMatchObject({
      name: 'creator-work',
      path: '/creator/works/:id',
    });
    expect(root.routes[2]).toMatchObject({
      name: 'creator-dispatch',
      path: '/creator/dispatch',
    });
    expect(root.routes[3]).toMatchObject({
      name: 'creator-video',
      path: '/creator/video',
    });
    expect(root.routes[4]).toMatchObject({
      name: 'creator-video-detail',
      path: '/creator/video/:id',
    });
    expect(root.routes[5]).toMatchObject({
      name: 'creator-inspiration',
      path: '/creator/inspiration',
    });
    for (const route of root.routes) {
      expect(typeof route.componentLoader).toBe('function');
    }
  });
});
