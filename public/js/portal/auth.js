// Register, sign in and forced password change.
import { $, $$, ApiError, api, flash, handleForm } from '/js/ui.js';
import { wireSignOut } from '/js/portal/common.js';

const homeFor = role => (role === 'admin' ? '/admin' : '/operator');

/** Goes back to the screen that asked for sign-in, if it belongs to this role. */
function destination(user) {
  if (user.must_change_password) return '/login';
  const home = homeFor(user.role);
  const next = new URLSearchParams(location.search).get('next');
  return next === home ? home + location.hash : home;
}

for (const toggle of $$('[data-show-password]')) {
  toggle.addEventListener('change', () => {
    for (const id of toggle.dataset.showPassword.split(' ')) {
      const input = document.getElementById(id);
      if (input) input.type = toggle.checked ? 'text' : 'password';
    }
  });
}

const registerForm = $('#register-form');
if (registerForm) {
  const same = registerForm.elements.same_whatsapp;
  const whatsapp = registerForm.elements.whatsapp;
  const sync = () => {
    whatsapp.closest('.field').hidden = same.checked;
  };
  same.addEventListener('change', sync);
  sync();
  handleForm(registerForm, async values => {
    const { same_whatsapp: sameNumber, ...body } = values;
    if (sameNumber) body.whatsapp = body.phone;
    const { user } = await api('/api/auth/register', { method: 'POST', body });
    flash('Your account is ready. Now add your boat.', { tone: 'success' });
    location.assign(destination(user));
  });
}

const loginForm = $('#login-form');
if (loginForm) {
  handleForm(loginForm, async values => {
    const { user } = await api('/api/auth/login', { method: 'POST', body: values });
    location.assign(destination(user));
  });
}

const passwordChange = $('#password-form');
if (passwordChange) {
  handleForm(passwordChange, async values => {
    if (values.new_password !== values.repeat_password) {
      throw new ApiError('The two new passwords are different.',
        { fields: { repeat_password: 'Type the same new password again' } });
    }
    await api('/api/auth/password', {
      method: 'POST', body: { current_password: values.current_password, new_password: values.new_password }
    });
    flash('Your new password is saved.', { tone: 'success' });
    location.assign(homeFor(passwordChange.dataset.role));
  });
}

wireSignOut();
for (const button of $$('[data-ready]')) button.disabled = false;
