import { defineMigration, type MigrationDefinition } from '@nocobase/db';

const migration: MigrationDefinition = defineMigration({
  name: '202612250104_creator_create_video_plans',

  async up({ builder }) {
    await builder.createCollection('nrCreatorVideoPlans', (collection) => {
      collection.increments('id');
      collection.string('projectId', { length: 32, nullable: false });
      collection.string('workId', { length: 64, nullable: true });
      collection.string('taskId', { length: 64, nullable: true });
      collection.string('title', { length: 255, nullable: false });
      collection.string('format', {
        length: 20,
        nullable: false,
        defaultValue: 'video',
      });
      collection.string('language', {
        length: 16,
        nullable: false,
        defaultValue: 'zh-CN',
      });
      collection.string('stage', {
        length: 32,
        nullable: false,
        defaultValue: 'storyboard',
      });
      collection.integer('durationSec', { nullable: false, defaultValue: 60 });
      collection.string('ratio', {
        length: 16,
        nullable: false,
        defaultValue: '9:16',
      });
      collection.text('script', { nullable: false });
      collection.text('storyboardJson', { nullable: false });
      collection.text('captionsJson', { nullable: false });
      collection.text('motionJson', { nullable: false });
      collection.string('scriptHash', {
        length: 64,
        nullable: false,
        defaultValue: '',
      });
      collection.string('source', {
        length: 16,
        nullable: false,
        defaultValue: 'manual',
      });
      collection.text('notes', { nullable: true });
      collection.string('modelService', { length: 64, nullable: true });
      collection.string('model', { length: 128, nullable: true });
      collection.string('createdBy', { length: 64, nullable: false });
      collection.datetime('createdAt', { nullable: false });
      collection.datetime('updatedAt', { nullable: false });
      collection.index(['projectId', 'stage']);
      collection.index(['projectId', 'updatedAt']);
    });
  },

  async down({ builder }) {
    await builder.dropCollection('nrCreatorVideoPlans');
  },
});

export default migration;
