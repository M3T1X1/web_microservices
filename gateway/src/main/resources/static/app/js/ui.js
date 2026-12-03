// Wspólne elementy interfejsu. Treść z API trafia do DOM wyłącznie jako tekst.
import {errorMessage} from './api.js';

export function h(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'value') node.value = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false || child === '') continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

const ICONS = {
  box: '<path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="m3.5 7.5 8.5 4 8.5-4M12 11.5v9"/>',
  cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3.5h3l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L21 7.5H6.4"/>',
  orders: '<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 4.5V3h6v1.5M8.5 10h7M8.5 13.5h7M8.5 17h4"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  next: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  alert: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.5M12 17.2v.1"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.1"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  logout: '<path d="M14.5 4.5h4a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-4M10 8l-4 4 4 4M6 12h10"/>',
  truck: '<path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3.2v2.8h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  package: '<path d="M4 8 12 4l8 4v8l-8 4-8-4z"/><path d="m8 6 8 4M12 12v8M4 8l8 4 8-4"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
};

export function icon(name, className = '') {
  const span = document.createElement('span');
  span.className = `icon ${className}`.trim();
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  return span;
}

let counter = 0;
export const uid = (prefix = 'f') => `${prefix}-${++counter}`;

const integer = new Intl.NumberFormat('pl-PL');
const dateFormat = new Intl.DateTimeFormat('pl-PL', {dateStyle: 'medium', timeStyle: 'short'});
export const num = value => integer.format(value ?? 0);
export const units = value => `${num(value)} szt.`;
export const dateTime = value => (value ? dateFormat.format(new Date(value)) : '');

export function plural(value, one, few, many) {
  const n = Math.abs(value);
  if (n === 1) return one;
  const unit = n % 10, tens = n % 100;
  return unit >= 2 && unit <= 4 && (tens < 12 || tens > 14) ? few : many;
}
export const count = (value, one, few, many) => `${num(value)} ${plural(value, one, few, many)}`;

export function badge(label, tone = 'neutral') {
  return h('span', {class: `badge tone-${tone}`}, h('span', {class: 'badge-dot'}), label);
}

export function toast(message, {tone = 'success', title = ''} = {}) {
  const host = document.getElementById('toasts');
  if (!host) return;
  const close = () => {
    node.classList.add('leaving');
    setTimeout(() => node.remove(), 180);
  };
  const node = h('div', {class: `toast tone-${tone}`, role: tone === 'danger' ? 'alert' : 'status'},
    icon(tone === 'success' ? 'check' : tone === 'info' ? 'info' : 'alert', 'toast-icon'),
    h('div', {class: 'toast-text'}, title && h('strong', null, title), h('span', null, message)),
    h('button', {class: 'toast-close', type: 'button', 'aria-label': 'Zamknij powiadomienie', onclick: close}, icon('x')));
  // Najwyżej dwa powiadomienia naraz, żeby nie zasłaniały treści na telefonie.
  while (host.children.length >= 2) host.firstElementChild.remove();
  host.append(node);
  setTimeout(close, tone === 'danger' || tone === 'warning' ? 8000 : 4000);
}

export async function busy(button, task) {
  if (button) {
    button.disabled = true;
    button.classList.add('is-busy');
  }
  try {
    return await task();
  } finally {
    if (button) {
      button.disabled = false;
      button.classList.remove('is-busy');
    }
  }
}

export async function runAction(button, task, failureTitle = 'Nie udało się') {
  try {
    await busy(button, task);
    return true;
  } catch (error) {
    toast(errorMessage(error), {tone: 'danger', title: failureTitle});
    return false;
  }
}

export function button(label, {variant = 'secondary', size = '', iconName = '', onClick, type = 'button', attrs = {}} = {}) {
  return h('button', {type, class: `btn btn-${variant}${size ? ' btn-' + size : ''}`, onclick: onClick, ...attrs},
    iconName && icon(iconName), h('span', null, label));
}

