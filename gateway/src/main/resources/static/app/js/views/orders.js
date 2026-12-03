import {api} from '../api.js';
import {
  ORDER_STATUS, STEPS, UUID_PATTERN, cancelOrder, checkReservation, forgetOrder, myOrders, reserveOrder, shortId, statusBadge,
  stepIndex, totalUnits,
} from '../domain.js';
import {
  button, confirmDialog, copyText, count, dateTime, emptyState, h, icon, input, linkButton, runAction, toast, units,
} from '../ui.js';
import {productArt, productLabel} from './products.js';

function trackForm(ctx) {
  const number = input({id: 'track-number', name: 'order_number', placeholder: 'Wklej numer zamówienia', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Numer zamówienia'});
  const message = h('p', {class: 'form-error', role: 'alert', hidden: true});
  const form = h('form', {class: 'track', novalidate: true},
    h('label', {class: 'track-label', for: 'track-number'}, 'Masz numer zamówienia? Sprawdź jego status.'),
    h('div', {class: 'track-row'}, number, h('button', {type: 'submit', class: 'btn btn-secondary'}, h('span', null, 'Sprawdź'))),
    message);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const id = number.value.trim().toLowerCase();
    if (!UUID_PATTERN.test(id)) {
      message.textContent = 'Wklej pełny numer zamówienia (36 znaków), np. z potwierdzenia zamówienia.';
      message.hidden = false;
      number.focus();
      return;
    }
    ctx.navigate(`/orders/${id}`);
  });
  return form;
}

export async function ordersView(ctx) {
  ctx.setTitle('Moje zamówienia');
  const entries = myOrders();
  const results = await Promise.all(entries.map(async entry => {
    try {
      return {entry, order: await api('GET', `/api/orders/${entry.id}`)};
    } catch (error) {
      return {entry, error};
    }
  }));

  const list = results.length
    ? h('ul', {class: 'order-list'}, results.map(({entry, order}) => h('li', null, order
      ? h('a', {class: 'order-row', href: `#/orders/${order.id}`},
        h('div', {class: 'order-row-main'},
          h('strong', null, `Zamówienie #${shortId(order.id)}`),
          h('span', {class: 'muted small'}, `${dateTime(entry.placedAt)} · ${count(order.items.length, 'produkt', 'produkty', 'produktów')} · ${units(totalUnits(order.items))}`)),
        statusBadge(order.status),
        icon('next', 'chevron'))
      : h('div', {class: 'order-row is-error'},
        h('div', {class: 'order-row-main'},
          h('strong', null, `Zamówienie #${shortId(entry.id)}`),
          h('span', {class: 'muted small'}, 'Nie udało się pobrać statusu.')),
        button('Usuń z listy', {variant: 'ghost', size: 'sm', onClick: () => {
          forgetOrder(entry.id);
          ctx.refresh();
        }})))))
    : emptyState({iconName: 'orders', title: 'Nie masz jeszcze zamówień', text: 'Zamówienia złożone na tym urządzeniu pojawią się tutaj.',
      action: linkButton('Przeglądaj produkty', '#/', {variant: 'primary'})});

  return h('div', {class: 'page page-narrow'},
    h('header', {class: 'page-head'}, h('div', null, h('h1', null, 'Moje zamówienia'))),
    list,
    h('section', {class: 'card card-pad'}, trackForm(ctx)));
}

function progress(order) {
  const done = stepIndex(order.status);
  return h('ol', {class: 'progress'}, STEPS.map((label, index) =>
    h('li', {class: index <= done ? 'is-done' : '', 'aria-current': index === done ? 'step' : null},
      h('span', {class: 'progress-dot'}, index <= done ? icon('check') : null),
      h('span', {class: 'progress-label'}, label))));
}

