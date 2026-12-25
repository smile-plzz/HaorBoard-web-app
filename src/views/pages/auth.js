// Register, sign in and forced password change. The forms are sent by /js/portal/auth.js.
import { html } from '../html.js';
import { layout } from '../layout.js';
import { alertBox, checkbox, field } from '../components.js';

const shell = ({ title, lede, user, children }) => layout({
  title,
  noindex: true,
  user,
  styles: ['/css/portal.css'],
  scripts: ['/js/portal/auth.js'],
  body: html`<div class="container container--narrow portal-auth">
<header class="page-header"><p class="eyebrow">For boat operators</p><h1>${title}</h1><p class="lede">${lede}</p></header>
<noscript>${alertBox({ tone: 'warning', message: 'This page needs JavaScript. Turn it on in your browser, then reload.' })}</noscript>
${children}
</div>`
});

const formError = html`<p class="alert alert--danger" data-form-error role="alert" hidden></p>`;

// Disabled until the script is ready, so a slow connection cannot send the form the wrong way.
const submit = label => html`<button class="btn btn--primary btn--lg btn--block" type="submit" disabled data-ready>${label}</button>`;

const showPassword = ids => checkbox({ label: 'Show what I type', attrs: { 'data-show-password': ids } });

const phoneField = options => field({ type: 'tel', ...options, attrs: { inputmode: 'tel', ...options.attrs } });

export function registerPage() {
  return shell({
    title: 'List your boat',
    lede: 'Create your operator account. It takes a few minutes. Then you can add your boat.',
    children: html`<form class="form panel" id="register-form" method="post" novalidate>
${formError}
<div class="form-grid">
${field({ name: 'name', label: 'Your name', required: true, wide: true, attrs: { autocomplete: 'name', maxlength: 80 } })}
${field({ name: 'business_name', label: 'Business name', optional: true, wide: true, help: 'The name travellers know you by. If you leave it empty we use your name.', attrs: { autocomplete: 'organization', maxlength: 100 } })}
${phoneField({ name: 'phone', label: 'Mobile number', required: true, wide: true, help: 'For example 01712345678. You sign in with this number, and travellers can call it.', attrs: { autocomplete: 'tel' } })}
</div>
${checkbox({ name: 'same_whatsapp', label: 'WhatsApp is the same as my mobile' })}
<div class="form-grid">
${phoneField({ name: 'whatsapp', label: 'WhatsApp number', optional: true, wide: true, help: 'Travellers can send you a message on this number.' })}
${field({ name: 'email', label: 'Email', type: 'email', optional: true, wide: true, attrs: { autocomplete: 'email', maxlength: 254 } })}
${field({ name: 'address', label: 'Your address', type: 'textarea', rows: 2, required: true, wide: true, help: 'Only HaorBoard administrators see this.', attrs: { autocomplete: 'street-address', maxlength: 300 } })}
${field({ name: 'operating_location', label: 'Where your boat operates from', required: true, wide: true, help: 'For example Tahirpur, Sunamganj.', attrs: { maxlength: 120 } })}
${field({ name: 'password', label: 'Choose a password', type: 'password', required: true, wide: true, help: 'At least 8 characters.', attrs: { autocomplete: 'new-password', maxlength: 200 } })}
</div>
${showPassword('f-password')}
<p class="muted small">Read how your details are used on the <a href="/privacy">privacy page</a>.</p>
${submit('Create my account')}
<p class="text-center">Already registered? <a href="/login">Sign in</a></p>
</form>`
  });
}

export function loginPage() {
  return shell({
    title: 'Sign in',
    lede: 'Sign in with the mobile number you registered.',
    children: html`<form class="form panel" id="login-form" method="post" novalidate>
${formError}
<div class="form-grid">
${phoneField({ name: 'phone', label: 'Mobile number', required: true, wide: true, attrs: { autocomplete: 'username' } })}
${field({ name: 'password', label: 'Password', type: 'password', required: true, wide: true, attrs: { autocomplete: 'current-password', maxlength: 200 } })}
</div>
${showPassword('f-password')}
${submit('Sign in')}
<p class="text-center">New here? <a href="/register">Create an operator account</a></p>
<p class="muted small text-center">Forgot your password? Ask the HaorBoard administrator for a temporary one.</p>
</form>`
  });
}

export function passwordPage({ user }) {
  return shell({
    title: 'Choose a new password',
    lede: 'You signed in with a temporary password. Choose your own password to continue.',
    user,
    children: html`<form class="form panel" id="password-form" method="post" novalidate data-role="${user.role}">
${formError}
<div class="form-grid">
${field({ name: 'current_password', label: 'Temporary password', type: 'password', required: true, wide: true, attrs: { autocomplete: 'current-password', maxlength: 200 } })}
${field({ name: 'new_password', label: 'New password', type: 'password', required: true, wide: true, help: 'At least 8 characters.', attrs: { autocomplete: 'new-password', maxlength: 200 } })}
${field({ name: 'repeat_password', label: 'New password again', type: 'password', required: true, wide: true, attrs: { autocomplete: 'new-password', maxlength: 200 } })}
</div>
${showPassword('f-current_password f-new_password f-repeat_password')}
${submit('Save my new password')}
<button class="btn btn--quiet" type="button" data-sign-out>Sign out</button>
</form>`
  });
}
