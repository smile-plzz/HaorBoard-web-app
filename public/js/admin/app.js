// The administrator area: hash routes to screens.
import { $ } from '/js/ui.js';
import { pageTitle, passwordForm, startRouter, wireSignOut } from '/js/portal/common.js';
import { overview } from '/js/admin/overview.js';
import { listings } from '/js/admin/listings.js';
import { listing } from '/js/admin/detail.js';
import { operators } from '/js/admin/operators.js';
import { audit } from '/js/admin/audit.js';

function password(page) {
  const form = passwordForm();
  form.classList.add('panel');
  page.replaceChildren(pageTitle('Change your password'), form);
}

wireSignOut();
startRouter($('#portal-view'), [
  { pattern: /^\/?$/, nav: '#/', view: overview },
  { pattern: /^\/listings$/, nav: '#/listings', view: listings },
  { pattern: /^\/listings\/(\d+)$/, nav: '#/listings', view: listing },
  { pattern: /^\/operators$/, nav: '#/operators', view: operators },
  { pattern: /^\/audit$/, nav: '#/audit', view: audit },
  { pattern: /^\/password$/, nav: '#/password', view: password }
]);
