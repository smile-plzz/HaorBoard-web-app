import { el } from '/js/ui.js';
import { call, pageTitle, statEl } from '/js/portal/common.js';

export async function overview(page) {
  const data = await call('/api/admin/overview');
  page.replaceChildren(
    pageTitle('Overview', {
      actions: data.pending
        ? el('a', { class: 'btn btn--primary', href: '#/listings?status=pending' }, `Review waiting listings (${data.pending})`)
        : null,
      lede: data.pending ? null : 'No listing is waiting for review.'
    }),
    el('ul', { class: 'stats' },
      statEl('Waiting for review', data.pending, { href: '#/listings?status=pending' }),
      statEl('Edited since approval', data.edited, { href: '#/listings?edited=1' }),
      statEl('Published', data.published, { href: '#/listings?status=published' }),
      statEl('Suspended', data.suspended, { href: '#/listings?status=suspended' }),
      statEl('Operators', data.operators, { href: '#/operators' }),
      statEl('New operators', data.new_operators_7d, { hint: 'Last 7 days' }),
      statEl('All accounts', data.users)));
}
