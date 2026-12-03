// Sesja użytkownika i komunikacja z API Gateway (ten sam origin, ścieżki /api/...).
const STORAGE_KEY = 'magazyn.session.v1';

export const session = {
  token: '',
  user: null,
  expiresAt: 0,
  get role() { return this.user?.role || ''; },
  get expired() { return !this.expiresAt || this.expiresAt <= Date.now(); },
};

export class ApiError extends Error {
  constructor(status, detail = '', data = null) {
    super(detail || `HTTP ${status}`);
    this.status = status;
    this.detail = detail;
    this.data = data;
  }
}

function readClaims(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part.padEnd(part.length + (4 - part.length % 4) % 4, '=')));
  } catch {
    return {};
  }
}

function persist() {
  try {
    if (session.token) {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({token: session.token, user: session.user, expiresAt: session.expiresAt}));
    } else {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch { /* sessionStorage może być zablokowany; sesja działa wtedy tylko w pamięci */ }
}

// Token przeżywa odświeżenie karty, ale nie jej zamknięcie (sessionStorage).
export function restoreSession() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
    if (saved?.token && saved.user && saved.expiresAt > Date.now()) {
      Object.assign(session, {token: saved.token, user: saved.user, expiresAt: saved.expiresAt});
    } else {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch { /* brak dostępu do sessionStorage */ }
}

export function logout() {
  session.token = '';
  session.user = null;
  session.expiresAt = 0;
  persist();
}

export async function login(email, password) {
  const data = await api('POST', '/api/auth/login', {email, password}, {auth: false});
  const claims = readClaims(data.access_token);
  session.token = data.access_token;
  session.expiresAt = claims.exp ? claims.exp * 1000 : Date.now() + 15 * 60 * 1000;
  try {
    session.user = await api('GET', '/api/auth/me', undefined, {reauth: false});
  } catch (error) {
    logout();
    throw error;
  }
  persist();
  return session.user;
}

let reauthenticate = null;
export function setReauthenticate(handler) {
  reauthenticate = handler;
}

export async function api(method, path, body, {auth = true, reauth = true} = {}) {
  const headers = {Accept: 'application/json'};
  if (auth && session.token) headers.Authorization = `Bearer ${session.token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    throw new ApiError(0, error?.name === 'TimeoutError' ? 'timeout' : 'network');
  }
  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  if (response.ok) return data;
  const detail = typeof data?.detail === 'string' ? data.detail : '';
  // 401 oznacza odrzucenie przed wykonaniem operacji, więc ponowienie po zalogowaniu jest bezpieczne.
  if (response.status === 401 && auth && reauth && reauthenticate && session.user) {
    if (await reauthenticate()) return api(method, path, body, {auth, reauth: false});
  }
  throw new ApiError(response.status, detail, data);
}

const MESSAGES = {
  'Invalid credentials': 'Nieprawidłowy e-mail lub hasło.',
  'User is inactive or missing': 'Konto jest nieaktywne lub zostało usunięte.',
  'Authentication required': 'Sesja wygasła. Zaloguj się ponownie.',
  'Invalid or expired token': 'Sesja wygasła. Zaloguj się ponownie.',
  'Insufficient permissions': 'Twoja rola nie ma uprawnień do tej operacji.',
  'Database unavailable': 'Baza danych usługi jest chwilowo niedostępna.',
  'Order not found': 'Nie znaleziono zamówienia o tym numerze.',
  'Receipt not found': 'Nie znaleziono dostawy.',
  'Shipment not found': 'Nie znaleziono przesyłki.',
  'Stock not found': 'Nie znaleziono pozycji magazynowej.',
  'Stock not found in Inventory': 'Nie znaleziono pozycji magazynowej.',
  'User not found': 'Nie znaleziono konta o tym identyfikatorze.',
  'Email already exists': 'Konto z tym adresem e-mail już istnieje.',
  'Cannot deactivate the last active administrator': 'Nie można dezaktywować ostatniego aktywnego administratora.',
  'Insufficient available stock': 'Brakuje wolnego towaru dla co najmniej jednej pozycji.',
  'Quantity cannot be lower than reserved stock': 'Stan nie może być niższy niż ilość zarezerwowana.',
  'Stock does not cover its reservations': 'Stan nie pokrywa istniejących rezerwacji.',
  'Only NEW receipts can be accepted': 'Zatwierdzić można tylko nowo zarejestrowaną dostawę.',
  'Only ACCEPTED receipts can be posted': 'Na stan można przyjąć tylko zatwierdzoną dostawę.',
  'Only NEW or ACCEPTED receipts can be cancelled': 'Nie można anulować dostawy przyjętej już na stan.',
  'Order already exists': 'Zamówienie o tym numerze już istnieje.',
  'Only NEW or RESERVATION_REJECTED orders can request reservation': 'Rezerwację można zlecić tylko dla nowego lub odrzuconego zamówienia.',
  'Order cannot be reserved in its current state': 'Zamówienia w tym stanie nie można zarezerwować.',
  'Order must be reserved before packing': 'Najpierw zarezerwuj towar dla zamówienia.',
  'Only RESERVED orders can be cancelled before packing': 'Anulować można tylko zarezerwowane, jeszcze niespakowane zamówienie.',
  'Order is not cancelled': 'Zamówienie nie jest anulowane.',
  'Order has no reservation request to synchronize': 'Zamówienie nie ma zlecenia rezerwacji do ponowienia.',
  'Order must be packed before shipping': 'Przesyłkę można utworzyć tylko dla spakowanego zamówienia.',
  'Order must be packed before dispatch': 'Zamówienie nie jest spakowane.',
  'Shipment already exists for this order': 'Dla tego zamówienia istnieje już przesyłka.',
  'Only NEW shipments can become READY': 'Jako gotową można oznaczyć tylko nową przesyłkę.',
  'Only READY shipments can be handed over': 'Kurierowi można wydać tylko przesyłkę gotową do wydania.',
  'Invalid shipment status transition': 'Tej przesyłki nie można już anulować.',
  'Only HANDED_OVER shipments can be synchronized': 'Powiadomienie można ponowić tylko dla wydanej przesyłki.',
  'Inventory Service is unavailable': 'Moduł magazynu jest chwilowo niedostępny.',
  'Outbound Service is unavailable': 'Moduł zamówień jest chwilowo niedostępny.',
  'Inventory Service returned an HTTP error': 'Moduł magazynu zwrócił błąd. Spróbuj ponownie.',
  'Outbound Service returned an HTTP error': 'Moduł zamówień zwrócił błąd. Spróbuj ponownie.',
  'RabbitMQ broker is unavailable': 'Kolejka zdarzeń jest chwilowo niedostępna. Operacja zostanie dokończona po jej przywróceniu.',
  'RabbitMQ broker is unavailable; reservation results remain saved': 'Kolejka zdarzeń jest chwilowo niedostępna. Wynik rezerwacji jest zapisany.',
  'RabbitMQ unavailable; request saved, retry sync-reservation': 'Zlecenie rezerwacji zapisano, ale kolejka zdarzeń jest niedostępna. Ponów je za chwilę.',
  'RabbitMQ unavailable; order cancelled, retry sync-cancellation': 'Zamówienie anulowano, ale zwolnienie rezerwacji czeka na kolejkę zdarzeń. Ponów je za chwilę.',
  'Order has no complete reservation to consume': 'Kolejka wydań zawiera zamówienie bez pełnej rezerwacji. Rozliczenie stanów czeka na interwencję administratora.',
  'Order reservation has already been released': 'Rezerwacja zamówienia została już zwolniona.',
  'Order has no complete reservation to release': 'Zamówienie nie ma rezerwacji do zwolnienia.',
};

const FIELDS = {
  email: 'e-mail', password: 'hasło', role: 'rola', quantity: 'ilość', quantity_received: 'ilość',
  sku: 'kod produktu', target_location: 'lokalizacja', supplier: 'dostawca', items: 'pozycje',
  recipient_name: 'odbiorca', recipient_phone: 'telefon', recipient_address: 'adres',
  destination_address: 'adres dostawy', courier_id: 'przewoźnik', weight_kg: 'waga', order_id: 'numer zamówienia',
};

function validationMessage(details) {
  const first = details[0];
  if (!first) return 'Sprawdź poprawność wprowadzonych danych.';
  const name = [...(first.loc || [])].reverse().find(part => typeof part === 'string' && FIELDS[part]);
  const field = name ? `Pole „${FIELDS[name]}”: ` : '';
  const ctx = first.ctx || {};
  const reason = {
    string_too_short: ctx.min_length ? `wymagane co najmniej ${ctx.min_length} znaków` : 'wartość jest za krótka',
    string_too_long: 'wartość jest za długa',
    greater_than: `wartość musi być większa niż ${ctx.gt}`,
    greater_than_equal: `wartość nie może być mniejsza niż ${ctx.ge}`,
    missing: 'pole jest wymagane',
    value_error: name === 'email' ? 'nieprawidłowy adres e-mail' : 'nieprawidłowa wartość',
    uuid_parsing: 'nieprawidłowy identyfikator',
    too_short: 'dodaj co najmniej jedną pozycję',
  }[first.type] || 'nieprawidłowa wartość';
  return field ? field + reason + '.' : reason.charAt(0).toUpperCase() + reason.slice(1) + '.';
}

export function errorMessage(error) {
  if (!(error instanceof ApiError)) return error?.message || 'Wystąpił nieoczekiwany błąd.';
  if (error.status === 0) {
    return error.detail === 'timeout'
      ? 'Serwer nie odpowiedział na czas. Odśwież dane i sprawdź, czy operacja się wykonała.'
      : 'Brak połączenia z serwerem. Sprawdź, czy system jest uruchomiony.';
  }
  if (error.detail && MESSAGES[error.detail]) return MESSAGES[error.detail];
  if (error.status === 422 && Array.isArray(error.data?.detail)) return validationMessage(error.data.detail);
  return {
    401: 'Sesja wygasła. Zaloguj się ponownie.',
    403: 'Twoja rola nie ma uprawnień do tej operacji.',
    404: 'Nie znaleziono wskazanego rekordu.',
    409: 'Tej operacji nie można wykonać w obecnym stanie.',
    422: 'Sprawdź poprawność wprowadzonych danych.',
    500: 'Wystąpił błąd serwera. Spróbuj ponownie za chwilę.',
    502: 'Jedna z usług zwróciła nieprawidłową odpowiedź. Spróbuj ponownie.',
    503: 'Usługa jest chwilowo niedostępna. Spróbuj ponownie za chwilę.',
    504: 'Usługa nie odpowiedziała na czas. Spróbuj ponownie.',
  }[error.status] || `Nieoczekiwana odpowiedź serwera (HTTP ${error.status}).`;
}
