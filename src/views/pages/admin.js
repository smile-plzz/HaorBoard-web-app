// The administrator shell. /js/admin/app.js draws each screen.
import { areaPage } from './portal.js';

export function adminPage({ user }) {
  return areaPage({
    user,
    title: 'Administration',
    script: '/js/admin/app.js',
    label: 'Administration',
    links: [
      { href: '#/', label: 'Overview' },
      { href: '#/listings', label: 'Listings' },
      { href: '#/operators', label: 'Operators' },
      { href: '#/audit', label: 'Activity log' },
      { href: '#/password', label: 'Password' }
    ]
  });
}
