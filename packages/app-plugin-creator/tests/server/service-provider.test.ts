import { databaseManagerToken } from '@nocobase/db';
import { ServiceContainer } from '@nocobase/service-provider';
import { describe, expect, it } from 'vitest';

import { CreatorProvider } from '../../server/providers/creator.js';
import { DefaultCreatorService } from '../../server/services/creator.js';
import { creatorServiceToken } from '../../server/tokens.js';

describe('@nocoreach/app-plugin-creator service provider', () => {
  it('registers the creator service as a lazy singleton', () => {
    const container = new ServiceContainer();
    container.instance(databaseManagerToken, {} as never);
    const provider = new CreatorProvider({ container });

    expect(provider.name).toBe('@nocoreach/app-plugin-creator');
    expect(container.resolveIfCreated(creatorServiceToken)).toBeUndefined();

    provider.register();
    const service = container.resolve(creatorServiceToken);
    expect(service).toBeInstanceOf(DefaultCreatorService);
    expect(container.resolve(creatorServiceToken)).toBe(service);
  });
});
