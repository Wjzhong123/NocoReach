import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { ArrowLeft, ExternalLink, LayoutDashboard } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router';

import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert.js';
import { Badge } from '../components/ui/badge.js';
import { Button } from '../components/ui/button.js';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/card.js';
import { Label } from '../components/ui/label.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select.js';
import {
  errorReason,
  fetchDispatch,
  fetchProjects,
  readStoredProjectId,
  storeProjectId,
  type CreatorDispatchActivity,
  type CreatorDispatchView,
  type CreatorProject,
} from '../lib/api.js';

function stageStatus(
  status: CreatorDispatchActivity['status'],
): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'approved' || status === 'completed') return 'default';
  if (status === 'review') return 'secondary';
  if (status === 'changes_requested') return 'destructive';
  return 'outline';
}

export default function CreatorDispatchPage(): ReactElement {
  const api = useApiClient();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [projects, setProjects] = useState<CreatorProject[]>([]);
  const [projectId, setProjectId] = useState<string>(readStoredProjectId);
  const [initialized, setInitialized] = useState(false);
  const [data, setData] = useState<CreatorDispatchView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadInitial = useCallback(async () => {
    try {
      const list = await fetchProjects(api);
      const preferred = readStoredProjectId();
      const resolved =
        (preferred && list.some((p) => p.id === preferred) ? preferred : '') ||
        list[0]?.id ||
        '';
      if (resolved) storeProjectId(resolved);
      setProjects(list);
      setProjectId(resolved);
      setError(null);
    } catch (err) {
      setError(
        errorReason(err) === 'CREATOR_MEMBERSHIP_REQUIRED'
          ? t('list.forbidden')
          : t('list.loadFailed'),
      );
    } finally {
      setInitialized(true);
    }
  }, [api, t]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const loadDispatch = useCallback(async () => {
    if (!projectId) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await fetchDispatch(api, projectId);
      setData(result);
      setError(null);
    } catch (err) {
      setError(
        errorReason(err) === 'CREATOR_PROJECT_FORBIDDEN'
          ? t('list.forbidden')
          : t('list.loadFailed'),
      );
    } finally {
      setLoading(false);
    }
  }, [api, projectId, t]);

  useEffect(() => {
    if (initialized) void loadDispatch();
  }, [initialized, loadDispatch]);

  const openTask = (taskId: string | null) => {
    if (!taskId) return;
    void navigate(`/actions/${encodeURIComponent(taskId)}`);
  };

  return (
    <div
      className='mx-auto flex w-full max-w-6xl flex-col gap-5 p-6'
      data-testid='creator-dispatch-page'
    >
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-semibold tracking-tight'>
            {t('dispatch.title')}
          </h1>
          <p className='text-sm text-muted-foreground'>
            {t('dispatch.subtitle')}
          </p>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <Label className='sr-only' htmlFor='creator-dispatch-project'>
            {t('list.project')}
          </Label>
          <Select
            value={projectId || null}
            onValueChange={(value) => {
              if (!value) return;
              setProjectId(value);
              storeProjectId(value);
            }}
          >
            <SelectTrigger
              id='creator-dispatch-project'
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
            variant='ghost'
            size='sm'
            onClick={() => {
              void navigate('/creator');
            }}
          >
            <ArrowLeft className='size-4' />
            {t('editor.back')}
          </Button>
        </div>
      </div>

      {error ? (
        <Alert variant='destructive'>
          <AlertTitle>{t('dispatch.title')}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {data ? (
        <Alert>
          <LayoutDashboard className='size-4' />
          <AlertTitle>{t('dispatch.honestTitle')}</AlertTitle>
          <AlertDescription>{t('dispatch.honestBody')}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <Card>
          <CardContent className='py-10 text-center text-sm text-muted-foreground'>
            {t('list.loading')}
          </CardContent>
        </Card>
      ) : null}

      {data && !loading ? (
        <>
          <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-4'>
            {data.stages.map((stage) => (
              <Card key={stage.key}>
                <CardHeader className='pb-2'>
                  <CardTitle className='text-sm'>
                    {t(`dispatch.stage.${stage.key}`)}
                  </CardTitle>
                  <CardDescription className='text-2xl font-semibold text-foreground'>
                    {stage.count}
                  </CardDescription>
                </CardHeader>
                <CardContent className='flex flex-col gap-2 text-xs text-muted-foreground'>
                  <span className='truncate'>
                    {stage.latestTitle || t('dispatch.noLatest')}
                  </span>
                  <div className='flex flex-wrap gap-2'>
                    {stage.latestWorkId ? (
                      <Button
                        variant='link'
                        size='sm'
                        className='h-auto p-0 text-xs'
                        onClick={() =>
                          void navigate(
                            `/creator/works/${encodeURIComponent(stage.latestWorkId!)}`,
                          )
                        }
                      >
                        {t('dispatch.openWork')}
                      </Button>
                    ) : null}
                    {stage.latestTaskId ? (
                      <Button
                        variant='link'
                        size='sm'
                        className='h-auto p-0 text-xs'
                        onClick={() => openTask(stage.latestTaskId)}
                      >
                        {t('dispatch.openTask')}
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className='grid gap-4 lg:grid-cols-2'>
            <Card>
              <CardHeader>
                <CardTitle className='text-base'>
                  {t('dispatch.queueTitle')}
                </CardTitle>
                <CardDescription>{t('dispatch.queueHint')}</CardDescription>
              </CardHeader>
              <CardContent className='flex flex-col gap-2'>
                {data.queue.length === 0 ? (
                  <p className='py-6 text-center text-sm text-muted-foreground'>
                    {t('dispatch.empty')}
                  </p>
                ) : (
                  data.queue.map((item) => (
                    <div
                      key={item.id}
                      className='flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3'
                    >
                      <div className='min-w-0 flex-1'>
                        <Button
                          variant='link'
                          size='sm'
                          className='block max-w-full truncate text-left text-sm font-medium'
                          onClick={() =>
                            void navigate(
                              `/creator/works/${encodeURIComponent(item.id)}`,
                            )
                          }
                        >
                          {item.title}
                        </Button>
                        <p className='mt-1 text-xs text-muted-foreground'>
                          v{item.version} ·{' '}
                          {item.reviewNote || t(`status.${item.status}`)}
                        </p>
                      </div>
                      <div className='flex items-center gap-2'>
                        <Badge variant={stageStatus(item.status)}>
                          {t(`status.${item.status}`)}
                        </Badge>
                        {item.taskId ? (
                          <Button
                            variant='outline'
                            size='sm'
                            onClick={() => openTask(item.taskId)}
                          >
                            <ExternalLink className='size-3.5' />
                            {t('dispatch.openTask')}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className='text-base'>
                  {t('dispatch.activityTitle')}
                </CardTitle>
                <CardDescription>{t('dispatch.activityHint')}</CardDescription>
              </CardHeader>
              <CardContent className='flex flex-col gap-2'>
                {data.activities.length === 0 ? (
                  <p className='py-6 text-center text-sm text-muted-foreground'>
                    {t('dispatch.empty')}
                  </p>
                ) : (
                  data.activities.map((activity) => (
                    <div
                      key={activity.id}
                      className='flex flex-col gap-1 rounded-lg border p-3 text-sm'
                    >
                      <div className='flex flex-wrap items-center justify-between gap-2'>
                        <span className='font-medium'>
                          {t(`dispatch.kind.${activity.kind}`)}
                        </span>
                        <Badge variant={stageStatus(activity.status)}>
                          {t(
                            activity.status === 'completed'
                              ? 'dispatch.activityCompleted'
                              : activity.status === 'snapshot'
                                ? 'dispatch.activitySnapshot'
                                : `status.${activity.status}`,
                          )}
                        </Badge>
                      </div>
                      <p className='truncate text-muted-foreground'>
                        {activity.title}
                      </p>
                      <p className='text-xs text-muted-foreground'>
                        {activity.summary}
                      </p>
                      <div className='flex flex-wrap items-center gap-3 text-xs text-muted-foreground'>
                        <span>{activity.createdAt}</span>
                        {activity.workId ? (
                          <Button
                            variant='link'
                            size='sm'
                            className='h-auto p-0 text-xs'
                            onClick={() =>
                              void navigate(
                                `/creator/works/${encodeURIComponent(activity.workId!)}`,
                              )
                            }
                          >
                            {t('dispatch.openWork')}
                          </Button>
                        ) : null}
                        {activity.taskId ? (
                          <Button
                            variant='link'
                            size='sm'
                            className='h-auto p-0 text-xs'
                            onClick={() => openTask(activity.taskId)}
                          >
                            {t('dispatch.openTask')}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className='text-base'>
                {t('dispatch.relatedTasksTitle')}
              </CardTitle>
              <CardDescription>
                {t('dispatch.relatedTasksHint')}
              </CardDescription>
            </CardHeader>
            <CardContent className='flex flex-col gap-2'>
              {data.relatedTasks.length === 0 ? (
                <p className='py-6 text-center text-sm text-muted-foreground'>
                  {t('dispatch.empty')}
                </p>
              ) : (
                data.relatedTasks.map((task) => (
                  <div
                    key={task.taskId}
                    className='flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3'
                  >
                    <div className='min-w-0 flex-1'>
                      <p className='text-sm font-medium'>
                        #{task.taskId} · {task.latestWorkTitle}
                      </p>
                      <p className='text-xs text-muted-foreground'>
                        {t('dispatch.relatedWorkCount', {
                          count: String(task.workCount),
                        })}
                      </p>
                    </div>
                    <div className='flex gap-2'>
                      <Button
                        variant='outline'
                        size='sm'
                        onClick={() =>
                          void navigate(
                            `/creator/works/${encodeURIComponent(task.latestWorkId)}`,
                          )
                        }
                      >
                        {t('dispatch.openWork')}
                      </Button>
                      <Button
                        variant='outline'
                        size='sm'
                        onClick={() => openTask(task.taskId)}
                      >
                        <ExternalLink className='size-3.5' />
                        {t('dispatch.openTask')}
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
