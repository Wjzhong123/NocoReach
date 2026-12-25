import { describe, expect, it } from 'vitest';

import plugin from '../../server/index.js';

describe('@nocoreach/app-plugin-creator', () => {
  it('declares only its selected Server capabilities', () => {
    expect(plugin).toMatchObject({
      packageName: '@nocoreach/app-plugin-creator',
      locales: expect.objectContaining({ 'en-US': expect.any(Function) }),
      serviceProviders: expect.any(Array),
      routes: expect.any(Array),
      database: {
        migrations: './database/migrations',
      },
    });
  });
});
