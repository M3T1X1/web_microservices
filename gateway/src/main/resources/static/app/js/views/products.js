import {productName} from '../catalog.js';
import {cart, compareText, loadProducts} from '../domain.js';
import {badge, button, emptyState, h, icon, input, linkButton, quantityPicker, units} from '../ui.js';

// Stały kolor ilustracji produktu wyliczony z kodu SKU.
export function productArt(sku, className = '') {
  let hash = 0;
  for (const char of sku) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return h('div', {class: `product-art art-${hash % 6} ${className}`.trim(), 'aria-hidden': 'true'}, icon('box'));
}

// Nazwa produktu dla klienta i jego kod SKU jako drobny dopisek.
export function productLabel(sku, tag = 'h2') {
  return h('div', {class: 'product-label'},
    h(tag, {class: 'product-name'}, productName(sku)),
    h('span', {class: 'product-code', title: sku}, `Kod: ${sku}`));
}

function productCard(product) {
  const inCart = cart.quantityOf(product.sku);
  const left = product.available - inCart;
  let picker = null;
  const node = h('article', {class: `product${product.available <= 0 ? ' is-unavailable' : ''}`});
  const rerender = () => node.replaceWith(productCard(product));
  const actions = h('div', {class: 'product-actions'});
  if (left > 0) {
    picker = quantityPicker({max: left, label: `Ilość: ${productName(product.sku)}`});
    actions.append(picker.node, button('Do koszyka', {variant: 'primary', onClick: () => {
      cart.add(product.sku, picker.value);
      rerender();
    }}));
  } else if (inCart) {
    actions.append(linkButton('Przejdź do koszyka', '#/cart', {iconName: 'cart'}));
  } else {
    actions.append(h('p', {class: 'muted small'}, 'Chwilowo niedostępny'));
  }
  node.append(
    productArt(product.sku),
    h('div', {class: 'product-body'},
      productLabel(product.sku),
      product.available > 0 ? badge(`Dostępne: ${units(product.available)}`, 'success') : badge('Niedostępny', 'muted'),
      inCart > 0 && h('p', {class: 'in-cart'}, icon('check'), `W koszyku: ${units(inCart)}`)),
    actions);
  return node;
}

export async function productsView(ctx) {
  ctx.setTitle('Produkty');
  const products = [...(await loadProducts()).values()]
    .sort((a, b) => Number(b.available > 0) - Number(a.available > 0) || compareText(productName(a.sku), productName(b.sku)));
  let query = ctx.query.get('q') || '';
  const grid = h('div', {class: 'products'});
  const search = input({type: 'search', value: query, placeholder: 'Szukaj produktu', 'aria-label': 'Szukaj produktu', autocomplete: 'off', spellcheck: 'false'});

  function render() {
    history.replaceState(null, '', query ? `#/?q=${encodeURIComponent(query)}` : '#/');
    const needle = query.toLocaleLowerCase('pl');
    const visible = products.filter(product => `${productName(product.sku)} ${product.sku}`.toLocaleLowerCase('pl').includes(needle));
    if (!products.length) {
      grid.replaceChildren(emptyState({title: 'Oferta jest jeszcze pusta', text: 'Produkty pojawią się, gdy magazyn przyjmie pierwszą dostawę.'}));
    } else if (!visible.length) {
      grid.replaceChildren(emptyState({iconName: 'search', title: 'Nic nie znaleźliśmy', text: `Brak produktów pasujących do „${query}”.`}));
    } else {
      grid.replaceChildren(...visible.map(productCard));
    }
  }
  search.addEventListener('input', () => {
    query = search.value.trim();
    render();
  });
  render();

  return h('div', {class: 'page'},
    h('header', {class: 'page-head'},
      h('div', null,
        h('h1', null, 'Produkty'),
        h('p', {class: 'muted'}, 'Wybierz produkty i ilość, a potem złóż zamówienie w koszyku.')),
      h('label', {class: 'search'}, icon('search'), search)),
    grid);
}
