import { test } from "node:test";
import assert from "node:assert/strict";
import { PESTANAS, jsIrA, cssOcultarNav, parseMensaje, JS_SINCRONIA } from "../src/pestanas.ts";

test("las 5 pestañas, en orden", () => {
  assert.deepEqual(PESTANAS.map((p) => p.id), ["planear", "lugares", "viajes", "tips", "cuentas"]);
  assert.deepEqual(PESTANAS.map((p) => p.titulo), ["Planear", "Lugares", "Viajes", "Tips", "Cuentas"]);
});

test("jsIrA hace click en el botón de la web", () => {
  assert.equal(jsIrA("tips"), `document.querySelector('nav.tabs [data-tab="tips"]')?.click();true;`);
});

test("jsIrA rechaza ids que no son de la lista", () => {
  for (const mal of ["x", "tips\"]');alert(1);//", "", "PLANEAR"]) assert.equal(jsIrA(mal), null);
});

test("cssOcultarNav oculta el nav y se aplica aunque falte head", () => {
  assert.match(cssOcultarNav, /nav\.tabs\{display:none!important\}/);
  assert.match(cssOcultarNav, /--rail:0px!important/);
  assert.match(cssOcultarNav, /\.go\{bottom:16px!important\}\.fab\{bottom:16px!important\}/);
});

test("parseMensaje devuelve el id solo si es válido", () => {
  assert.equal(parseMensaje('{"tab":"viajes"}'), "viajes");
  for (const mal of ['{"tab":"otra"}', "no json", "", "null", '{"tab":1}', "[]"]) assert.equal(parseMensaje(mal), null);
});

test("scripts inyectados nombran nav.tabs y postMessage", () => {
  assert.match(JS_SINCRONIA, /MutationObserver/);
  assert.match(JS_SINCRONIA, /aria-current/);
  assert.match(JS_SINCRONIA, /ReactNativeWebView\.postMessage/);
});

test("la sincronía lee solo la pestaña activa (aria-current=page), no la primera con el atributo", () => {
  assert.ok(JS_SINCRONIA.includes(`button[aria-current="page"]`));
  assert.ok(!JS_SINCRONIA.includes(`button[aria-current]'`));
});
