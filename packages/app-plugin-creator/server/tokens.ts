import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

export type CreatorFormat = 'article' | 'note' | 'social';
export type CreatorStatus =
  'draft' | 'review' | 'approved' | 'changes_requested' | 'archived';
export type CreatorTransitionAction =
  'submitReview' | 'approve' | 'requestChanges' | 'reopen';
export type CreatorAiMode = 'outline' | 'draft' | 'rewrite';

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
}

export const creatorServiceToken: ServiceToken<CreatorService> =
  createServiceToken<CreatorService>('@nocoreach/app-plugin-creator/service');
