import type { Application } from '@nocobase/app-server/application';
import type { z } from 'zod';

import {
  citedSignals,
  opportunityState,
  rowsFor,
} from '../../../shared/strategy-pending.js';
import type { StrategyState } from '../../../shared/strategy-model.js';
import {
  LEPS_PROJECTION_VERSION,
  LepsOpportunity,
} from '../../routes/schemas.js';
import { nocoReachToken } from '../../providers/nocoreach.js';
import {
  lepsNotFound,
  lepsParse,
  lepsStrings,
  lepsTimestamp,
} from './mapper.js';

type Projected = z.infer<typeof LepsOpportunity>;

/**
 * Opportunities are a projection of StrategyState cards, not rows in a table.
 * The projection keeps NocoReach's own lifecycle computation authoritative and marks
 * unresolved evidence instead of inventing sources.
 */
export async function lepsOpportunities(
  app: Application,
  projectId?: string,
  filter?: { status?: Projected['externalStatus']; updatedAfter?: string },
  allowedProjectIds?: ReadonlySet<string>,
): Promise<Projected[]> {
  const runtime = app.container.resolve(nocoReachToken);
  await runtime.ready;
  const allProjects = (await runtime.plugin.projects.list()) as Record<
    string,
    unknown
  >[];
  const projects = allProjects.filter(
    (p) =>
      (!projectId || String(p.id) === projectId) &&
      (!allowedProjectIds || allowedProjectIds.has(String(p.id))),
  );
  const repo = runtime.legacy.db.getRepository('nrSnapshots');
  const out: Projected[] = [];

  for (const project of projects) {
    const row = await repo.findOne({
      filter: { key: `strategy:${String(project.id)}` },
    });
    const state = row?.get('payload') as StrategyState | undefined;
    if (!state) continue;
    for (const r of rowsFor(state)) {
      const computed = opportunityState(r, state);
      const signals = citedSignals(r);
      const evidenceIncomplete =
        signals.length < (r.card.signalIds?.length || 0);
      const evidence = r.batch.evidence as { capturedAt?: string } | undefined;
      const meta = state.opportunityMeta?.[r.card.id];
      const projected = lepsParse(LepsOpportunity, {
        opportunityId: r.card.id,
        projectId: String(project.id),
        title: r.card.title,
        summary: [r.card.observation, r.card.meaning, r.card.suggestion]
          .filter((part) => typeof part === 'string' && part.trim())
          .join(' ')
          .slice(0, 4000),
        category: r.card.category ?? null,
        priority: r.priority,
        confidence: r.card.confidence ?? null,
        externalStatus: computed.state,
        archiveReason: computed.reason ?? null,
        reviewAt: lepsTimestamp(r.card.reviewAt ?? meta?.reviewedAt),
        reviewStatus: meta?.status ?? null,
        evidenceRefs: signals.map((signal) => ({
          key: signal.key,
          type: signal.type,
          source: signal.source,
          ...(signal.sourceName ? { sourceName: signal.sourceName } : {}),
          title: signal.title,
          facts: Array.isArray(signal.facts) ? signal.facts : [],
          url: signal.url ?? null,
          strength: typeof signal.strength === 'number' ? signal.strength : 0,
          capturedAt: lepsTimestamp(evidence?.capturedAt),
        })),
        evidenceIncomplete,
        strategyRevision:
          typeof state.revision === 'number' ? state.revision : 0,
        projectionVersion: LEPS_PROJECTION_VERSION,
        sourceUrls: lepsStrings(r.card.sources).filter((s) =>
          /^https?:\/\//i.test(s),
        ),
        sourceLabels: lepsStrings(r.card.sources).filter(
          (s) => !/^https?:\/\//i.test(s),
        ),
        occurredAt: lepsTimestamp(evidence?.capturedAt),
        updatedAt: lepsTimestamp(r.card.updatedAt),
        firstSeenAt: lepsTimestamp(r.firstSeenAt),
        taskIds: r.tasks.map((task) => String(task.taskId)),
      });
      if (filter?.status && projected.externalStatus !== filter.status)
        continue;
      if (filter?.updatedAfter) {
        const after = Date.parse(filter.updatedAfter);
        const updated = Date.parse(
          projected.updatedAt || projected.firstSeenAt || '',
        );
        if (!Number.isNaN(after) && !Number.isNaN(updated) && updated <= after)
          continue;
      }
      out.push(projected);
    }
  }
  return out.sort(
    (a, b) =>
      Number(a.projectId) - Number(b.projectId) ||
      String(b.updatedAt || b.firstSeenAt || '').localeCompare(
        String(a.updatedAt || a.firstSeenAt || ''),
      ) ||
      a.opportunityId.localeCompare(b.opportunityId),
  );
}

export async function lepsOpportunity(
  app: Application,
  opportunityId: string,
  projectId?: string,
  allowedProjectIds?: ReadonlySet<string>,
): Promise<Projected> {
  const found = (
    await lepsOpportunities(app, projectId, undefined, allowedProjectIds)
  ).find((row) => row.opportunityId === opportunityId);
  if (!found)
    throw lepsNotFound(
      'LEPS_OPPORTUNITY_NOT_FOUND',
      'LEPS opportunity was not found.',
    );
  return found;
}
