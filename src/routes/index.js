import * as apiAuth from './api-auth.js';
import * as apiPublic from './api-public.js';
import * as apiOperator from './api-operator.js';
import * as apiAdmin from './api-admin.js';
import * as pagesPublic from './pages-public.js';
import * as pagesPortal from './pages-portal.js';
import * as pagesInfo from './pages-info.js';

export function registerRoutes(router) {
  for (const module of [apiAuth, apiPublic, apiOperator, apiAdmin, pagesPublic, pagesPortal, pagesInfo]) {
    module.register(router);
  }
}
