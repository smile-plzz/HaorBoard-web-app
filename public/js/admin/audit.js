import { el } from '/js/ui.js';
import { call, emptyEl, formatWhen, pageTitle, pager, tableEl } from '/js/portal/common.js';

const ACTIONS = {
  approve: 'Approved a listing',
  reject: 'Did not approve a listing',
  suspend: 'Suspended a listing',
  reinstate: 'Reinstated a listing',
  mark_reviewed: 'Marked changes as reviewed',
  feature: 'Featured a listing',
  unfeature: 'Removed a listing from featured',
  suspend_user: 'Suspended an account',
  reactivate_user: 'Reactivated an account',
  reset_password: 'Made a temporary password'
};

export async function audit(page, { query }) {
  const data = await call(`/api/admin/audit?${query}`);
  const rows = data.items.map(entry => [
    formatWhen(entry.created_at),
    ACTIONS[entry.action] ?? entry.action,
    entry.entity_type === 'listing'
      ? el('a', { href: `#/listings/${entry.entity_id}` }, `Listing ${entry.entity_id}`)
      : `Account ${entry.entity_id}`,
    entry.detail || 'None',
    entry.admin_name ?? 'Removed account'
  ]);
  page.replaceChildren(
    pageTitle('Activity log', { lede: 'Every change made by an administrator, newest first.' }),
    data.items.length
      ? tableEl(['When', 'What', 'On', 'Reason', 'By'], rows)
      : emptyEl('Nothing yet', 'Actions appear here as they happen.'),
    pager(data.page, data.pages, number => `#/audit?page=${number}`) ?? '');
}
