import { ApiClientError, type ApiClient } from '@nocobase/app-client';

export type CreatorFormat = 'article' | 'note' | 'social';
export type CreatorStatus =
  'draft' | 'review' | 'approved' | 'changes_requested' | 'archived';
export type CreatorTransitionAction =
  'submitReview' | 'approve' | 'requestChanges' | 'reopen';
export type CreatorAiMode = 'outline' | 'draft' | 'rewrite' | 'coauthor';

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

export type CreatorLinkSourceType =
  'generic' | 'website' | 'douyin' | 'xiaohongshu' | 'youtube' | 'bilibili';

export interface CreatorLinkAnalysis {
  id: string;
  projectId: string;
  url: string;
  sourceType: CreatorLinkSourceType;
  status: 'completed';
  analysis: string;
  inputChars: number;
  outputChars: number;
  modelService: string;
  model: string;
  createdBy: string;
  createdAt: string;
}

export type CreatorDispatchActivityKind = 'link_analysis' | 'work' | 'version';
export type CreatorDispatchActivityStatus =
  'completed' | 'snapshot' | CreatorStatus;

export interface CreatorDispatchStage {
  key: 'inspiration' | 'draft' | 'review' | 'approved';
  count: number;
  latestTitle: string | null;
  latestAt: string | null;
  latestWorkId: string | null;
  latestTaskId: string | null;
}

export interface CreatorDispatchQueueItem {
  id: string;
  title: string;
  status: CreatorStatus;
  version: number;
  updatedAt: string;
  taskId: string | null;
  reviewNote: string | null;
}

export interface CreatorDispatchActivity {
  id: string;
  kind: CreatorDispatchActivityKind;
  title: string;
  status: CreatorDispatchActivityStatus;
  summary: string;
  createdAt: string;
  createdBy: string;
  workId: string | null;
  taskId: string | null;
  version: number | null;
}

export interface CreatorDispatchRelatedTask {
  taskId: string;
  workCount: number;
  latestWorkId: string;
  latestWorkTitle: string;
}

export interface CreatorDispatchView {
  projectId: string;
  aiConfigured: boolean;
  counts: {
    draft: number;
    review: number;
    approved: number;
    changes_requested: number;
    archived: number;
    linkAnalyses: number;
    versions: number;
    relatedTasks: number;
  };
  stages: CreatorDispatchStage[];
  queue: CreatorDispatchQueueItem[];
  activities: CreatorDispatchActivity[];
  relatedTasks: CreatorDispatchRelatedTask[];
}

export type CreatorVideoPlanStage =
  'storyboard' | 'captions' | 'motion' | 'review';