export function linkButton(label, href, {variant = 'secondary', size = '', iconName = ''} = {}) {
  return h('a', {href, class: `btn btn-${variant}${size ? ' btn-' + size : ''}`}, iconName && icon(iconName), h('span', null, label));
}

export function confirmDialog({title, message, confirm = 'Potwierdź', cancel = 'Wróć'}) {
  return new Promise(resolve => {
    const titleId = uid('dialog');
    const dialog = h('dialog', {class: 'dialog', 'aria-labelledby': titleId},
      h('form', {method: 'dialog', class: 'dialog-body'},
        h('h2', {id: titleId}, title),
        h('p', {class: 'muted'}, message),
        h('div', {class: 'dialog-actions'},
          h('button', {class: 'btn btn-secondary', value: 'cancel'}, cancel),
          h('button', {class: 'btn btn-danger', value: 'confirm'}, confirm))));
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'confirm');
      dialog.remove();
    });
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector('button[value="cancel"]').focus();
  });
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = h('textarea', {class: 'sr-only', readonly: true});
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  toast('Skopiowano do schowka.', {tone: 'info'});
}

export function field(label, control, {hint, className = ''} = {}) {
  if (!control.id) control.id = uid();
  const hintNode = hint ? h('p', {class: 'field-hint', id: `${control.id}-hint`}, hint) : null;
  if (hintNode) control.setAttribute('aria-describedby', hintNode.id);
  return h('div', {class: `field ${className}`.trim()}, h('label', {for: control.id}, label), control, hintNode);
}

export const input = (props = {}) => h('input', {class: 'input', ...props});
export const textarea = (props = {}) => h('textarea', {class: 'input', rows: 3, ...props});

// Wybór ilości: − [liczba] +, z ograniczeniem do dostępnego towaru.
export function quantityPicker({value = 1, min = 1, max = Infinity, label = 'Ilość', onChange} = {}) {
  const control = h('input', {class: 'qty-input', type: 'number', inputmode: 'numeric', min, step: 1, value, 'aria-label': label});
  if (Number.isFinite(max)) control.max = max;
  const clamp = number => Math.max(min, Math.min(Number.isFinite(max) ? max : number, number));
  const set = number => {
    control.value = clamp(Number.isFinite(number) ? Math.round(number) : min);
    minus.disabled = Number(control.value) <= min;
    plus.disabled = Number(control.value) >= max;
    onChange?.(Number(control.value));
  };
  const minus = h('button', {type: 'button', class: 'qty-btn', 'aria-label': 'Mniej', onclick: () => set(Number(control.value) - 1)}, icon('minus'));
  const plus = h('button', {type: 'button', class: 'qty-btn', 'aria-label': 'Więcej', onclick: () => set(Number(control.value) + 1)}, icon('plus'));
  control.addEventListener('change', () => set(control.valueAsNumber));
  const node = h('div', {class: 'qty'}, minus, control, plus);
  minus.disabled = value <= min;
  plus.disabled = value >= max;
  return {node, get value() { return Number(control.value); }};
}

export function emptyState({iconName = 'box', title, text, action}) {
  return h('div', {class: 'empty'},
    h('div', {class: 'empty-icon'}, icon(iconName)),
    h('h2', null, title),
    text && h('p', null, text),
    action);
}

export function skeleton() {
  return h('div', {class: 'page', 'aria-busy': 'true', 'aria-label': 'Ładowanie'},
    h('div', {class: 'skeleton skeleton-title'}),
    h('div', {class: 'skeleton-grid'}, [1, 2, 3, 4, 5, 6].map(() => h('div', {class: 'skeleton skeleton-card'}))));
}

export function errorState(error, retry) {
  return h('div', {class: 'page'},
    emptyState({
      iconName: 'alert',
      title: error?.status === 404 ? 'Nie znaleziono' : 'Coś poszło nie tak',
      text: errorMessage(error),
      action: h('div', {class: 'actions-center'},
        retry && error?.status !== 404 && button('Spróbuj ponownie', {variant: 'primary', iconName: 'refresh', onClick: retry}),
        linkButton('Wróć do produktów', '#/')),
    }));
}
