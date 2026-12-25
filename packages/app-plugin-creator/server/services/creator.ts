import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type {
  DatabaseConnection,
  DatabaseManager,
  RepositoryFilter,
} from '@nocobase/db';
import { ApiError } from '@nocobase/app-server/router';

import { fetchPublicLink } from './link-fetch.js';
import {
  buildCaptionsFromScenes,
  buildMotionFromScenes,
  buildStoryboardFromScript,
  computeScriptHash,
  parseJsonArray,
  type CaptionSegment,
  type MotionLayer,
  type StoryboardScene,
} from './video-plan.js';

import type {
  CreatorAiInput,
  CreatorAiResultView,
  CreatorAnalyzeLinkInput,
  CreatorContextView,
  CreatorLinkAnalysisView,
  CreatorLinkSourceType,
  CreatorCreateWorkInput,
  CreatorDispatchActivity,
  CreatorDispatchRelatedTask,
  CreatorDispatchStage,
  CreatorDispatchView,
  CreatorFormat,
  CreatorListWorksQuery,
  CreatorProjectView,
  CreatorRestoreInput,
  CreatorService,
  CreatorStatus,
  CreatorTransitionInput,
  CreatorUpdateWorkInput,
  CreatorVersionView,
  CreatorWorkView,
  CreatorVideoPlanView,
  CreatorVideoStage,
  CreatorVideoPlanStageInfo,
  CreatorVideoPlanStageSummary,
  CreatorVideoPlanListQuery,
  CreatorCreateVideoPlanInput,
  CreatorUpdateVideoPlanInput,
  CreatorGenerateVideoPlanInput,
  CreatorVideoPlanOverview,
} from '../tokens.js';

type Row = Record<string, unknown>;

