import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

export type CreatorFormat = 'article' | 'note' | 'social';
export type CreatorStatus =
  'draft' | 'review' | 'approved' | 'changes_requested' | 'archived';
export type CreatorTransitionAction =
  'submitReview' | 'approve' | 'requestChanges' | 'reopen';
export type CreatorAiMode = 'outline' | 'draft' | 'rewrite' | 'coauthor';
export type CreatorVideoAiTarget =
  'script' | 'storyboard' | 'captions' | 'motion';

export type CreatorVideoStage = 'storyboard' | 'captions' | 'motion' | 'review';

export interface CreatorWorkView {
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

export interface CreatorVideoPlanView {
  id: string;
  projectId: string;
  workId: string | null;
  taskId: string | null;
  title: string;
  format: string;
  language: string;
  stage: CreatorVideoStage;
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

export interface CreatorStoryboardSceneView {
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

export interface CreatorVideoPlanStageInfo {
  key: CreatorVideoStage;
  label: string;
  complete: boolean;
}

export interface CreatorVersionView {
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

export interface CreatorProjectView {
  id: string;
  name: string;
}

export interface CreatorContextView {
  projectId: string;
  role: 'admin' | 'member';
  canReview: boolean;
  aiConfigured: boolean;
}

export interface CreatorAiResultView {
  mode: CreatorAiMode;
  text: string;
}

export interface CreatorCreateWorkInput {
  projectId: string;
  title: string;
  format: CreatorFormat;
  language?: string;
  opportunityId?: string | null;
  taskId?: string | null;
  brief?: string;
  outline?: string;
  content?: string;
}

export interface CreatorUpdateWorkInput {
  expectedVersion: number;
  title?: string;
  brief?: string | null;
  outline?: string | null;
  content?: string | null;
  format?: CreatorFormat;
  language?: string;
  reviewNote?: string | null;
}

export interface CreatorTransitionInput {
  action: CreatorTransitionAction;
  expectedVersion: number;
  note?: string;
}

export interface CreatorRestoreInput {
  version: number;
  expectedVersion?: number;
}

export type CreatorLinkSourceType =
  'generic' | 'website' | 'douyin' | 'xiaohongshu' | 'youtube' | 'bilibili';

export interface CreatorLinkAnalysisView {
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

export interface CreatorAnalyzeLinkInput {
  projectId: string;
  url: string;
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

export interface CreatorAiInput {
  projectId: string;
  mode: CreatorAiMode;
  title?: string;
  brief?: string;
  outline?: string;
  content?: string;
  instruction?: string;
  language?: string;
}

export interface CreatorVideoPlanListQuery {
  projectId: string;
  stage?: CreatorVideoStage;
  page: number;
  pageSize: number;
}

export interface CreatorCreateVideoPlanInput {
  projectId: string;
  workId?: string | null;
  taskId?: string | null;
  title: string;
  ratio?: string;
  durationSec?: number;
  script?: string;
  language?: string;
  generate?: boolean;
  instruction?: string;
}

export interface CreatorUpdateVideoPlanInput {
  expectedUpdatedAt: string;
  title?: string;
  stage?: CreatorVideoStage;
  ratio?: string;
  durationSec?: number;
  script?: string;
  storyboardJson?: string;
  captionsJson?: string;
  motionJson?: string;
  notes?: string | null;
}

export interface CreatorGenerateVideoPlanInput {
  id: string;
  expectedUpdatedAt: string;
  target: 'script' | 'storyboard' | 'captions' | 'motion';
  sceneIndex?: number;
  instruction?: string;
}

export interface CreatorVideoPlanStageSummary {
  stage: CreatorVideoStage;
  count: number;
  latestTitle: string | null;
  latestId: string | null;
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
  stages: CreatorVideoPlanStageSummary[];
  pipelineStages: CreatorVideoPlanStageInfo[];
  items: CreatorVideoPlanView[];
}

export interface CreatorListWorksQuery {
  projectId: string;
  status?: CreatorStatus;
  q?: string;
  page: number;
  pageSize: number;
}

export interface CreatorService {
  projects(userId: string): Promise<CreatorProjectView[]>;
  context(userId: string, projectId: string): Promise<CreatorContextView>;
  listWorks(
    userId: string,
    query: CreatorListWorksQuery,
  ): Promise<{ rows: CreatorWorkView[]; total: number }>;
  createWork(
    userId: string,
    input: CreatorCreateWorkInput,
  ): Promise<CreatorWorkView>;
  getWork(userId: string, workId: string): Promise<CreatorWorkView>;
  updateWork(
    userId: string,
    workId: string,
    input: CreatorUpdateWorkInput,
  ): Promise<CreatorWorkView>;
  transition(
    userId: string,
    workId: string,
    input: CreatorTransitionInput,
  ): Promise<CreatorWorkView>;
  versions(userId: string, workId: string): Promise<CreatorVersionView[]>;
  restore(
    userId: string,
    workId: string,
    input: CreatorRestoreInput,
  ): Promise<CreatorWorkView>;
  aiAssist(userId: string, input: CreatorAiInput): Promise<CreatorAiResultView>;
  analyzeLink(
    userId: string,
    input: CreatorAnalyzeLinkInput,
  ): Promise<CreatorLinkAnalysisView>;
  listLinkAnalyses(
    userId: string,
    projectId: string,
  ): Promise<CreatorLinkAnalysisView[]>;
  getDispatch(userId: string, projectId: string): Promise<CreatorDispatchView>;
  listVideoPlans(
    userId: string,
    query: CreatorVideoPlanListQuery,
  ): Promise<{ rows: CreatorVideoPlanView[]; total: number }>;
  getVideoPlan(userId: string, id: string): Promise<CreatorVideoPlanView>;
  createVideoPlan(
    userId: string,
    input: CreatorCreateVideoPlanInput,
  ): Promise<CreatorVideoPlanView>;
  updateVideoPlan(
    userId: string,
    id: string,
    input: CreatorUpdateVideoPlanInput,
  ): Promise<CreatorVideoPlanView>;
  generateVideoPlanPart(
    userId: string,
    input: CreatorGenerateVideoPlanInput,
  ): Promise<CreatorVideoPlanView>;
  getVideoPlanOverview(
    userId: string,
    projectId: string,
  ): Promise<CreatorVideoPlanOverview>;
}

export const creatorServiceToken: ServiceToken<CreatorService> =
  createServiceToken<CreatorService>('@nocoreach/app-plugin-creator/service');
