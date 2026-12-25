import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { CreatorProvider } from './creator.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  CreatorProvider,
];

export default serviceProviders;
