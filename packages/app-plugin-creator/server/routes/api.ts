import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  ApiError,
  apiErrorHandler,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import { authenticationToken } from '@nocobase/app-plugin-authentication/server';
import type { Auth, AuthEnv } from '@nocobase/app-plugin-authentication';
import { Hono } from 'hono';
import { z } from 'zod';

import { creatorServiceToken } from '../tokens.js';
import {
  AiResultViewSchema,
  AiSchema,
  AnalyzeLinkSchema,
  LinkAnalysisViewSchema,
  ContextQuerySchema,
  ContextViewSchema,
  CreateVideoPlanSchema,
  CreateWorkSchema,
  GenerateVideoPlanPartSchema,
  ListVideoPlansQuerySchema,
  UpdateVideoPlanSchema,
  VideoPlanOverviewQuerySchema,
  VideoPlanOverviewSchema,
  VideoPlanViewSchema,
  CreatorDispatchViewSchema,
  IdParamSchema,
  ListWorksQuerySchema,
  PageMetaSchema,
  ProjectViewSchema,
  RestoreSchema,
  TransitionSchema,
  UpdateWorkSchema,
  VersionViewSchema,
  WorkViewSchema,
} from './schemas.js';

type AuthContext = Pick<import('hono').Context<AuthEnv>, 'get'>;

function userId(context: AuthContext): string {
  const auth = context.get('auth');
  if (!auth?.user) {
    throw new ApiError({
      status: 'UNAUTHENTICATED',
      domain: 'creator',
      reason: 'CREATOR_SIGN_IN_REQUIRED',
      message: 'Sign in to access the creator workbench.',
    });
  }
  return String(auth.user.id);
}

const TAG = ['Creator'];

