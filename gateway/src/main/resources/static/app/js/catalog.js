// Nazwy produktów dla klienta. Backend zna tylko kody SKU, więc nazwę nadaje frontend:
// najpierw ze stałych przypisań w NAMES, a dla pozostałych kodów wylicza ją z kodu SKU
// (ten sam kod zawsze daje tę samą nazwę, także dla nowych produktów).

// Stałe nazwy dla wybranych kodów, np. 'SKU-001': 'Kubek ceramiczny 300 ml, biel'.
const NAMES = {};

const PRODUCTS = [
  ['Kubek ceramiczny', ['300 ml', '400 ml']],
  ['Kubek termiczny', ['350 ml', '500 ml']],
  ['Butelka na wodę', ['500 ml', '750 ml']],
  ['Termos stalowy', ['0,5 l', '1 l']],
  ['Lampka biurkowa LED', ['']],
  ['Plecak miejski', ['20 l', '28 l']],
  ['Torba na laptopa', ['14"', '15,6"']],
  ['Poduszka dekoracyjna', ['40×40 cm', '50×50 cm']],
  ['Koc polarowy', ['130×170 cm', '150×200 cm']],
  ['Ręcznik kąpielowy', ['50×100 cm', '70×140 cm']],
  ['Notes w kratkę', ['A5', 'A4']],
  ['Zestaw długopisów', ['5 szt.', '10 szt.']],
  ['Organizer na biurko', ['']],
  ['Podkładka pod mysz', ['M', 'XL']],
  ['Mysz bezprzewodowa', ['']],
  ['Klawiatura bezprzewodowa', ['']],
  ['Słuchawki nauszne', ['']],
  ['Głośnik Bluetooth', ['mini', '20 W']],
  ['Powerbank', ['10 000 mAh', '20 000 mAh']],
  ['Kabel USB-C', ['1 m', '2 m']],
  ['Ładowarka sieciowa', ['20 W', '65 W']],
  ['Pojemnik na żywność', ['0,8 l', '1,5 l']],
  ['Deska do krojenia', ['30×20 cm', '40×28 cm']],
  ['Patelnia nieprzywierająca', ['24 cm', '28 cm']],
  ['Garnek stalowy', ['2 l', '4 l']],
  ['Czajnik elektryczny', ['1,7 l']],
  ['Świeca zapachowa', ['200 g']],
  ['Doniczka ceramiczna', ['12 cm', '18 cm']],
  ['Ramka na zdjęcia', ['13×18 cm', '21×30 cm']],
  ['Zegar ścienny', ['30 cm']],
  ['Parasol składany', ['']],
  ['Rękawiczki zimowe', ['S/M', 'L/XL']],
  ['Czapka z dzianiny', ['']],
  ['Szalik wełniany', ['']],
  ['Skarpety bawełniane', ['3 pary', '5 par']],
  ['Fartuch kuchenny', ['']],
  ['Mata do jogi', ['4 mm', '6 mm']],
  ['Bidon sportowy', ['600 ml']],
  ['Lunchbox', ['1 l']],
  ['Kosz na pranie', ['40 l', '60 l']],
  ['Pled bawełniany', ['130×170 cm']],
  ['Torba na zakupy', ['']],
];

// Kolory w formie rzeczowników („…, grafit”), żeby nie odmieniać ich przez rodzaje.
const COLORS = ['biel', 'czerń', 'grafit', 'beż', 'krem', 'granat', 'błękit', 'butelkowa zieleń', 'oliwka',
  'mięta', 'musztarda', 'terakota', 'czerwień', 'bordo', 'róż', 'lawenda', 'piasek'];

function hash(text) {
  let value = 0x811c9dc5;
  for (const char of text) {
    value ^= char.codePointAt(0);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value;
}

const cache = new Map();
export function productName(sku) {
  if (NAMES[sku]) return NAMES[sku];
  if (!cache.has(sku)) {
    const [name, variants] = PRODUCTS[hash(`produkt:${sku}`) % PRODUCTS.length];
    const variant = variants[hash(`wariant:${sku}`) % variants.length];
    const color = COLORS[hash(`kolor:${sku}`) % COLORS.length];
    cache.set(sku, `${name}${variant ? ' ' + variant : ''}, ${color}`);
  }
  return cache.get(sku);
}
