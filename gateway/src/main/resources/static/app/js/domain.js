// Logika sklepu: statusy zamówień w języku klienta, koszyk, historia zamówień i składanie zamówienia.
import {api, session} from './api.js';
import {badge} from './ui.js';

export const CAN_ORDER = ['ADMIN', 'WAREHOUSE'];

export const ORDER_STATUS = {
  NEW: {label: 'Przyjęte', tone: 'neutral', icon: 'clock', text: 'Zamówienie zostało przyjęte i czeka na sprawdzenie dostępności.'},
  RESERVATION_PENDING: {label: 'Sprawdzamy dostępność', tone: 'warning', icon: 'clock', text: 'Sprawdzamy, czy wszystkie produkty są dostępne. Zwykle trwa to chwilę.'},
  RESERVATION_REJECTED: {label: 'Brak towaru', tone: 'danger', icon: 'alert', text: 'Nie mamy teraz wszystkich produktów z tego zamówienia, więc nie zostało zrealizowane. Możesz spróbować ponownie później.'},
  RESERVED: {label: 'W realizacji', tone: 'info', icon: 'package', text: 'Towar jest zarezerwowany. Kompletujemy i pakujemy Twoje zamówienie.'},
  PACKED: {label: 'Spakowane', tone: 'violet', icon: 'package', text: 'Paczka jest gotowa i czeka na odbiór przez kuriera.'},
  SHIPPED: {label: 'Wysłane', tone: 'success', icon: 'truck', text: 'Paczka została przekazana kurierowi i jest w drodze.'},
  CANCELLED: {label: 'Anulowane', tone: 'muted', icon: 'x', text: 'Zamówienie zostało anulowane.'},
};
export const STEPS = ['Przyjęte', 'W realizacji', 'Spakowane', 'Wysłane'];
export const stepIndex = status => ({RESERVED: 1, PACKED: 2, SHIPPED: 3}[status] ?? 0);

export function statusBadge(status) {
  const entry = ORDER_STATUS[status] || {label: status, tone: 'neutral'};
  return badge(entry.label, entry.tone);
}

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const shortId = id => String(id || '').slice(0, 8).toUpperCase();
export const totalUnits = items => (items || []).reduce((sum, item) => sum + item.quantity, 0);
export const compareText = (a, b) => String(a).localeCompare(String(b), 'pl', {numeric: true, sensitivity: 'base'});

// Katalog = stany magazynowe zsumowane po produkcie; dostępne = na stanie minus rezerwacje.
export async function loadProducts() {
  const stocks = await api('GET', '/api/stocks');
  const products = new Map();
  for (const stock of stocks) {
    const reserved = (stock.reservations || []).reduce((sum, item) => sum + item.quantity, 0);
    const product = products.get(stock.sku) || {sku: stock.sku, available: 0};
    product.available += Math.max(0, stock.quantity - reserved);
    products.set(stock.sku, product);
  }
  return products;
}

// Koszyk, historia i dane dostawy są zapisywane w przeglądarce, osobno dla każdego konta.
const key = kind => `magazyn.shop.${kind}.${session.user?.id || 'anon'}`;
function read(kind, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key(kind)) || 'null');
    return value ?? fallback;
  } catch {
    return fallback;
  }
}
function write(kind, value) {
  try {
    localStorage.setItem(key(kind), JSON.stringify(value));
  } catch { /* przeglądarka bez localStorage: koszyk działa do odświeżenia strony */ }
}

let memoryCart = null;
export const cart = {
  items() {
    const items = memoryCart ?? read('cart', []);
    return Array.isArray(items) ? items : [];
  },
  count() {
    return totalUnits(this.items());
  },
  quantityOf(sku) {
    return this.items().find(item => item.sku === sku)?.quantity || 0;
  },
  set(sku, quantity) {
    const items = this.items();
    const index = items.findIndex(item => item.sku === sku);
    if (quantity <= 0 && index >= 0) items.splice(index, 1);
    else if (index >= 0) items[index] = {sku, quantity};
    else if (quantity > 0) items.push({sku, quantity});
    this.save(items);
  },
  add(sku, quantity) {
    this.set(sku, this.quantityOf(sku) + quantity);
  },
  clear() {
    this.save([]);
  },
  save(items) {
    memoryCart = items;
    write('cart', items);
    window.dispatchEvent(new CustomEvent('cart-change'));
  },
  reset() {
    memoryCart = null;
  },
};

export const myOrders = () => {
  const orders = read('orders', []);
  return Array.isArray(orders) ? orders : [];
};
function rememberOrder(id) {
  write('orders', [{id, placedAt: new Date().toISOString()}, ...myOrders().filter(item => item.id !== id)].slice(0, 200));
}
export function forgetOrder(id) {
  write('orders', myOrders().filter(item => item.id !== id));
}
export const savedRecipient = () => read('recipient', {});

const RESERVATION_REQUESTS = '/api/reservations/consume-events?limit=200';
const RESERVATION_RESULTS = '/api/orders/consume-reservation-events?limit=200';
const CANCELLATIONS = '/api/reservations/consume-cancellation-events?limit=200';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/*
 * Rezerwacja przechodzi przez RabbitMQ, a mikroserwisy nie mają konsumentów w tle.
 * Po zleceniu rezerwacji aplikacja sama odbiera zlecenie w Inventory i wynik w Outbound,
 * żeby klient od razu zobaczył, czy towar jest dostępny.
 */
export async function checkReservation(orderId) {
  let order = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt) await sleep(600 * attempt);
    await api('POST', RESERVATION_REQUESTS);
    await api('POST', RESERVATION_RESULTS);
    order = await api('GET', `/api/orders/${orderId}`);
    if (order.status !== 'RESERVATION_PENDING') break;
    if (order.reservation_notification_pending) await api('POST', `/api/orders/${orderId}/sync-reservation`);
  }
  return order;
}

export async function reserveOrder(orderId) {
  await api('POST', `/api/orders/${orderId}/reserve`);
  return checkReservation(orderId);
}

export async function placeOrder(recipient, items) {
  const order = await api('POST', '/api/orders', {...recipient, items});
  rememberOrder(order.id);
  write('recipient', recipient);
  cart.clear();
  try {
    return {order: await reserveOrder(order.id), error: null};
  } catch (error) {
    return {order, error};
  }
}

export async function cancelOrder(orderId) {
  await api('POST', `/api/orders/${orderId}/cancel`);
  try {
    await api('POST', CANCELLATIONS);
  } catch { /* zwolnienie rezerwacji dokończy się przy kolejnym odbiorze kolejki */ }
}