interface WorkRow {
  id: number | string;
  projectId: string;
  title: string;
  format: string;
  language: string;
  opportunityId: string | null;
  taskId: string | null;
  brief: string | null;
  outline: string | null;
  content: string | null;
  status: string;
  version: number;
  reviewNote: string | null;
  reviewedBy: string | null;
  reviewedAt: Date | string | null;
  createdBy: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

interface VideoPlanRow {
  id: number | string;
  projectId: string;
  workId: string | null;
  taskId: string | null;
  title: string;
  format: string;
  language: string;
  stage: string;
  durationSec: number;
  ratio: string;
  script: string;
  storyboardJson: string;
  captionsJson: string;
  motionJson: string;
  scriptHash: string;
  source: string;
  notes: string | null;
  modelService: string | null;
  model: string | null;
  createdBy: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

interface LinkAnalysisRow {
  id: number | string;
  projectId: string;
  url: string;
  sourceType: string;
  status: string;
  analysis: string;
  inputChars: number;
  outputChars: number;
  modelService: string;
  model: string;
  createdBy: string;
  createdAt: Date | string;
}

interface VersionRow {
  id: number | string;
  workId: number | string;
  projectId: string;
  version: number;
  title: string;
  outline: string | null;
  content: string | null;
  note: string | null;
  createdBy: string;
  createdAt: Date | string;
}

const PROJECT_ID = /^[1-9]\d{0,15}$/;
const WORK_ID = /^[1-9]\d{0,15}$/;
const FORMATS: readonly CreatorFormat[] = ['article', 'note', 'social'];
const STATUSES: readonly CreatorStatus[] = [
  'draft',
  'review',
  'approved',
  'changes_requested',
  'archived',
];

function domainError(
  status:
    | 'INVALID_ARGUMENT'
    | 'PERMISSION_DENIED'
    | 'NOT_FOUND'
    | 'ABORTED'
    | 'FAILED_PRECONDITION',
  reason: string,
  message: string,
  httpStatus?: 400 | 403 | 404 | 409,
): ApiError {
  return new ApiError({
    status,
    reason,
    domain: 'creator',
    message,
    ...(httpStatus ? { httpStatus } : {}),
  });
}

function iso(value: Date | string | null): string | null {
  if (value == null) return null;
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function asText(value: unknown): string | null {
  if (value == null) return null;
  return typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : null;
}

function toWorkView(row: WorkRow): CreatorWorkView {
  return {
    id: String(row.id),
    projectId: String(row.projectId),
    title: String(row.title),
    format: (FORMATS.includes(row.format as CreatorFormat)
      ? row.format
      : 'article') as CreatorFormat,
    language: String(row.language || 'zh-CN'),
    opportunityId: asText(row.opportunityId),
    taskId: asText(row.taskId),
    brief: asText(row.brief),
    outline: asText(row.outline),
    content: asText(row.content),
    status: (STATUSES.includes(row.status as CreatorStatus)
      ? row.status
      : 'draft') as CreatorStatus,
    version: Number(row.version),
    reviewNote: asText(row.reviewNote),
    reviewedBy: asText(row.reviewedBy),
    reviewedAt: iso(row.reviewedAt),
    createdBy: String(row.createdBy),
    createdAt: iso(row.createdAt) ?? '',
    updatedAt: iso(row.updatedAt) ?? '',
  };
}

function toLinkAnalysisView(row: LinkAnalysisRow): CreatorLinkAnalysisView {
  const sourceTypes: readonly CreatorLinkSourceType[] = [
    'generic',
    'website',
    'douyin',
    'xiaohongshu',
    'youtube',
    'bilibili',
  ];
  return {
    id: String(row.id),
    projectId: String(row.projectId),
    url: String(row.url),
    sourceType: (sourceTypes.includes(row.sourceType as CreatorLinkSourceType)
      ? row.sourceType
      : 'generic') as CreatorLinkSourceType,
    status: 'completed',
    analysis: String(row.analysis),
    inputChars: Number(row.inputChars),
    outputChars: Number(row.outputChars),
    modelService: String(row.modelService),
    model: String(row.model),
    createdBy: String(row.createdBy),
    createdAt: iso(row.createdAt) ?? '',
  };
}

function toVersionView(row: VersionRow): CreatorVersionView {
  return {
    id: String(row.id),
    workId: String(row.workId),
    projectId: String(row.projectId),
    version: Number(row.version),
    title: String(row.title),
    outline: asText(row.outline),
    content: asText(row.content),
    note: asText(row.note),
    createdBy: String(row.createdBy),
    createdAt: iso(row.createdAt) ?? '',
  };
}

function parseSnapshot(payload: unknown): Record<string, unknown> | null {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    return payload as Record<string, unknown>;
  }
  if (typeof payload === 'string') {
    try {
      const parsed: unknown = JSON.parse(payload);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return null;
}

export class DefaultCreatorService implements CreatorService {
  constructor(
    private readonly database: DatabaseManager,
    private readonly agents?: () => Agents | undefined,
  ) {}

  private async isAiConfigured(): Promise<boolean> {
    const agents = this.agents?.();
    if (!agents) return false;
    try {
      const defaults = await agents.models.services.defaults();
      return Boolean(defaults.effectiveChat);
    } catch {
      return false;
    }
  }

  private async roleOf(
    conn: DatabaseConnection,
    userId: string,
  ): Promise<'admin' | 'member'> {
    const user = await conn
      .repository<Row>('user')
      .findOne({ filter: { id: String(userId) } });
    if (!user || user.disabledAt != null) {
      throw domainError(
        'PERMISSION_DENIED',
        'CREATOR_MEMBERSHIP_REQUIRED',
        'Active NocoReach membership is required.',
      );
    }
    const assignments = await conn
      .repository<Row>('authorizationPermissionSetAssignments')
      .findMany({
        filter: { subjectType: 'user', subjectId: String(userId) },
      });
    const keys = assignments.map((row) => asText(row.permissionSetKey) ?? '');
    if (
      keys.some(
        (key) => key === 'root' || key === 'admin' || key === 'nr.admin',
      )
    ) {
      return 'admin';
    }
    if (keys.some((key) => key.startsWith('nr.')) || keys.includes('member'))
      return 'member';
    throw domainError(
      'PERMISSION_DENIED',
      'CREATOR_MEMBERSHIP_REQUIRED',
      'NocoReach membership is required.',
    );
  }

  private async memberProjectIds(
    conn: DatabaseConnection,
    userId: string,
  ): Promise<Set<string>> {
    const rows = await conn
      .repository<Row>('nrProjectMembers')
      .findMany({ filter: { userId: String(userId) } });
    return new Set(rows.map((row) => String(row.projectId)));
  }

  private async requireAccess(
    conn: DatabaseConnection,
    userId: string,
    projectId: string,
  ): Promise<'admin' | 'member'> {
    if (!PROJECT_ID.test(projectId)) {
      throw domainError(
        'INVALID_ARGUMENT',
        'CREATOR_INVALID_PROJECT_ID',
        'Project ID must be a positive numeric string.',
      );
    }
    const role = await this.roleOf(conn, userId);
    if (role === 'admin') return role;
    const projects = await this.memberProjectIds(conn, userId);
    if (!projects.has(projectId)) {
      throw domainError(
        'PERMISSION_DENIED',
        'CREATOR_PROJECT_FORBIDDEN',
        'You are not a member of this project.',
      );
    }
    return role;
  }

  private async loadProjectNames(
    conn: DatabaseConnection,
  ): Promise<Map<string, string>> {
    const rows = await conn.repository<Row>('nrSnapshots').findMany({
      filter: (f) =>
        f.or([
          f.string('key').eq('project'),
          f.string('key').startsWith('project:'),
        ]),
    });
    const map = new Map<string, string>();
    for (const row of rows) {
      if (String(row.key) === 'project-icon:1') continue;
      const key = String(row.key);
      if (key !== 'project' && !/^project:\d+$/.test(key)) continue;
      const payload = parseSnapshot(row.payload);
      if (!payload || payload.id == null) continue;
      const id = asText(payload.id) ?? '';
      if (!PROJECT_ID.test(id)) continue;
      map.set(id, asText(payload.name) || `Project ${id}`);
    }
    return map;
  }

  public async projects(userId: string): Promise<CreatorProjectView[]> {
    return this.database.transaction(async (conn) => {
      const role = await this.roleOf(conn, userId);
      const names = await this.loadProjectNames(conn);
      const memberIds =
        role === 'admin' ? null : await this.memberProjectIds(conn, userId);
      return [...names.entries()]
        .filter(([id]) => !memberIds || memberIds.has(id))
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
    });
  }

  public async context(
    userId: string,
    projectId: string,
  ): Promise<CreatorContextView> {
    const role = await this.database.transaction((conn) =>
      this.requireAccess(conn, userId, projectId),
    );
    return {
      projectId,
      role,
      canReview: role === 'admin',
      aiConfigured: await this.isAiConfigured(),
    };
  }

  private async requireWorkAccess(
    conn: DatabaseConnection,
    userId: string,
    workId: string,
  ): Promise<WorkRow> {
    if (!WORK_ID.test(workId)) {
      throw domainError(
        'NOT_FOUND',
        'CREATOR_WORK_NOT_FOUND',
        'Work was not found.',
      );
    }
    const row = await conn
      .repository<WorkRow>('nrCreatorWorks')
      .findOne({ filter: { id: Number(workId) } });
    if (!row) {
      throw domainError(
        'NOT_FOUND',
        'CREATOR_WORK_NOT_FOUND',
        'Work was not found.',
      );
    }
    await this.requireAccess(conn, userId, String(row.projectId));
    return row;
  }

  public async listWorks(
    userId: string,
    query: CreatorListWorksQuery,
  ): Promise<{ rows: CreatorWorkView[]; total: number }> {
    return this.database.transaction(async (conn) => {
      await this.requireAccess(conn, userId, query.projectId);
      const repo = conn.repository<WorkRow>('nrCreatorWorks');
      const repoFilter: RepositoryFilter<WorkRow> = (f) =>
        f.and([
          f.string('projectId').eq(query.projectId),
          ...(query.status ? [f.string('status').eq(query.status)] : []),
          ...(query.q ? [f.string('title').includes(query.q)] : []),
        ]);
      const [rows, total] = await Promise.all([
        repo.findMany({
          filter: repoFilter,
          sort: (s) => s.field('updatedAt').desc(),
          limit: query.pageSize,
          offset: (query.page - 1) * query.pageSize,
        }),
        repo.count({ filter: repoFilter }),
      ]);
      return { rows: rows.map(toWorkView), total };
    });
  }

  private async snapshot(
    conn: DatabaseConnection,
    row: WorkRow,
    note: string | null,
  ): Promise<void> {
    await conn.repository<VersionRow>('nrCreatorVersions').createOne({
      values: {
        workId: Number(row.id),
        projectId: String(row.projectId),
        version: Number(row.version),
        title: String(row.title),
        outline: asText(row.outline),
        content: asText(row.content),
        note,
        createdBy: String(row.createdBy),
        createdAt: new Date(),
      },
    });
  }

  public async createWork(
    userId: string,
    input: CreatorCreateWorkInput,
  ): Promise<CreatorWorkView> {
    return this.database.transaction(async (conn) => {
      await this.requireAccess(conn, userId, input.projectId);
      const now = new Date();
      const result = await conn
        .repository<WorkRow>('nrCreatorWorks')
        .createOne({
          values: {
            projectId: input.projectId,
            title: input.title,
            format: input.format,
            language: input.language || 'zh-CN',
            opportunityId: input.opportunityId ?? null,
            taskId: input.taskId ?? null,
            brief: input.brief ?? '',
            outline: input.outline ?? '',
            content: input.content ?? '',
            status: 'draft',
            version: 1,
            reviewNote: null,
            reviewedBy: null,
            reviewedAt: null,
            createdBy: userId,
            createdAt: now,
            updatedAt: now,
          },
        });
      await this.snapshot(conn, result.record, 'Initial version');
      return toWorkView(result.record);
    });
  }

  public async getWork(
    userId: string,
    workId: string,
  ): Promise<CreatorWorkView> {
    return this.database.transaction(async (conn) => {
      const row = await this.requireWorkAccess(conn, userId, workId);
      return toWorkView(row);
    });
  }

  public async updateWork(
    userId: string,
    workId: string,
    input: CreatorUpdateWorkInput,
  ): Promise<CreatorWorkView> {
    return this.database.transaction(async (conn) => {
      const role = await this.roleOf(conn, userId);
      const row = await this.requireWorkAccess(conn, userId, workId);
      if (Number(row.version) !== input.expectedVersion) {
        throw domainError(
          'ABORTED',
          'CREATOR_VERSION_CONFLICT',
          'The work was changed by another session. Reload and try again.',
        );
      }
      const contentChanged =
        (input.content !== undefined &&
          (input.content ?? '') !== (row.content ?? '')) ||
        (input.outline !== undefined &&
          (input.outline ?? '') !== (row.outline ?? ''));
      const values: Record<string, unknown> = {};
      if (input.title !== undefined) values.title = input.title;
      if (input.brief !== undefined) values.brief = input.brief ?? '';
      if (input.outline !== undefined) values.outline = input.outline ?? '';
      if (input.content !== undefined) values.content = input.content ?? '';
      if (input.format !== undefined) values.format = input.format;
      if (input.language !== undefined) values.language = input.language;
      if (input.reviewNote !== undefined) values.reviewNote = input.reviewNote;

      if (role === 'member' && row.status === 'approved') {
        values.status = 'draft';
      }
      const nextVersion = Number(row.version) + 1;
      values.version = nextVersion;
      values.updatedAt = new Date();
      const updated = await conn
        .repository<WorkRow>('nrCreatorWorks')
        .updateOne({
          filter: (f) =>
            f.and([
              f.number('id').eq(Number(row.id)),
              f.number('version').eq(Number(row.version)),
            ]),
          values,
        });
      const note = contentChanged
        ? 'Content updated'
        : role === 'member' && row.status === 'approved'
          ? 'Edited approved work back to draft'
          : 'Metadata updated';
      await this.snapshot(conn, updated.record, note);
      return toWorkView(updated.record);
    });
  }

  public async transition(
    userId: string,
    workId: string,
    input: CreatorTransitionInput,
  ): Promise<CreatorWorkView> {
    return this.database.transaction(async (conn) => {
      const role = await this.roleOf(conn, userId);
      const row = await this.requireWorkAccess(conn, userId, workId);
      if (Number(row.version) !== input.expectedVersion) {
        throw domainError(
          'ABORTED',
          'CREATOR_VERSION_CONFLICT',
          'The work was changed by another session. Reload and try again.',
        );
      }
      const from = String(row.status);
      let to: CreatorStatus;
      let values: Record<string, unknown> = {};
      switch (input.action) {
        case 'submitReview':
          if (from !== 'draft' && from !== 'changes_requested') {
            throw domainError(
              'ABORTED',
              'CREATOR_INVALID_TRANSITION',
              `Cannot submit a work in status ${from} for review.`,
            );
          }
          to = 'review';
          break;
        case 'approve':
          if (role !== 'admin') {
            throw domainError(
              'PERMISSION_DENIED',
              'CREATOR_REVIEW_FORBIDDEN',
              'Only administrators can approve works.',
            );
          }
          if (from !== 'review') {
            throw domainError(
              'ABORTED',
              'CREATOR_INVALID_TRANSITION',
              `Cannot approve a work in status ${from}.`,
            );
          }
          to = 'approved';
          values = {
            reviewNote: input.note ?? row.reviewNote ?? '',
            reviewedBy: userId,
            reviewedAt: new Date(),
          };
          break;
        case 'requestChanges':
          if (role !== 'admin') {
            throw domainError(
              'PERMISSION_DENIED',
              'CREATOR_REVIEW_FORBIDDEN',
              'Only administrators can request changes.',
            );
          }
          if (from !== 'review') {
            throw domainError(
              'ABORTED',
              'CREATOR_INVALID_TRANSITION',
              `Cannot request changes on a work in status ${from}.`,
            );
          }
          to = 'changes_requested';
          values = {
            reviewNote: input.note ?? '',
            reviewedBy: userId,
            reviewedAt: new Date(),
          };
          break;
        case 'reopen':
          if (
            from !== 'review' &&
            from !== 'changes_requested' &&
            from !== 'approved'
          ) {
            throw domainError(
              'ABORTED',
              'CREATOR_INVALID_TRANSITION',
              `Cannot reopen a work in status ${from}.`,
            );
          }
          to = 'draft';
          break;
        default:
          throw domainError(
            'INVALID_ARGUMENT',
            'CREATOR_UNKNOWN_TRANSITION',
            'Unknown transition action.',
          );
      }
      values.status = to;
      values.version = Number(row.version) + 1;
      values.updatedAt = new Date();
      const updated = await conn
        .repository<WorkRow>('nrCreatorWorks')
        .updateOne({
          filter: (f) =>
            f.and([
              f.number('id').eq(Number(row.id)),
              f.number('version').eq(Number(row.version)),
            ]),
          values,
        });
      await this.snapshot(
        conn,
        updated.record,
        input.note ? `${input.action}: ${input.note}` : input.action,
      );
      return toWorkView(updated.record);
    });
  }

  public async versions(
    userId: string,
    workId: string,
  ): Promise<CreatorVersionView[]> {
    return this.database.transaction(async (conn) => {
      await this.requireWorkAccess(conn, userId, workId);
      const rows = await conn
        .repository<VersionRow>('nrCreatorVersions')
        .findMany({
          filter: { workId: Number(workId) },
          sort: (s) => s.field('version').desc(),
        });
      return rows.map(toVersionView);
    });
  }

  public async restore(
    userId: string,
    workId: string,
    input: CreatorRestoreInput,
  ): Promise<CreatorWorkView> {
    return this.database.transaction(async (conn) => {
      const role = await this.roleOf(conn, userId);
      const row = await this.requireWorkAccess(conn, userId, workId);
      if (
        input.expectedVersion !== undefined &&
        Number(row.version) !== input.expectedVersion
      ) {
        throw domainError(
          'ABORTED',
          'CREATOR_VERSION_CONFLICT',
          'The work was changed by another session. Reload and try again.',
        );
      }
      const target = await conn
        .repository<VersionRow>('nrCreatorVersions')
        .findOne({
          filter: { workId: Number(workId), version: input.version },
        });
      if (!target) {
        throw domainError(
          'NOT_FOUND',
          'CREATOR_VERSION_NOT_FOUND',
          'The requested version was not found.',
        );
      }
      const nextVersion = Number(row.version) + 1;
      const values: Record<string, unknown> = {
        title: target.title,
        outline: target.outline ?? '',
        content: target.content ?? '',
        status:
          role === 'member' || row.status !== 'draft' ? 'draft' : row.status,
        version: nextVersion,
        updatedAt: new Date(),
      };
      const updated = await conn
        .repository<WorkRow>('nrCreatorWorks')
        .updateOne({
          filter: (f) =>
            f.and([
              f.number('id').eq(Number(row.id)),
              f.number('version').eq(Number(row.version)),
            ]),
          values,
        });
      await this.snapshot(
        conn,
        updated.record,
        `restore from v${input.version}`,
      );
      return toWorkView(updated.record);
    });
  }

  public async aiAssist(
    userId: string,
    input: CreatorAiInput,
  ): Promise<CreatorAiResultView> {
    await this.database.transaction((conn) =>
      this.requireAccess(conn, userId, input.projectId),
    );
    const { agents, modelRef } = await this.requireChatModel();

    const language = input.language || 'zh-CN';
    const prompt = (() => {
      const title = `Title: ${input.title || 'Untitled'}`;
      const languageLine = `Language: ${language}`;
      if (input.mode === 'outline') {
        return {
          instruction:
            'Create a clear, structured Markdown outline with H2/H3 sections and concise bullet points. Return only the outline.',
          target: [
            title,
            languageLine,
            `Brief:\n${input.brief || ''}`,
            `Existing outline:\n${input.outline || ''}`,
          ].join('\n\n'),
        };
      }
      if (input.mode === 'draft') {
        return {
          instruction:
            'Write a complete, well-structured Markdown article based on the title, brief, and outline. Return only the article body in Markdown.',
          target: [
            title,
            languageLine,
            `Brief:\n${input.brief || ''}`,
            `Outline:\n${input.outline || ''}`,
          ].join('\n\n'),
        };
      }
      if (input.mode === 'coauthor') {
        const instruction =
          `You are a collaborative writing editor (doc-coauthoring). Work with the author sentence by sentence, preserving the author's voice and facts. ` +
          `Return ONLY a revised Markdown version with two parts: ` +
          `1) "## Revised draft" containing the improved full text; ` +
          `2) "## Notes" containing 2-4 concise suggestions on tone, structure, and clarity. ` +
          `Do not invent facts or replace the author's intent. ` +
          `Revision request: ${input.instruction || 'Polish clarity, rhythm, and readability while keeping the original meaning.'}`;
        return {
          instruction,
          target: [
            title,
            languageLine,
            `Brief:\n${input.brief || ''}`,
            `Outline:\n${input.outline || ''}`,
            `Current draft:\n${input.content || ''}`,
            `Revision request:\n${input.instruction || 'Polish clarity, rhythm, and readability while keeping the original meaning.'}`,
          ].join('\n\n'),
        };
      }
      return {
        instruction: `Revise the provided content according to the user instruction. Return only the revised content in Markdown. Instruction: ${input.instruction || 'Improve clarity and flow.'}`,
        target: [title, languageLine, `Content:\n${input.content || ''}`].join(
          '\n\n',
        ),
      };
    })();
    const { instruction, target } = prompt;

    const text = await this.aiGenerate(
      agents,
      modelRef,
      instruction,
      target,
      input.mode === 'coauthor' ? 6000 : 4000,
    );
    return { mode: input.mode, text };
  }

  private async resolveChatModelRef(): Promise<{
    modelService: string;
    model: string;
  } | null> {
    const agents = this.agents?.();
    if (!agents) return null;
    try {
      const defaults = await agents.models.services.defaults();
      return defaults.effectiveChat
        ? {
            modelService: defaults.effectiveChat.modelService,
            model: defaults.effectiveChat.model,
          }
        : null;
    } catch {
      return null;
    }
  }

  private async requireChatModel(): Promise<{
    agents: Agents;
    modelRef: { modelService: string; model: string };
  }> {
    const agents = this.agents?.();
    const modelRef = await this.resolveChatModelRef();
    if (!agents || !modelRef) {
      throw domainError(
        'FAILED_PRECONDITION',
        'CREATOR_MODEL_NOT_CONFIGURED',
        'Configure a default chat model in Settings > Model services before using AI assist.',
        409,
      );
    }
    return { agents, modelRef };
  }

  private async aiGenerate(
    agents: Agents,
    modelRef: { modelService: string; model: string },
    instruction: string,
    target: string,
    maxOutputTokens: number,
  ): Promise<string> {
    try {
      const result = await agents.models.gateway.generate({
        model: modelRef,
        system: instruction,
        prompt: target,
        maxOutputTokens,
        source: 'nocoreach-creator',
        signal: AbortSignal.timeout(120000),
      });
      return result.text;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw domainError(
        'FAILED_PRECONDITION',
        'CREATOR_AI_FAILED',
        `AI generation failed: ${error instanceof Error ? error.message : 'unknown model error'}`,
        409,
      );
    }
  }

  public async listLinkAnalyses(
    userId: string,
    projectId: string,
  ): Promise<CreatorLinkAnalysisView[]> {
    await this.database.transaction((conn) =>
      this.requireAccess(conn, userId, projectId),
    );
    return this.database.transaction(async (conn) => {
      const rows = await conn
        .repository<LinkAnalysisRow>('nrCreatorLinkAnalyses')
        .findMany({
          filter: (f) => f.string('projectId').eq(projectId),
          sort: (s) => s.field('createdAt').desc(),
        });
      return rows.map(toLinkAnalysisView);
    });
  }

  public async getDispatch(
    userId: string,
    projectId: string,
  ): Promise<CreatorDispatchView> {
    const rows = await this.database.transaction(async (conn) => {
      await this.requireAccess(conn, userId, projectId);
      const [workRows, analysisRows, versionRows] = await Promise.all([
        conn.repository<WorkRow>('nrCreatorWorks').findMany({
          filter: (f) => f.string('projectId').eq(projectId),
          sort: (s) => s.field('updatedAt').desc(),
        }),
        conn.repository<LinkAnalysisRow>('nrCreatorLinkAnalyses').findMany({
          filter: (f) => f.string('projectId').eq(projectId),
          sort: (s) => s.field('createdAt').desc(),
        }),
        conn.repository<VersionRow>('nrCreatorVersions').findMany({
          filter: (f) => f.string('projectId').eq(projectId),
          sort: (s) => s.field('createdAt').desc(),
        }),
      ]);
      return {
        workRows,
        analysisRows,
        versionRows,
      };
    });
    const aiConfigured = await this.isAiConfigured();
    const { workRows, analysisRows, versionRows } = rows;
    const sortedWorks = [...workRows].sort((a, b) =>
      String(b.updatedAt).localeCompare(String(a.updatedAt)),
    );
    const sortedAnalyses = [...analysisRows].sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt)),
    );
    const sortedVersions = [...versionRows].sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt)),
    );
    const byWorkId = new Map(sortedWorks.map((row) => [String(row.id), row]));

    const countByStatus = (status: CreatorStatus) =>
      sortedWorks.filter((row) => row.status === status).length;

    const stages: CreatorDispatchStage[] = [
      {
        key: 'inspiration',
        count: sortedAnalyses.length,
        latestTitle: sortedAnalyses[0]?.url ?? null,
        latestAt: sortedAnalyses[0] ? iso(sortedAnalyses[0].createdAt) : null,
        latestWorkId: null,
        latestTaskId: null,
      },
      ...(
        [
          { key: 'draft', statuses: ['draft', 'changes_requested'] },
          { key: 'review', statuses: ['review'] },
          { key: 'approved', statuses: ['approved'] },
        ] as Array<{
          key: CreatorDispatchStage['key'];
          statuses: CreatorStatus[];
        }>
      ).map(({ key, statuses }) => {
        const matching = sortedWorks.filter((row) =>
          statuses.includes(row.status as CreatorStatus),
        );
        const latest = matching[0];
        return {
          key,
          count: matching.length,
          latestTitle: latest?.title ?? null,
          latestAt: latest ? iso(latest.updatedAt) : null,
          latestWorkId: latest ? String(latest.id) : null,
          latestTaskId: latest ? asText(latest.taskId) : null,
        };
      }),
    ];

    const relatedMap = new Map<string, CreatorDispatchRelatedTask>();
    for (const row of sortedWorks) {
      const taskId = asText(row.taskId);
      if (!taskId) continue;
      const existing = relatedMap.get(taskId);
      if (existing) {
        existing.workCount += 1;
      } else {
        relatedMap.set(taskId, {
          taskId,
          workCount: 1,
          latestWorkId: String(row.id),
          latestWorkTitle: String(row.title),
        });
      }
    }

    const activities: CreatorDispatchActivity[] = [
      ...sortedAnalyses.slice(0, 10).map((row) => ({
        id: `analysis:${row.id}`,
        kind: 'link_analysis' as const,
        title: String(row.url),
        status: 'completed' as const,
        summary: `OpenViking style link teardown (${row.sourceType})`,
        createdAt: iso(row.createdAt) ?? '',
        createdBy: String(row.createdBy),
        workId: null,
        taskId: null,
        version: null,
      })),
      ...sortedWorks.slice(0, 10).map((row) => {
        const taskId = asText(row.taskId);
        const summary =
          row.status === 'review' || row.status === 'changes_requested'
            ? asText(row.reviewNote) || `Status ${row.status}`
            : `Status ${row.status}`;
        return {
          id: `work:${row.id}:${row.version}`,
          kind: 'work' as const,
          title: String(row.title),
          status: row.status as CreatorStatus,
          summary,
          createdAt: iso(row.updatedAt) ?? '',
          createdBy: String(row.createdBy),
          workId: String(row.id),
          taskId,
          version: Number(row.version),
        };
      }),
      ...sortedVersions.slice(0, 10).map((row) => {
        const work = byWorkId.get(String(row.workId));
        return {
          id: `version:${row.id}`,
          kind: 'version' as const,
          title: String(row.title),
          status: 'snapshot' as const,
          summary: asText(row.note) || `Version ${row.version} snapshot`,
          createdAt: iso(row.createdAt) ?? '',
          createdBy: String(row.createdBy),
          workId: String(row.workId),
          taskId: work ? asText(work.taskId) : null,
          version: Number(row.version),
        };
      }),
    ]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 20);

    const queue = sortedWorks.slice(0, 20).map((row) => ({
      id: String(row.id),
      title: String(row.title),
      status: row.status as CreatorStatus,
      version: Number(row.version),
      updatedAt: iso(row.updatedAt) ?? '',
      taskId: asText(row.taskId),
      reviewNote: asText(row.reviewNote),
    }));

    return {
      projectId,
      aiConfigured,
      counts: {
        draft: countByStatus('draft'),
        review: countByStatus('review'),
        approved: countByStatus('approved'),
        changes_requested: countByStatus('changes_requested'),
        archived: countByStatus('archived'),
        linkAnalyses: sortedAnalyses.length,
        versions: sortedVersions.length,
        relatedTasks: relatedMap.size,
      },
      stages,
      queue,
      activities,
      relatedTasks: [...relatedMap.values()].slice(0, 20),
    };
  }

  public async analyzeLink(
    userId: string,
    input: CreatorAnalyzeLinkInput,
  ): Promise<CreatorLinkAnalysisView> {
    await this.database.transaction((conn) =>
      this.requireAccess(conn, userId, input.projectId),
    );
    const { agents, modelRef } = await this.requireChatModel();

    let fetched: { url: string; title: string; text: string };
    try {
      fetched = await fetchPublicLink(input.url);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'UNKNOWN';
      const reason =
        message === 'PRIVATE_URL'
          ? 'CREATOR_LINK_PRIVATE'
          : message === 'RESPONSE_TOO_LARGE'
            ? 'CREATOR_LINK_TOO_LARGE'
            : message === 'LINK_UNSUPPORTED_TYPE'
              ? 'CREATOR_LINK_UNSUPPORTED'
              : 'CREATOR_LINK_UNREACHABLE';
      throw domainError(
        'FAILED_PRECONDITION',
        reason,
        'The link could not be fetched from the public internet.',
        409,
      );
    }
    if (!fetched.text.trim()) {
      throw domainError(
        'FAILED_PRECONDITION',
        'CREATOR_LINK_EMPTY',
        'No readable text was found at this link.',
        409,
      );
    }

    const hostname = new URL(fetched.url).hostname.toLowerCase();
    const sourceType: CreatorLinkSourceType = hostname.includes('douyin.com')
      ? 'douyin'
      : hostname.includes('xiaohongshu.com') || hostname.includes('xhslink.com')
        ? 'xiaohongshu'
        : hostname.includes('youtube.com') || hostname.includes('youtu.be')
          ? 'youtube'
          : hostname.includes('bilibili.com') || hostname.includes('b23.tv')
            ? 'bilibili'
            : 'website';

    const instruction =
      'You are a viral content teardown analyst (OpenViking style). ' +
      'Analyze the provided public page content and return Markdown with exactly these sections: ' +
      '## Hook & angle\n## Structure\n## Why it works\n## Reusable topic ideas\n## Cautions. ' +
      'Base every claim only on the supplied text. If the platform hides the real post or only metadata is available, say so explicitly and do not fabricate engagement metrics, comments, or hidden video/audio content. ' +
      'Write in the same language as the source when possible.';
    const target = [
      `URL: ${fetched.url}`,
      `Source type: ${sourceType}`,
      `Page title: ${fetched.title || 'Not available'}`,
      `Extracted page text:\n${fetched.text}`,
    ].join('\n\n');
    const analysis = await this.aiGenerate(
      agents,
      modelRef,
      instruction,
      target,
      5000,
    );
    const now = new Date().toISOString();
    return this.database.transaction(async (conn) => {
      const created = await conn
        .repository<LinkAnalysisRow>('nrCreatorLinkAnalyses')
        .createOne({
          values: {
            projectId: input.projectId,
            url: fetched.url,
            sourceType,
            status: 'completed',
            analysis,
            inputChars: fetched.text.length,
            outputChars: analysis.length,
            modelService: modelRef.modelService,
            model: modelRef.model,
            createdBy: userId,
            createdAt: now,
          },
        });
      return toLinkAnalysisView(created.record);
    });
  }

  private toVideoPlanView(row: VideoPlanRow): CreatorVideoPlanView {
    const stages: readonly CreatorVideoStage[] = [
      'storyboard',
      'captions',
      'motion',
      'review',
    ];
    const stage = (
      stages.includes(row.stage as CreatorVideoStage) ? row.stage : 'storyboard'
    ) as CreatorVideoStage;
    const hash = computeScriptHash(row.script || '');
    const storyboard = parseJsonArray<StoryboardScene>(row.storyboardJson);
    const captions = parseJsonArray<CaptionSegment>(row.captionsJson);
    const motion = parseJsonArray<MotionLayer>(row.motionJson);
    const stale =
      storyboard.length > 0 &&
      Boolean(row.scriptHash) &&
      row.scriptHash !== hash;
    return {
      id: String(row.id),
      projectId: String(row.projectId),
      workId: asText(row.workId),
      taskId: asText(row.taskId),
      title: String(row.title),
      format: String(row.format || 'video'),
      language: String(row.language || 'zh-CN'),
      stage,
      durationSec: Number(row.durationSec),
      ratio: String(row.ratio || '9:16'),
      script: String(row.script || ''),
      storyboardJson: JSON.stringify(storyboard),
      captionsJson: JSON.stringify(captions),
      motionJson: JSON.stringify(motion),
      scriptHash: row.scriptHash || hash,
      stale,
      source:
        row.source === 'ai' || row.source === 'editor' ? row.source : 'manual',
      notes: asText(row.notes),
      modelService: asText(row.modelService),
      model: asText(row.model),
      createdBy: String(row.createdBy),
      createdAt: iso(row.createdAt) ?? '',
      updatedAt: iso(row.updatedAt) ?? '',
    };
  }

  private pipelineStagesFor(row: VideoPlanRow): CreatorVideoPlanStageInfo[] {
    const storyboard = parseJsonArray<StoryboardScene>(row.storyboardJson);
    const captions = parseJsonArray<CaptionSegment>(row.captionsJson);
    const motion = parseJsonArray<MotionLayer>(row.motionJson);
    const stale =
      storyboard.length > 0 &&
      Boolean(row.scriptHash) &&
      row.scriptHash !== computeScriptHash(row.script || '');
    return [
      {
        key: 'storyboard',
        label: 'HyperFrames storyboard',
        complete: storyboard.length > 0 && !stale,
      },
      {
        key: 'captions',
        label: 'Remotion caption cards',
        complete: captions.length > 0 && !stale,
      },
      {
        key: 'motion',
        label: 'Remotion motion layers',
        complete: motion.length > 0 && !stale,
      },
      {
        key: 'review',
        label: 'Manual script review',
        complete: row.stage === 'review' && !stale,
      },
    ];
  }

  private async requireVideoPlanAccess(
    conn: DatabaseConnection,
    userId: string,
    id: string,
  ): Promise<VideoPlanRow> {
    if (!WORK_ID.test(id)) {
      throw domainError(
        'NOT_FOUND',
        'CREATOR_VIDEO_PLAN_NOT_FOUND',
        'Video plan was not found.',
      );
    }
    const row = await conn
      .repository<VideoPlanRow>('nrCreatorVideoPlans')
      .findOne({ filter: { id: Number(id) } });
    if (!row) {
      throw domainError(
        'NOT_FOUND',
        'CREATOR_VIDEO_PLAN_NOT_FOUND',
        'Video plan was not found.',
      );
    }
    await this.requireAccess(conn, userId, String(row.projectId));
    return row;
  }

  public async listVideoPlans(
    userId: string,
    query: CreatorVideoPlanListQuery,
  ): Promise<{ rows: CreatorVideoPlanView[]; total: number }> {
    return this.database.transaction(async (conn) => {
      await this.requireAccess(conn, userId, query.projectId);
      const repo = conn.repository<VideoPlanRow>('nrCreatorVideoPlans');
      const repoFilter: RepositoryFilter<VideoPlanRow> = (f) =>
        f.and([
          f.string('projectId').eq(query.projectId),
          ...(query.stage ? [f.string('stage').eq(query.stage)] : []),
        ]);
      const [rows, total] = await Promise.all([
        repo.findMany({
          filter: repoFilter,
          sort: (s) => s.field('updatedAt').desc(),
          limit: query.pageSize,
          offset: (query.page - 1) * query.pageSize,
        }),
        repo.count({ filter: repoFilter }),
      ]);
      return { rows: rows.map((row) => this.toVideoPlanView(row)), total };
    });
  }

  public async getVideoPlan(
    userId: string,
    id: string,
  ): Promise<CreatorVideoPlanView> {
    return this.database.transaction(async (conn) => {
      const row = await this.requireVideoPlanAccess(conn, userId, id);
      return this.toVideoPlanView(row);
    });
  }

  private async resolveVideoScriptSource(
    userId: string,
    input: CreatorCreateVideoPlanInput,
    conn: DatabaseConnection,
  ): Promise<{
    script: string;
    source: 'manual' | 'editor';
    workId: string | null;
    taskId: string | null;
  }> {
    if (input.workId) {
      if (!WORK_ID.test(input.workId)) {
        throw domainError(
          'INVALID_ARGUMENT',
          'CREATOR_INVALID_WORK_ID',
          'Work ID must be a positive numeric string.',
        );
      }
      const work = await this.requireWorkAccess(conn, userId, input.workId);
      const script =
        input.script?.trim() || String(work.content || work.outline || '');
      return {
        script,
        source: 'editor',
        workId: String(work.id),
        taskId: input.taskId?.trim() || asText(work.taskId),
      };
    }
    return {
      script: (input.script ?? '').trim(),
      source: 'manual',
      workId: null,
      taskId: input.taskId?.trim() || null,
    };
  }

  public async createVideoPlan(
    userId: string,
    input: CreatorCreateVideoPlanInput,
  ): Promise<CreatorVideoPlanView> {
    const ratio = input.ratio || '9:16';
    if (!['9:16', '16:9', '1:1'].includes(ratio)) {
      throw domainError(
        'INVALID_ARGUMENT',
        'CREATOR_INVALID_RATIO',
        'Aspect ratio must be 9:16, 16:9 or 1:1.',
      );
    }
    const durationSec = Math.max(15, Math.min(1800, input.durationSec ?? 60));
    const base = await this.database.transaction(async (conn) => {
      await this.requireAccess(conn, userId, input.projectId);
      return this.resolveVideoScriptSource(userId, input, conn);
    });

    let script = base.script;
    let source: 'ai' | 'manual' | 'editor' = base.source;
    let modelService: string | null = null;
    let model: string | null = null;

    if (input.generate) {
      const { agents, modelRef } = await this.requireChatModel();
      const instruction =
        'You are a short-video director (HyperFrames script planning). Write a production-ready spoken video script in the requested language. ' +
        'Use Markdown sections: ## Script (spoken narration lines, each line one beat), ## Visual notes (optional concise beat notes). ' +
        'Keep every claim grounded in the supplied brief or reference text. Do not invent engagement data, product claims, or AI video rendering results.';
      const target = [
        `Title: ${input.title}`,
        `Language: ${input.language || 'zh-CN'}`,
        `Duration target: ${durationSec}s`,
        `Aspect ratio: ${ratio}`,
        `Style / instruction: ${input.instruction || 'Practical, trustworthy fashion retail short video'}`,
        base.script
          ? `Source draft or reference:\n${base.script.slice(0, 40000)}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n');
      script = (
        await this.aiGenerate(agents, modelRef, instruction, target, 4500)
      ).trim();
      source = 'ai';
      modelService = modelRef.modelService;
      model = modelRef.model;
    }

    if (!script) {
      throw domainError(
        'INVALID_ARGUMENT',
        'CREATOR_VIDEO_SCRIPT_REQUIRED',
        'Provide a work with content, a script, or enable AI generation.',
        400,
      );
    }

    const storyboard = buildStoryboardFromScript(script, durationSec, ratio);
    const captions = buildCaptionsFromScenes(storyboard, durationSec);
    const motion = buildMotionFromScenes(storyboard);
    const now = new Date();
    const nowIso = now.toISOString();
    return this.database.transaction(async (conn) => {
      const created = await conn
        .repository<VideoPlanRow>('nrCreatorVideoPlans')
        .createOne({
          values: {
            projectId: input.projectId,
            workId: base.workId,
            taskId: base.taskId,
            title: input.title,
            format: 'video',
            language: input.language || 'zh-CN',
            stage: 'storyboard',
            durationSec,
            ratio,
            script,
            storyboardJson: JSON.stringify(storyboard),
            captionsJson: JSON.stringify(captions),
            motionJson: JSON.stringify(motion),
            scriptHash: computeScriptHash(script),
            source,
            notes: input.instruction?.slice(0, 2000) || null,
            modelService,
            model,
            createdBy: userId,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        });
      return this.toVideoPlanView(created.record);
    });
  }

  public async updateVideoPlan(
    userId: string,
    id: string,
    input: CreatorUpdateVideoPlanInput,
  ): Promise<CreatorVideoPlanView> {
    if (
      input.ratio !== undefined &&
      !['9:16', '16:9', '1:1'].includes(input.ratio)
    ) {
      throw domainError(
        'INVALID_ARGUMENT',
        'CREATOR_INVALID_RATIO',
        'Aspect ratio must be 9:16, 16:9 or 1:1.',
        400,
      );
    }
    return this.database.transaction(async (conn) => {
      const row = await this.requireVideoPlanAccess(conn, userId, id);
      const currentIso = iso(row.updatedAt) ?? '';
      if (currentIso !== input.expectedUpdatedAt) {
        throw domainError(
          'ABORTED',
          'CREATOR_VERSION_CONFLICT',
          'The video plan was changed elsewhere. Reload and try again.',
          409,
        );
      }
      const nextScript = input.script !== undefined ? input.script : row.script;
      const durationSec = Math.max(
        15,
        Math.min(1800, input.durationSec ?? Number(row.durationSec)),
      );
      const ratio = input.ratio ?? row.ratio;
      const rebuilt = buildStoryboardFromScript(nextScript, durationSec, ratio);
      const values: Record<string, unknown> = {
        updatedAt: new Date().toISOString(),
      };
      if (input.title !== undefined) values.title = input.title;
      if (input.stage !== undefined) values.stage = input.stage;
      if (input.ratio !== undefined) values.ratio = ratio;
      if (input.durationSec !== undefined) values.durationSec = durationSec;
      if (input.notes !== undefined) values.notes = input.notes;

      if (input.script !== undefined || input.storyboardJson !== undefined) {
        const storyboard =
          input.storyboardJson !== undefined
            ? parseJsonArray<StoryboardScene>(input.storyboardJson)
            : rebuilt;
        if (storyboard.length === 0 && nextScript.trim()) {
          throw domainError(
            'INVALID_ARGUMENT',
            'CREATOR_INVALID_STORYBOARD',
            'Storyboard must contain at least one scene.',
            400,
          );
        }
        const captions =
          input.captionsJson !== undefined
            ? parseJsonArray<CaptionSegment>(input.captionsJson)
            : buildCaptionsFromScenes(storyboard, durationSec);
        const motion =
          input.motionJson !== undefined
            ? parseJsonArray<MotionLayer>(input.motionJson)
            : buildMotionFromScenes(storyboard);
        values.script = nextScript;
        values.storyboardJson = JSON.stringify(storyboard);
        values.captionsJson = JSON.stringify(captions);
        values.motionJson = JSON.stringify(motion);
        values.scriptHash = computeScriptHash(nextScript);
        if (input.script !== undefined && row.source === 'ai') {
          values.source = 'editor';
        }
      } else {
        if (input.captionsJson !== undefined) {
          values.captionsJson = JSON.stringify(
            parseJsonArray<CaptionSegment>(input.captionsJson),
          );
        }
        if (input.motionJson !== undefined) {
          values.motionJson = JSON.stringify(
            parseJsonArray<MotionLayer>(input.motionJson),
          );
        }
      }

      const updated = await conn
        .repository<VideoPlanRow>('nrCreatorVideoPlans')
        .updateOne({ filter: { id: Number(row.id) }, values });
      return this.toVideoPlanView(updated.record);
    });
  }

  public async generateVideoPlanPart(
    userId: string,
    input: CreatorGenerateVideoPlanInput,
  ): Promise<CreatorVideoPlanView> {
    const row = await this.database.transaction((conn) =>
      this.requireVideoPlanAccess(conn, userId, input.id),
    );
    if ((iso(row.updatedAt) ?? '') !== input.expectedUpdatedAt) {
      throw domainError(
        'ABORTED',
        'CREATOR_VERSION_CONFLICT',
        'The video plan was changed elsewhere. Reload and try again.',
        409,
      );
    }
    const { agents, modelRef } = await this.requireChatModel();

    if (input.sceneIndex !== undefined) {
      const scenes = parseJsonArray<StoryboardScene>(row.storyboardJson);
      const scene = scenes.find((s) => s.index === input.sceneIndex);
      if (!scene) {
        throw domainError(
          'NOT_FOUND',
          'CREATOR_VIDEO_SCENE_NOT_FOUND',
          'The requested scene was not found.',
          404,
        );
      }
      const instruction =
        'You are a HyperFrames scene director. Regenerate ONLY the requested scene while keeping facts grounded in the provided script context. Return ONLY one JSON object with keys: narration (string spoken beat), onScreenText (string <= 24 chars), heading (string short section title), visual (string), motionHint (string), emphasisWords (string array of 1-3 keywords or numbers). No markdown code fences.';
      const raw = await this.aiGenerate(
        agents,
        modelRef,
        instruction,
        `Title: ${row.title}\nFull script context:\n${row.script.slice(0, 20000)}\nScene ${scene.index} current:\n${JSON.stringify(scene)}\nDirection: ${input.instruction || 'improve hook and visual clarity'}`,
        1800,
      );
      const cleaned = raw
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '');
      let obj: Record<string, unknown> = {};
      try {
        const parsed: unknown = JSON.parse(cleaned);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          obj = parsed as Record<string, unknown>;
        }
      } catch {
        obj = {};
      }
      const narration =
        (asText(obj.narration) || scene.narration).trim() || scene.narration;
      const nextScene: StoryboardScene = {
        ...scene,
        heading: asText(obj.heading) || scene.heading,
        narration,
        captionText: narration,
        onScreenText: (asText(obj.onScreenText) || scene.onScreenText).slice(
          0,
          32,
        ),
        visual: asText(obj.visual) || scene.visual,
        motionHint: asText(obj.motionHint) || scene.motionHint,
        sourceLine: narration,
        emphasisWords: Array.isArray(obj.emphasisWords)
          ? (obj.emphasisWords as string[]).slice(0, 3)
          : scene.emphasisWords,
      };
      const nextScenes = scenes.map((s) =>
        s.index === scene.index ? nextScene : s,
      );
      const nextCaptions = parseJsonArray<CaptionSegment>(row.captionsJson).map(
        (c) =>
          c.index === scene.index
            ? {
                ...c,
                text: nextScene.captionText,
                emphasisWords: nextScene.emphasisWords,
              }
            : c,
      );
      const rebuiltMotion = buildMotionFromScenes(nextScenes);
      const nextMotion = parseJsonArray<MotionLayer>(row.motionJson).map(
        (m) => {
          if (m.sceneIndex !== scene.index) return m;
          return rebuiltMotion.find((r) => r.sceneIndex === scene.index) ?? m;
        },
      );
      const nextScriptLines = nextScenes.map((s) => s.narration);
      const nextScript =
        row.script.includes(scene.sourceLine) && scene.sourceLine
          ? row.script.replace(scene.sourceLine, nextScene.sourceLine)
          : nextScriptLines.join('\n');
      return this.saveGeneratedPlan(
        row,
        userId,
        {
          script: nextScript,
          storyboardJson: JSON.stringify(nextScenes),
          captionsJson: JSON.stringify(
            nextCaptions.length === nextScenes.length
              ? nextCaptions
              : buildCaptionsFromScenes(nextScenes, Number(row.durationSec)),
          ),
          motionJson: JSON.stringify(
            nextMotion.length === nextScenes.length
              ? nextMotion
              : rebuiltMotion,
          ),
          scriptHash: computeScriptHash(nextScript),
        },
        modelRef,
      );
    }

    if (input.target === 'script') {
      const instruction =
        'You are a short-video copywriter. Rewrite or expand the script into clear spoken beats (Markdown lines), grounded only in the provided material. Return only the script.';
      const script = (
        await this.aiGenerate(
          agents,
          modelRef,
          instruction,
          `Title: ${row.title}\nInstruction: ${input.instruction || 'Polish hooks and spoken rhythm'}\nCurrent script:\n${row.script}`,
          4500,
        )
      ).trim();
      const storyboard = buildStoryboardFromScript(
        script,
        Number(row.durationSec),
        row.ratio,
      );
      return this.saveGeneratedPlan(
        row,
        userId,
        {
          script,
          storyboardJson: JSON.stringify(storyboard),
          captionsJson: JSON.stringify(
            buildCaptionsFromScenes(storyboard, Number(row.durationSec)),
          ),
          motionJson: JSON.stringify(buildMotionFromScenes(storyboard)),
          scriptHash: computeScriptHash(script),
        },
        modelRef,
      );
    }

    const scenes = parseJsonArray<StoryboardScene>(row.storyboardJson);
    const captions = parseJsonArray<CaptionSegment>(row.captionsJson);
    const motion = parseJsonArray<MotionLayer>(row.motionJson);

    if (input.target === 'storyboard') {
      const fallback = buildStoryboardFromScript(
        row.script,
        Number(row.durationSec),
        row.ratio,
      );
      const text = await this.aiGenerate(
        agents,
        modelRef,
        'You are a HyperFrames-style storyboard director. Return ONLY a JSON array of scene objects with keys: heading (string), narration (string), onScreenText (string), visual (string), motionHint (string). Preserve the script facts. 5-12 scenes. No markdown code fences.',
        `Title: ${row.title}\nRatio: ${row.ratio}\nDurationSec: ${row.durationSec}\nScript:\n${row.script}\nExtra direction: ${input.instruction || 'none'}`,
        6000,
      );
      const parsed = parseAiJsonArray(text);
      const merged: StoryboardScene[] =
        parsed.length > 0
          ? parsed.map((item, idx) => {
              const fallbackItem = fallback[idx % fallback.length];
              const narration =
                asText(item.narration) || fallbackItem.narration;
              return {
                index: idx + 1,
                heading: asText(item.heading) || fallbackItem.heading,
                durationSec:
                  Number(item.durationSec) || fallbackItem.durationSec,
                visual: asText(item.visual) || fallbackItem.visual,
                narration,
                onScreenText:
                  asText(item.onScreenText) || narration.slice(0, 24),
                captionText: narration,
                emphasisWords: Array.isArray(item.emphasisWords)
                  ? (item.emphasisWords as string[]).slice(0, 3)
                  : fallbackItem.emphasisWords,
                motionHint: asText(item.motionHint) || fallbackItem.motionHint,
                sourceLine: narration,
              };
            })
          : fallback;
      const durations = merged.map((s) => Math.max(3, s.durationSec));
      const totalDur = Number(row.durationSec);
      const sum = durations.reduce((a, b) => a + b, 0);
      const scaled = durations.map((d) =>
        Math.max(3, Math.round((d / sum) * totalDur)),
      );
      scaled[0] = Math.max(
        3,
        scaled[0] + (totalDur - scaled.reduce((a, b) => a + b, 0)),
      );
      const finalScenes = merged.map((s, i) => ({
        ...s,
        durationSec: scaled[i],
      }));
      const nextCaptions = buildCaptionsFromScenes(finalScenes, totalDur);
      const nextMotion = buildMotionFromScenes(finalScenes);
      return this.saveGeneratedPlan(
        row,
        userId,
        {
          storyboardJson: JSON.stringify(finalScenes),
          captionsJson: JSON.stringify(nextCaptions),
          motionJson: JSON.stringify(nextMotion),
        },
        modelRef,
      );
    }

    if (input.target === 'captions') {
      const nextCaptions =
        captions.length > 0
          ? captions
          : buildCaptionsFromScenes(scenes, Number(row.durationSec));
      const instruction =
        'You are a Remotion-style kinetic typography editor. Return ONLY a JSON array of caption objects: [{"index":1,"text":"...","emphasisWords":["..."]}] matching the given scenes in order. Keep facts, shorten for mobile screen, highlight 1-3 keywords or numbers.';
      const text = await this.aiGenerate(
        agents,
        modelRef,
        instruction,
        `Scenes:\n${JSON.stringify(nextCaptions.map((c) => ({ index: c.index, text: c.text, kind: c.kind })))}
Extra direction: ${input.instruction || 'concise and punchy'}`,
        4000,
      );
      const parsed = parseAiJsonArray(text);
      const mergedCaptions = nextCaptions.map((seg, idx) => {
        const ai =
          parsed.find((p) => Number(p.index) === seg.index) ?? parsed[idx];
        return ai
          ? {
              ...seg,
              text: asText(ai.text) || seg.text,
              emphasisWords: Array.isArray(ai.emphasisWords)
                ? (ai.emphasisWords as string[]).slice(0, 4)
                : seg.emphasisWords,
            }
          : seg;
      });
      const nextMotion = buildMotionFromScenes(scenes).map((layer, idx) => ({
        ...layer,
        text: mergedCaptions[idx]?.text.slice(0, 40) || layer.text,
        emphasisWords:
          mergedCaptions[idx]?.emphasisWords ?? layer.emphasisWords,
      }));
      return this.saveGeneratedPlan(
        row,
        userId,
        {
          captionsJson: JSON.stringify(mergedCaptions),
          motionJson: JSON.stringify(nextMotion),
        },
        modelRef,
      );
    }

    const nextMotion = motion.length ? motion : buildMotionFromScenes(scenes);
    const instruction =
      'You are a Remotion motion designer. Return ONLY a JSON array with one object per scene: [{"sceneIndex":1,"layerKind":"title-card|quote-card|counter-card|kinetic-text|closing-card","transition":"fade-up|slide-in|count-up|typewriter","text":"short on-screen text","emphasisWords":["..."]}]. Do not change scene order.';
    const text = await this.aiGenerate(
      agents,
      modelRef,
      instruction,
      `Scenes:\n${JSON.stringify(scenes.map((s) => ({ index: s.index, heading: s.heading, narration: s.narration, current: s.motionHint })))}
Extra direction: ${input.instruction || 'clean editorial motion'}`,
      4000,
    );
    const parsed = parseAiJsonArray(text);
    const mergedMotion = nextMotion.map((layer, idx) => {
      const ai =
        parsed.find((p) => Number(p.sceneIndex) === layer.sceneIndex) ??
        parsed[idx];
      if (!ai) return layer;
      const allowedKinds = [
        'title-card',
        'quote-card',
        'counter-card',
        'kinetic-text',
        'closing-card',
      ] as const;
      const allowedTransitions = [
        'fade-up',
        'slide-in',
        'count-up',
        'typewriter',
      ] as const;
      const kind = allowedKinds.includes(
        ai.layerKind as (typeof allowedKinds)[number],
      )
        ? (ai.layerKind as MotionLayer['layerKind'])
        : layer.layerKind;
      return {
        ...layer,
        layerKind: kind,
        transition: allowedTransitions.includes(
          ai.transition as (typeof allowedTransitions)[number],
        )
          ? (ai.transition as MotionLayer['transition'])
          : layer.transition,
        text: (asText(ai.text) || layer.text).slice(0, 80),
        emphasisWords: Array.isArray(ai.emphasisWords)
          ? (ai.emphasisWords as string[]).slice(0, 4)
          : layer.emphasisWords,
      };
    });
    return this.saveGeneratedPlan(
      row,
      userId,
      {
        motionJson: JSON.stringify(mergedMotion),
      },
      modelRef,
    );
  }

  private async saveGeneratedPlan(
    row: VideoPlanRow,
    userId: string,
    patch: Record<string, unknown>,
    modelRef: { modelService: string; model: string },
  ): Promise<CreatorVideoPlanView> {
    await this.database.transaction((conn) =>
      this.requireAccess(conn, userId, String(row.projectId)),
    );
    return this.database.transaction(async (conn) => {
      const latest = await conn
        .repository<VideoPlanRow>('nrCreatorVideoPlans')
        .findOne({ filter: { id: Number(row.id) } });
      if (!latest) {
        throw domainError(
          'NOT_FOUND',
          'CREATOR_VIDEO_PLAN_NOT_FOUND',
          'Video plan was not found.',
        );
      }
      const updated = await conn
        .repository<VideoPlanRow>('nrCreatorVideoPlans')
        .updateOne({
          filter: { id: Number(row.id) },
          values: {
            ...patch,
            source: 'ai',
            modelService: modelRef.modelService,
            model: modelRef.model,
            updatedAt: new Date().toISOString(),
          },
        });
      return this.toVideoPlanView(updated.record);
    });
  }

  public async getVideoPlanOverview(
    userId: string,
    projectId: string,
  ): Promise<CreatorVideoPlanOverview> {
    const rows = await this.database.transaction(async (conn) => {
      await this.requireAccess(conn, userId, projectId);
      return conn.repository<VideoPlanRow>('nrCreatorVideoPlans').findMany({
        filter: (f) => f.string('projectId').eq(projectId),
        sort: (s) => s.field('updatedAt').desc(),
      });
    });
    const stageKeys: readonly CreatorVideoStage[] = [
      'storyboard',
      'captions',
      'motion',
      'review',
    ];
    const views = rows.map((row) => this.toVideoPlanView(row));
    const stages: CreatorVideoPlanStageSummary[] = stageKeys.map((key) => {
      const matching = views.filter((v) => v.stage === key);
      return {
        stage: key,
        count: matching.length,
        latestTitle: matching[0]?.title ?? null,
        latestId: matching[0]?.id ?? null,
      };
    });
    return {
      projectId,
      aiConfigured: await this.isAiConfigured(),
      totals: {
        plans: views.length,
        scripts: views.filter((v) => v.script.trim().length > 0).length,
        storyboards: views.filter(
          (v) =>
            parseJsonArray<StoryboardScene>(v.storyboardJson).length > 0 &&
            !v.stale,
        ).length,
        captions: views.filter(
          (v) =>
            parseJsonArray<CaptionSegment>(v.captionsJson).length > 0 &&
            !v.stale,
        ).length,
        motion: views.filter(
          (v) =>
            parseJsonArray<MotionLayer>(v.motionJson).length > 0 && !v.stale,
        ).length,
        scenes: views.reduce(
          (sum, v) =>
            sum + parseJsonArray<StoryboardScene>(v.storyboardJson).length,
          0,
        ),
      },
      stages,
      pipelineStages: views[0]
        ? this.pipelineStagesFor(rows[0])
        : [
            {
              key: 'storyboard',
              label: 'HyperFrames storyboard',
              complete: false,
            },
            {
              key: 'captions',
              label: 'Remotion caption cards',
              complete: false,
            },
            { key: 'motion', label: 'Remotion motion layers', complete: false },
            { key: 'review', label: 'Manual script review', complete: false },
          ],
      items: views.slice(0, 50),
    };
  }
}

function parseAiJsonArray(text: string): Array<Record<string, unknown>> {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  try {
    const parsed: unknown = JSON.parse(cleaned);
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is Record<string, unknown> =>
            Boolean(item) && typeof item === 'object' && !Array.isArray(item),
        )
      : [];
  } catch {
    return [];
  }
}
