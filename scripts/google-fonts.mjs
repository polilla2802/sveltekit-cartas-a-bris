#!/usr/bin/env node
// Actualiza el catálogo de Google Fonts que ofrece «Escribir carta» para sus textos:
// src/lib/carta/fuentes-google.json (lo leen src/lib/carta/fuentes.ts y el servidor, que valida la
// fuente de cada texto).
//
// Uso:
//   npm run fonts:update
//
// Lee la lista pública que usa fonts.google.com (no necesita clave) y guarda, de cada familia con
// alfabeto latino, su categoría y sus pesos con y sin cursiva, de la más popular a la menos. Se quedan
// fuera las Noto de otros alfabetos (Noto Sans JP…), las de color, las de símbolos y los pesos que no
// son múltiplos de 100.

import { writeFile } from "node:fs/promises";

const ORIGEN = "https://fonts.google.com/metadata/fonts";
const DESTINO = new URL(
  "../src/lib/carta/fuentes-google.json",
  import.meta.url,
);

const CATEGORIAS = {
  "Sans Serif": "sans-serif",
  Serif: "serif",
  Display: "display",
  Handwriting: "handwriting",
  Monospace: "monospace",
};
const SIMBOLOS = /Symbols|Math|Music|Emoji|Braille|Notation|Icons/;

function fail(message) {
  console.error(message);
  process.exit(1);
}

let response;
try {
  response = await fetch(ORIGEN, { signal: AbortSignal.timeout(30_000) });
} catch (err) {
  fail(`No se pudo leer ${ORIGEN}: ${err.message}`);
}
if (!response.ok) fail(`${ORIGEN} respondió ${response.status}`);
// Por si la respuesta lleva el prefijo anti-XSSI de Google: )]}'
const data = JSON.parse((await response.text()).replace(/^\)\]\}'\s*/, ""));
if (!Array.isArray(data.familyMetadataList))
  fail("La respuesta no tiene familyMetadataList: ¿cambió el formato?");

/** Pesos de una familia como cifras ("4567" = 400, 500, 600 y 700). */
const pesos = (familia, cursiva) =>
  Object.keys(familia.fonts)
    .filter((variante) => variante.endsWith("i") === cursiva)
    .map((variante) => parseInt(variante, 10))
    .filter((peso) => peso >= 100 && peso <= 900 && peso % 100 === 0)
    .sort((a, b) => a - b)
    .map((peso) => peso / 100)
    .join("");

const fuentes = data.familyMetadataList
  .filter(
    (f) =>
      f.subsets.includes("latin") &&
      !(f.isNoto && f.primaryScript && f.primaryScript !== "Latn") &&
      !(f.colorCapabilities ?? []).length &&
      !SIMBOLOS.test(f.family) &&
      CATEGORIAS[f.category],
  )
  .sort((a, b) => a.popularity - b.popularity)
  .map((f) => [
    f.family,
    CATEGORIAS[f.category],
    pesos(f, false),
    pesos(f, true),
  ])
  .filter(([, , normal, cursiva]) => normal || cursiva);

if (fuentes.length < 500)
  fail(`Solo hay ${fuentes.length} fuentes: no se sobrescribe el catálogo`);

const hoy = new Date().toISOString().slice(0, 10);
const json = [
  "{",
  `  "origen": ${JSON.stringify(ORIGEN)},`,
  `  "actualizado": "${hoy}",`,
  `  "formato": "[familia, categoría, pesos sin cursiva, pesos en cursiva]; cada cifra es un peso (4 = 400)",`,
  '  "fuentes": [',
  fuentes.map((f) => `    ${JSON.stringify(f)}`).join(",\n"),
  "  ]",
  "}",
  "",
].join("\n");
await writeFile(DESTINO, json);
console.error(`${fuentes.length} fuentes guardadas en ${DESTINO.pathname}`);
