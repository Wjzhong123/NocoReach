import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { ArrowLeft, ExternalLink, History, Save, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import Markdown from 'react-markdown';
import { useNavigate, useParams } from 'react-router';
import remarkGfm from 'remark-gfm';

import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert.js';
import { Badge } from '../components/ui/badge.js';
import { Button } from '../components/ui/button.js';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '../components/ui/card.js';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog.js';
import { Input } from '../components/ui/input.js';
import { Label } from '../components/ui/label.js';
import { Separator } from '../components/ui/separator.js';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../components/ui/tabs.js';
import { Textarea } from '../components/ui/textarea.js';
import {
  errorReason,
  fetchContext,
  fetchVersions,
  fetchWork,
  restoreVersion,
  runAiAssist,
  transitionWork,
  updateWork,
  type CreatorAiMode,
  type CreatorContext,
  type CreatorTransitionAction,
  type CreatorVersion,
  type CreatorWork,
} from '../lib/api.js';

export default function CreatorEditorPage(): ReactElement {
  const api = useApiClient();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id = '' } = useParams<{ id: string }>();

  const [context, setContext] = useState<CreatorContext | null>(null);
  const [title, setTitle] = useState('');
  const [brief, setBrief] = useState('');
  const [outline, setOutline] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewAction, setReviewAction] =
    useState<CreatorTransitionAction>('requestChanges');
  const [reviewNote, setReviewNote] = useState('');
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versions, setVersions] = useState<CreatorVersion[]>([]);

  const [instruction, setInstruction] = useState('');
  const [coauthorInstruction, setCoauthorInstruction] = useState('');
  const [aiOutput, setAiOutput] = useState('');
  const [aiMode, setAiMode] = useState<CreatorAiMode | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  const [serverWork, setServerWork] = useState<CreatorWork | null>(null);
  const [initialState, setInitialState] = useState<{
    work: CreatorWork;
    context: CreatorContext;
  } | null>(null);

  const applyWork = useCallback((next: CreatorWork) => {
    setServerWork(next);
    setTitle(next.title);
    setBrief(next.brief ?? '');
    setOutline(next.outline ?? '');
    setContent(next.content ?? '');
    setConflict(false);
  }, []);

  const load = useCallback(async () => {
    try {
      const item = await fetchWork(api, id);
      const ctx = await fetchContext(api, item.projectId);
      setInitialState({ work: item, context: ctx });
      setNotFound(false);
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [api, id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (initialState && !serverWork) {
    setContext(initialState.context);
    applyWork(initialState.work);
  }

  const work = serverWork;

  const dirty = Boolean(
    work &&
    (title !== work.title ||
      brief !== (work.brief ?? '') ||
      outline !== (work.outline ?? '') ||
      content !== (work.content ?? '')),
  );

  const onSave = async (): Promise<boolean> => {
    if (!work || !dirty || !title.trim()) return !dirty && !conflict;
    setSaving(true);
    try {
      const updated = await updateWork(api, work.id, {
        expectedVersion: work.version,
        title: title.trim(),
        brief,
        outline,
        content,
      });
      applyWork(updated);
      return true;
    } catch (err) {
      if (errorReason(err) === 'CREATOR_VERSION_CONFLICT') setConflict(true);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const runTransition = async (
    action: CreatorTransitionAction,
    note?: string,
  ) => {
    if (!work) return;
    setBusyAction(true);
    try {
      if (dirty && !(await onSave())) return;
      const current = await fetchWork(api, work.id);
      const updated = await transitionWork(api, work.id, {
        action,
        expectedVersion: current.version,
        ...(note ? { note } : {}),
      });
      applyWork(updated);
      setReviewOpen(false);
      setReviewNote('');
    } catch (err) {
      if (errorReason(err) === 'CREATOR_VERSION_CONFLICT') setConflict(true);
    } finally {
      setBusyAction(false);
    }
  };

  const openVersions = async () => {
    if (!work) return;
    try {
      const list = await fetchVersions(api, work.id);
      setVersions(list);
      setVersionsOpen(true);
    } catch {
      setVersions([]);
    }
  };

  const onRestore = async (version: number) => {
    if (!work) return;
    setBusyAction(true);
    try {
      const updated = await restoreVersion(api, work.id, {
        version,
        expectedVersion: work.version,
      });
      applyWork(updated);
      setVersionsOpen(false);
    } catch (err) {
      if (errorReason(err) === 'CREATOR_VERSION_CONFLICT') setConflict(true);
    } finally {
      setBusyAction(false);
    }
  };

  const onAi = async (mode: CreatorAiMode) => {
    if (!work) return;
    setAiBusy(true);
    setAiError(null);
    setAiNotice(null);
    try {
      const result = await runAiAssist(api, {
        projectId: work.projectId,
        mode,
        title,
        brief,
        outline,
        content,
        language: work.language,
        ...(mode === 'rewrite' ? { instruction } : {}),
        ...(mode === 'coauthor' ? { instruction: coauthorInstruction } : {}),
      });
      setAiMode(result.mode);
      setAiOutput(result.text);
    } catch (err) {
      setAiError(
        errorReason(err) === 'CREATOR_MODEL_NOT_CONFIGURED'
          ? t('ai.notConfigured')
          : t('ai.failed'),
      );
    } finally {
      setAiBusy(false);
    }
  };

  const applyAiOutput = () => {
    if (!aiMode || !aiOutput) return;
    if (aiMode === 'outline') {
      setOutline(aiOutput);
      setAiNotice(t('ai.applyingOutline'));
    } else if (aiMode === 'coauthor') {
      const revisedDraft = aiOutput.match(
        /##\s*Revised draft\s*\n([\s\S]*?)(?=\n##\s*Notes\s*\n|$)/i,
      )?.[1];
      setContent((revisedDraft ?? aiOutput).trim());
      setAiNotice(t('ai.applyingContent'));
    } else {
      setContent(aiOutput);
      setAiNotice(t('ai.applyingContent'));
    }
  };

  if (loading) {
    return (
      <div className='p-6 text-sm text-muted-foreground'>
        {t('list.loading')}
      </div>
    );
  }
  if (notFound || !work) {
    return (
      <div className='p-6 text-sm text-destructive'>{t('editor.notFound')}</div>
    );
  }

  return (
    <div
      className='mx-auto flex w-full max-w-7xl flex-col gap-4 p-6'
      data-testid='creator-editor-page'
    >
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='flex items-center gap-3'>
          <Button
            variant='ghost'
            size='sm'
            onClick={() => {
              void navigate('/creator');
            }}
          >
            <ArrowLeft className='size-4' />
            {t('editor.back')}
          </Button>
          <Badge>{t(`status.${work.status}`)}</Badge>
          <span className='text-xs text-muted-foreground'>v{work.version}</span>
          <span className='text-xs text-muted-foreground'>
            {dirty ? t('editor.dirty') : t('editor.clean')}
          </span>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          {work.taskId ? (
            <Button
              variant='outline'
              size='sm'
              onClick={() => {
                void navigate(`/actions/${encodeURIComponent(work.taskId!)}`);
              }}
            >
              <ExternalLink className='size-4' />
              {t('editor.relatedTask')}
            </Button>
          ) : null}
          <Button
            variant='outline'
            size='sm'
            onClick={() => void openVersions()}
          >
            <History className='size-4' />
            {t('editor.history')}
          </Button>
          {work.status === 'draft' || work.status === 'changes_requested' ? (
            <Button
              variant='secondary'
              size='sm'
              disabled={busyAction}
              onClick={() => void runTransition('submitReview')}
            >
              {t('editor.submitReview')}
            </Button>
          ) : null}
          {work.status === 'review' && context?.canReview ? (
            <>
              <Button
                size='sm'
                disabled={busyAction}
                onClick={() => void runTransition('approve')}
              >
                {t('editor.approve')}
              </Button>
              <Button
                variant='destructive'
                size='sm'
                disabled={busyAction}
                onClick={() => {
                  setReviewAction('requestChanges');
                  setReviewOpen(true);
                }}
              >
                {t('editor.requestChanges')}
              </Button>
            </>
          ) : null}
          {work.status === 'changes_requested' ||
          work.status === 'review' ||
          work.status === 'approved' ? (
            <Button
              variant='outline'
              size='sm'
              disabled={busyAction}
              onClick={() => void runTransition('reopen')}
            >
              {t('editor.reopen')}
            </Button>
          ) : null}
          <Button
            size='sm'
            disabled={!dirty || saving || !title.trim()}
            onClick={() => void onSave()}
          >
            <Save className='size-4' />
            {t('editor.save')}
          </Button>
        </div>
      </div>

      {conflict ? (
        <Alert variant='destructive'>
          <AlertTitle>{t('editor.conflictTitle')}</AlertTitle>
          <AlertDescription className='flex flex-wrap items-center justify-between gap-2'>
            <span>{t('editor.conflictBody')}</span>
            <Button variant='outline' size='sm' onClick={() => void load()}>
              {t('editor.reloadLatest')}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {work.reviewNote ? (
        <Alert>
          <AlertTitle>{t('editor.reviewNote')}</AlertTitle>
          <AlertDescription>{work.reviewNote}</AlertDescription>
        </Alert>
      ) : null}

      <div className='grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]'>
        <div className='grid gap-4'>
          <Card>
            <CardContent className='grid gap-4 pt-6'>
              <div className='grid gap-1.5'>
                <Label htmlFor='creator-edit-title'>
                  {t('list.workTitle')}
                </Label>
                <Input
                  id='creator-edit-title'
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className='grid gap-1.5'>
                <Label htmlFor='creator-edit-brief'>
                  {t('editor.briefSection')}
                </Label>
                <Textarea
                  id='creator-edit-brief'
                  rows={3}
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                  placeholder={t('list.briefPlaceholder')}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='pb-2'>
              <CardTitle className='text-base'>
                {t('editor.outlineSection')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                value={outline}
                onChange={(e) => setOutline(e.target.value)}
                rows={6}
                placeholder={t('editor.outlinePlaceholder')}
                aria-label={t('editor.outlineSection')}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='pb-2'>
              <CardTitle className='text-base'>
                {t('editor.bodySection')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue='edit'>
                <TabsList>
                  <TabsTrigger value='edit'>{t('editor.editTab')}</TabsTrigger>
                  <TabsTrigger value='preview'>
                    {t('editor.previewTab')}
                  </TabsTrigger>
                </TabsList>
                <TabsContent value='edit'>
                  <Textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    rows={18}
                    placeholder={t('editor.contentPlaceholder')}
                    aria-label={t('editor.bodySection')}
                  />
                </TabsContent>
                <TabsContent value='preview'>
                  <div className='prose prose-sm max-w-none rounded-lg border p-4 dark:prose-invert'>
                    <Markdown remarkPlugins={[remarkGfm]}>
                      {content || ' '}
                    </Markdown>
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        <Card className='h-fit'>
          <CardHeader>
            <CardTitle className='flex items-center gap-2 text-base'>
              <Sparkles className='size-4' />
              {t('ai.title')}
            </CardTitle>
          </CardHeader>
          <CardContent className='grid gap-3'>
            <p className='text-xs text-muted-foreground'>{t('ai.subtitle')}</p>
            <Button
              variant='outline'
              size='sm'
              disabled={aiBusy || context?.aiConfigured === false}
              onClick={() => void onAi('outline')}
            >
              {t('ai.outline')}
            </Button>
            <Button
              variant='outline'
              size='sm'
              disabled={aiBusy || context?.aiConfigured === false}
              onClick={() => void onAi('draft')}
            >
              {t('ai.draft')}
            </Button>
            <Separator />
            <div className='grid gap-1.5'>
              <Label htmlFor='creator-coauthor-instruction'>
                {t('ai.coauthorInstruction')}
              </Label>
              <Textarea
                id='creator-coauthor-instruction'
                rows={3}
                value={coauthorInstruction}
                onChange={(e) => setCoauthorInstruction(e.target.value)}
                placeholder={t('ai.coauthorInstructionPlaceholder')}
              />
            </div>
            <Button
              variant='outline'
              size='sm'
              disabled={aiBusy || context?.aiConfigured === false}
              onClick={() => void onAi('coauthor')}
            >
              {t('ai.coauthor')}
            </Button>
            <Separator />
            <div className='grid gap-1.5'>
              <Label htmlFor='creator-ai-instruction'>
                {t('ai.instruction')}
              </Label>
              <Textarea
                id='creator-ai-instruction'
                rows={3}
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder={t('ai.instructionPlaceholder')}
              />
            </div>
            <Button
              size='sm'
              disabled={aiBusy || context?.aiConfigured === false}
              onClick={() => void onAi('rewrite')}
            >
              {t('ai.rewrite')}
            </Button>
            {context?.aiConfigured === false ? (
              <p className='text-xs text-muted-foreground'>
                {t('ai.notConfigured')}
              </p>
            ) : null}
            {aiBusy ? (
              <p className='text-xs text-muted-foreground'>
                {t('ai.thinking')}
              </p>
            ) : null}
            {aiError ? (
              <Alert variant='destructive'>
                <AlertDescription>{aiError}</AlertDescription>
              </Alert>
            ) : null}
            {aiOutput ? (
              <div className='grid gap-2 rounded-lg border p-3'>
                <p className='text-xs font-medium'>{t('ai.resultTitle')}</p>
                <div className='max-h-72 overflow-auto text-xs whitespace-pre-wrap'>
                  {aiOutput}
                </div>
                <Button size='sm' onClick={applyAiOutput}>
                  {t('ai.apply')}
                </Button>
              </div>
            ) : null}
            {aiNotice ? (
              <p className='text-xs text-muted-foreground'>{aiNotice}</p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('editor.requestChanges')}</DialogTitle>
            <DialogDescription>
              {t('editor.reviewNotePlaceholder')}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={4}
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            aria-label={t('editor.reviewNote')}
          />
          <DialogFooter>
            <Button variant='outline' onClick={() => setReviewOpen(false)}>
              {t('list.cancel')}
            </Button>
            <Button
              variant='destructive'
              disabled={!reviewNote.trim() || busyAction}
              onClick={() =>
                void runTransition(reviewAction, reviewNote.trim())
              }
            >
              {t('editor.requestChanges')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={versionsOpen} onOpenChange={setVersionsOpen}>
        <DialogContent className='max-w-2xl'>
          <DialogHeader>
            <DialogTitle>{t('editor.versionsTitle')}</DialogTitle>
            <DialogDescription>{t('editor.restoreHint')}</DialogDescription>
          </DialogHeader>
          <div className='grid max-h-96 gap-2 overflow-auto'>
            {versions.length === 0 ? (
              <p className='text-sm text-muted-foreground'>
                {t('editor.noVersions')}
              </p>
            ) : null}
            {versions.map((v) => (
              <div
                key={v.id}
                className='flex items-center justify-between gap-3 rounded-lg border p-3'
              >
                <div className='min-w-0'>
                  <p className='font-medium'>
                    {t('editor.versionLabel', { version: v.version })} ·{' '}
                    {v.title}
                  </p>
                  <p className='text-xs text-muted-foreground'>
                    {new Date(v.createdAt).toLocaleString()} · {v.note || '-'}
                  </p>
                </div>
                <Button
                  variant='outline'
                  size='sm'
                  disabled={busyAction}
                  onClick={() => void onRestore(v.version)}
                >
                  {t('editor.restore')}
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
