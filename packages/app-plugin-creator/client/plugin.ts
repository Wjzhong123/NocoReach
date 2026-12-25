import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import locales from './locales/index.js';
import routes from './routes.js';

const creator: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocoreach/app-plugin-creator',
  locales,
  routes,
});

export default creator;
