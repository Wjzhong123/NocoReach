import { databaseManagerToken } from '@nocobase/db';
import {
  agentsToken,
  type Agents,
} from '@nocobase/app-plugin-agents/server/tokens';
import {
  ServiceProvider,
  type ServiceContainer,
} from '@nocobase/service-provider';

import { DefaultCreatorService } from '../services/creator.js';
import { creatorServiceToken } from '../tokens.js';

export interface CreatorProviderApplication {
  readonly container: ServiceContainer;
}

export class CreatorProvider extends ServiceProvider<CreatorProviderApplication> {
  public readonly name: string = '@nocoreach/app-plugin-creator';

  public override register(): void {
    this.app.container.singleton(
      creatorServiceToken,
      (resolver) =>
        new DefaultCreatorService(
          resolver.resolve(databaseManagerToken),
          (): Agents | undefined =>
            resolver.has(agentsToken)
              ? resolver.resolve(agentsToken)
              : undefined,
        ),
    );
  }
}
