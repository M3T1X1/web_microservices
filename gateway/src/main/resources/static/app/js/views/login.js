import {errorMessage, login, logout} from '../api.js';
import {CAN_ORDER} from '../domain.js';
import {busy, field, h, icon, input} from '../ui.js';

export function brand() {
  return h('span', {class: 'brand'}, h('span', {class: 'brand-mark', 'aria-hidden': 'true'}, icon('box')), h('span', null, 'Magazyn'));
}

export function loginView({onSuccess}) {
  const email = input({type: 'email', name: 'email', autocomplete: 'username', inputmode: 'email'});
  const password = input({type: 'password', name: 'password', autocomplete: 'current-password'});
  const message = h('p', {class: 'form-error', role: 'alert', hidden: true});
  const submit = h('button', {class: 'btn btn-primary btn-block', type: 'submit'}, h('span', null, 'Zaloguj się'));
  const showError = text => {
    message.textContent = text;
    message.hidden = false;
  };
  const form = h('form', {class: 'login-form', novalidate: true}, field('E-mail', email), field('Hasło', password), message, submit);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    message.hidden = true;
    if (!email.value.trim() || !password.value) {
      showError('Podaj adres e-mail i hasło.');
      (email.value.trim() ? password : email).focus();
      return;
    }
    await busy(submit, async () => {
      try {
        const user = await login(email.value.trim(), password.value);
        if (!CAN_ORDER.includes(user.role)) {
          logout();
          showError('To konto nie może składać zamówień. Zaloguj się kontem klienta.');
          return;
        }
        onSuccess();
      } catch (error) {
        showError(error.status === 422 ? 'Nieprawidłowy e-mail lub hasło.' : errorMessage(error));
        password.value = '';
        password.focus();
      }
    });
  });
  requestAnimationFrame(() => email.focus());

  return h('div', {class: 'login'},
    h('main', {class: 'login-card'},
      brand(),
      h('h1', null, 'Witaj ponownie'),
      h('p', {class: 'muted'}, 'Zaloguj się, aby zamawiać produkty i śledzić swoje zamówienia.'),
      form));
}
