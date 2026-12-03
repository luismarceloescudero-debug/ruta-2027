const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");

const MALO = `quiero"><img src=x onerror="alert(1)">`;

test("rowHTML no inyecta HTML aunque el estado del lugar venga manipulado", () => {
  const { rowHTML } = cargar(["esc", "safeUrl", "reelUrl", "TIPOS", "ESTADOS", "COLOR", "rowHTML"]);
  const html = rowHTML({ id: "p1", nombre: "X", tipo: "tip", estado: MALO });
  assert.doesNotMatch(html, /<img|onerror/);
  assert.match(html, /Quiero ir/);
});

test("respaldoValidar normaliza el estado de un archivo importado", () => {
  const { respaldoValidar } = cargar(["esc", "safeUrl", "TIPOS", "ESTADOS", "respaldoValidar"]);
  const [d] = respaldoValidar([{ kind: "place", id: "p1", estado: MALO, link: "" }]);
  assert.equal(d.estado, "quiero");
});
