import { ApiClientError, type ApiClient } from '@nocobase/app-client';

export type CreatorFormat = 'article' | 'note' | 'social';
export type CreatorStatus =
  'draft' | 'review' | 'approved' | 'changes_requested' | 'archived';
export type CreatorTransitionAction =
  'submitReview' | 'approve' | 'requestChanges' | 'reopen';
export type CreatorAiMode = 'outline' | 'draft' | 'rewrite';

export interface CreatorProject {
  id: string;
  name: string;
}

export interface CreatorWork {
  id: string;
  projectId: string;
  title: string;
  format: CreatorFormat;
  language: string;
  opportunityId: string | null;
  taskId: string | null;
  brief: string | null;
  outline: string | null;
  content: string | null;
  status: CreatorStatus;
  version: number;
  reviewNote: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreatorVersion {
  id: string;
  workId: string;
  projectId: string;
  version: number;
  title: string;
  outline: string | null;
  content: string | null;
  note: string | null;
  createdBy: string;
  createdAt: string;
}

export interface CreatorContext {
  projectId: string;
  role: 'admin' | 'member';
  canReview: boolean;
  aiConfigured: boolean;
}

export interface CreatorListResult {
  rows: CreatorWork[];
  total: number;
}

export const PROJECT_STORAGE_KEY = 'nocoreach:project';
const NS = '@nocoreach/app-plugin-creator';

export { NS as CREATOR_NS };

export function readStoredProjectId(): string {
  try {
    const value = localStorage.getItem(PROJECT_STORAGE_KEY);
    return value && /^[1-9]\d*$/.test(value) ? value : '';
  } catch {
    return '';
  }
}

export function storeProjectId(projectId: string): void {
  try {
    localStorage.setItem(PROJECT_STORAGE_KEY, projectId);
  } catch {
    // Private mode keeps the selection in component state only.
  }
}

export function errorReason(error: unknown): string {
  if (error instanceof ApiClientError && error.reason) return error.reason;
  if (error && typeof error === 'object' && 'reason' in error) {
    const reason = (error as { reason?: unknown }).reason;
    if (typeof reason === 'string') return reason;
  }
  return 'UNKNOWN';
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function fetchProjects(api: ApiClient): Promise<CreatorProject[]> {
  const res = await api.request<{ data: CreatorProject[] }>({
    path: 'creator/projects',
  });
  return res.data;
}

export async function fetchContext(
  api: ApiClient,
  projectId: string,
): Promise<CreatorContext> {
  const res = await api.request<{ data: CreatorContext }>({
    path: 'creator/context',
    query: { projectId },
  });
  return res.data;
}

export async function fetchWorks(
  api: ApiClient,
  query: {
    projectId: string;
    status?: CreatorStatus;
    q?: string;
    page: number;
    pageSize: number;
  },
): Promise<CreatorListResult> {
  const res = await api.request<{
    data: CreatorWork[];
    meta: { total: number };
  }>({
    path: 'creator/works',
    query: {
      projectId: query.projectId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.q ? { q: query.q } : {}),
      page: query.page,
      pageSize: query.pageSize,
    },
  });
  return { rows: res.data, total: res.meta.total };
}

export async function createWork(
  api: ApiClient,
  body: {
    projectId: string;
    title: string;
    format: CreatorFormat;
    brief?: string;
    taskId?: string | null;
    opportunityId?: string | null;
  },
): Promise<CreatorWork> {
  const res = await api.request<{ data: CreatorWork }>({
    path: 'creator/works',
    method: 'POST',
    json: body,
  });
  return res.data;
}

export async function fetchWork(
  api: ApiClient,
  id: string,
): Promise<CreatorWork> {
  const res = await api.request<{ data: CreatorWork }>({
    path: `creator/works/${encodeURIComponent(id)}`,
  });
  return res.data;
}

export async function updateWork(
  api: ApiClient,
  id: string,
  body: {
    expectedVersion: number;
    title?: string;
    brief?: string | null;
    outline?: string | null;
    content?: string | null;
    format?: CreatorFormat;
  },
): Promise<CreatorWork> {
  const res = await api.request<{ data: CreatorWork }>({
    path: `creator/works/${encodeURIComponent(id)}`,
    method: 'PATCH',
    json: body,
  });
  return res.data;
}

export async function transitionWork(
  api: ApiClient,
  id: string,
  body: {
    action: CreatorTransitionAction;
    expectedVersion: number;
    note?: string;
  },
): Promise<CreatorWork> {
  const res = await api.request<{ data: CreatorWork }>({
    path: `creator/works/${encodeURIComponent(id)}/transition`,
    method: 'POST',
    json: body,
  });
  return res.data;
}

export async function fetchVersions(
  api: ApiClient,
  id: string,
): Promise<CreatorVersion[]> {
  const res = await api.request<{ data: CreatorVersion[] }>({
    path: `creator/works/${encodeURIComponent(id)}/versions`,
  });
  return res.data;
}

export async function restoreVersion(
  api: ApiClient,
  id: string,
  body: { version: number; expectedVersion?: number },
): Promise<CreatorWork> {
  const res = await api.request<{ data: CreatorWork }>({
    path: `creator/works/${encodeURIComponent(id)}/restore`,
    method: 'POST',
    json: body,
  });
  return res.data;
}

export async function runAiAssist(
  api: ApiClient,
  body: {
    projectId: string;
    mode: CreatorAiMode;
    title?: string;
    brief?: string;
    outline?: string;
    content?: string;
    instruction?: string;
    language?: string;
  },
): Promise<{ mode: CreatorAiMode; text: string }> {
  const res = await api.request<{
    data: { mode: CreatorAiMode; text: string };
  }>({
    path: 'creator/works/ai',
    method: 'POST',
    json: body,
  });
  return res.data;
}
