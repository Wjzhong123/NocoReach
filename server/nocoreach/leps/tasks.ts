import type { Application } from '@nocobase/app-server/application';
import type { z } from 'zod';

import { LEPS_PROJECTION_VERSION, LepsTask } from '../../routes/schemas.js';
import { nocoReachToken } from '../../providers/nocoreach.js';
import { projectWork } from '../execution/model.js';
import {
  lepsNotFound,
  lepsParse,
  lepsString,
  lepsTimestamp,
} from './mapper.js';

type Projected = z.infer<typeof LepsTask>;
const MAX_TASKS = 2000;

/**
 * Read-only task status projection. Returns no task inputs, tokens or private artifacts;
 * `humanOwnerBound` only tells the caller whether a real person owns the task.
 */
export async function lepsTasks(
  app: Application,
  projectId?: string,
  allowedProjectIds?: ReadonlySet<string>,
): Promise<Projected[]> {
  if (allowedProjectIds && projectId && !allowedProjectIds.has(projectId))
    return [];
  const runtime = app.container.resolve(nocoReachToken);
  await runtime.ready;
  const filter = projectId ? { projectId } : undefined;
  const raw = await runtime.legacy.db.getRepository('nrTasks').find({
    ...(filter ? { filter } : {}),
    fields: [
      'id',
      'projectId',
      'title',
      'status',
      'evidence',
      'createdAt',
      'updatedAt',
    ],
    sort: '-createdAt',
    limit: MAX_TASKS,
  });
  return (raw as Record<string, unknown>[])
    .filter(
      (row) =>
        !allowedProjectIds || allowedProjectIds.has(String(row.projectId)),
    )
    .map((row) => {
      const toJSON = row.toJSON as (() => Record<string, unknown>) | undefined;
      const data: Record<string, unknown> =
        typeof toJSON === 'function' ? toJSON.call(row) : row;
      const work = projectWork(data);
      const results = (work.results || []).filter(Boolean);
      const lastResult = results[results.length - 1] as
        { content?: unknown } | undefined;
      const summary =
        typeof lastResult?.content === 'string'
          ? lastResult.content.slice(0, 500)
          : null;
      const runs = Array.isArray((work as unknown as { runs?: unknown }).runs)
        ? (work as unknown as { runs: { status?: string }[] }).runs
        : [];
      return lepsParse(LepsTask, {
        taskId: String(data.id),
        projectId: String(data.projectId),
        title: lepsString(data.title),
        status: lepsString(data.status) || null,
        playbookId: work.playbookId ?? null,
        stage: work.stage ?? null,
        boardState: work.boardState ?? null,
        runStatus:
          work.latestRun?.status ?? runs[runs.length - 1]?.status ?? null,
        resultSummary: summary,
        humanOwnerBound:
          typeof work.humanOwnerId === 'string' && work.humanOwnerId.length > 0,
        occurredAt: lepsTimestamp(data.createdAt),
        updatedAt: lepsTimestamp(data.updatedAt),
        projectionVersion: LEPS_PROJECTION_VERSION,
      });
    });
}

export async function lepsTask(
  app: Application,
  taskId: string,
  projectId?: string,
  allowedProjectIds?: ReadonlySet<string>,
): Promise<Projected> {
  const found = (await lepsTasks(app, projectId, allowedProjectIds)).find(
    (row) => row.taskId === taskId,
  );
  if (!found)
    throw lepsNotFound('LEPS_TASK_NOT_FOUND', 'LEPS task was not found.');
  return found;
}
