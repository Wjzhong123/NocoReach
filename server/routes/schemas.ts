import { z } from 'zod';

export const TaskAgentDataQuery = z.strictObject({
  offset: z.coerce.number().int().min(0).max(10000000).default(0),
  limit: z.coerce.number().int().min(1000).max(30000).default(16000),
  section: z
    .enum([
      'context',
      'metrics',
      'keywords',
      'pages',
      'audit',
      'knowledge',
      'skills',
      'sources',
      'draft',
      'result',
    ])
    .default('context'),
});
export const TaskAgentData = z.object({
  projectId: z.string(),
  taskId: z.string(),
  runId: z.string(),
  section: z.string(),
  value: z.unknown(),
  page: z
    .object({
      format: z.literal('json'),
      text: z.string(),
      offset: z.number(),
      nextOffset: z.number().nullable(),
      totalCharacters: z.number(),
    })
    .nullable(),
});
export const TaskAgentDraftInput = z.strictObject({
  content: z.string().trim().min(1).max(30000),
});
export const TaskAgentDraft = z.object({
  runId: z.string(),
  savedAt: z.string(),
  submitted: z.literal(false),
});

export const TaskAgentResultInput = z.strictObject({
  content: z.string().min(1).max(100000),
});
export const TaskAgentResult = z.object({
  runId: z.string(),
  savedAt: z.string(),
  submitted: z.literal(true),
});
/** An image a run uploaded for its result (`task file`): its id for the result, and what NocoReach read of it. */
export const TaskAgentFile = z.object({
  id: z.uuid(),
  filename: z.string(),
  size: z.number().int(),
  width: z.number().int(),
  height: z.number().int(),
  colors: z.array(z.string()).optional(),
});

export const LEPS_API_VERSION = '1.0';
export const LEPS_PROJECTION_VERSION = '1.0';
export const LEPS_PAGE_SIZE_DEFAULT = 20;
export const LEPS_PAGE_SIZE_MAX = 100;

export const LepsHealth = z.object({
  status: z.literal('ok'),
  apiVersion: z.string(),
  projectionVersion: z.string(),
  serverVersion: z.string(),
});

export const LepsProject = z.object({
  id: z.string(),
  name: z.string(),
  domains: z.array(z.string()),
  language: z.string(),
  description: z.string(),
  audience: z.string(),
  market: z.string(),
  analyticsPropertyId: z.string(),
  searchConsoleProperty: z.string(),
  createdAt: z.string().nullable(),
});

export const LepsEvidenceRef = z.object({
  key: z.string(),
  type: z.string(),
  source: z.string(),
  sourceName: z.string().optional(),
  title: z.string(),
  facts: z.array(z.string()),
  url: z.string().nullable(),
  strength: z.number(),
  capturedAt: z.string().nullable(),
});

export const LepsOpportunity = z.object({
  opportunityId: z.string(),
  projectId: z.string(),
  title: z.string(),
  summary: z.string(),
  category: z.string().nullable(),
  priority: z.string(),
  confidence: z.string().nullable(),
  externalStatus: z.enum(['pending', 'task', 'archived']),
  archiveReason: z
    .enum(['ignored', 'expired', 'replaced', 'cooled'])
    .nullable(),
  reviewAt: z.string().nullable(),
  reviewStatus: z.string().nullable(),
  evidenceRefs: z.array(LepsEvidenceRef),
  evidenceIncomplete: z.boolean(),
  strategyRevision: z.number(),
  projectionVersion: z.string(),
  sourceUrls: z.array(z.string()),
  sourceLabels: z.array(z.string()),
  occurredAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
  firstSeenAt: z.string().nullable(),
  taskIds: z.array(z.string()),
});

export const LepsTask = z.object({
  taskId: z.string(),
  projectId: z.string(),
  title: z.string(),
  status: z.string().nullable(),
  playbookId: z.string().nullable(),
  stage: z.string().nullable(),
  boardState: z.string().nullable(),
  runStatus: z.string().nullable(),
  resultSummary: z.string().nullable(),
  humanOwnerBound: z.boolean(),
  occurredAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
  projectionVersion: z.string(),
});

export const LepsListMeta = z.object({
  total: z.number().int().nonnegative(),
  nextPageToken: z.string().optional(),
  projectionVersion: z.string(),
});

export const LepsProjectParams = z.strictObject({
  projectId: z.string().min(1),
});
export const LepsOpportunityParams = z.strictObject({
  opportunityId: z.string().min(1),
});
export const LepsTaskParams = z.strictObject({ taskId: z.string().min(1) });

export const LepsProjectQuery = z.strictObject({
  projectId: z.string().min(1).optional(),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(LEPS_PAGE_SIZE_MAX)
    .default(LEPS_PAGE_SIZE_DEFAULT),
  pageToken: z.string().min(1).optional(),
});

export const LepsOpportunityQuery = z.strictObject({
  projectId: z.string().min(1).optional(),
  status: z.enum(['pending', 'task', 'archived']).optional(),
  updatedAfter: z.string().min(1).optional(),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(LEPS_PAGE_SIZE_MAX)
    .default(LEPS_PAGE_SIZE_DEFAULT),
  pageToken: z.string().min(1).optional(),
});

export const LepsTaskQuery = z.strictObject({
  projectId: z.string().min(1).optional(),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(LEPS_PAGE_SIZE_MAX)
    .default(LEPS_PAGE_SIZE_DEFAULT),
  pageToken: z.string().min(1).optional(),
});
