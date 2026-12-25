import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  Clapperboard,
  Compass,
  LayoutDashboard,
  Plus,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router';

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
  DialogTrigger,
} from '../components/ui/dialog.js';
import { Input } from '../components/ui/input.js';
import { Label } from '../components/ui/label.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select.js';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs.js';
import { Textarea } from '../components/ui/textarea.js';
import {
  createWork,
  errorReason,
  fetchContext,
  fetchProjects,
  fetchWorks,
  readStoredProjectId,
  storeProjectId,
  type CreatorFormat,
  type CreatorProject,
  type CreatorStatus,
  type CreatorWork,
} from '../lib/api.js';

const PAGE_SIZE = 20;
const STATUS_TABS: readonly ('all' | CreatorStatus)[] = [
  'all',
  'draft',
  'review',
  'approved',
  'changes_requested',
  'archived',
];

export default function CreatorListPage(): ReactElement {
  const api = useApiClient();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [projects, setProjects] = useState<CreatorProject[]>([]);
  const [initialized, setInitialized] = useState(false);
  const [projectId, setProjectId] = useState<string>(readStoredProjectId);
  const [status, setStatus] = useState<'all' | CreatorStatus>('all');
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<CreatorWork[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<CreatorFormat>('article');
  const [brief, setBrief] = useState('');
  const [taskId, setTaskId] = useState('');
  const [opportunityId, setOpportunityId] = useState('');

  const [initialState, setInitialState] = useState<{
    projects: CreatorProject[];
    projectId: string;
  } | null>(null);

  const loadInitial = useCallback(async () => {
    try {
      const list = await fetchProjects(api);
      const preferred = readStoredProjectId();
      const resolved =
        (preferred && list.some((p) => p.id === preferred) ? preferred : '') ||
        list[0]?.id ||
        '';
      if (resolved) storeProjectId(resolved);
      setInitialState({ projects: list, projectId: resolved });
      setError(null);
    } catch (err) {
      setError(
        errorReason(err) === 'CREATOR_MEMBERSHIP_REQUIRED'
          ? t('list.forbidden')
          : t('list.loadFailed'),
      );
    } finally {
      setLoading(false);
    }
  }, [api, t]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  if (initialState && !initialized) {
    setProjects(initialState.projects);
    setProjectId(initialState.projectId);
    setInitialized(true);
  }

  const loadWorks = useCallback(async () => {
    if (!projectId) {
      setRows([]);
      setTotal(0);
      return;
    }
    setLoading(true);
    try {
      await fetchContext(api, projectId);
      const result = await fetchWorks(api, {
        projectId,
        ...(status !== 'all' ? { status } : {}),
        ...(q ? { q } : {}),
        page,
        pageSize: PAGE_SIZE,
      });
      setRows(result.rows);
      setTotal(result.total);
      setError(null);
    } catch (err) {
      setRows([]);
      setError(
        errorReason(err) === 'CREATOR_PROJECT_FORBIDDEN' ||
          errorReason(err) === 'CREATOR_MEMBERSHIP_REQUIRED'
          ? t('list.forbidden')
          : t('list.loadFailed'),
      );
    } finally {
      setLoading(false);
    }
  }, [api, projectId, status, q, page, t]);

  useEffect(() => {
    void loadWorks();
  }, [loadWorks]);

  const onProjectChange = (value: string | null) => {
    if (!value) return;
    setProjectId(value);
    storeProjectId(value);
    setPage(1);
  };

  const onCreate = async () => {
    if (!projectId || !title.trim()) return;
    setCreating(true);
    try {
      const work = await createWork(api, {
        projectId,
        title: title.trim(),
        format,
        brief: brief.trim(),
        ...(taskId.trim() ? { taskId: taskId.trim() } : {}),
        ...(opportunityId.trim()
          ? { opportunityId: opportunityId.trim() }
          : {}),
      });
      setDialogOpen(false);
      setTitle('');
      setBrief('');
      setTaskId('');
      setOpportunityId('');
      void navigate(`/creator/works/${work.id}`);
    } catch {
      setError(t('list.loadFailed'));
    } finally {
      setCreating(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div
      className='mx-auto flex w-full max-w-6xl flex-col gap-5 p-6'
      data-testid='creator-list-page'
    >
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-semibold tracking-tight'>
            {t('list.title')}
          </h1>
          <p className='text-sm text-muted-foreground'>{t('list.subtitle')}</p>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <Label className='sr-only' htmlFor='creator-project-select'>
            {t('list.project')}
          </Label>
          <Select value={projectId || null} onValueChange={onProjectChange}>
            <SelectTrigger
              id='creator-project-select'
              className='w-56'
              aria-label={t('list.project')}
            >
              <SelectValue placeholder={t('list.selectProject')} />
            </SelectTrigger>
            <SelectContent>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id}>
                  {project.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant='outline'
            disabled={!projectId}
            onClick={() => {
              void navigate('/creator/video');
            }}
          >
            <Clapperboard />
            {t('video.title')}
          </Button>
          <Button
            variant='outline'
            disabled={!projectId}
            onClick={() => {
              void navigate('/creator/inspiration');
            }}
          >
            <Compass className='size-4' />
            {t('inspiration.title')}
          </Button>
          <Button
            variant='outline'
            disabled={!projectId}
            onClick={() => {
              void navigate('/creator/dispatch');
            }}
          >
            <LayoutDashboard className='size-4' />
            {t('navigation.dispatch')}
          </Button>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger render={<Button disabled={!projectId} />}>
              <Plus className='size-4' />
              {t('list.newWork')}
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t('list.createTitle')}</DialogTitle>
                <DialogDescription>{t('list.subtitle')}</DialogDescription>
              </DialogHeader>
              <div className='grid gap-4'>
                <div className='grid gap-1.5'>
                  <Label htmlFor='creator-new-title'>
                    {t('list.workTitle')}
                  </Label>
                  <Input
                    id='creator-new-title'
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t('list.workTitlePlaceholder')}
                  />
                </div>
                <div className='grid gap-1.5'>
                  <Label>{t('list.format')}</Label>
                  <Select
                    value={format}
                    onValueChange={(v) => {
                      if (v) setFormat(v);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='article'>
                        {t('format.article')}
                      </SelectItem>
                      <SelectItem value='note'>{t('format.note')}</SelectItem>
                      <SelectItem value='social'>
                        {t('format.social')}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className='grid gap-1.5'>
                  <Label htmlFor='creator-new-brief'>{t('list.brief')}</Label>
                  <Textarea
                    id='creator-new-brief'
                    rows={4}
                    value={brief}
                    onChange={(e) => setBrief(e.target.value)}
                    placeholder={t('list.briefPlaceholder')}
                  />
                </div>
                <div className='grid grid-cols-2 gap-3'>
                  <div className='grid gap-1.5'>
                    <Label htmlFor='creator-new-task'>{t('list.taskId')}</Label>
                    <Input
                      id='creator-new-task'
                      value={taskId}
                      onChange={(e) => setTaskId(e.target.value)}
                    />
                  </div>
                  <div className='grid gap-1.5'>
                    <Label htmlFor='creator-new-opp'>
                      {t('list.opportunityId')}
                    </Label>
                    <Input
                      id='creator-new-opp'
                      value={opportunityId}
                      onChange={(e) => setOpportunityId(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant='outline' onClick={() => setDialogOpen(false)}>
                  {t('list.cancel')}
                </Button>
                <Button
                  disabled={!title.trim() || creating}
                  onClick={() => void onCreate()}
                >
                  {t('list.create')}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {error ? (
        <Alert variant='destructive'>
          <AlertTitle>{t('list.title')}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Tabs
        value={status}
        onValueChange={(v) => {
          setStatus(v as 'all' | CreatorStatus);
          setPage(1);
        }}
      >
        <TabsList>
          {STATUS_TABS.map((s) => (
            <TabsTrigger key={s} value={s}>
              {s === 'all' ? t('status.all') : t(`status.${s}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <form
        role='search'
        className='flex max-w-md gap-2'
        onSubmit={(e) => {
          e.preventDefault();
          setQ(qInput.trim());
          setPage(1);
        }}
      >
        <Input
          value={qInput}
          onChange={(e) => setQInput(e.target.value)}
          placeholder={t('list.searchPlaceholder')}
          aria-label={t('list.searchPlaceholder')}
        />
        <Button type='submit' variant='outline'>
          <Search className='size-4' />
          {t('list.search')}
        </Button>
      </form>

      {!projectId && !loading ? (
        <Card>
          <CardContent className='py-10 text-center text-muted-foreground'>
            {t('list.noProject')}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className='pb-2'>
            <CardTitle className='text-base'>
              {projects.find((p) => p.id === projectId)?.name ||
                t('list.title')}
            </CardTitle>
          </CardHeader>
          <CardContent className='grid gap-2'>
            {loading ? (
              <p className='py-8 text-center text-sm text-muted-foreground'>
                {t('list.loading')}
              </p>
            ) : null}
            {!loading && rows.length === 0 ? (
              <p className='py-8 text-center text-sm text-muted-foreground'>
                {t('list.empty')}
              </p>
            ) : null}
            {rows.map((work) => (
              <div
                key={work.id}
                className='flex items-center justify-between gap-4 rounded-lg border p-3 transition-colors hover:bg-muted/50'
              >
                <div className='min-w-0 flex-1'>
                  <Button
                    variant='link'
                    className='h-auto justify-start p-0 text-left font-medium'
                    onClick={() => {
                      void navigate(`/creator/works/${work.id}`);
                    }}
                  >
                    {work.title}
                  </Button>
                  <p className='text-xs text-muted-foreground'>
                    {new Date(work.updatedAt).toLocaleString()}
                  </p>
                </div>
                <div className='flex shrink-0 items-center gap-2'>
                  <Badge variant='secondary'>
                    {t(`format.${work.format}`)}
                  </Badge>
                  <Badge>{t(`status.${work.status}`)}</Badge>
                  <span className='text-xs text-muted-foreground'>
                    v{work.version}
                  </span>
                </div>
              </div>
            ))}
            {rows.length > 0 ? (
              <div className='flex items-center justify-between pt-2'>
                <Button
                  variant='outline'
                  size='sm'
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  {t('list.previous')}
                </Button>
                <span className='text-sm text-muted-foreground'>
                  {t('list.pageOf', { page, pages: totalPages })}
                </span>
                <Button
                  variant='outline'
                  size='sm'
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {t('list.next')}
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
