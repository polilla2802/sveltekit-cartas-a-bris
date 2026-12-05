// Formato estándar de cartas (docs/formato-cartas.md): medidas, tipos y validación del contenido.
// Lo usan el servidor (validación) y el navegador (maquetación y editor), así que no importa nada
// de ninguno de los dos.

/** Lienzo de diseño: 9:16. Todas las medidas de este archivo son px sobre 1080 × 1920. */
export const CARTA_WIDTH = 1080;
export const CARTA_HEIGHT = 1920;

export const MARGEN_LATERAL = 80;
export const ZONA_SUPERIOR = 160;
export const ZONA_INFERIOR = 200;
/** Área útil de texto: 920 × 1560. */
export const AREA = {
  x: MARGEN_LATERAL,
  y: ZONA_SUPERIOR,
  width: CARTA_WIDTH - 2 * MARGEN_LATERAL,
  height: CARTA_HEIGHT - ZONA_SUPERIOR - ZONA_INFERIOR,
} as const;

export const TITULO = {
  size: 80,
  minSize: 72,
  maxSize: 88,
  weight: 500,
  lineHeight: 1.1,
} as const;
export const CUERPO = {
  /** Tamaño por defecto (token --size-cuerpo); se reduce hasta `minSize` si el texto no cabe. */
  size: 48,
  minSize: 40,
  weight: 400,
  encabezadoWeight: 600,
  lineHeight: 1.35,
  maxCharsPerLine: 35,
} as const;
export const FECHA = {
  size: 38,
  weight: 400,
  lineHeight: 1.2,
  /** Distancia del borde inferior de la fecha (o la firma) al borde inferior del lienzo. */
  bottom: 120,
} as const;
export const GAP_TITULO_CUERPO = 80;
export const GAP_ESTROFAS = 60;
export const GAP_ESTROFAS_MIN = 40;

export const TEXTO_SOMBRA = {
  color: "rgba(0,0,0,0.35)",
  offsetX: 0,
  offsetY: 2,
  blur: 8,
} as const;

/** Contraste mínimo texto/fondo (WCAG AA). */
export const CONTRASTE_MINIMO = 4.5;

export const FUENTES_TITULO = ["DM Sans", "Lora"] as const;
export const FUENTES_CUERPO = ["DM Sans", "Lora"] as const;

/** Rango de opacidad del overlay. 0 = sin overlay (solo para fondos lisos). */
export const OVERLAY_MIN = 0.25;
export const OVERLAY_MAX = 0.35;

/** Calidad JPEG de las cartas exportadas (formato: "PNG o JPG al 90 %"). */
export const JPEG_QUALITY = 0.9;
/** Peso máximo de un fondo (diseño). */
export const FONDO_MAX_BYTES = 500 * 1024;

export const LIMITES = {
  titulo: 60,
  paginas: 6,
  estrofasPorPagina: 20,
  encabezado: 80,
  texto: 1500,
  textoTotal: 6000,
  firma: 80,
} as const;

export interface Estrofa {
  encabezado?: string | null;
  texto: string;
}

export interface Pagina {
  estrofas: Estrofa[];
}

export type AjusteFondo = "cover" | "contain";

export interface TemaCarta {
  fontTitulo?: string;
  fontCuerpo?: string;
  colorTexto?: string;
  overlayColor?: string;
  /** 0,25 – 0,35 (0 = sin overlay). */
  overlayOpacidad?: number;
  alineacion?: "center" | "left";
  fondoRelleno?: string;
  /** Extensión del formato: `contain` deja ver el fondo entero, con `fondoRelleno` alrededor. */
  ajusteFondo?: AjusteFondo;
}

/**
 * Contenido de una carta tal como se guarda (columna `content`). Es el modelo del formato sin
 * `id` (el de la carta) ni `fondo` (la imagen de su diseño, `designId`).
 * `paginas` son las páginas ya maquetadas: cada una corresponde a una imagen exportada.
 */
export interface CartaContenido {
  version: 1;
  titulo: string;
  paginas: Pagina[];
  /** YYYY-MM-DD. Se muestra como DD-MM-YYYY. */
  fecha?: string | null;
  firma?: string | null;
  tema?: TemaCarta;
}

export const TEMA_POR_DEFECTO: Required<TemaCarta> = {
  fontTitulo: "DM Sans",
  fontCuerpo: "DM Sans",
  colorTexto: "#ffffff",
  overlayColor: "#000000",
  overlayOpacidad: 0.3,
  alineacion: "center",
  fondoRelleno: "#3b2a6b",
  ajusteFondo: "cover",
};

export function temaCompleto(tema: TemaCarta | undefined): Required<TemaCarta> {
  return { ...TEMA_POR_DEFECTO, ...(tema ?? {}) };
}

/** `2026-09-21` → `21-09-2026`. */
export function formatoFecha(fecha: string): string {
  const [y, m, d] = fecha.split("-");
  return `${d}-${m}-${y}`;
}

/** Slug en kebab-case para los nombres de archivo (`Te quiero, Bris` → `te-quiero-bris`). */
export function slug(text: string): string {
  return (
    text
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "carta"
  );
}

