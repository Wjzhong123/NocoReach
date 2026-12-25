import { defineMigration, type MigrationDefinition } from '@nocobase/db';

const migration: MigrationDefinition = defineMigration({
  name: '202612250102_creator_create_versions',

  async up({ builder }) {
    await builder.createCollection('nrCreatorVersions', (collection) => {
      collection.increments('id');
      collection.integer('workId', { nullable: false });
      collection.string('projectId', { length: 32, nullable: false });
      collection.integer('version', { nullable: false });
      collection.string('title', { length: 255, nullable: false });
      collection.text('outline', { nullable: true });
      collection.text('content', { nullable: true });
      collection.string('note', { length: 255, nullable: true });
      collection.string('createdBy', { length: 64, nullable: false });
      collection.datetime('createdAt', { nullable: false });
      collection.unique(['workId', 'version']);
    });
  },

  async down({ builder }) {
    await builder.dropCollection('nrCreatorVersions');
  },
});

export default migration;
