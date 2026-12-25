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
  {
    name: 'creator-dispatch',
    path: '/creator/dispatch',
    auth: 'required',
    authz: 'skip',
    breadcrumb: { title: 'navigation.creator' },
    componentLoader: () => import('./pages/creator-dispatch-page.js'),
  },
  {
    name: 'creator-video',
    path: '/creator/video',
    auth: 'required',
    authz: 'skip',
    breadcrumb: { title: 'navigation.creator' },
    componentLoader: () => import('./pages/creator-video-list-page.js'),
  },
  {
    name: 'creator-video-detail',
    path: '/creator/video/:id',
    auth: 'required',
    authz: 'skip',
    breadcrumb: { title: 'navigation.creator' },
    componentLoader: () => import('./pages/creator-video-detail-page.js'),
  },
  {
    name: 'creator-inspiration',
    path: '/creator/inspiration',
    auth: 'required',
    authz: 'skip',
    breadcrumb: { title: 'navigation.creator' },
    componentLoader: () => import('./pages/creator-inspiration-page.js'),
  },
]);

export default routes;
