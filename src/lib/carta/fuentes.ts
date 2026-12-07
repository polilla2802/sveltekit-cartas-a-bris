// Fuentes de los textos de las cartas: el catálogo de Google Fonts (docs/formato-cartas.md §3). Lo
// usan el servidor (para validar la fuente de cada texto) y el navegador (para elegirla y cargarla),
// así que no importa nada de ninguno de los dos. El catálogo se actualiza con `npm run fonts:update`.

import catalogo from "./fuentes-google.json";

export type CategoriaFuente =
  "sans-serif" | "serif" | "display" | "handwriting" | "monospace";

export interface FuenteGoogle {
  familia: string;
  categoria: CategoriaFuente;
  /** Pesos que tiene sin cursiva (100–900). */
  pesos: number[];
  /** Pesos que tiene en cursiva. */
  pesosCursiva: number[];
}

/** Familia, peso y cursiva: lo que hay que cargar para dibujar un texto. */
export interface VarianteFuente {
  fuente: string;
  peso: number;
  cursiva: boolean;
}

const cifras = (pesos: string) => [...pesos].map((c) => Number(c) * 100);

/** Todas las fuentes del catálogo, de la más popular a la menos. */
export const FUENTES_GOOGLE: FuenteGoogle[] = (
  catalogo.fuentes as [string, CategoriaFuente, string, string][]
).map(([familia, categoria, pesos, cursiva]) => ({
  familia,
  categoria,
  pesos: cifras(pesos),
  pesosCursiva: cifras(cursiva),
}));

/** Fecha (YYYY-MM-DD) en que se generó el catálogo. */
export const CATALOGO_ACTUALIZADO: string = catalogo.actualizado;

const porFamilia = new Map(FUENTES_GOOGLE.map((f) => [f.familia, f]));

export const buscarFuente = (familia: string): FuenteGoogle | undefined =>
  porFamilia.get(familia);

export const CATEGORIAS: Record<CategoriaFuente, string> = {
  handwriting: "Manuscritas",
  serif: "Serif",
  "sans-serif": "Sans serif",
  display: "Decorativas",
  monospace: "Monoespaciadas",
};

/** Las que se proponen primero: las del formato y otras que quedan bien en una carta. */
export const RECOMENDADAS = [
  "Dancing Script",
  "Patrick Hand",
  "Lora",
  "Great Vibes",
  "Caveat",
  "Pacifico",
  "Sacramento",
  "Parisienne",
  "Allura",
  "Satisfy",
  "Alex Brush",
  "Pinyon Script",
  "Homemade Apple",
  "Indie Flower",
  "Shadows Into Light",
  "Amatic SC",
  "Kalam",
  "Courgette",
  "Playfair Display",
  "Cormorant Garamond",
  "EB Garamond",
  "Libre Baskerville",
  "Merriweather",
  "Montserrat",
  "Quicksand",
  "Nunito",
  "Josefin Sans",
  "Cinzel",
  "Abril Fatface",
  "Lobster",
];

export const NOMBRE_PESO: Record<number, string> = {
  100: "Finísima",
  200: "Extrafina",
  300: "Fina",
  400: "Normal",
  500: "Media",
  600: "Seminegrita",
  700: "Negrita",
  800: "Extranegrita",
  900: "Ultranegrita",
};

/** Pesos de una fuente con o sin cursiva ([] si no está en el catálogo). */
export function pesosDe(familia: string, cursiva: boolean): number[] {
  const fuente = buscarFuente(familia);
  if (!fuente) return [];
  return cursiva ? fuente.pesosCursiva : fuente.pesos;
}

/** El peso que tiene la fuente más cercano a `peso` (a igual distancia, el más grueso). */
export function pesoCercano(
  familia: string,
  peso: number,
  cursiva: boolean,
): number | null {
  const pesos = pesosDe(familia, cursiva);
  if (pesos.length === 0) return null;
  return pesos.reduce((mejor, p) => {
    const d = Math.abs(p - peso) - Math.abs(mejor - peso);
    return d < 0 || (d === 0 && p > mejor) ? p : mejor;
  });
}

/**
 * Ajusta una variante a lo que tiene su fuente: quita la cursiva si no la tiene (o la pone si solo
 * existe en cursiva) y pasa el peso al más cercano. `null` si la fuente no está en el catálogo.
 */
export function varianteDisponible(v: VarianteFuente): VarianteFuente | null {
  const fuente = buscarFuente(v.fuente);
  if (!fuente) return null;
  let cursiva = v.cursiva;
  if (cursiva && fuente.pesosCursiva.length === 0) cursiva = false;
  if (!cursiva && fuente.pesos.length === 0) cursiva = true;
  return {
    fuente: v.fuente,
    peso: pesoCercano(v.fuente, v.peso, cursiva)!,
    cursiva,
  };
}

const GENERICA: Record<CategoriaFuente, string> = {
  handwriting: "cursive",
  serif: "serif",
  monospace: "monospace",
  display: "sans-serif",
  "sans-serif": "sans-serif",
};

/** Familia genérica de respaldo de una fuente (`cursive` para las manuscritas…). */
export function generica(familia: string): string {
  const categoria = buscarFuente(familia)?.categoria;
  return categoria ? GENERICA[categoria] : "sans-serif";
}

/** Familia CSS con su genérica de respaldo: `"Great Vibes", cursive`. */
export const familiaCss = (familia: string) =>
  `"${familia}", ${generica(familia)}`;

/** Fuente en formato CSS, como la usa el canvas: `italic 700 112px "Dancing Script", cursive`. */
export const fuenteCss = (v: VarianteFuente, size: number) =>
  `${v.cursiva ? "italic " : ""}${v.peso} ${size}px ${familiaCss(v.fuente)}`;

/** Parámetro `family` de la API de Google Fonts: `Great+Vibes:ital,wght@0,400`. */
export const familiaGoogle = (v: VarianteFuente) =>
  `${encodeURIComponent(v.fuente).replace(/%20/g, "+")}:ital,wght@${v.cursiva ? 1 : 0},${v.peso}`;

/** Variantes que la app sirve desde static/fonts (ver app.css): no hace falta pedirlas a Google. */
const LOCALES: Record<string, { normal: number[]; cursiva: number[] }> = {
  "Dancing Script": { normal: [700], cursiva: [] },
  "Patrick Hand": { normal: [400], cursiva: [] },
  Lora: { normal: [400, 500, 600, 700], cursiva: [400, 500, 600, 700] },
};

export function esLocal(v: VarianteFuente): boolean {
  const local = LOCALES[v.fuente];
  return !!local && (v.cursiva ? local.cursiva : local.normal).includes(v.peso);
}
