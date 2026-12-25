import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { ArrowLeft, Clapperboard, Plus } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router';

import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert.js';
import { Badge } from '../components/ui/badge.js';
import { Checkbox } from '../components/ui/checkbox.js';
import { Button } from '../components/ui/button.js';
import {
  Card,
  CardContent,
  CardDescription,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select.js';
import { Textarea } from '../components/ui/textarea.js';
import {
  createVideoPlan,
  errorReason,
  fetchProjects,
  fetchVideoPlanOverview,
  fetchWorks,
  readStoredProjectId,
  storeProjectId,
  type CreatorProject,
  type CreatorVideoPlanOverview,
  type CreatorWork,
} from '../lib/api.js';

export default function CreatorVideoListPage(): ReactElement {
  const api = useApiClient();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [projects, setProjects] = useState<CreatorProject[]>([]);
  const [projectId, setProjectId] = useState<string>(readStoredProjectId);
  const [initialized, setInitialized] = useState(false);
  const [overview, setOverview] = useState<CreatorVideoPlanOverview | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [works, setWorks] = useState<CreatorWork[]>([]);

  const [title, setTitle] = useState('');
  const [workId, setWorkId] = useState('');
  const [ratio, setRatio] = useState('9:16');
  const [durationSec, setDurationSec] = useState(60);
  const [instruction, setInstruction] = useState('');
  const [script, setScript] = useState('');
  const [generateWithAi, setGenerateWithAi] = useState(true);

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
          : t('video.loadFailed'),
      );
    } finally {
      setInitialized(true);
    }
  }, [api, t]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const loadOverview = useCallback(async () => {
    if (!projectId) {
      setOverview(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchVideoPlanOverview(api, projectId);
      setOverview(data);
      setError(null);
    } catch (err) {
      setError(
        errorReason(err) === 'CREATOR_PROJECT_FORBIDDEN'
          ? t('list.forbidden')
          : t('video.loadFailed'),
      );
    } finally {
      setLoading(false);
    }
  }, [api, projectId, t]);

  useEffect(() => {
    if (initialized) void loadOverview();
  }, [initialized, loadOverview]);

  const openCreateDialog = async () => {
    setDialogOpen(true);
    if (!projectId) return;
    try {
      const result = await fetchWorks(api, {
        projectId,
        page: 1,
        pageSize: 50,
      });
      setWorks(result.rows);
    } catch {
      setWorks([]);
    }
  };

  const onCreate = async () => {
    if (!projectId || !title.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const plan = await createVideoPlan(api, {
        projectId,
        title: title.trim(),
        ...(workId ? { workId } : {}),
        ratio,
        durationSec,
        ...(script.trim() ? { script } : {}),
        generate: generateWithAi,
        ...(instruction.trim() ? { instruction } : {}),
      });
      setDialogOpen(false);
      setTitle('');
      setScript('');
      void navigate(`/creator/video/${plan.id}`);
    } catch (err) {
      const reason = errorReason(err);
      setError(
        reason === 'CREATOR_MODEL_NOT_CONFIGURED'
          ? t('video.notConfigured')
          : t('video.failed'),
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className='mx-auto flex w-full max-w-6xl flex-col gap-5 p-6'
      data-testid='creator-video-list-page'
    >
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-semibold tracking-tight'>
            {t('video.title')}
          </h1>
          <p className='text-sm text-muted-foreground'>{t('video.subtitle')}</p>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <Select
            value={projectId || null}
            onValueChange={(value) => {
              if (!value) return;
              setProjectId(value);
              storeProjectId(value);
            }}
          >
            <SelectTrigger className='w-56' aria-label={t('list.project')}>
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
          <Button variant='outline' onClick={() => void navigate('/creator')}>
            <ArrowLeft className='size-4' />
            {t('editor.back')}
          </Button>
          <Button disabled={!projectId} onClick={() => void openCreateDialog()}>
            <Plus className='size-4' />
            {t('video.newPlan')}
          </Button>
        </div>
      </div>

      <Alert>
        <Clapperboard className='size-4' />
        <AlertTitle>{t('video.honestTitle')}</AlertTitle>
        <AlertDescription>{t('video.honestBody')}</AlertDescription>
      </Alert>

      {error ? (
        <Alert variant='destructive'>
          <AlertTitle>{t('video.title')}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <p className='text-sm text-muted-foreground'>{t('video.loading')}</p>
      ) : overview ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle className='text-base'>
                {t('video.pipelineTitle')}
              </CardTitle>
              <CardDescription>{t('video.pipelineHint')}</CardDescription>
            </CardHeader>
            <CardContent className='grid gap-3 sm:grid-cols-4'>
              {overview.stages.map((stage) => (
                <div key={stage.stage} className='rounded-lg border p-3'>
                  <p className='text-xs text-muted-foreground'>
                    {t(`video.stage.${stage.stage}`)}
                  </p>
                  <p className='text-2xl font-semibold'>{stage.count}</p>
                  <p className='truncate text-xs text-muted-foreground'>
                    {stage.latestTitle || '—'}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>

          {overview.items.length === 0 ? (
            <p className='py-8 text-center text-sm text-muted-foreground'>
              {t('video.empty')}
            </p>
          ) : (
            <div className='grid gap-3'>
              {overview.items.map((item) => (
                <Card key={item.id}>
                  <CardContent className='flex flex-wrap items-center justify-between gap-3 p-4'>
                    <div className='min-w-0 flex-1'>
                      <div className='flex flex-wrap items-center gap-2'>
                        <p className='font-medium'>{item.title}</p>
                        <Badge variant='outline'>
                          {t(`video.stage.${item.stage}`)}
                        </Badge>
                        <Badge variant='secondary'>
                          {t(`video.source.${item.source}`)}
                        </Badge>
                        {item.stale ? (
                          <Badge variant='destructive'>
                            {t('video.stale')}
                          </Badge>
                        ) : null}
                      </div>
                      <p className='mt-1 text-xs text-muted-foreground'>
                        {item.ratio} · {item.durationSec}
                        {t('video.secondsShort')}
                      </p>
                    </div>
                    <Button
                      size='sm'
                      onClick={() => void navigate(`/creator/video/${item.id}`)}
                    >
                      {t('video.open')}
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      ) : null}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className='max-w-xl'>
          <DialogHeader>
            <DialogTitle>{t('video.createTitle')}</DialogTitle>
            <DialogDescription>{t('video.subtitle')}</DialogDescription>
          </DialogHeader>
          <div className='grid max-h-[65vh] gap-3 overflow-auto pr-1'>
            <div className='grid gap-1.5'>
              <Label htmlFor='video-title'>{t('video.titleLabel')}</Label>
              <Input
                id='video-title'
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className='grid gap-1.5'>
              <Label>{t('video.sourceWork')}</Label>
              <Select
                value={workId || 'none'}
                onValueChange={(v) => {
                  const next = !v || v === 'none' ? '' : v;
                  setWorkId(next);
                  const w = works.find((item) => item.id === next);
                  if (w) {
                    if (!title) setTitle(w.title);
                    setScript(w.content || w.outline || '');
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t('video.selectWork')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='none'>{t('video.selectWork')}</SelectItem>
                  {works.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className='grid grid-cols-2 gap-3'>
              <div className='grid gap-1.5'>
                <Label>{t('video.ratioLabel')}</Label>
                <Select value={ratio} onValueChange={(v) => v && setRatio(v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='9:16'>9:16</SelectItem>
                    <SelectItem value='16:9'>16:9</SelectItem>
                    <SelectItem value='1:1'>1:1</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className='grid gap-1.5'>
                <Label htmlFor='video-duration'>
                  {t('video.durationLabel')}
                </Label>
                <Input
                  id='video-duration'
                  type='number'
                  min={15}
                  max={1800}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value) || 60)}
                />
              </div>
            </div>
            <div className='grid gap-1.5'>
              <Label htmlFor='video-script'>{t('video.scriptLabel')}</Label>
              <Textarea
                id='video-script'
                rows={5}
                value={script}
                onChange={(e) => setScript(e.target.value)}
                placeholder={t('video.manualTitle')}
              />
            </div>
            <div className='grid gap-1.5'>
              <Label htmlFor='video-instruction'>
                {t('video.instructionLabel')}
              </Label>
              <Input
                id='video-instruction'
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder={t('video.instructionPlaceholder')}
              />
            </div>
            <div className='flex items-center gap-2 text-sm'>
              <Checkbox
                id='video-generate-ai'
                checked={generateWithAi}
                onCheckedChange={(checked) =>
                  setGenerateWithAi(Boolean(checked))
                }
              />
              <Label htmlFor='video-generate-ai'>
                {t('video.generateWithAi')}
              </Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setDialogOpen(false)}>
              {t('video.cancel')}
            </Button>
            <Button
              disabled={!title.trim() || creating}
              onClick={() => void onCreate()}
            >
              {creating ? t('video.aiBusy') : t('video.create')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
