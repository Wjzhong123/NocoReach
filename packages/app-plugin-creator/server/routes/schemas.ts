import { z } from 'zod';

export const CreatorFormatSchema = z.enum(['article', 'note', 'social']);
export const CreatorStatusSchema = z.enum([
  'draft',
  'review',
  'approved',
  'changes_requested',
  'archived',
]);
export const CreatorTransitionActionSchema = z.enum([
  'submitReview',
  'approve',
  'requestChanges',
  'reopen',
]);
export const CreatorAiModeSchema = z.enum(['outline', 'draft', 'rewrite']);

const ProjectIdSchema = z
  .string()
  .regex(/^[1-9]\d{0,15}$/)
  .meta({ description: 'Positive numeric project ID' });

export const WorkViewSchema: z.ZodType<import('../tokens.js').CreatorWorkView> =
  z
    .strictObject({
      id: z.string(),
      projectId: z.string(),
      title: z.string(),
      format: CreatorFormatSchema,
      language: z.string(),
      opportunityId: z.string().nullable(),
      taskId: z.string().nullable(),
      brief: z.string().nullable(),
      outline: z.string().nullable(),
      content: z.string().nullable(),
      status: CreatorStatusSchema,
      version: z.number().int(),
      reviewNote: z.string().nullable(),
      reviewedBy: z.string().nullable(),
      reviewedAt: z.iso.datetime().nullable(),
      createdBy: z.string(),
      createdAt: z.iso.datetime(),
      updatedAt: z.iso.datetime(),
    })
    .meta({ ref: 'CreatorWork', description: 'Creator work item' });

export const VersionViewSchema: z.ZodType<
  import('../tokens.js').CreatorVersionView
> = z
  .strictObject({
    id: z.string(),
    workId: z.string(),
    projectId: z.string(),
    version: z.number().int(),
    title: z.string(),
    outline: z.string().nullable(),
    content: z.string().nullable(),
    note: z.string().nullable(),
    createdBy: z.string(),
    createdAt: z.iso.datetime(),
  })
  .meta({ ref: 'CreatorVersion', description: 'Creator version snapshot' });

export const ProjectViewSchema: z.ZodType<
  import('../tokens.js').CreatorProjectView
> = z
  .strictObject({ id: z.string(), name: z.string() })
  .meta({ ref: 'CreatorProject', description: 'Accessible project' });

export const ContextViewSchema: z.ZodType<
  import('../tokens.js').CreatorContextView
> = z
  .strictObject({
    projectId: z.string(),
    role: z.enum(['admin', 'member']),
    canReview: z.boolean(),
    aiConfigured: z.boolean(),
  })
  .meta({
    ref: 'CreatorContext',
    description: 'Creator context for a project',
  });

export const AiResultViewSchema: z.ZodType<
  import('../tokens.js').CreatorAiResultView
> = z
  .strictObject({
    mode: CreatorAiModeSchema,
    text: z.string(),
  })
  .meta({ ref: 'CreatorAiResult', description: 'AI generated draft output' });

export const ContextQuerySchema = z.strictObject({
  projectId: ProjectIdSchema,
});

export const ListWorksQuerySchema = z.strictObject({
  projectId: ProjectIdSchema,
  status: CreatorStatusSchema.optional(),
  q: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const IdParamSchema = z.strictObject({
  id: z.string().regex(/^[1-9]\d{0,15}$/),
});

export const CreateWorkSchema = z.strictObject({
  projectId: ProjectIdSchema,
  title: z.string().trim().min(1).max(255),
  format: CreatorFormatSchema.default('article'),
  language: z.string().trim().min(2).max(16).optional(),
  opportunityId: z.string().trim().max(64).nullable().optional(),
  taskId: z.string().trim().max(64).nullable().optional(),
  brief: z.string().max(100000).optional(),
  outline: z.string().max(100000).optional(),
  content: z.string().max(500000).optional(),
});

export const UpdateWorkSchema = z.strictObject({
  expectedVersion: z.number().int().positive(),
  title: z.string().trim().min(1).max(255).optional(),
  brief: z.string().max(100000).nullable().optional(),
  outline: z.string().max(100000).nullable().optional(),
  content: z.string().max(500000).nullable().optional(),
  format: CreatorFormatSchema.optional(),
  language: z.string().trim().min(2).max(16).optional(),
  reviewNote: z.string().max(20000).nullable().optional(),
});

export const TransitionSchema = z.strictObject({
  action: CreatorTransitionActionSchema,
  expectedVersion: z.number().int().positive(),
  note: z.string().max(20000).optional(),
});

export const RestoreSchema = z.strictObject({
  version: z.number().int().positive(),
  expectedVersion: z.number().int().positive().optional(),
});

export const AiSchema = z.strictObject({
  projectId: ProjectIdSchema,
  mode: CreatorAiModeSchema,
  title: z.string().max(255).optional(),
  brief: z.string().max(100000).optional(),
  outline: z.string().max(100000).optional(),
  content: z.string().max(500000).optional(),
  instruction: z.string().max(10000).optional(),
  language: z.string().max(16).optional(),
});

export const PageMetaSchema = z.strictObject({
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});
