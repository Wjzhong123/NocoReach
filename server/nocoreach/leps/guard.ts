import {
  isServiceAccount,
  type AuthEnv,
} from '@nocobase/app-plugin-authentication/server';
import type { AuthorizationEnv } from '@nocobase/app-plugin-authorization/server';
import {
  isApiKeySession,
  scopedApiKeysToken,
} from '@nocobase/app-plugin-api-keys/server';
import type { Application } from '@nocobase/app-server/application';
import { ApiError } from '@nocobase/app-server/router';
import type { Context } from 'hono';

import { nocoReachToken } from '../../providers/nocoreach.js';

export type LepsReadScope = {
  userId: string;
  keyScope: unknown;
  projectId: string | null;
  allowedProjects: Set<string>;
};

const unauthenticated = () =>
  new ApiError({
    status: 'UNAUTHENTICATED',
    reason: 'LEPS_SCOPED_KEY_REQUIRED',
    domain: 'nocoreach',
    message: 'A valid scoped NocoReach API key is required for LEPS endpoints.',
  });

const forbiddenProject = () =>
  new ApiError({
    status: 'PERMISSION_DENIED',
    reason: 'LEPS_PROJECT_FORBIDDEN',
    domain: 'nocoreach',
    message: 'The LEPS scoped key does not grant access to this project.',
  });

/**
 * LEPS endpoints expose only a scoped, read-only projection. Legacy full-access keys
 * and service identities are rejected; browser sessions are narrowed by the same
 * business access layer.
 */
export async function authorizeLepsRead(
  app: Application,
  context: Context<AuthEnv & AuthorizationEnv>,
  projectId?: string | null,
): Promise<LepsReadScope> {
  const session = context.get('auth');
  if (!session) throw unauthenticated();
  const runtime = app.container.resolve(nocoReachToken);
  await runtime.ready;
  const keys = app.container.resolve(scopedApiKeysToken);
  const keyHeader = context.req.header('x-api-key');
  const keySession = isApiKeySession(session, context.req.raw.headers);
  const keyScope = await keys.resolve(session, context.req.raw);
  const projects = (await runtime.plugin.projects.list()) as Record<
    string,
    unknown
  >[];

  if (keyHeader || keySession) {
    if (!keySession || !keyScope || keyScope.permissions === null)
      throw unauthenticated();
  } else if (isServiceAccount(session.user)) {
    // A service identity must never pretend to be a human owner or bypass scoped keys.
    throw unauthenticated();
  }

  // For scoped keys, the key object allowlist is the outer boundary; the legacy
  // business access layer then narrows it to projects the key owner can actually read.
  const scopedProjects = keyScope?.objects('nocoreach.projects');
  const allowed = await runtime.legacy.db.access!.run(
    {
      userId: session.user.id,
      http: context.req.raw,
      context: context.get('authz'),
      ...(keyScope ? { keyScope } : {}),
    },
    async () => {
      const visible = new Set<string>();
      for (const p of projects) {
        const id = String(p.id);
        if (
          scopedProjects &&
          scopedProjects !== 'all' &&
          !scopedProjects.includes(id)
        )
          continue;
        if (await runtime.legacy.db.access!.allows('nrProjects', 'list', id))
          visible.add(id);
      }
      if (projectId && !visible.has(projectId)) throw forbiddenProject();
      return visible;
    },
  );
  return {
    userId: session.user.id,
    keyScope,
    projectId: projectId ?? null,
    allowedProjects: allowed,
  };
}

/** No LEPS endpoint creates, mutates or queues a runner task. */
export function refuseLepsMutation(): never {
  throw new ApiError({
    status: 'PERMISSION_DENIED',
    reason: 'LEPS_READ_ONLY',
    domain: 'nocoreach',
    message: 'LEPS integration endpoints are read-only.',
  });
}

/** The exact project set the caller's scoped key may read; used by every projection. */
export async function allowedLepsProjects(
  app: Application,
  context: Context<AuthEnv & AuthorizationEnv>,
): Promise<Set<string>> {
  const runtime = app.container.resolve(nocoReachToken);
  await runtime.ready;
  const session = context.get('auth');
  if (!session) throw unauthenticated();
  const keys = app.container.resolve(scopedApiKeysToken);
  const keyScope = await keys.resolve(session, context.req.raw);
  const scopedProjects = keyScope?.objects('nocoreach.projects');
  const projects = (await runtime.plugin.projects.list()) as Record<
    string,
    unknown
  >[];
  return runtime.legacy.db.access!.run(
    {
      userId: session.user.id,
      http: context.req.raw,
      context: context.get('authz'),
      ...(keyScope ? { keyScope } : {}),
    },
    async () => {
      const allowed = new Set<string>();
      for (const p of projects) {
        const id = String(p.id);
        if (
          scopedProjects &&
          scopedProjects !== 'all' &&
          !scopedProjects.includes(id)
        )
          continue;
        if (await runtime.legacy.db.access!.allows('nrProjects', 'list', id))
          allowed.add(id);
      }
      return allowed;
    },
  );
}
