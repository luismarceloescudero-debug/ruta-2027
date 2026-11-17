import { test } from "node:test";
import assert from "node:assert/strict";
import { destino } from "../src/destino.ts";

const S = "https://ruta-2027.mescudero.workers.dev";
const casos: [string, string][] = [
  [S, "adentro"],
  [S + "/", "adentro"],
  [S + "/api/viaje?id=1", "adentro"],
  [S + "/#/dia/2", "adentro"],
  ["about:blank", "adentro"],
  ["https://www.booking.com/hotel/ar/x.html", "navegador"],
  ["https://www.airbnb.com.ar/rooms/1", "navegador"],
  ["https://www.google.com/maps/place/Salta", "navegador"],
  ["https://ruta-2027.mescudero.workers.dev.malo.com/", "navegador"],
  [S + "/ir?u=https%3A%2F%2Fbooking.com", "navegador"],
  ["mailto:a@b.com", "sistema"],
  ["geo:-24.78,-65.41?q=Salta", "sistema"],
  ["intent://scan/#Intent;scheme=zxing;end", "bloqueado"],
  ["file:///sdcard/x", "bloqueado"],
  ["javascript:alert(1)", "bloqueado"],
  ["https://ruta-2027.mescudero.workers.dev:x@evil.com/", "navegador"],
  ["https://usuario@ruta-2027.mescudero.workers.dev/", "navegador"],
  ["sms:+5492611234567", "sistema"],
  ["tel:+5492611234567", "sistema"],
];
for (const [url, esperado] of casos) {
  test(`${url} -> ${esperado}`, () => assert.equal(destino(url, S), esperado));
}