/** Nombre del archivo exportado: `carta-{id}-{fecha}.png`, con `-p2`… si hay varias páginas. */
export function nombreArchivo(
  id: string,
  fecha: string | null | undefined,
  pagina?: number,
  ext = "png",
): string {
  const parts = ["carta", id, fecha || null].filter(Boolean).join("-");
  return `${parts}${pagina ? `-p${pagina}` : ""}.${ext}`;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Error de validación del contenido: el servidor lo convierte en un 400. */
export class ContenidoInvalido extends Error {}

/**
 * Comprueba un contenido recibido (JSON ya parseado) y devuelve una copia limpia, solo con los
 * campos del formato. Lanza ContenidoInvalido con un mensaje para el usuario.
 */
export function validarContenido(value: unknown): CartaContenido {
  const fail = (reason: string): never => {
    throw new ContenidoInvalido(`content no es válido: ${reason}`);
  };
  const isObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null && !Array.isArray(v);
  const optionalText = (v: unknown, label: string, max: number) => {
    if (v === undefined || v === null || v === "") return null;
    if (typeof v !== "string") return fail(`${label} debe ser texto`);
    if (v.length > max)
      return fail(`${label} no puede pasar de ${max} caracteres`);
    return v;
  };

  if (!isObject(value)) return fail("debe ser un objeto");
  if (value.version !== 1) fail("version debe ser 1");

  const titulo =
    typeof value.titulo === "string" ? value.titulo.trim() : undefined;
  if (!titulo) fail("titulo es obligatorio");
  if (titulo!.length > LIMITES.titulo)
    fail(`titulo no puede pasar de ${LIMITES.titulo} caracteres`);
  if (/\n/.test(titulo!)) fail("titulo debe ser una sola línea");

  if (
    !Array.isArray(value.paginas) ||
    value.paginas.length === 0 ||
    value.paginas.length > LIMITES.paginas
  )
    fail(`paginas debe tener entre 1 y ${LIMITES.paginas} páginas`);

  let total = 0;
  const paginas: Pagina[] = (value.paginas as unknown[]).map((pagina, i) => {
    if (!isObject(pagina) || !Array.isArray(pagina.estrofas))
      return fail(`la página ${i + 1} necesita estrofas`);
    if (
      pagina.estrofas.length === 0 ||
      pagina.estrofas.length > LIMITES.estrofasPorPagina
    )
      fail(
        `la página ${i + 1} debe tener entre 1 y ${LIMITES.estrofasPorPagina} estrofas`,
      );
    return {
      estrofas: (pagina.estrofas as unknown[]).map((estrofa) => {
        if (!isObject(estrofa) || typeof estrofa.texto !== "string")
          return fail("cada estrofa necesita texto");
        if (estrofa.texto.length > LIMITES.texto)
          fail(`una estrofa no puede pasar de ${LIMITES.texto} caracteres`);
        total += estrofa.texto.length;
        const encabezado = optionalText(
          estrofa.encabezado,
          "encabezado",
          LIMITES.encabezado,
        );
        return encabezado
          ? { encabezado, texto: estrofa.texto }
          : { texto: estrofa.texto };
      }),
    };
  });
  if (total > LIMITES.textoTotal)
    fail(`el texto no puede pasar de ${LIMITES.textoTotal} caracteres`);

  let fecha: string | null = null;
  if (value.fecha !== undefined && value.fecha !== null && value.fecha !== "") {
    if (
      typeof value.fecha !== "string" ||
      !ISO_DATE.test(value.fecha) ||
      Number.isNaN(Date.parse(`${value.fecha}T00:00:00Z`)) ||
      new Date(`${value.fecha}T00:00:00Z`).toISOString().slice(0, 10) !==
        value.fecha
    )
      fail("fecha debe tener el formato YYYY-MM-DD");
    fecha = value.fecha as string;
  }
  const firma = optionalText(value.firma, "firma", LIMITES.firma);

  const tema: TemaCarta = {};
  if (value.tema !== undefined && value.tema !== null) {
    if (!isObject(value.tema)) fail("tema debe ser un objeto");
    const t = value.tema as Record<string, unknown>;
    const pick = <T extends string>(
      key: string,
      allowed: readonly T[],
    ): T | undefined => {
      if (t[key] === undefined) return undefined;
      if (!allowed.includes(t[key] as T))
        fail(`tema.${key} debe ser uno de: ${allowed.join(", ")}`);
      return t[key] as T;
    };
    const color = (key: string): string | undefined => {
      if (t[key] === undefined) return undefined;
      if (typeof t[key] !== "string" || !HEX_COLOR.test(t[key] as string))
        fail(`tema.${key} debe ser un color #RRGGBB`);
      return (t[key] as string).toLowerCase();
    };
    tema.fontTitulo = pick("fontTitulo", FUENTES_TITULO);
    tema.fontCuerpo = pick("fontCuerpo", FUENTES_CUERPO);
    tema.alineacion = pick("alineacion", ["center", "left"] as const);
    tema.ajusteFondo = pick("ajusteFondo", ["cover", "contain"] as const);
    tema.colorTexto = color("colorTexto");
    tema.overlayColor = color("overlayColor");
    tema.fondoRelleno = color("fondoRelleno");
    if (t.overlayOpacidad !== undefined) {
      const o = t.overlayOpacidad;
      if (
        typeof o !== "number" ||
        !(o === 0 || (o >= OVERLAY_MIN && o <= OVERLAY_MAX))
      )
        fail(
          `tema.overlayOpacidad debe ser 0 o estar entre ${OVERLAY_MIN} y ${OVERLAY_MAX}`,
        );
      tema.overlayOpacidad = o as number;
    }
    for (const key of Object.keys(tema) as (keyof TemaCarta)[])
      if (tema[key] === undefined) delete tema[key];
  }

  return { version: 1, titulo: titulo!, paginas, fecha, firma, tema };
}
