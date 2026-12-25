// Publication status and the actions the operator may take.
import { el, setBusy, statusBadge, toast } from '/js/ui.js';
import { alertEl, call, confirmDialog, formatDay } from '/js/portal/common.js';

const EXPLAIN = {
  draft: 'Only you can see this boat. Send it for review when it is ready.',
  pending: 'An administrator is checking this listing. Travellers cannot see it yet.',
  published: 'Travellers can see this boat and contact you.',
  rejected: 'The administrator did not approve this listing. Fix the problem below, then send it again.',
  suspended: 'The administrator has taken this listing down. Travellers cannot see it. Contact the administrator about it.',
  archived: 'This boat is put away. Travellers cannot see it. You can bring it back at any time.'
};

const ACTIONS = {
  unpublish: {
    from: ['published', 'pending'], style: 'btn--secondary', done: 'The boat is now a draft',
    label: status => (status === 'pending' ? 'Take back from review' : 'Unpublish'),
    ask: { title: 'Hide this boat from travellers?', message: 'It becomes a draft. You can publish it again later.', confirmText: 'Yes, hide it' }
  },
  archive: {
    from: ['draft', 'pending', 'published', 'rejected'], style: 'btn--quiet', done: 'The boat is archived',
    label: () => 'Archive',
    ask: { title: 'Archive this boat?', message: 'Travellers will no longer see it. Your details and photos are kept.', confirmText: 'Archive', danger: true }
  },
  restore: { from: ['archived'], style: 'btn--primary', done: 'The boat is a draft again', label: () => 'Restore' }
};

export async function publishStep(host, context) {
  const profile = await call('/api/operator/profile');
  const problems = el('div', { role: 'status' });

  function checklist() {
    const { boat } = context;
    const base = `#/boats/${boat.id}`;
    const item = (done, text, href) => el('li', { class: done ? 'portal-check portal-check--done' : 'portal-check' },
      el('span', { class: 'portal-check__mark', 'aria-hidden': 'true' }, done ? '✓' : '○'),
      el('a', { class: 'portal-check__link', href },
        el('span', {}, text), ' ', el('span', { class: 'portal-check__state' }, done ? 'Done' : 'Not yet')));
    return el('div', { class: 'grid grid--2' },
      el('div', {}, el('h4', {}, 'Needed before review'), el('ul', { class: 'portal-checklist' },
        item(boat.name, 'Boat name', `${base}/details`),
        item(boat.description, 'About the boat', `${base}/details`),
        item(boat.location, 'Where the boat is', `${base}/details`),
        item(profile.contact_phone || profile.whatsapp, 'Phone or WhatsApp in your profile', '#/profile'))),
      el('div', {}, el('h4', {}, 'Makes a better listing'), el('ul', { class: 'portal-checklist' },
        item(boat.photos.length, 'At least one photo', `${base}/photos`),
        item(boat.rooms.length, 'At least one room', `${base}/rooms`),
        item(boat.trips.length, 'At least one trip', `${base}/trips`),
        item(boat.prices.length, 'At least one price', `${base}/prices`))));
  }

  async function act(button, action, done, ask) {
    if (ask && !await confirmDialog(ask)) return;
    setBusy(button, true);
    problems.replaceChildren();
    try {
      const { listing_status: status } = await call(`/api/operator/boats/${context.id}/status`, { method: 'POST', body: { action } });
      await context.reload();
      draw();
      toast(action === 'submit'
        ? (status === 'published' ? 'Your boat is published again' : 'Sent for review')
        : done, { tone: 'success' });
    } catch (error) {
      setBusy(button, false);
      const missing = Object.entries(error.fields || {});
      problems.replaceChildren(alertEl('danger', error.message, missing.length ? null : 'Please try again.'),
        missing.length ? el('ul', { class: 'mt-sm' }, missing.map(([name, text]) => el('li', {},
          el('a', { href: name === 'contact_phone' ? '#/profile' : `#/boats/${context.id}/details` },
            name === 'contact_phone' ? text : `${({ name: 'Boat name', description: 'About the boat', location: 'Where the boat is' })[name] ?? name}: ${text}`)))) : '');
      problems.scrollIntoView({ block: 'nearest' });
    }
  }

  function draw() {
    const { boat } = context;
    const status = boat.listing_status;
    const buttons = [];
    if (status === 'draft' || status === 'rejected') {
      const label = boat.approved_at ? 'Publish again' : status === 'rejected' ? 'Send for review again' : 'Send for review';
      buttons.push(el('button', { class: 'btn btn--primary btn--lg', type: 'button', onClick: event => act(event.currentTarget, 'submit') }, label));
    }
    for (const [action, spec] of Object.entries(ACTIONS)) {
      if (!spec.from.includes(status)) continue;
      buttons.push(el('button', {
        class: `btn ${spec.style}`, type: 'button',
        onClick: event => act(event.currentTarget, action, spec.done, spec.ask)
      }, spec.label(status)));
    }

    host.replaceChildren(
      el('div', { class: 'panel stack' },
        el('p', {}, statusBadge(status)),
        el('p', {}, EXPLAIN[status]),
        boat.submitted_at && status === 'pending' && el('p', { class: 'muted small' }, `Sent on ${formatDay(boat.submitted_at)}.`),
        ['rejected', 'suspended'].includes(status) && alertEl('danger', 'Reason from the administrator', boat.status_reason || 'No reason was written.'),
        status === 'published' && boat.edited_after_review && alertEl('info', 'You changed this listing after it was approved',
          'Your changes are already shown. The administrator may look at them again.'),
        problems,
        el('div', { class: 'btn-row' }, buttons,
          el('a', { class: 'btn btn--secondary', href: `/operator/preview/${boat.id}`, target: '_blank', rel: 'noopener' }, 'Preview'),
          status === 'published' && el('a', { class: 'btn btn--quiet', href: `/boats/${encodeURIComponent(boat.slug)}`, target: '_blank', rel: 'noopener' }, 'See the public page'))),
      el('section', { class: 'panel' }, el('h3', { class: 'panel__title' }, 'Checklist'), checklist()));
  }

  draw();
}
