// Szkielet aplikacji klienta: router oparty o hash, nagłówek sklepu i sesja.
import {errorMessage, login, logout, restoreSession, session, setReauthenticate} from './api.js';
import {CAN_ORDER, cart} from './domain.js';
import {busy, button, emptyState, errorState, field, h, icon, input, linkButton, num, skeleton, uid} from './ui.js';
import {brand, loginView} from './views/login.js';
import {productsView} from './views/products.js';
import {cartView} from './views/cart.js';
import {orderView, ordersView} from './views/orders.js';

const ROUTES = [
  {pattern: /^\/$/, view: productsView, nav: '/'},
  {pattern: /^\/cart$/, view: cartView, nav: '/cart'},
  {pattern: /^\/orders$/, view: ordersView, nav: '/orders'},
  {pattern: /^\/orders\/([0-9a-fA-F-]{36})$/, view: orderView, nav: '/orders'},
];

const root = document.getElementById('root');
let shell = null;
let sequence = 0;

function parseHash() {
  const raw = location.hash.slice(1) || '/';
  const index = raw.indexOf('?');
  return {
    raw,
    path: (index >= 0 ? raw.slice(0, index) : raw) || '/',
    query: new URLSearchParams(index >= 0 ? raw.slice(index + 1) : ''),
  };
}

