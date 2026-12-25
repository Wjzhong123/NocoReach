import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { ArrowLeft, Link2 } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import Markdown from 'react-markdown';
import { useNavigate } from 'react-router';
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
  analyzeLink,
  errorReason,
  fetchContext,
  fetchLinkAnalyses,
  fetchProjects,
  readStoredProjectId,
  storeProjectId,
  type CreatorContext,
  type CreatorLinkAnalysis,
  type CreatorProject,
} from '../lib/api.js';

const ERROR_KEY: Record<string, string> = {
  CREATOR_MODEL_NOT_CONFIGURED: 'inspiration.notConfigured',
  CREATOR_LINK_PRIVATE: 'inspiration.privateLink',
  CREATOR_LINK_TOO_LARGE: 'inspiration.tooLarge',
  CREATOR_LINK_UNSUPPORTED: 'inspiration.unsupported',
  CREATOR_LINK_EMPTY: 'inspiration.empty',
  CREATOR_LINK_UNREACHABLE: 'inspiration.unreachable',
  CREATOR_AI_FAILED: 'inspiration.aiFailed',
};

export default function CreatorInspirationPage(): ReactElement {
  const api = useApiClient();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [projects, setProjects] = useState<CreatorProject[]>([]);
  const [projectId, setProjectId] = useState<string>(readStoredProjectId);
  const [initialized, setInitialized] = useState(false);
  const [context, setContext] = useState<CreatorContext | null>(null);
  const [url, setUrl] = useState('');
  const [analyses, setAnalyses] = useState<CreatorLinkAnalysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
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

  const loadAnalyses = useCallback(async () => {
    if (!projectId) {
      setContext(null);
      setAnalyses([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ctx, list] = await Promise.all([
        fetchContext(api, projectId),
        fetchLinkAnalyses(api, projectId),
      ]);
      setContext(ctx);
      setAnalyses(list);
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
    if (initialized) void loadAnalyses();
  }, [initialized, loadAnalyses]);

  const onAnalyze = async () => {
    if (!projectId || !url.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const created = await analyzeLink(api, {
        projectId,
        url: url.trim(),
      });
      setAnalyses((prev) => [created, ...prev]);
      setUrl('');
    } catch (err) {
      const reason = errorReason(err);
      setError(t(ERROR_KEY[reason] ?? 'inspiration.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className='mx-auto flex w-full max-w-5xl flex-col gap-5 p-6'
      data-testid='creator-inspiration-page'
    >
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-semibold tracking-tight'>
            {t('inspiration.title')}
          </h1>
          <p className='text-sm text-muted-foreground'>
            {t('inspiration.subtitle')}
          </p>
        </div>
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

      {error ? (
        <Alert variant='destructive'>
          <AlertTitle>{t('inspiration.title')}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className='flex items-center gap-2 text-base'>
            <Link2 className='size-4' />
            {t('inspiration.analyzeTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className='grid gap-3'>
          <div className='grid gap-1.5'>
            <Label className='sr-only' htmlFor='creator-inspiration-project'>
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
                id='creator-inspiration-project'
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
          </div>
          <div className='grid gap-1.5'>
            <Label htmlFor='creator-inspiration-url'>
              {t('inspiration.urlLabel')}
            </Label>
            <Input
              id='creator-inspiration-url'
              type='url'
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={t('inspiration.urlPlaceholder')}
            />
          </div>
          <div className='flex flex-wrap items-center gap-3'>
            <Button
              disabled={!projectId || !url.trim() || busy}
              onClick={() => void onAnalyze()}
            >
              {t('inspiration.analyze')}
            </Button>
            {busy ? (
              <span className='text-xs text-muted-foreground'>
                {t('inspiration.analyzing')}
              </span>
            ) : null}
            {context?.aiConfigured === false ? (
              <span className='text-xs text-muted-foreground'>
                {t('inspiration.notConfigured')}
              </span>
            ) : null}
          </div>
          <p className='text-xs text-muted-foreground'>
            {t('inspiration.hint')}
          </p>
        </CardContent>
      </Card>

      {loading ? (
        <p className='text-sm text-muted-foreground'>{t('list.loading')}</p>
      ) : analyses.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('inspiration.empty')}
        </p>
      ) : (
        <div className='grid gap-4'>
          {analyses.map((item) => (
            <Card key={item.id}>
              <CardHeader className='flex flex-row flex-wrap items-center justify-between gap-2'>
                <CardTitle className='text-base'>
                  <a
                    href={item.url}
                    target='_blank'
                    rel='noreferrer'
                    className='underline-offset-4 hover:underline'
                  >
                    {item.url}
                  </a>
                </CardTitle>
                <div className='flex flex-wrap items-center gap-2'>
                  <Badge variant='outline'>
                    {t(`inspiration.source.${item.sourceType}`)}
                  </Badge>
                  <span className='text-xs text-muted-foreground'>
                    {new Date(item.createdAt).toLocaleString()}
                  </span>
                </div>
              </CardHeader>
              <CardContent className='grid gap-3'>
                <div className='prose prose-sm max-w-none rounded-lg border p-4 dark:prose-invert'>
                  <Markdown remarkPlugins={[remarkGfm]}>
                    {item.analysis}
                  </Markdown>
                </div>
                <p className='text-xs text-muted-foreground'>
                  {t('inspiration.meta', {
                    input: item.inputChars,
                    output: item.outputChars,
                    model: item.model,
                  })}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
