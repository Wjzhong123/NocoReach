import { defineMigration, type MigrationDefinition } from '@nocobase/db';

const migration: MigrationDefinition = defineMigration({
  name: '202612250101_creator_create_works',

  async up({ builder }) {
    await builder.createCollection('nrCreatorWorks', (collection) => {
      collection.increments('id');
      collection.string('projectId', { length: 32, nullable: false });
      collection.string('title', { length: 255, nullable: false });
      collection.string('format', {
        length: 20,
        nullable: false,
        defaultValue: 'article',
      });
      collection.string('language', {
        length: 16,
        nullable: false,
        defaultValue: 'zh-CN',
      });
      collection.string('opportunityId', { length: 64, nullable: true });
      collection.string('taskId', { length: 64, nullable: true });
      collection.text('brief', { nullable: true });
      collection.text('outline', { nullable: true });
      collection.text('content', { nullable: true });
      collection.string('status', {
        length: 32,
        nullable: false,
        defaultValue: 'draft',
      });
      collection.integer('version', { nullable: false, defaultValue: 1 });
      collection.text('reviewNote', { nullable: true });
      collection.string('reviewedBy', { length: 64, nullable: true });
      collection.datetime('reviewedAt', { nullable: true });
      collection.string('createdBy', { length: 64, nullable: false });
      collection.datetime('createdAt', { nullable: false });
      collection.datetime('updatedAt', { nullable: false });
      collection.index(['projectId', 'status']);
      collection.index(['projectId', 'updatedAt']);
    });
  },

  async down({ builder }) {
    await builder.dropCollection('nrCreatorWorks');
  },
});

export default migration;
