// Carga de Google Fonts en el navegador para «Escribir carta» (docs/formato-cartas.md §3):
// - Fuentes de los textos: se añade la hoja de estilos de cada variante y se espera a que el navegador
//   descargue los caracteres que se van a dibujar (el canvas no pide las fuentes por su cuenta).
// - Vistas previas del selector: el nombre de cada fuente escrito en ella. Se piden solo esas letras
//   (`text=`), de 15 en 15, y se registran con otro nombre para no mezclarse con la fuente completa.
// No toca `document` al importarse: solo se llama desde el navegador.

import {
  buscarFuente,
  esLocal,
  familiaGoogle,
  fuenteCss,
  generica,
  pesoCercano,
  type VarianteFuente,
} from "./fuentes.ts";

const CSS_API = "https://fonts.googleapis.com/css2";

const hojas = new Map<string, Promise<boolean>>();

/** Añade la hoja de estilos (una sola vez). `false` si no cargó: se podrá volver a intentar. */
function hoja(url: string): Promise<boolean> {
  let promesa = hojas.get(url);
  if (!promesa) {
    promesa = new Promise((resolve) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = url;
      link.onload = () => resolve(true);
      link.onerror = () => {
        hojas.delete(url);
        link.remove();
        resolve(false);
      };
      document.head.append(link);
    });
    hojas.set(url, promesa);
  }
  return promesa;
}

/**
 * Carga una variante con los caracteres de `texto`. `false` si no se pudo (sin conexión con Google
 * Fonts, por ejemplo): el canvas usaría la fuente genérica de respaldo.
 */
export async function cargarVariante(
  v: VarianteFuente,
  texto = "",
): Promise<boolean> {
  if (!esLocal(v)) {
    if (!buscarFuente(v.fuente)) return false;
    const url = `${CSS_API}?family=${familiaGoogle(v)}&display=swap`;
    if (!(await hoja(url))) return false;
  }
  try {
    const caras = await document.fonts.load(fuenteCss(v, 48), `AÁñ${texto}`);
    return caras.length > 0;
  } catch {
    return false;
  }
}

/** Carga varias variantes (sin repetir) y devuelve las fuentes que no se pudieron cargar. */
export async function cargarFuentes(
  variantes: VarianteFuente[],
  texto = "",
): Promise<string[]> {
  const unicas = new Map(
    variantes.map((v) => [`${v.fuente}|${v.peso}|${v.cursiva}`, v]),
  );
  const fallidas = new Set<string>();
  await Promise.all(
    [...unicas.values()].map(async (v) => {
      if (!(await cargarVariante(v, texto))) fallidas.add(v.fuente);
    }),
  );
  return [...fallidas];
}

// --- Vistas previas ---

const PREFIJO_VISTA = "Vista previa · ";
const LOTE = 15;
const pedidas = new Set<string>();
let cola: string[] = [];
let temporizador: ReturnType<typeof setTimeout> | undefined;

/** Familia CSS para escribir el nombre de una fuente en ella (ver pedirVistaPrevia). */
export const familiaVistaPrevia = (familia: string) =>
  `"${PREFIJO_VISTA}${familia}", ${generica(familia)}`;

/** Pide la vista previa de una fuente; se juntan las que se piden seguidas. */
export function pedirVistaPrevia(familia: string): void {
  if (pedidas.has(familia) || !buscarFuente(familia)) return;
  pedidas.add(familia);
  cola.push(familia);
  temporizador ??= setTimeout(() => {
    temporizador = undefined;
    const lote = cola;
    cola = [];
    for (let i = 0; i < lote.length; i += LOTE)
      void cargarVistas(lote.slice(i, i + LOTE));
  }, 50);
}

/** El peso normal (o el más cercano) de una fuente; en cursiva si solo tiene cursiva. */
function varianteVista(familia: string): VarianteFuente {
  const cursiva = buscarFuente(familia)!.pesos.length === 0;
  return {
    fuente: familia,
    cursiva,
    peso: pesoCercano(familia, 400, cursiva)!,
  };
}

/** Las reglas @font-face de una hoja de Google Fonts. */
function reglas(css: string) {
  const caras: {
    familia: string;
    style: string;
    weight: string;
    src: string;
  }[] = [];
  for (const [, bloque] of css.matchAll(/@font-face\s*{([^}]*)}/g)) {
    const familia = /font-family:\s*['"]([^'"]+)['"]/.exec(bloque)?.[1];
    const src = /src:\s*([^;]+);/.exec(bloque)?.[1];
    if (!familia || !src) continue;
    caras.push({
      familia,
      style: /font-style:\s*(\w+)/.exec(bloque)?.[1] ?? "normal",
      weight: /font-weight:\s*([\d ]+)/.exec(bloque)?.[1]?.trim() ?? "400",
      src,
    });
  }
  return caras;
}

async function cargarVistas(familias: string[], reintentar = true) {
  const letras = [...new Set(familias.join(""))].join("");
  const url = `${CSS_API}?${familias
    .map((f) => `family=${familiaGoogle(varianteVista(f))}`)
    .join("&")}&text=${encodeURIComponent(letras)}&display=block`;
  try {
    const respuesta = await fetch(url);
    if (!respuesta.ok) throw new Error(`Google Fonts ${respuesta.status}`);
    await Promise.all(
      reglas(await respuesta.text()).map(async (r) => {
        const cara = new FontFace(PREFIJO_VISTA + r.familia, r.src, {
          style: r.style,
          weight: r.weight,
        });
        await cara.load();
        document.fonts.add(cara);
      }),
    );
  } catch {
    // Si falla el lote entero, se prueba una a una; las que fallen se ven con la letra genérica.
    if (reintentar && familias.length > 1)
      for (const f of familias) void cargarVistas([f], false);
  }
}
