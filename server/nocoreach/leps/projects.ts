import type { z } from 'zod';
import { LEPS_PROJECTION_VERSION, LepsProject } from '../../routes/schemas.js';
import {
  lepsNotFound,
  lepsParse,
  lepsString,
  lepsStrings,
  lepsTimestamp,
} from './mapper.js';
import type { Application } from '@nocobase/app-server/application';
import { nocoReachToken } from '../../providers/nocoreach.js';

/** Project metadata lives in `nrSnapshots` payloads, never in an own projects table. */
export async function lepsProjects(
  app: Application,
  allowedProjectIds?: ReadonlySet<string>,
): Promise<z.infer<typeof LepsProject>[]> {
  const runtime = app.container.resolve(nocoReachToken);
  await runtime.ready;
  const list = (await runtime.plugin.projects.list()).filter(
    (payload: Record<string, unknown>) =>
      !allowedProjectIds || allowedProjectIds.has(String(payload.id)),
  );
  const rows = list.map((payload: Record<string, unknown>) =>
    lepsParse(LepsProject, {
      id: String(payload.id),
      name: lepsString(payload.name),
      domains: lepsStrings(payload.domains),
      language: lepsString(payload.language),
      description: lepsString(payload.description),
      audience: lepsString(payload.audience),
      market: lepsString(payload.market),
      analyticsPropertyId: lepsString(payload.analyticsPropertyId),
      searchConsoleProperty: lepsString(payload.searchConsoleProperty),
      createdAt: lepsTimestamp(payload.createdAt),
    }),
  );
  // The projection version is part of the contract, not an internal snapshot field.
  void LEPS_PROJECTION_VERSION;
  return rows.sort((a, b) => Number(a.id) - Number(b.id));
}

export async function lepsProject(
  app: Application,
  projectId: string,
  allowedProjectIds?: ReadonlySet<string>,
): Promise<z.infer<typeof LepsProject>> {
  const project = (await lepsProjects(app, allowedProjectIds)).find(
    (row) => row.id === projectId,
  );
  if (!project)
    throw lepsNotFound('LEPS_PROJECT_NOT_FOUND', 'LEPS project was not found.');
  return project;
}
