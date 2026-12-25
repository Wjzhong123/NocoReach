import { fileURLToPath } from 'node:url';

import { validateMigrations } from '@nocobase/db';
import { describeMigration } from '@nocobase/app-testing/server';
import { describe, expect, it } from 'vitest';

import metadata from '../../package.json' with { type: 'json' };

const migrationsDirectory = fileURLToPath(
  new URL('../../database/migrations', import.meta.url),
);
const sources = [
  { packageName: metadata.name, directory: migrationsDirectory },
];

describe('@nocoreach/app-plugin-creator migrations', () => {
  it('loads valid migrations', async () => {
    const migrations = await validateMigrations(migrationsDirectory);
    expect(migrations.map((m) => m.name)).toEqual([
      '202612250101_creator_create_works',
      '202612250102_creator_create_versions',
      '202612250103_creator_create_link_analyses',
      '202612250104_creator_create_video_plans',
    ]);
  });
});

describeMigration('202612250101_creator_create_works', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('nrCreatorWorks').toHaveField('projectId', {
      type: 'string',
      nullable: false,
      length: 32,
    });
    await expectCollection('nrCreatorWorks').toHaveField('version', {
      type: 'integer',
      nullable: false,
    });
    await expectCollection('nrCreatorWorks').toHaveField('status', {
      type: 'string',
      nullable: false,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('nrCreatorWorks').not.toExist();
  },
});

describeMigration('202612250102_creator_create_versions', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('nrCreatorVersions').toHaveField('workId', {
      type: 'integer',
      nullable: false,
    });
    await expectCollection('nrCreatorVersions').toHaveField('version', {
      type: 'integer',
      nullable: false,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('nrCreatorVersions').not.toExist();
  },
});

describeMigration('202612250103_creator_create_link_analyses', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('nrCreatorLinkAnalyses').toHaveField('projectId', {
      type: 'string',
      nullable: false,
      length: 32,
    });
    await expectCollection('nrCreatorLinkAnalyses').toHaveField('url', {
      type: 'string',
      nullable: false,
      length: 2048,
    });
    await expectCollection('nrCreatorLinkAnalyses').toHaveField('analysis', {
      type: 'text',
      nullable: false,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('nrCreatorLinkAnalyses').not.toExist();
  },
});

describeMigration('202612250104_creator_create_video_plans', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('nrCreatorVideoPlans').toHaveField('projectId', {
      type: 'string',
      nullable: false,
      length: 32,
    });
    await expectCollection('nrCreatorVideoPlans').toHaveField('scriptHash', {
      type: 'string',
      nullable: false,
      length: 64,
    });
    await expectCollection('nrCreatorVideoPlans').toHaveField(
      'storyboardJson',
      {
        type: 'text',
        nullable: false,
      },
    );
  },
  down: async ({ expectCollection }) => {
    await expectCollection('nrCreatorVideoPlans').not.toExist();
  },
});
