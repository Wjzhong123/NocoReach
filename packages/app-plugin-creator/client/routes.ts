import {
  defineAppRoutes,
  type AppClientRouteContribution,
} from '@nocobase/app-client/plugins';
import { PenLine } from 'lucide-react';

const routes: AppClientRouteContribution = defineAppRoutes([
  {
    name: 'creator',
    path: '/creator',
    auth: 'required',
    authz: 'skip',
    navigation: {
      title: 'navigation.creator',
      icon: PenLine,
      order: 3.1,
    },
    componentLoader: () => import('./pages/creator-list-page.js'),
  },
  {
    name: 'creator-work',
    path: '/creator/works/:id',
    auth: 'required',
    authz: 'skip',
    breadcrumb: { title: 'navigation.creator' },
    componentLoader: () => import('./pages/creator-editor-page.js'),
  },
]);

export default routes;
