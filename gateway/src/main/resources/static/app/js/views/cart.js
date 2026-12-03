import {errorMessage} from '../api.js';
import {cart, loadProducts, placeOrder, savedRecipient, shortId, totalUnits} from '../domain.js';
import {busy, count, emptyState, field, h, icon, input, linkButton, quantityPicker, textarea, toast, units} from '../ui.js';
import {productName} from '../catalog.js';
import {productArt, productLabel} from './products.js';

export async function cartView(ctx) {
  ctx.setTitle('Koszyk');
  if (!cart.items().length) {
    return h('div', {class: 'page page-narrow'},
      emptyState({iconName: 'cart', title: 'Koszyk jest pusty', text: 'Dodaj produkty, aby złożyć zamówienie.',
        action: linkButton('Przeglądaj produkty', '#/', {variant: 'primary'})}));
  }
  const products = await loadProducts();
  const available = sku => products.get(sku)?.available ?? 0;
  const list = h('ul', {class: 'cart-list'});
  const summary = h('p', {class: 'cart-summary'});

  function renderList() {
    const items = cart.items();
    if (!items.length) {
      ctx.refresh();
      return;
    }
    summary.replaceChildren(`${count(items.length, 'produkt', 'produkty', 'produktów')} · ${units(totalUnits(items))}`);
    list.replaceChildren(...items.map(item => {
      const stock = available(item.sku);
      const note = stock <= 0
        ? h('p', {class: 'cart-note danger-text'}, icon('alert'), 'Produkt jest teraz niedostępny — usuń go z koszyka.')
        : item.quantity > stock
          ? h('p', {class: 'cart-note danger-text'}, icon('alert'), `Dostępne tylko ${units(stock)} — zmniejsz ilość.`)
          : h('p', {class: 'cart-note muted'}, `Dostępne: ${units(stock)}`);
      const picker = quantityPicker({value: item.quantity, max: Math.max(stock, item.quantity), label: `Ilość: ${productName(item.sku)}`, onChange: value => {
        cart.set(item.sku, value);
        renderList();
      }});
      return h('li', {class: 'cart-item editable'},
        productArt(item.sku, 'product-art-sm'),
        h('div', {class: 'cart-item-text'}, productLabel(item.sku, 'strong'), note),
        picker.node,
        h('button', {type: 'button', class: 'icon-btn', 'aria-label': `Usuń ${productName(item.sku)} z koszyka`, onclick: () => {
          cart.set(item.sku, 0);
          renderList();
        }}, icon('trash')));
    }));
  }
  renderList();

  const saved = savedRecipient();
  const name = input({name: 'recipient_name', autocomplete: 'name', value: saved.recipient_name || ''});
  const phone = input({name: 'recipient_phone', type: 'tel', autocomplete: 'tel', value: saved.recipient_phone || '', placeholder: 'np. 600 100 200'});
  const address = textarea({name: 'recipient_address', autocomplete: 'street-address', value: saved.recipient_address || '', placeholder: 'Ulica i numer, kod pocztowy, miejscowość'});
  const message = h('p', {class: 'form-error', role: 'alert', hidden: true});
  const submit = h('button', {type: 'submit', class: 'btn btn-primary btn-block btn-lg'}, h('span', null, 'Złóż zamówienie'));
  const fail = (text, control) => {
    message.textContent = text;
    message.hidden = false;
    control?.setAttribute('aria-invalid', 'true');
    control?.focus();
  };
  for (const control of [name, phone, address]) control.addEventListener('input', () => control.removeAttribute('aria-invalid'));

  const form = h('form', {class: 'checkout', novalidate: true},
    h('h2', null, 'Dane dostawy'),
    field('Imię i nazwisko lub firma', name),
    field('Telefon', phone),
    field('Adres dostawy', address),
    message, submit,
    h('p', {class: 'muted small'}, 'Po złożeniu zamówienia od razu sprawdzimy dostępność i zarezerwujemy towar.'));

  form.addEventListener('submit', async event => {
    event.preventDefault();
    message.hidden = true;
    const items = cart.items();
    if (!name.value.trim()) return fail('Podaj imię i nazwisko lub nazwę firmy.', name);
    if ((phone.value.match(/\d/g) || []).length < 6) return fail('Podaj numer telefonu (co najmniej 6 cyfr).', phone);
    if (!address.value.trim()) return fail('Podaj adres dostawy.', address);
    if (items.some(item => item.quantity > available(item.sku))) return fail('Niektórych produktów brakuje w takiej ilości. Popraw koszyk.');
    await busy(submit, async () => {
      try {
        const {order, error} = await placeOrder({
          recipient_name: name.value.trim(), recipient_phone: phone.value.trim(), recipient_address: address.value.trim(),
        }, items);
        if (error) toast('Zamówienie zapisaliśmy. Jego status sprawdzisz za chwilę w szczegółach.', {tone: 'warning', title: `Zamówienie #${shortId(order.id)}`});
        else if (order.status === 'RESERVATION_REJECTED') toast('Zamówienie zapisaliśmy, ale w międzyczasie zabrakło towaru.', {tone: 'warning', title: `Zamówienie #${shortId(order.id)}`});
        else toast('Towar jest zarezerwowany, zamówienie przyjęliśmy do realizacji.', {title: 'Dziękujemy za zamówienie!'});
        ctx.navigate(`/orders/${order.id}`);
      } catch (error) {
        fail(errorMessage(error));
      }
    });
  });

  return h('div', {class: 'page'},
    h('header', {class: 'page-head'}, h('div', null, h('h1', null, 'Koszyk'), summary)),
    h('div', {class: 'cart-layout'},
      h('section', {class: 'card', 'aria-label': 'Produkty w koszyku'}, list,
        h('div', {class: 'card-foot'}, linkButton('Dodaj więcej produktów', '#/', {variant: 'ghost', iconName: 'plus'}))),
      h('section', {class: 'card'}, form)));
}
