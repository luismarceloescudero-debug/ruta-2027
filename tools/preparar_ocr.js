#!/usr/bin/env node
// Prepara los archivos del OCR del celular (Tesseract, codigo abierto) para que la CI los suba al Worker y se sirvan desde /ocr/ del propio sitio.
// Uso: node tools/preparar_ocr.js [carpeta de salida, por defecto ./ocr]
// Copia de node_modules (versiones fijadas en package.json y package-lock.json):
//   tesseract.js 7.0.0 (Apache-2.0): la libreria y su worker; tesseract.js-core (Apache-2.0): el motor WebAssembly, 3 variantes (la libreria elige segun el celular);
//   @tesseract.js-data/spa (MIT): el idioma español, modelo «best» entero.
// Cada archivo tiene que pesar menos de 5 MB (el limite de /_publicar) y estar en la lista del Worker (`estaticoValido`): hay un test que lo comprueba.
const fs = require("node:fs");
const path = require("node:path");

const raiz = path.join(__dirname, "..");
const salida = path.resolve(process.argv[2] || path.join(raiz, "ocr"));
const aqui = (m) => path.dirname(require.resolve(m + "/package.json", { paths: [raiz] }));
const tess = aqui("tesseract.js"), datos = aqui("@tesseract.js-data/spa");
const core = path.dirname(require.resolve("tesseract.js-core/package.json", { paths: [tess] })); // el motor que trae tesseract.js (puede estar anidado)

const archivos = [
  [path.join(tess, "dist", "tesseract.min.js"), "tesseract.min.js"],
  [path.join(tess, "dist", "worker.min.js"), "worker.min.js"],
  ...["lstm", "simd-lstm", "relaxedsimd-lstm"].map((v) => [path.join(core, `tesseract-core-${v}.wasm.js`), `tesseract-core-${v}.wasm.js`]),
  [path.join(datos, "4.0.0_best_int", "spa.traineddata.gz"), path.join("lang", "spa.traineddata.gz")],
];
fs.rmSync(salida, { recursive: true, force: true });
fs.mkdirSync(path.join(salida, "lang"), { recursive: true });
for (const [origen, destino] of archivos) {
  if (!fs.existsSync(origen)) { console.error("Falta " + origen + ": correr `npm ci` antes."); process.exit(1); }
  fs.copyFileSync(origen, path.join(salida, destino));
}
// Apache-2.0 pide acompañar la licencia al redistribuir: se publica junto con los archivos.
const leer = (d) => { for (const n of ["LICENSE", "LICENSE.md", "LICENSE.txt"]) { const f = path.join(d, n); if (fs.existsSync(f)) return fs.readFileSync(f, "utf8").trim(); } return "(licencia no encontrada en " + path.basename(d) + ")"; };
const ver = (d) => JSON.parse(fs.readFileSync(path.join(d, "package.json"), "utf8")).version;
fs.writeFileSync(path.join(salida, "LICENCIAS.txt"), [
  "Archivos de codigo abierto servidos por Ruta 2027 para leer tickets en el celular.",
  `\n== tesseract.js ${ver(tess)} (Apache License 2.0) ==\n` + leer(tess),
  `\n== tesseract.js-core ${ver(core)} (Apache License 2.0) ==\n` + leer(core),
  `\n== @tesseract.js-data/spa ${ver(datos)} (paquete con licencia MIT) ==\nLos datos de entrenamiento del idioma son los de tessdata_best del proyecto Tesseract (Apache License 2.0): https://github.com/tesseract-ocr/tessdata_best`,
].join("\n") + "\n");
console.log(archivos.length + 1 + " archivos en " + salida + " (" + archivos.length + " + LICENCIAS.txt)");