const safePath = value => (value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/login') ? value : '/');

function navigate(path) {
  if (location.hash === `#${path}`) render();
  else location.hash = path;
}

function signOut() {
  logout();
  cart.reset();
  shell = null;
  navigate('/login');
}

function updateCartBadge() {
  if (!shell) return;
  const items = cart.count();
  const previous = Number(shell.cartCount.dataset.count || 0);
  shell.cartCount.dataset.count = String(items);
  if (items > previous) {
    shell.cartLink.classList.remove('bump');
    void shell.cartLink.offsetWidth;
    shell.cartLink.classList.add('bump');
  }
  shell.cartCount.textContent = items > 99 ? '99+' : num(items);
  shell.cartCount.hidden = items === 0;
  shell.cartLink.setAttribute('aria-label', items ? `Koszyk, ${num(items)} szt.` : 'Koszyk, pusty');
}

function buildShell() {
  const user = session.user;
  const navLink = (href, label, iconName) => h('a', {class: 'nav-link', href: `#${href}`, 'data-nav': href}, icon(iconName), h('span', null, label));
  const nav = h('nav', {class: 'nav', 'aria-label': 'Główna nawigacja'}, navLink('/', 'Produkty', 'box'), navLink('/orders', 'Moje zamówienia', 'orders'));
  const cartCount = h('span', {class: 'cart-count', hidden: true});
  const cartLink = h('a', {class: 'cart-link', href: '#/cart', 'data-nav': '/cart'}, icon('cart'), h('span', {class: 'cart-text'}, 'Koszyk'), cartCount);
  const menu = h('div', {class: 'account-menu', hidden: true},
    h('p', {class: 'account-email'}, user.email),
    h('button', {type: 'button', class: 'account-item', onclick: signOut}, icon('logout'), 'Wyloguj'));
  const account = h('button', {type: 'button', class: 'account', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-label': 'Konto'},
    h('span', {class: 'avatar', 'aria-hidden': 'true'}, (user.email || '?').slice(0, 1).toUpperCase()));
  account.addEventListener('click', event => {
    event.stopPropagation();
    menu.hidden = !menu.hidden;
    account.setAttribute('aria-expanded', String(!menu.hidden));
  });
  const content = h('main', {class: 'content', id: 'content', tabindex: '-1'});
  root.replaceChildren(
    h('header', {class: 'header'},
      h('div', {class: 'header-inner'},
        h('a', {href: '#/', class: 'brand-link', 'aria-label': 'Magazyn — produkty'}, brand()),
        nav,
        h('div', {class: 'header-actions'}, cartLink, h('div', {class: 'account-wrap'}, account, menu)))),
    content);
  shell = {content, nav, cartLink, cartCount, account, menu, userId: user.id};
  cartCount.dataset.count = String(cart.count());
  updateCartBadge();
}

function closeMenu() {
  if (!shell) return;
  shell.menu.hidden = true;
  shell.account.setAttribute('aria-expanded', 'false');
}

async function render({soft = false} = {}) {
  const {path, query, raw} = parseHash();
  if (!session.token || !session.user || !CAN_ORDER.includes(session.user.role)) {
    shell = null;
    const next = path === '/login' ? query.get('next') : raw;
    if (path !== '/login') history.replaceState(null, '', `#/login${safePath(next) !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`);
    document.title = 'Logowanie · Magazyn';
    root.replaceChildren(loginView({onSuccess: () => {
      cart.reset();
      navigate(safePath(next));
    }}));
    return;
  }
  if (path === '/login') {
    navigate(safePath(query.get('next')));
    return;
  }
  if (!shell || shell.userId !== session.user.id) buildShell();
  closeMenu();
  const match = ROUTES.map(route => ({route, found: path.match(route.pattern)})).find(item => item.found);
  for (const link of root.querySelectorAll('[data-nav]')) {
    const active = link.dataset.nav === match?.route.nav;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const id = ++sequence;
  if (!soft) {
    shell.content.replaceChildren(skeleton());
    window.scrollTo(0, 0);
  }
  const ctx = {
    params: match ? match.found.slice(1) : [],
    query,
    navigate,
    refresh: () => render({soft: true}),
    setTitle: title => {
      if (id === sequence) document.title = `${title} · Magazyn`;
    },
  };
  let node;
  try {
    node = match
      ? await match.route.view(ctx)
      : h('div', {class: 'page'}, emptyState({iconName: 'search', title: 'Nie ma takiej strony', action: linkButton('Wróć do produktów', '#/', {variant: 'primary'})}));
  } catch (error) {
    node = errorState(error, () => render());
  }
  if (id !== sequence || !shell) return;
  shell.content.replaceChildren(node);
  if (!soft) shell.content.focus({preventScroll: true});
}

// Token jest ważny 15 minut: po wygaśnięciu prosimy o hasło i ponawiamy przerwaną operację.
let reauthPending = null;
function askForPassword() {
  const email = session.user?.email;
  return new Promise(resolve => {
    const titleId = uid('reauth');
    const password = input({type: 'password', autocomplete: 'current-password'});
    const message = h('p', {class: 'form-error', role: 'alert', hidden: true});
    const submit = h('button', {type: 'submit', class: 'btn btn-primary'}, h('span', null, 'Kontynuuj'));
    const leave = button('Wyloguj', {variant: 'secondary'});
    const form = h('form', {class: 'dialog-body', novalidate: true},
      h('h2', {id: titleId}, 'Zaloguj się ponownie'),
      h('p', {class: 'muted'}, `Ze względów bezpieczeństwa sesja wygasła. Wpisz hasło do konta ${email}. Twój koszyk i wpisane dane zostaną zachowane.`),
      field('Hasło', password), message,
      h('div', {class: 'dialog-actions'}, leave, submit));
    const dialog = h('dialog', {class: 'dialog', 'aria-labelledby': titleId}, form);
    let settled = false;
    const finish = value => {
      if (settled) return;
      settled = true;
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    dialog.addEventListener('cancel', event => event.preventDefault());
    leave.addEventListener('click', () => {
      finish(false);
      signOut();
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!password.value) {
        password.focus();
        return;
      }
      await busy(submit, async () => {
        try {
          await login(email, password.value);
          finish(true);
        } catch (error) {
          message.textContent = errorMessage(error);
          message.hidden = false;
          password.value = '';
          password.focus();
        }
      });
    });
    document.body.append(dialog);
    dialog.showModal();
    password.focus();
  });
}
setReauthenticate(() => {
  if (!session.user?.email) return Promise.resolve(false);
  reauthPending ??= askForPassword().finally(() => {
    reauthPending = null;
  });
  return reauthPending;
});

window.addEventListener('cart-change', updateCartBadge);
window.addEventListener('hashchange', () => render());
document.addEventListener('click', event => {
  if (shell && !shell.menu.hidden && !event.target.closest('.account-wrap')) closeMenu();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeMenu();
});

restoreSession();
render();
