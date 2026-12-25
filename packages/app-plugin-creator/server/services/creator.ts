import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type {
  DatabaseConnection,
  DatabaseManager,
  RepositoryFilter,
} from '@nocobase/db';
import { ApiError } from '@nocobase/app-server/router';

import type {
  CreatorAiInput,
  CreatorAiResultView,
  CreatorContextView,
  CreatorCreateWorkInput,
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
    const agents = this.agents?.();
    const modelRef: { modelService: string; model: string } | null = agents
      ? await (async () => {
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
        })()
      : null;
    if (!agents || !modelRef) {
      throw domainError(
        'FAILED_PRECONDITION',
        'CREATOR_MODEL_NOT_CONFIGURED',
        'Configure a default chat model in Settings > Model services before using AI assist.',
        409,
      );
    }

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
      return {
        instruction: `Revise the provided content according to the user instruction. Return only the revised content in Markdown. Instruction: ${input.instruction || 'Improve clarity and flow.'}`,
        target: [title, languageLine, `Content:\n${input.content || ''}`].join(
          '\n\n',
        ),
      };
    })();
    const { instruction, target } = prompt;

    try {
      const result = await agents.models.gateway.generate({
        model: modelRef,
        system: instruction,
        prompt: target,
        maxOutputTokens: 4000,
        source: 'nocoreach-creator',
        signal: AbortSignal.timeout(120000),
      });
      return { mode: input.mode, text: result.text };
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
}