export async function orderView(ctx) {
  const id = ctx.params[0].toLowerCase();
  ctx.setTitle(`Zamówienie #${shortId(id)}`);
  let order = await api('GET', `/api/orders/${id}`);
  if (order.status === 'RESERVATION_PENDING') {
    try { order = await checkReservation(id); } catch { /* pokażemy ostatni znany status */ }
  }
  const info = ORDER_STATUS[order.status] || {label: order.status, tone: 'neutral', icon: 'info', text: ''};
  const placedAt = myOrders().find(entry => entry.id === id)?.placedAt;

  const actions = [];
  if (order.status === 'RESERVED') {
    actions.push(button('Anuluj zamówienie', {variant: 'danger-ghost', onClick: async event => {
      const target = event.currentTarget;
      if (!await confirmDialog({title: 'Anulować zamówienie?', message: 'Zarezerwowany towar wróci do sprzedaży. Tej operacji nie można cofnąć.', confirm: 'Anuluj zamówienie', cancel: 'Nie, zostaw'})) return;
      await runAction(target, async () => {
        try {
          await cancelOrder(id);
          toast('Zamówienie zostało anulowane.');
        } finally {
          ctx.refresh();
        }
      }, 'Nie udało się anulować zamówienia');
    }}));
  } else if (['RESERVATION_REJECTED', 'NEW'].includes(order.status)) {
    actions.push(button('Spróbuj ponownie', {variant: 'primary', iconName: 'refresh', onClick: event => runAction(event.currentTarget, async () => {
      try {
        const result = await reserveOrder(id);
        if (result.status === 'RESERVED') toast('Towar jest zarezerwowany, zamówienie przyjęliśmy do realizacji.');
        else if (result.status === 'RESERVATION_REJECTED') toast('Nadal brakuje części produktów.', {tone: 'warning'});
      } finally {
        ctx.refresh();
      }
    })}));
  } else if (!['SHIPPED', 'CANCELLED'].includes(order.status)) {
    actions.push(button('Odśwież status', {variant: 'ghost', iconName: 'refresh', onClick: () => ctx.refresh()}));
  }

  const ended = ['RESERVATION_REJECTED', 'CANCELLED'].includes(order.status);
  return h('div', {class: 'page page-narrow'},
    h('a', {class: 'back-link', href: '#/orders'}, icon('back'), 'Moje zamówienia'),
    h('header', {class: 'page-head'},
      h('div', null,
        h('h1', null, `Zamówienie #${shortId(order.id)}`),
        placedAt && h('p', {class: 'muted'}, `Złożone ${dateTime(placedAt)}`))),
    h('section', {class: `status-card tone-${info.tone}`},
      h('div', {class: 'status-head'},
        h('span', {class: 'status-icon'}, icon(info.icon)),
        h('div', null, h('h2', null, info.label), h('p', null, info.text))),
      !ended && progress(order),
      actions.length > 0 && h('div', {class: 'status-actions'}, actions),
      order.status === 'RESERVED' && h('p', {class: 'muted small'}, 'Zamówienie możesz anulować, dopóki nie zostanie spakowane.')),
    h('section', {class: 'card'},
      h('h2', {class: 'card-title'}, 'Produkty'),
      h('ul', {class: 'cart-list'}, order.items.map(item => h('li', {class: 'cart-item'},
        productArt(item.sku, 'product-art-sm'),
        h('div', {class: 'cart-item-text'}, productLabel(item.sku, 'strong')),
        h('span', {class: 'item-qty'}, units(item.quantity)))))),
    h('section', {class: 'card card-pad'},
      h('h2', {class: 'card-title flush'}, 'Dostawa'),
      h('p', {class: 'delivery'}, h('strong', null, order.recipient_name), h('br'), order.recipient_phone, h('br'),
        h('span', {class: 'pre-line'}, order.recipient_address))),
    h('section', {class: 'card card-pad order-number'},
      h('div', null, h('h2', {class: 'card-title flush'}, 'Numer zamówienia'), h('p', {class: 'mono'}, order.id)),
      button('Kopiuj', {variant: 'ghost', size: 'sm', iconName: 'copy', onClick: () => copyText(order.id)})));
}
