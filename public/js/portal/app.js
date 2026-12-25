// The operator portal: hash routes to screens.
import { $ } from '/js/ui.js';
import { startRouter, wireSignOut } from '/js/portal/common.js';
import { dashboard } from '/js/portal/views/dashboard.js';
import { profile } from '/js/portal/views/profile.js';
import { boatList, newBoat } from '/js/portal/views/boats.js';
import { editor } from '/js/portal/editor/index.js';

wireSignOut();
startRouter($('#portal-view'), [
  { pattern: /^\/?$/, nav: '#/', view: dashboard },
  { pattern: /^\/profile$/, nav: '#/profile', view: profile },
  { pattern: /^\/boats$/, nav: '#/boats', view: boatList },
  { pattern: /^\/boats\/new$/, nav: '#/boats', view: newBoat },
  { pattern: /^\/boats\/(\d+)(?:\/([a-z]+))?$/, nav: '#/boats', view: editor }
]);
