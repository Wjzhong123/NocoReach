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
export const CreatorAiModeSchema = z.enum([
  'outline',
  'draft',
  'rewrite',
  'coauthor',
]);
export const CreatorVideoPlanStageSchema = z.enum([
  'storyboard',
  'captions',
  'motion',
  'review',
]);

export const CreatorLinkSourceTypeSchema = z.enum([
  'generic',
  'website',
  'douyin',
  'xiaohongshu',
  'youtube',
  'bilibili',
]);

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

export const LinkAnalysisViewSchema: z.ZodType<
  import('../tokens.js').CreatorLinkAnalysisView
> = z
  .strictObject({
    id: z.string(),
    projectId: z.string(),
    url: z.string(),
    sourceType: CreatorLinkSourceTypeSchema,
    status: z.literal('completed'),
    analysis: z.string(),
    inputChars: z.number().int(),
    outputChars: z.number().int(),
    modelService: z.string(),
    model: z.string(),
    createdBy: z.string(),
    createdAt: z.iso.datetime(),
  })
  .meta({
    ref: 'CreatorLinkAnalysis',
    description: 'Creator link teardown result',
  });

export const AnalyzeLinkSchema = z.strictObject({
  projectId: ProjectIdSchema,
  url: z
    .url()
    .max(2048)
    .refine((value) => /^https?:\/\//i.test(value), {
      message: 'Only HTTP or HTTPS URLs are supported.',
    }),
});

export const CreatorDispatchStageSchema: z.ZodType<
  import('../tokens.js').CreatorDispatchStage
> = z
  .strictObject({
    key: z.enum(['inspiration', 'draft', 'review', 'approved']),
    count: z.number().int(),
    latestTitle: z.string().nullable(),
    latestAt: z.iso.datetime().nullable(),
    latestWorkId: z.string().nullable(),
    latestTaskId: z.string().nullable(),
  })
  .meta({ ref: 'CreatorDispatchStage', description: 'Creator workflow stage' });

export const CreatorDispatchQueueItemSchema: z.ZodType<
  import('../tokens.js').CreatorDispatchQueueItem
> = z
  .strictObject({
    id: z.string(),
    title: z.string(),
    status: CreatorStatusSchema,
    version: z.number().int(),
    updatedAt: z.iso.datetime(),
    taskId: z.string().nullable(),
    reviewNote: z.string().nullable(),
  })
  .meta({
    ref: 'CreatorDispatchQueueItem',
    description: 'Creator work queue item',
  });

export const CreatorDispatchActivitySchema: z.ZodType<
  import('../tokens.js').CreatorDispatchActivity
> = z
  .strictObject({
    id: z.string(),
    kind: z.enum(['link_analysis', 'work', 'version']),
    title: z.string(),
    status: z.enum([
      'completed',
      'snapshot',
      'draft',
      'review',
      'approved',
      'changes_requested',
      'archived',
    ]),
    summary: z.string(),
    createdAt: z.iso.datetime(),
    createdBy: z.string(),
    workId: z.string().nullable(),
    taskId: z.string().nullable(),
    version: z.number().int().nullable(),
  })
  .meta({
    ref: 'CreatorDispatchActivity',
    description: 'Creator audit activity',
  });

export const CreatorDispatchRelatedTaskSchema: z.ZodType<
  import('../tokens.js').CreatorDispatchRelatedTask
> = z
  .strictObject({
    taskId: z.string(),
    workCount: z.number().int(),
    latestWorkId: z.string(),
    latestWorkTitle: z.string(),
  })
  .meta({
    ref: 'CreatorDispatchRelatedTask',
    description: 'Related NocoReach task',
  });

export const CreatorDispatchViewSchema: z.ZodType<
  import('../tokens.js').CreatorDispatchView
> = z
  .strictObject({
    projectId: z.string(),
    aiConfigured: z.boolean(),
    counts: z.strictObject({
      draft: z.number().int(),
      review: z.number().int(),
      approved: z.number().int(),
      changes_requested: z.number().int(),
      archived: z.number().int(),
      linkAnalyses: z.number().int(),
      versions: z.number().int(),
      relatedTasks: z.number().int(),
    }),
    stages: z.array(CreatorDispatchStageSchema),
    queue: z.array(CreatorDispatchQueueItemSchema),
    activities: z.array(CreatorDispatchActivitySchema),
    relatedTasks: z.array(CreatorDispatchRelatedTaskSchema),
  })
  .meta({
    ref: 'CreatorDispatchView',
    description: 'Creator dispatch overview',
  });

