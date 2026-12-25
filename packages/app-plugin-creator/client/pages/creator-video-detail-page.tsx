import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  ArrowLeft,
  ExternalLink,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
} from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';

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
import { Input } from '../components/ui/input.js';
import { Label } from '../components/ui/label.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select.js';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../components/ui/tabs.js';
import { Textarea } from '../components/ui/textarea.js';
import {
  errorReason,
  fetchVideoPlan,
  generateVideoPlanPart,
  parseVideoJson,
  updateVideoPlan,
  type CaptionSegment,
  type CreatorVideoPlan,
  type CreatorVideoPlanStage,
  type MotionLayer,
  type StoryboardScene,
} from '../lib/api.js';

export default function CreatorVideoDetailPage(): ReactElement {
  const api = useApiClient();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const params = useParams<{ id: string }>();
  const location = useLocation();
  const id =
    params.id ?? location.pathname.split('/').filter(Boolean).pop() ?? '';

  const [plan, setPlan] = useState<CreatorVideoPlan | null>(null);
  const [title, setTitle] = useState('');
  const [ratio, setRatio] = useState('9:16');
  const [durationSec, setDurationSec] = useState(60);
  const [script, setScript] = useState('');
  const [stage, setStage] = useState<CreatorVideoPlanStage>('storyboard');
  const [scenes, setScenes] = useState<StoryboardScene[]>([]);
  const [captions, setCaptions] = useState<CaptionSegment[]>([]);
  const [motion, setMotion] = useState<MotionLayer[]>([]);
  const [aiInstruction, setAiInstruction] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  const applyPlan = useCallback((next: CreatorVideoPlan) => {
    setPlan(next);
    setTitle(next.title);
    setRatio(next.ratio);
    setDurationSec(next.durationSec);
    setScript(next.script);
    setStage(next.stage);
    setScenes(parseVideoJson<StoryboardScene>(next.storyboardJson));
    setCaptions(parseVideoJson<CaptionSegment>(next.captionsJson));
    setMotion(parseVideoJson<MotionLayer>(next.motionJson));
    setConflict(false);
  }, []);

  const load = useCallback(async () => {
    try {
      const item = await fetchVideoPlan(api, id);
      applyPlan(item);
      setNotFound(false);
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [api, id, applyPlan]);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(
    () =>
      Boolean(
        plan &&
        (title !== plan.title ||
          ratio !== plan.ratio ||
          durationSec !== plan.durationSec ||
          script !== plan.script ||
          stage !== plan.stage ||
          JSON.stringify(scenes) !== plan.storyboardJson ||
          JSON.stringify(captions) !== plan.captionsJson ||
          JSON.stringify(motion) !== plan.motionJson),
      ),
    [plan, title, ratio, durationSec, script, stage, scenes, captions, motion],
  );

  const onSave = async (): Promise<CreatorVideoPlan | null> => {
    if (!plan || !title.trim()) return plan;
    setSaving(true);
    setError(null);
    try {
      const updated = await updateVideoPlan(api, plan.id, {
        expectedUpdatedAt: plan.updatedAt,
        title: title.trim(),
        ratio,
        durationSec,
        stage,
        script,
        storyboardJson: JSON.stringify(scenes),
        captionsJson: JSON.stringify(captions),
        motionJson: JSON.stringify(motion),
      });
      applyPlan(updated);
      setNotice(t('video.saved'));
      return updated;
    } catch (err) {
      if (errorReason(err) === 'CREATOR_VERSION_CONFLICT') setConflict(true);
      else setError(t('video.failed'));
      return null;
    } finally {
      setSaving(false);
    }
  };

  const onRebuildPreview = () => {
    // Local deterministic rebuild mirrors the server split by non-empty lines.
    const lines = script
      .split(/\r?\n/)
      .map((line) =>
        line
          .replace(/^#+\s*/, '')
          .replace(/^[-*+]\s+/, '')
          .trim(),
      )
      .filter(Boolean)
      .slice(0, 24);
    const source = lines.length ? lines : [title || 'Scene 1'];
    const per = Math.max(3, Math.round(durationSec / source.length));
    const nextScenes: StoryboardScene[] = source.map((line, idx) => ({
      index: idx + 1,
      heading: line.slice(0, 20),
      durationSec: per,
      visual: 'Brand clean frame with readable typography.',
      narration: line,
      onScreenText: line.slice(0, 24),
      captionText: line,
      emphasisWords: (line.match(/\d+(?:\.\d+)?%?/g) || []).slice(0, 3),
      motionHint: 'Staggered text reveal; re-render only this scene.',
      sourceLine: line,
    }));
    let cursor = 0;
    const nextCaptions: CaptionSegment[] = nextScenes.map((s, idx) => {
      const start = cursor;
      cursor = Math.min(durationSec, cursor + per);
      return {
        index: idx + 1,
        startSec: start,
        endSec: idx === nextScenes.length - 1 ? durationSec : cursor,
        text: s.captionText,
        emphasisWords: s.emphasisWords,
        kind:
          idx === 0 ? 'hook' : idx === nextScenes.length - 1 ? 'cta' : 'body',
      };
    });
    const nextMotion: MotionLayer[] = nextScenes.map((s, idx) => ({
      sceneIndex: s.index,
      layerKind: s.emphasisWords.length ? 'counter-card' : 'kinetic-text',
      text: s.onScreenText,
      emphasisWords: s.emphasisWords,
      startSec: nextCaptions[idx]?.startSec ?? 0,
      durationSec: per,
      transition: s.emphasisWords.length ? 'count-up' : 'slide-in',
      easing: 'spring',
      backgroundStyle: 'brand-clean-light-card',
      safeArea: 'platform safe area',
    }));
    setScenes(nextScenes);
    setCaptions(nextCaptions);
    setMotion(nextMotion);
    setNotice(t('video.previewHint'));
  };

  const runAi = async (
    target: 'script' | 'storyboard' | 'captions' | 'motion',
    sceneIndex?: number,
  ) => {
    if (!plan) return;
    let basePlan = plan;
    if (dirty) {
      const saved = await onSave();
      if (!saved) return;
      basePlan = saved;
    }
    setAiBusy(sceneIndex ? `scene-${sceneIndex}` : target);
    setError(null);
    setNotice(null);
    try {
      const updated = await generateVideoPlanPart(api, basePlan.id, {
        expectedUpdatedAt: basePlan.updatedAt,
        target,
        ...(sceneIndex !== undefined ? { sceneIndex } : {}),
        ...(aiInstruction.trim() ? { instruction: aiInstruction.trim() } : {}),
      });
      applyPlan(updated);
      setNotice(t('video.saved'));
    } catch (err) {
      const reason = errorReason(err);
      if (reason === 'CREATOR_VERSION_CONFLICT') setConflict(true);
      else
        setError(
          reason === 'CREATOR_MODEL_NOT_CONFIGURED'
            ? t('video.notConfigured')
            : t('video.failed'),
        );
    } finally {
      setAiBusy(null);
    }
  };

  const updateScene = (index: number, patch: Partial<StoryboardScene>) => {
    setScenes((prev) =>
      prev.map((s) => (s.index === index ? { ...s, ...patch } : s)),
    );
  };

  const updateCaption = (index: number, patch: Partial<CaptionSegment>) => {
    setCaptions((prev) =>
      prev.map((c) => (c.index === index ? { ...c, ...patch } : c)),
    );
  };

  const updateMotion = (index: number, patch: Partial<MotionLayer>) => {
    setMotion((prev) =>
      prev.map((m) => (m.sceneIndex === index ? { ...m, ...patch } : m)),
    );
  };

  if (loading) {
    return (
      <div className='p-6 text-sm text-muted-foreground'>
        {t('video.loading')}
      </div>
    );
  }
  if (notFound || !plan) {
    return (
      <div className='p-6 text-sm text-destructive'>{t('video.notFound')}</div>
    );
  }

  return (
    <div
      className='mx-auto flex w-full max-w-7xl flex-col gap-4 p-6'
      data-testid='creator-video-detail-page'
    >
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='flex flex-wrap items-center gap-3'>
          <Button
            variant='ghost'
            size='sm'
            onClick={() => void navigate('/creator/video')}
          >
            <ArrowLeft className='size-4' />
            {t('video.title')}
          </Button>
          <Badge>{t(`video.stage.${plan.stage}`)}</Badge>
          <Badge variant='outline'>{t(`video.source.${plan.source}`)}</Badge>
          {dirty ? <Badge variant='secondary'>{t('video.dirty')}</Badge> : null}
        </div>
        <div className='flex flex-wrap gap-2'>
          {plan.workId ? (
            <Button
              variant='outline'
              size='sm'
              onClick={() => void navigate(`/creator/works/${plan.workId}`)}
            >
              {t('video.sourceEditor')}
            </Button>
          ) : null}
          {plan.taskId ? (
            <Button
              variant='outline'
              size='sm'
              onClick={() =>
                void navigate(`/actions/${encodeURIComponent(plan.taskId!)}`)
              }
            >
              <ExternalLink className='size-3.5' />
              {t('video.linkTask')}
            </Button>
          ) : null}
          <Button
            size='sm'
            disabled={!dirty || saving}
            onClick={() => void onSave()}
          >
            <Save className='size-4' />
            {saving ? t('video.savingBusy') : t('video.save')}
          </Button>
        </div>
      </div>

      {conflict ? (
        <Alert variant='destructive'>
          <AlertTitle>{t('editor.conflictTitle')}</AlertTitle>
          <AlertDescription className='flex items-center gap-3'>
            <span>{t('video.conflict')}</span>
            <Button size='sm' variant='outline' onClick={() => void load()}>
              {t('video.reload')}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant='destructive'>
          <AlertTitle>{t('video.title')}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {notice ? (
        <Alert>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardContent className='grid gap-3 p-4 md:grid-cols-4'>
          <div className='grid gap-1.5 md:col-span-2'>
            <Label htmlFor='plan-title'>{t('video.titleLabel')}</Label>
            <Input
              id='plan-title'
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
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
          <div className='grid grid-cols-2 gap-2'>
            <div className='grid gap-1.5'>
              <Label htmlFor='plan-duration'>{t('video.durationLabel')}</Label>
              <Input
                id='plan-duration'
                type='number'
                min={15}
                max={1800}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value) || 60)}
              />
            </div>
            <div className='grid gap-1.5'>
              <Label>{t('video.title')}</Label>
              <Select value={stage} onValueChange={(v) => v && setStage(v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='storyboard'>
                    {t('video.stage.storyboard')}
                  </SelectItem>
                  <SelectItem value='captions'>
                    {t('video.stage.captions')}
                  </SelectItem>
                  <SelectItem value='motion'>
                    {t('video.stage.motion')}
                  </SelectItem>
                  <SelectItem value='review'>
                    {t('video.stage.review')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className='grid gap-2 p-4'>
          <Label htmlFor='ai-video-direction'>{t('video.aiInstruction')}</Label>
          <div className='flex flex-wrap items-center gap-2'>
            <Input
              id='ai-video-direction'
              className='min-w-64 flex-1'
              value={aiInstruction}
              onChange={(e) => setAiInstruction(e.target.value)}
              placeholder={t('video.instructionPlaceholder')}
            />
            <Button
              variant='outline'
              size='sm'
              disabled={Boolean(aiBusy) || saving}
              onClick={() => void runAi('script')}
            >
              <Sparkles className='size-3.5' />
              {t('video.aiScript')}
            </Button>
            <Button
              variant='outline'
              size='sm'
              disabled={Boolean(aiBusy) || saving}
              onClick={() => void runAi('storyboard')}
            >
              {t('video.aiStoryboard')}
            </Button>
            <Button
              variant='outline'
              size='sm'
              disabled={Boolean(aiBusy) || saving}
              onClick={() => void runAi('captions')}
            >
              {t('video.aiCaptions')}
            </Button>
            <Button
              variant='outline'
              size='sm'
              disabled={Boolean(aiBusy) || saving}
              onClick={() => void runAi('motion')}
            >
              {t('video.aiMotion')}
            </Button>
          </div>
          {aiBusy ? (
            <p className='text-xs text-muted-foreground'>{t('video.aiBusy')}</p>
          ) : null}
        </CardContent>
      </Card>

      <Tabs defaultValue='script'>
        <TabsList>
          <TabsTrigger value='script'>{t('video.tabs.script')}</TabsTrigger>
          <TabsTrigger value='storyboard'>
            {t('video.tabs.storyboard')}
          </TabsTrigger>
          <TabsTrigger value='captions'>{t('video.tabs.captions')}</TabsTrigger>
          <TabsTrigger value='motion'>{t('video.tabs.motion')}</TabsTrigger>
        </TabsList>

        <TabsContent value='script'>
          <Card>
            <CardHeader>
              <CardTitle className='text-base'>
                {t('video.scriptLabel')}
              </CardTitle>
              <CardDescription>{t('video.previewHint')}</CardDescription>
            </CardHeader>
            <CardContent className='grid gap-3'>
              <Textarea
                aria-label={t('video.scriptLabel')}
                rows={16}
                value={script}
                onChange={(e) => setScript(e.target.value)}
              />
              <div>
                <Button variant='outline' onClick={onRebuildPreview}>
                  <RefreshCw className='size-4' />
                  {t('video.rebuildPreview')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value='storyboard'>
          <div className='grid gap-4'>
            {scenes.map((scene) => (
              <Card key={scene.index}>
                <CardHeader className='flex flex-row flex-wrap items-center justify-between gap-2 pb-2'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <CardTitle className='text-base'>
                      {t('video.sceneLabel', { index: String(scene.index) })}
                    </CardTitle>
                    <Badge variant='outline'>
                      {scene.durationSec}
                      {t('video.secondsShort')}
                    </Badge>
                  </div>
                  <Button
                    variant='outline'
                    size='sm'
                    disabled={Boolean(aiBusy)}
                    onClick={() => void runAi('storyboard', scene.index)}
                  >
                    <Sparkles className='size-3.5' />
                    {aiBusy === `scene-${scene.index}`
                      ? t('video.aiBusy')
                      : t('video.regenerateScene')}
                  </Button>
                </CardHeader>
                <CardContent className='grid gap-3 md:grid-cols-2'>
                  <div className='grid gap-1.5'>
                    <Label>{t('video.heading')}</Label>
                    <Input
                      value={scene.heading}
                      onChange={(e) =>
                        updateScene(scene.index, { heading: e.target.value })
                      }
                    />
                  </div>
                  <div className='grid gap-1.5'>
                    <Label>{t('video.durationSec')}</Label>
                    <Input
                      type='number'
                      min={1}
                      value={scene.durationSec}
                      onChange={(e) =>
                        updateScene(scene.index, {
                          durationSec: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                    />
                  </div>
                  <div className='grid gap-1.5 md:col-span-2'>
                    <Label>{t('video.narration')}</Label>
                    <Textarea
                      rows={2}
                      value={scene.narration}
                      onChange={(e) =>
                        updateScene(scene.index, { narration: e.target.value })
                      }
                    />
                  </div>
                  <div className='grid gap-1.5'>
                    <Label>{t('video.onScreenText')}</Label>
                    <Input
                      value={scene.onScreenText}
                      onChange={(e) =>
                        updateScene(scene.index, {
                          onScreenText: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className='grid gap-1.5'>
                    <Label>{t('video.motionHint')}</Label>
                    <Input
                      value={scene.motionHint}
                      onChange={(e) =>
                        updateScene(scene.index, { motionHint: e.target.value })
                      }
                    />
                  </div>
                  <div className='grid gap-1.5 md:col-span-2'>
                    <Label>{t('video.visual')}</Label>
                    <Input
                      value={scene.visual}
                      onChange={(e) =>
                        updateScene(scene.index, { visual: e.target.value })
                      }
                    />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value='captions'>
          <div className='grid gap-3 md:grid-cols-2'>
            {captions.map((caption) => (
              <Card key={caption.index}>
                <CardHeader className='pb-2'>
                  <CardTitle className='flex items-center justify-between text-sm'>
                    <span>{t('video.captionKind.' + caption.kind)}</span>
                    <span className='text-xs font-normal text-muted-foreground'>
                      {caption.startSec}s – {caption.endSec}s
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className='grid gap-2'>
                  <Textarea
                    rows={2}
                    value={caption.text}
                    onChange={(e) =>
                      updateCaption(caption.index, { text: e.target.value })
                    }
                  />
                  <p className='text-xs text-muted-foreground'>
                    {t('video.emphasis')}: {caption.emphasisWords.join(', ')}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value='motion'>
          <div className='grid gap-3 md:grid-cols-2'>
            {motion.map((layer) => (
              <Card key={layer.sceneIndex}>
                <CardHeader className='pb-2'>
                  <CardTitle className='flex items-center justify-between text-sm'>
                    <span>{t(`video.layerKind.${layer.layerKind}`)}</span>
                    <Badge variant='outline'>{layer.transition}</Badge>
                  </CardTitle>
                  <CardDescription>
                    {t('video.sceneLabel', { index: String(layer.sceneIndex) })}{' '}
                    · {t('video.startAt', { start: String(layer.startSec) })}
                  </CardDescription>
                </CardHeader>
                <CardContent className='grid gap-2'>
                  <Input
                    value={layer.text}
                    onChange={(e) =>
                      updateMotion(layer.sceneIndex, { text: e.target.value })
                    }
                  />
                  <p className='text-xs text-muted-foreground'>
                    {layer.backgroundStyle} · {layer.safeArea}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