export const apiRoutes = defineApiRoutes<AppPluginApplication>(
  ({ container }) => {
    const routes = new Hono<AuthEnv>();
    /**
     * Resolve the host's authentication service by its registered token name. A workspace plugin can hold a
     * different copy of the authentication package, and service tokens compare by object identity.
     */
    const auth = (): Auth => {
      const bindings = (
        container as unknown as { bindings: Map<unknown, unknown> }
      ).bindings;
      const registered = [...bindings.keys()].find(
        (token) =>
          (token as { name?: string } | null)?.name ===
          authenticationToken.name,
      );
      if (!registered) return container.resolve(authenticationToken);
      return container.resolve(registered as typeof authenticationToken);
    };
    const service = () => container.resolve(creatorServiceToken);

    routes.use('/creator', async (context, next) =>
      auth().required()(
        context as Parameters<ReturnType<Auth['required']>>[0],
        next,
      ),
    );
    routes.use('/creator/*', async (context, next) =>
      auth().required()(
        context as Parameters<ReturnType<Auth['required']>>[0],
        next,
      ),
    );
    routes.onError((error, context) => apiErrorHandler(error, context));

    routes.get(
      '/creator/context',
      describeRoute({
        tags: TAG,
        summary: 'Get creator context for a project',
        operationId: 'creatorContext',
        responses: {
          200: dataResponse(ContextViewSchema),
          ...apiErrorResponses,
        },
      }),
      apiValidator('query', ContextQuerySchema),
      async (context) => {
        const query = context.req.valid('query');
        const data = await service().context(userId(context), query.projectId);
        return context.json({ data });
      },
    );

    routes.get(
      '/creator/projects',
      describeRoute({
        tags: TAG,
        summary: 'List projects accessible in creator workbench',
        operationId: 'creatorListProjects',
        responses: {
          200: listResponse(
            ProjectViewSchema,
            z.object({ total: z.number().int() }),
          ),
          ...apiErrorResponses,
        },
      }),
      async (context) => {
        const data = await service().projects(userId(context));
        return context.json({ data, meta: { total: data.length } });
      },
    );

    routes.get(
      '/creator/works',
      describeRoute({
        tags: TAG,
        summary: 'List creator works in a project',
        operationId: 'creatorListWorks',
        responses: {
          200: listResponse(WorkViewSchema, PageMetaSchema),
          ...apiErrorResponses,
        },
      }),
      apiValidator('query', ListWorksQuerySchema),
      async (context) => {
        const query = context.req.valid('query');
        const result = await service().listWorks(userId(context), query);
        return context.json({
          data: result.rows,
          meta: {
            page: query.page,
            pageSize: query.pageSize,
            total: result.total,
          },
        });
      },
    );

    routes.post(
      '/creator/works',
      describeRoute({
        tags: TAG,
        summary: 'Create a creator work',
        operationId: 'creatorCreateWork',
        responses: {
          201: dataResponse(WorkViewSchema),
          ...apiErrorResponses,
        },
      }),
      apiValidator('json', CreateWorkSchema),
      async (context) => {
        const body = context.req.valid('json');
        const data = await service().createWork(userId(context), body);
        return context.json({ data }, 201);
      },
    );

    routes.get(
      '/creator/works/:id',
      describeRoute({
        tags: TAG,
        summary: 'Get a creator work',
        operationId: 'creatorGetWork',
        responses: {
          200: dataResponse(WorkViewSchema),
          ...apiErrorResponses,
          404: apiErrorResponse(404),
        },
      }),
      apiValidator('param', IdParamSchema),
      async (context) => {
        const param = context.req.valid('param');
        const data = await service().getWork(userId(context), param.id);
        return context.json({ data });
      },
    );

    routes.patch(
      '/creator/works/:id',
      describeRoute({
        tags: TAG,
        summary: 'Update a creator work with optimistic locking',
        operationId: 'creatorUpdateWork',
        responses: {
          200: dataResponse(WorkViewSchema),
          ...apiErrorResponses,
          404: apiErrorResponse(404),
          409: apiErrorResponse(409),
        },
      }),
      apiValidator('param', IdParamSchema),
      apiValidator('json', UpdateWorkSchema),
      async (context) => {
        const param = context.req.valid('param');
        const body = context.req.valid('json');
        const data = await service().updateWork(
          userId(context),
          param.id,
          body,
        );
        return context.json({ data });
      },
    );

    routes.post(
      '/creator/works/:id/transition',
      describeRoute({
        tags: TAG,
        summary: 'Transition creator work review status',
        operationId: 'creatorTransitionWork',
        responses: {
          200: dataResponse(WorkViewSchema),
          ...apiErrorResponses,
          404: apiErrorResponse(404),
          409: apiErrorResponse(409),
        },
      }),
      apiValidator('param', IdParamSchema),
      apiValidator('json', TransitionSchema),
      async (context) => {
        const param = context.req.valid('param');
        const body = context.req.valid('json');
        const data = await service().transition(
          userId(context),
          param.id,
          body,
        );
        return context.json({ data });
      },
    );

    routes.get(
      '/creator/works/:id/versions',
      describeRoute({
        tags: TAG,
        summary: 'List version snapshots of a creator work',
        operationId: 'creatorListVersions',
        responses: {
          200: listResponse(
            VersionViewSchema,
            z.object({ total: z.number().int() }),
          ),
          ...apiErrorResponses,
          404: apiErrorResponse(404),
        },
      }),
      apiValidator('param', IdParamSchema),
      async (context) => {
        const param = context.req.valid('param');
        const data = await service().versions(userId(context), param.id);
        return context.json({ data, meta: { total: data.length } });
      },
    );

    routes.post(
      '/creator/works/:id/restore',
      describeRoute({
        tags: TAG,
        summary: 'Restore a creator work to a previous version snapshot',
        operationId: 'creatorRestoreVersion',
        responses: {
          200: dataResponse(WorkViewSchema),
          ...apiErrorResponses,
          404: apiErrorResponse(404),
          409: apiErrorResponse(409),
        },
      }),
      apiValidator('param', IdParamSchema),
      apiValidator('json', RestoreSchema),
      async (context) => {
        const param = context.req.valid('param');
        const body = context.req.valid('json');
        const data = await service().restore(userId(context), param.id, body);
        return context.json({ data });
      },
    );

    routes.post(
      '/creator/works/ai',
      describeRoute({
        tags: TAG,
        summary: 'Run AI assist for outline, draft, coauthor, or rewrite',
        operationId: 'creatorAiAssist',
        responses: {
          200: dataResponse(AiResultViewSchema),
          ...apiErrorResponses,
          409: apiErrorResponse(409),
        },
      }),
      apiValidator('json', AiSchema),
      async (context) => {
        const body = context.req.valid('json');
        const data = await service().aiAssist(userId(context), body);
        return context.json({ data });
      },
    );

    routes.get(
      '/creator/link-analyses',
      describeRoute({
        tags: TAG,
        summary: 'List public link teardown analyses for a project',
        operationId: 'creatorListLinkAnalyses',
        responses: {
          200: listResponse(
            LinkAnalysisViewSchema,
            z.object({ total: z.number().int() }),
          ),
          ...apiErrorResponses,
        },
      }),
      apiValidator('query', ContextQuerySchema),
      async (context) => {
        const query = context.req.valid('query');
        const data = await service().listLinkAnalyses(
          userId(context),
          query.projectId,
        );
        return context.json({ data, meta: { total: data.length } });
      },
    );

    routes.post(
      '/creator/link-analyses',
      describeRoute({
        tags: TAG,
        summary:
          'Analyze a public link for viral hooks, structure and topic ideas',
        operationId: 'creatorAnalyzeLink',
        responses: {
          201: dataResponse(LinkAnalysisViewSchema),
          ...apiErrorResponses,
          409: apiErrorResponse(409),
        },
      }),
      apiValidator('json', AnalyzeLinkSchema),
      async (context) => {
        const body = context.req.valid('json');
        const data = await service().analyzeLink(userId(context), body);
        return context.json({ data }, 201);
      },
    );

    routes.get(
      '/creator/dispatch',
      describeRoute({
        tags: TAG,
        summary: 'Get creator dispatch overview for a project',
        operationId: 'creatorGetDispatch',
        responses: {
          200: dataResponse(CreatorDispatchViewSchema),
          ...apiErrorResponses,
        },
      }),
      apiValidator('query', ContextQuerySchema),
      async (context) => {
        const query = context.req.valid('query');
        const data = await service().getDispatch(
          userId(context),
          query.projectId,
        );
        return context.json({ data });
      },
    );

    routes.get(
      '/creator/video-plans',
      describeRoute({
        tags: TAG,
        summary: 'List HyperFrames and Remotion style video plans',
        operationId: 'creatorListVideoPlans',
        responses: {
          200: listResponse(VideoPlanViewSchema, PageMetaSchema),
          ...apiErrorResponses,
        },
      }),
      apiValidator('query', ListVideoPlansQuerySchema),
      async (context) => {
        const query = context.req.valid('query');
        const result = await service().listVideoPlans(userId(context), query);
        return context.json({
          data: result.rows,
          meta: {
            page: query.page,
            pageSize: query.pageSize,
            total: result.total,
          },
        });
      },
    );

    routes.get(
      '/creator/video-plans/overview',
      describeRoute({
        tags: TAG,
        summary: 'Get video production pipeline overview',
        operationId: 'creatorGetVideoPlanOverview',
        responses: {
          200: dataResponse(VideoPlanOverviewSchema),
          ...apiErrorResponses,
        },
      }),
      apiValidator('query', VideoPlanOverviewQuerySchema),
      async (context) => {
        const query = context.req.valid('query');
        const data = await service().getVideoPlanOverview(
          userId(context),
          query.projectId,
        );
        return context.json({ data });
      },
    );

    routes.post(
      '/creator/video-plans',
      describeRoute({
        tags: TAG,
        summary: 'Create a video script and storyboard plan',
        operationId: 'creatorCreateVideoPlan',
        responses: {
          201: dataResponse(VideoPlanViewSchema),
          ...apiErrorResponses,
          409: apiErrorResponse(409),
        },
      }),
      apiValidator('json', CreateVideoPlanSchema),
      async (context) => {
        const body = context.req.valid('json');
        const data = await service().createVideoPlan(userId(context), body);
        return context.json({ data }, 201);
      },
    );

    routes.get(
      '/creator/video-plans/:id',
      describeRoute({
        tags: TAG,
        summary: 'Get a video script and storyboard plan',
        operationId: 'creatorGetVideoPlan',
        responses: {
          200: dataResponse(VideoPlanViewSchema),
          ...apiErrorResponses,
          404: apiErrorResponse(404),
        },
      }),
      apiValidator('param', IdParamSchema),
      async (context) => {
        const param = context.req.valid('param');
        const data = await service().getVideoPlan(userId(context), param.id);
        return context.json({ data });
      },
    );

    routes.patch(
      '/creator/video-plans/:id',
      describeRoute({
        tags: TAG,
        summary: 'Update a video plan script, storyboard, captions or motion',
        operationId: 'creatorUpdateVideoPlan',
        responses: {
          200: dataResponse(VideoPlanViewSchema),
          ...apiErrorResponses,
          400: apiErrorResponse(400),
          404: apiErrorResponse(404),
          409: apiErrorResponse(409),
        },
      }),
      apiValidator('param', IdParamSchema),
      apiValidator('json', UpdateVideoPlanSchema),
      async (context) => {
        const param = context.req.valid('param');
        const body = context.req.valid('json');
        const data = await service().updateVideoPlan(
          userId(context),
          param.id,
          body,
        );
        return context.json({ data });
      },
    );

    routes.post(
      '/creator/video-plans/:id/ai',
      describeRoute({
        tags: TAG,
        summary: 'AI assist for video script, storyboard, captions or motion',
        operationId: 'creatorGenerateVideoPlanPart',
        responses: {
          200: dataResponse(VideoPlanViewSchema),
          ...apiErrorResponses,
          409: apiErrorResponse(409),
        },
      }),
      apiValidator('param', IdParamSchema),
      apiValidator('json', GenerateVideoPlanPartSchema),
      async (context) => {
        const param = context.req.valid('param');
        const body = context.req.valid('json');
        const data = await service().generateVideoPlanPart(userId(context), {
          id: param.id,
          ...body,
        });
        return context.json({ data });
      },
    );

    return new Hono().route('/', routes);
  },
);