export const VideoPlanViewSchema: z.ZodType<
  import('../tokens.js').CreatorVideoPlanView
> = z
  .strictObject({
    id: z.string(),
    projectId: z.string(),
    workId: z.string().nullable(),
    taskId: z.string().nullable(),
    title: z.string(),
    format: z.string(),
    language: z.string(),
    stage: CreatorVideoPlanStageSchema,
    durationSec: z.number().int(),
    ratio: z.string(),
    script: z.string(),
    storyboardJson: z.string(),
    captionsJson: z.string(),
    motionJson: z.string(),
    scriptHash: z.string(),
    stale: z.boolean(),
    source: z.enum(['ai', 'manual', 'editor']),
    notes: z.string().nullable(),
    modelService: z.string().nullable(),
    model: z.string().nullable(),
    createdBy: z.string(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({
    ref: 'CreatorVideoPlan',
    description: 'HyperFrames and Remotion style video plan',
  });

export const VideoPlanStageInfoSchema: z.ZodType<
  import('../tokens.js').CreatorVideoPlanStageInfo
> = z
  .strictObject({
    key: CreatorVideoPlanStageSchema,
    label: z.string(),
    complete: z.boolean(),
  })
  .meta({ ref: 'CreatorVideoPlanStageInfo' });

export const VideoPlanOverviewSchema: z.ZodType<
  import('../tokens.js').CreatorVideoPlanOverview
> = z
  .strictObject({
    projectId: z.string(),
    aiConfigured: z.boolean(),
    totals: z.strictObject({
      plans: z.number().int(),
      scripts: z.number().int(),
      storyboards: z.number().int(),
      captions: z.number().int(),
      motion: z.number().int(),
      scenes: z.number().int(),
    }),
    stages: z.array(
      z.strictObject({
        stage: CreatorVideoPlanStageSchema,
        count: z.number().int(),
        latestTitle: z.string().nullable(),
        latestId: z.string().nullable(),
      }),
    ),
    pipelineStages: z.array(VideoPlanStageInfoSchema),
    items: z.array(VideoPlanViewSchema),
  })
  .meta({ ref: 'CreatorVideoPlanOverview' });

export const ListVideoPlansQuerySchema = z.strictObject({
  projectId: ProjectIdSchema,
  stage: CreatorVideoPlanStageSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const CreateVideoPlanSchema = z.strictObject({
  projectId: ProjectIdSchema,
  workId: z
    .string()
    .regex(/^[1-9]\d{0,15}$/)
    .nullable()
    .optional(),
  taskId: z.string().trim().max(64).nullable().optional(),
  title: z.string().trim().min(1).max(255),
  ratio: z.enum(['9:16', '16:9', '1:1']).default('9:16'),
  durationSec: z.number().int().min(15).max(1800).default(60),
  script: z.string().max(500000).optional(),
  language: z.string().trim().min(2).max(16).optional(),
  generate: z.boolean().default(false),
  instruction: z.string().max(10000).optional(),
});

export const UpdateVideoPlanSchema = z.strictObject({
  expectedUpdatedAt: z.iso.datetime(),
  title: z.string().trim().min(1).max(255).optional(),
  stage: CreatorVideoPlanStageSchema.optional(),
  ratio: z.enum(['9:16', '16:9', '1:1']).optional(),
  durationSec: z.number().int().min(15).max(1800).optional(),
  script: z.string().max(500000).optional(),
  storyboardJson: z.string().max(500000).optional(),
  captionsJson: z.string().max(500000).optional(),
  motionJson: z.string().max(500000).optional(),
  notes: z.string().max(20000).nullable().optional(),
});

export const GenerateVideoPlanPartSchema = z.strictObject({
  expectedUpdatedAt: z.iso.datetime(),
  target: z.enum(['script', 'storyboard', 'captions', 'motion']),
  sceneIndex: z.number().int().min(1).max(200).optional(),
  instruction: z.string().max(10000).optional(),
});

export const VideoPlanOverviewQuerySchema = ContextQuerySchema;

export const PageMetaSchema = z.strictObject({
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});
