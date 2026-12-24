import {
  authorizationToken,
  type AuthorizationEnv,
} from '@nocobase/app-plugin-authorization/server';
import {
  authenticationToken,
  type AuthEnv,
} from '@nocobase/app-plugin-authentication/server';
import type { Application } from '@nocobase/app-server/application';
import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';
import { z } from 'zod';

import packageJson from '../../package.json' with { type: 'json' };
import {
  authorizeLepsRead,
  allowedLepsProjects,
} from '../nocoreach/leps/guard.js';
import { lepsPage } from '../nocoreach/leps/mapper.js';
import {
  lepsOpportunities,
  lepsOpportunity,
} from '../nocoreach/leps/opportunities.js';
import { lepsProject, lepsProjects } from '../nocoreach/leps/projects.js';
import { lepsTask, lepsTasks } from '../nocoreach/leps/tasks.js';
import {
  LEPS_API_VERSION,
  LEPS_PROJECTION_VERSION,
  LepsHealth,
  LepsListMeta,
  LepsOpportunity,
  LepsOpportunityParams,
  LepsOpportunityQuery,
  LepsProject,
  LepsProjectParams,
  LepsProjectQuery,
  LepsTask,
  LepsTaskParams,
  LepsTaskQuery,
} from './schemas.js';

const declaration = (
  operationId: string,
  summary: string,
  response: z.ZodTypeAny,
) =>
  describeRoute({
    tags: ['LEPS'],
    operationId,
    summary,
    security: [{ apiKey: [] }],
    responses: {
      200: dataResponse(response, 'Read-only LEPS projection.'),
      ...apiErrorResponses,
    },
  });

/**
 * Controlled read-only integration surface for LEPS. Generic `/api/nocoreach/:resource/:action`
 * is never used as an integration contract, and no route here can queue or mutate a task.
 */
export const lepsRoutes = defineApiRoutes((app: Application) => {
  const routes = new Hono<AuthEnv & AuthorizationEnv>();
  routes.use(
    '*',
    app.container.resolve(authenticationToken).required({ scopedKeys: true }),
    app.container.resolve(authorizationToken).middleware(),
  );

  routes.get(
    '/healthz',
    declaration('lepsHealthz', 'Check the LEPS integration API.', LepsHealth),
    async (context) => {
      await authorizeLepsRead(app, context);
      return context.json({
        data: {
          status: 'ok',
          apiVersion: LEPS_API_VERSION,
          projectionVersion: LEPS_PROJECTION_VERSION,
          serverVersion: packageJson.version,
        },
      });
    },
  );

  routes.get(
    '/projects',
    declaration(
      'lepsListProjects',
      'List projects visible to the scoped key.',
      LepsListMeta.extend({ data: z.array(LepsProject) }),
    ),
    apiValidator('query', LepsProjectQuery),
    async (context) => {
      const query = context.req.valid('query');
      await authorizeLepsRead(app, context, query.projectId);
      const projects = await lepsProjects(
        app,
        await allowedLepsProjects(app, context),
      );
      const visible = query.projectId
        ? projects.filter((project) => project.id === query.projectId)
        : projects;
      return context.json(lepsPage(visible, query, LEPS_PROJECTION_VERSION));
    },
  );

  routes.get(
    '/projects/:projectId',
    declaration(
      'lepsGetProject',
      'Get one project visible to the scoped key.',
      LepsProject,
    ),
    apiValidator('param', LepsProjectParams),
    async (context) => {
      const { projectId } = context.req.valid('param');
      await authorizeLepsRead(app, context, projectId);
      return context.json({
        data: await lepsProject(
          app,
          projectId,
          await allowedLepsProjects(app, context),
        ),
      });
    },
  );

  routes.get(
    '/opportunities',
    declaration(
      'lepsListOpportunities',
      'List projected growth opportunities.',
      LepsListMeta.extend({ data: z.array(LepsOpportunity) }),
    ),
    apiValidator('query', LepsOpportunityQuery),
    async (context) => {
      const query = context.req.valid('query');
      await authorizeLepsRead(app, context, query.projectId);
      const rows = await lepsOpportunities(
        app,
        query.projectId,
        { status: query.status, updatedAfter: query.updatedAfter },
        await allowedLepsProjects(app, context),
      );
      return context.json(lepsPage(rows, query, LEPS_PROJECTION_VERSION));
    },
  );

  routes.get(
    '/opportunities/:opportunityId',
    declaration(
      'lepsGetOpportunity',
      'Get one projected growth opportunity.',
      LepsOpportunity,
    ),
    apiValidator('param', LepsOpportunityParams),
    async (context) => {
      const { opportunityId } = context.req.valid('param');
      await authorizeLepsRead(app, context, context.req.query('projectId'));
      return context.json({
        data: await lepsOpportunity(
          app,
          opportunityId,
          context.req.query('projectId'),
          await allowedLepsProjects(app, context),
        ),
      });
    },
  );

  routes.get(
    '/tasks',
    declaration(
      'lepsListTasks',
      'List read-only task status projections.',
      LepsListMeta.extend({ data: z.array(LepsTask) }),
    ),
    apiValidator('query', LepsTaskQuery),
    async (context) => {
      const query = context.req.valid('query');
      await authorizeLepsRead(app, context, query.projectId);
      return context.json(
        lepsPage(
          await lepsTasks(
            app,
            query.projectId,
            await allowedLepsProjects(app, context),
          ),
          query,
          LEPS_PROJECTION_VERSION,
        ),
      );
    },
  );

  routes.get(
    '/tasks/:taskId',
    declaration(
      'lepsGetTask',
      'Get one read-only task status projection.',
      LepsTask,
    ),
    apiValidator('param', LepsTaskParams),
    async (context) => {
      const { taskId } = context.req.valid('param');
      await authorizeLepsRead(app, context, context.req.query('projectId'));
      return context.json({
        data: await lepsTask(
          app,
          taskId,
          context.req.query('projectId'),
          await allowedLepsProjects(app, context),
        ),
      });
    },
  );

  const router = new Hono();
  router.route('/leps/v1', routes);
  return router;
});
