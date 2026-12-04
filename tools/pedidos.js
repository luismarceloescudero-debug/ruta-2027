#!/usr/bin/env node
// Al abrir una sesion (PC, terminal, Android o nube) muestra «Pedidos abiertos» de origin/main y las ramas sin mergear,
// para que lo que se pidio en un dispositivo lo vean todos los demas. Solo lee; si no hay red usa la copia local y lo dice.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const MAX = 9000;
function seccionPedidos(md) {
  const i = String(md).search(/^## Pedidos abiertos/m);
  if (i < 0) return "(no hay seccion «Pedidos abiertos» en docs/continuidad.md)";
  const resto = md.slice(i), f = resto.slice(3).search(/^## /m);
  return (f < 0 ? resto : resto.slice(0, f + 3)).trim();
}
function resumen({ md, ramas = [], aviso = "" }) {
  const sec = seccionPedidos(md);
  const r = ["PEDIDOS ABIERTOS (fuente de verdad: origin/main:docs/continuidad.md; leer tambien el ultimo TRASPASO)" + (aviso ? " — " + aviso : ""), "", sec.length > MAX ? sec.slice(0, MAX) + "\n…(recortado: leer docs/continuidad.md)" : sec];
  if (ramas.length) r.push("", "Ramas sin mergear en origin (trabajo a medias de otras sesiones):", ...ramas.slice(0, 20).map((x) => "- " + x));
  return r.join("\n");
}
function git(args, cwd) { return execFileSync("git", args, { cwd, encoding: "utf8", timeout: 15000, stdio: ["ignore", "pipe", "ignore"] }); }
function main() {
  const cwd = path.join(__dirname, "..");
  let aviso = "";
  try { git(["fetch", "-q", "origin"], cwd); } catch { aviso = "sin red: puede estar desactualizado"; }
  let md;
  try { md = git(["show", "origin/main:docs/continuidad.md"], cwd); }
  catch { md = fs.readFileSync(path.join(cwd, "docs", "continuidad.md"), "utf8"); aviso = aviso || "copia local"; }
  let ramas = [];
  try { ramas = git(["for-each-ref", "--no-merged=origin/main", "--format=%(refname:short)", "refs/remotes/origin"], cwd).split("\n").map((x) => x.trim()).filter((x) => x && x !== "origin/HEAD"); } catch {}
  process.stdout.write(resumen({ md, ramas, aviso }) + "\n");
}
if (require.main === module) { try { main(); } catch (e) { process.stdout.write("pedidos.js: no pude leer los pedidos (" + e.message + "). Leer docs/continuidad.md a mano.\n"); } }
module.exports = { seccionPedidos, resumen };
