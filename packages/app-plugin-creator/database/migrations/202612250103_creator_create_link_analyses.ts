import { defineMigration, type MigrationDefinition } from '@nocobase/db';

const migration: MigrationDefinition = defineMigration({
  name: '202612250103_creator_create_link_analyses',

  async up({ builder }) {
    await builder.createCollection('nrCreatorLinkAnalyses', (collection) => {
      collection.increments('id');
      collection.string('projectId', { length: 32, nullable: false });
      collection.string('url', { length: 2048, nullable: false });
      collection.string('sourceType', { length: 32, nullable: false });
      collection.string('status', {
        length: 32,
        nullable: false,
        defaultValue: 'completed',
      });
      collection.text('analysis', { nullable: false });
      collection.integer('inputChars', { nullable: false });
      collection.integer('outputChars', { nullable: false });
      collection.string('modelService', { length: 64, nullable: false });
      collection.string('model', { length: 128, nullable: false });
      collection.string('createdBy', { length: 64, nullable: false });
      collection.datetime('createdAt', { nullable: false });
      collection.index(['projectId', 'createdAt']);
    });
  },

  async down({ builder }) {
    await builder.dropCollection('nrCreatorLinkAnalyses');
  },
});

export default migration;
