const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");

const { busquedaAloj } = cargar(["busquedaAloj", "AL_FILTRO", "enc", "lugarQ", "PAIS_RE", "norm", "llOk"], {});
const base = { loc: "Merlo, San Luis", ci: "2027-01-01", co: "2027-01-10", pers: 2, precio: 90000, moneda: "ARS" };

test("busquedaAloj: Booking lleva destino con país, fechas, personas y moneda", () => {
  const b = busquedaAloj({ ...base, nivel: 1 }).booking;
  assert.match(b, /^https:\/\/www\.booking\.com\/searchresults\.es\.html\?/);
  assert.match(b, /ss=Merlo%2C%20San%20Luis%2C%20Argentina/);
  assert.match(b, /checkin=2027-01-01&checkout=2027-01-10/);
  assert.match(b, /group_adults=2&no_rooms=1/);
  assert.match(b, /selected_currency=ARS/);
});
test("busquedaAloj: el nivel cambia puntaje, orden y estrellas", () => {
  const e = busquedaAloj({ ...base, nivel: 0 }).booking, q = busquedaAloj({ ...base, nivel: 1 }).booking, c = busquedaAloj({ ...base, nivel: 2 }).booking;
  assert.match(e, /order=price/); assert.match(e, /review_score%3D70/);
  assert.match(q, /order=review_score_and_price/); assert.match(q, /review_score%3D80/);
  assert.match(c, /order=bayesian_review_score/); assert.match(c, /review_score%3D90/); assert.match(c, /class%3D4/);
});
test("busquedaAloj: el tope de precio sale del precio por noche estimado", () => {
  const b = busquedaAloj({ ...base, nivel: 1 }).booking;
  assert.match(b, /price%3DARS-min-117000-1/);
  const a = busquedaAloj({ ...base, nivel: 1 }).airbnb;
  assert.match(a, /price_max=117000/);
});
test("busquedaAloj: sin precio estimado no inventa un tope", () => {
  const r = busquedaAloj({ ...base, precio: 0, nivel: 1 });
  assert.doesNotMatch(r.booking, /price%3D/);
  assert.doesNotMatch(r.airbnb, /price_max/);
});
test("busquedaAloj: en USD no manda tope a Airbnb Argentina (otra moneda)", () => {
  const r = busquedaAloj({ ...base, moneda: "USD", nivel: 1 });
  assert.doesNotMatch(r.airbnb, /price_max/);
  assert.match(r.booking, /price%3DUSD-min-117000-1/);
});
test("busquedaAloj: Airbnb en Confort pide anfitriones destacados y casa entera", () => {
  const a = busquedaAloj({ ...base, nivel: 2 }).airbnb;
  assert.match(a, /superhost=true/);
  assert.match(a, /room_types%5B%5D=Entire%20home%2Fapt/);
});
test("busquedaAloj: no repite el país si el destino ya lo trae", () => {
  const b = busquedaAloj({ ...base, loc: "Pucón, Chile", nivel: 1 }).booking;
  assert.doesNotMatch(b, /Chile%2C%20Argentina/);
});
test("busquedaAloj: describe los filtros aplicados en texto", () => {
  const r = busquedaAloj({ ...base, nivel: 1 });
  assert.match(r.filtros, /8\+/);
  assert.match(r.filtros, /117\.000/);
});