export interface CreatorVideoPlan {
  id: string;
  projectId: string;
  workId: string | null;
  taskId: string | null;
  title: string;
  format: string;
  language: string;
  stage: CreatorVideoPlanStage;
  durationSec: number;
  ratio: string;
  script: string;
  storyboardJson: string;
  captionsJson: string;
  motionJson: string;
  scriptHash: string;
  stale: boolean;
  source: 'ai' | 'manual' | 'editor';
  notes: string | null;
  modelService: string | null;
  model: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoryboardScene {
  index: number;
  heading: string;
  durationSec: number;
  visual: string;
  narration: string;
  onScreenText: string;
  captionText: string;
  emphasisWords: string[];
  motionHint: string;
  sourceLine: string;
}

export interface CaptionSegment {
  index: number;
  startSec: number;
  endSec: number;
  text: string;
  emphasisWords: string[];
  kind: 'hook' | 'body' | 'cta';
}

export interface MotionLayer {
  sceneIndex: number;
  layerKind:
    | 'title-card'
    | 'quote-card'
    | 'kinetic-text'
    | 'counter-card'
    | 'closing-card';
  text: string;
  emphasisWords: string[];
  startSec: number;
  durationSec: number;
  transition: 'fade-up' | 'slide-in' | 'count-up' | 'typewriter';
  easing: 'spring' | 'ease-out';
  backgroundStyle: string;
  safeArea: string;
}

export interface CreatorVideoPlanOverview {
  projectId: string;
  aiConfigured: boolean;
  totals: {
    plans: number;
    scripts: number;
    storyboards: number;
    captions: number;
    motion: number;
    scenes: number;
  };
  stages: Array<{
    stage: CreatorVideoPlanStage;
    count: number;
    latestTitle: string | null;
    latestId: string | null;
  }>;
  pipelineStages: Array<{
    key: CreatorVideoPlanStage;
    label: string;
    complete: boolean;
  }>;
  items: CreatorVideoPlan[];
}

export function parseVideoJson<T>(value: string): T[] {
  try {
    const parsed: unknown = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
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

export async function fetchLinkAnalyses(
  api: ApiClient,
  projectId: string,
): Promise<CreatorLinkAnalysis[]> {
  const res = await api.request<{ data: CreatorLinkAnalysis[] }>({
    path: 'creator/link-analyses',
    query: { projectId },
  });
  return res.data;
}

export async function analyzeLink(
  api: ApiClient,
  body: { projectId: string; url: string },
): Promise<CreatorLinkAnalysis> {
  const res = await api.request<{ data: CreatorLinkAnalysis }>({
    path: 'creator/link-analyses',
    method: 'POST',
    json: body,
  });
  return res.data;
}

export async function fetchDispatch(
  api: ApiClient,
  projectId: string,
): Promise<CreatorDispatchView> {
  const res = await api.request<{ data: CreatorDispatchView }>({
    path: 'creator/dispatch',
    query: { projectId },
  });
  return res.data;
}

export async function fetchVideoPlans(
  api: ApiClient,
  query: {
    projectId: string;
    stage?: CreatorVideoPlanStage;
    page: number;
    pageSize: number;
  },
): Promise<{ rows: CreatorVideoPlan[]; total: number }> {
  const res = await api.request<{
    data: CreatorVideoPlan[];
    meta: { total: number };
  }>({
    path: 'creator/video-plans',
    query: {
      projectId: query.projectId,
      ...(query.stage ? { stage: query.stage } : {}),
      page: query.page,
      pageSize: query.pageSize,
    },
  });
  return { rows: res.data, total: res.meta.total };
}

export async function fetchVideoPlan(
  api: ApiClient,
  id: string,
): Promise<CreatorVideoPlan> {
  const res = await api.request<{ data: CreatorVideoPlan }>({
    path: `creator/video-plans/${encodeURIComponent(id)}`,
  });
  return res.data;
}

export async function fetchVideoPlanOverview(
  api: ApiClient,
  projectId: string,
): Promise<CreatorVideoPlanOverview> {
  const res = await api.request<{ data: CreatorVideoPlanOverview }>({
    path: 'creator/video-plans/overview',
    query: { projectId },
  });
  return res.data;
}

export async function createVideoPlan(
  api: ApiClient,
  body: {
    projectId: string;
    title: string;
    workId?: string | null;
    taskId?: string | null;
    ratio?: string;
    durationSec?: number;
    script?: string;
    generate?: boolean;
    instruction?: string;
  },
): Promise<CreatorVideoPlan> {
  const res = await api.request<{ data: CreatorVideoPlan }>({
    path: 'creator/video-plans',
    method: 'POST',
    json: body,
  });
  return res.data;
}

export async function updateVideoPlan(
  api: ApiClient,
  id: string,
  body: {
    expectedUpdatedAt: string;
    title?: string;
    stage?: CreatorVideoPlanStage;
    ratio?: string;
    durationSec?: number;
    script?: string;
    storyboardJson?: string;
    captionsJson?: string;
    motionJson?: string;
    notes?: string | null;
  },
): Promise<CreatorVideoPlan> {
  const res = await api.request<{ data: CreatorVideoPlan }>({
    path: `creator/video-plans/${encodeURIComponent(id)}`,
    method: 'PATCH',
    json: body,
  });
  return res.data;
}

export async function generateVideoPlanPart(
  api: ApiClient,
  id: string,
  body: {
    expectedUpdatedAt: string;
    target: 'script' | 'storyboard' | 'captions' | 'motion';
    sceneIndex?: number;
    instruction?: string;
  },
): Promise<CreatorVideoPlan> {
  const res = await api.request<{ data: CreatorVideoPlan }>({
    path: `creator/video-plans/${encodeURIComponent(id)}/ai`,
    method: 'POST',
    json: body,
  });
  return res.data;
}
