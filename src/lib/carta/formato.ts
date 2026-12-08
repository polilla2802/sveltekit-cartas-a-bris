// Formato estándar de cartas (docs/formato-cartas.md): medidas, componentes, tipos y validación del
// contenido. Lo usan el servidor (validación) y el navegador (maquetación), así que no importa nada de
// ninguno de los dos.

import {
  buscarFuente,
  pesoCercano,
  varianteDisponible,
  type VarianteFuente,
} from "./fuentes.ts";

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
/** Línea más baja a la que puede llegar la fecha: 120 px sobre el borde inferior. */
export const LINEA_FECHA = CARTA_HEIGHT - 120;

// --- Componentes y estilos ---

/** Las partes de una carta. Cada una tiene posición, tamaño, color, fuente y estilo propios. */
export type ComponenteId = "autor" | "titulo" | "contenido" | "fecha";
export const COMPONENTES: ComponenteId[] = [
  "autor",
  "titulo",
  "contenido",
  "fecha",
];

/** Textos con estilo propio: los componentes y los subtítulos de las estrofas (dentro del contenido). */
export type TextoId = ComponenteId | "subtitulo";
export const TEXTOS: TextoId[] = [
  "autor",
  "titulo",
  "contenido",
  "subtitulo",
  "fecha",
];
export const ETIQUETA: Record<TextoId, string> = {
  autor: "Autor",
  titulo: "Título",
  contenido: "Contenido",
  subtitulo: "Subtítulos",
  fecha: "Fecha",
};

export type Alineacion = "left" | "center" | "right";
export const ALINEACIONES: Alineacion[] = ["left", "center", "right"];

/** Cómo se escribe un texto: fuente de Google Fonts, peso, cursiva, mayúsculas, espaciado e interlineado. */
export interface Tipografia extends VarianteFuente {
  /** Familia de Google Fonts (ver fuentes.ts). */
  fuente: string;
  /** 100–900, uno de los que tiene la fuente. */
  peso: number;
  cursiva: boolean;
  /** Se escribe en mayúsculas. */
  mayusculas: boolean;
  /** Espacio entre letras, en fracciones del tamaño (0,25 = 0,25 em). */
  espaciado: number;
  /** Alto de cada línea respecto al tamaño. */
  interlineado: number;
}

/** Autor, título o fecha. */
export interface EstiloTexto extends Tipografia {
  /**
   * Posición horizontal (px): el borde izquierdo del texto (`alineacion` left), su centro (center) o su
   * borde derecho (right). En el contenido, el centro de su caja.
   */
  x: number;
  /** Borde superior (px). */
  y: number;
  /** Tamaño de letra (px). En el contenido, `null` = automático: se ajusta a su caja. */
  size: number | null;
  /** Color del texto (#RRGGBB). */
  color: string;
  /** Alineación respecto a `x` (en el contenido, la de sus líneas dentro de la caja). */
  alineacion: Alineacion;
}

/** El autor lleva delante un indicador (`-José`). */
export interface EstiloAutor extends EstiloTexto {
  /** Lo que va antes del nombre: "-" por defecto; "" sin nada. */
  prefijo: string;
}

/** Subtítulos de las estrofas: van dentro del contenido, así que no tienen posición. */
export interface EstiloSubtitulo extends Tipografia {
  color: string;
  /** Tamaño respecto al del contenido. */
  escala: number;
}

/**
 * El contenido es una caja: `x` es su centro e `y` su borde superior. El texto va dentro, a
 * RELLENO_CONTENIDO del borde.
 */
export interface EstiloContenido extends EstiloTexto {
  /** Ancho y alto de la caja (px). */
  ancho: number;
  alto: number;
  subtitulo: EstiloSubtitulo;
}

export interface Estilos {
  autor: EstiloAutor;
  titulo: EstiloTexto;
  contenido: EstiloContenido;
  fecha: EstiloTexto;
}

/** Estilos tal como se envían: lo que falte toma el valor por defecto. */
export interface EstilosParciales {
  autor?: Partial<EstiloAutor>;
  titulo?: Partial<EstiloTexto>;
  fecha?: Partial<EstiloTexto>;
  contenido?: Partial<Omit<EstiloContenido, "subtitulo">> & {
    subtitulo?: Partial<EstiloSubtitulo>;
  };
}

export interface DefinicionComponente {
  label: string;
  /** Rango del tamaño (px). */
  minSize: number;
  maxSize: number;
}

export const COMPONENTE: Record<ComponenteId, DefinicionComponente> = {
  autor: { label: "Autor", minSize: 20, maxSize: 60 },
  titulo: { label: "Título", minSize: 56, maxSize: 150 },
  contenido: { label: "Contenido", minSize: 40, maxSize: 84 },
  fecha: { label: "Fecha", minSize: 28, maxSize: 64 },
};

/** Distancia de los textos alineados a un lado al borde de la carta: el velo (80) más su relleno (48). */
const MARGEN_TEXTOS = 128;

/**
 * Dónde se coloca `x` al alinear el autor, el título o la fecha: a la izquierda o a la derecha, a 128 px
 * del borde (donde empieza el texto del contenido con su caja por defecto); al centro, en el centro.
 */
export const X_ALINEACION: Record<Alineacion, number> = {
  left: MARGEN_TEXTOS,
  center: CARTA_WIDTH / 2,
  right: CARTA_WIDTH - MARGEN_TEXTOS,
};

/** La fila de abajo: autor a la izquierda y fecha a la derecha. */
const FILA_INFERIOR = 1715;

/**
 * Estilo y posición por defecto de cada texto: título caligráfico grande arriba (Dancing Script),
 * contenido manuscrito centrado que llena su caja (Patrick Hand), subtítulos en mayúsculas espaciadas
 * (Lora) y, abajo, el autor a la izquierda («-José») y la fecha a la derecha (Lora), en tonos oscuros.
 * La caja del contenido ocupa casi toda la carta: de lado a lado con el margen lateral (80 px) y desde
 * debajo del título hasta encima del autor y la fecha.
 */
const ESTILOS_POR_DEFECTO: Estilos = {
  autor: {
    fuente: "Lora",
    peso: 500,
    cursiva: false,
    mayusculas: false,
    espaciado: 0.04,
    interlineado: 1.3,
    x: X_ALINEACION.left,
    y: FILA_INFERIOR,
    size: 44,
    color: "#6b6b6b",
    alineacion: "left",
    prefijo: "-",
  },
  titulo: {
    fuente: "Dancing Script",
    peso: 700,
    cursiva: false,
    mayusculas: false,
    espaciado: 0,
    interlineado: 1.25,
    x: X_ALINEACION.center,
    y: 180,
    size: 112,
    color: "#1f1f1f",
    alineacion: "center",
  },
  contenido: {
    fuente: "Patrick Hand",
    peso: 400,
    cursiva: false,
    mayusculas: false,
    espaciado: 0,
    interlineado: 1.35,
    x: 540,
    y: 350,
    size: null,
    color: "#5f5f5f",
    ancho: CARTA_WIDTH - 2 * MARGEN_LATERAL,
    alto: 1330,
    alineacion: "center",
    subtitulo: {
      fuente: "Lora",
      peso: 500,
      cursiva: false,
      mayusculas: true,
      espaciado: 0.2,
      interlineado: 1.5,
      color: "#5f5f5f",
      escala: 0.5,
    },
  },
  fecha: {
    fuente: "Lora",
    peso: 400,
    cursiva: false,
    mayusculas: false,
    espaciado: 0.04,
    interlineado: 1.3,
    x: X_ALINEACION.right,
    y: FILA_INFERIOR,
    size: 44,
    color: "#5f5f5f",
    alineacion: "right",
  },
};

/** Rangos de la tipografía. */
export const ESPACIADO = { min: -0.1, max: 1 } as const;
export const INTERLINEADO = { min: 0.8, max: 3 } as const;
export const ESCALA_SUBTITULO = { min: 0.3, max: 1.2 } as const;
/** Tamaño mínimo de un subtítulo (px). */
export const SUBTITULO_MIN_SIZE = 18;
/** Espacio entre un subtítulo y su texto, respecto al tamaño del contenido. */
export const SEPARACION_SUBTITULO = 0.6;

/** Espacio entre el borde de la caja del contenido y su texto (px). */
export const RELLENO_CONTENIDO = 48;
/** Tamaño mínimo de la caja del contenido (px). */
export const CONTENIDO_MIN = { ancho: 320, alto: 320 } as const;
/** Caja del contenido en la versión 2 (sin relleno): 800 × 1160. */
const CAJA_V2 = { width: 800, height: 1160 } as const;
/** Espacio entre estrofas, respecto al tamaño del contenido. */
export const ESPACIO_ESTROFAS = 0.8;

/** Contraste mínimo texto/fondo (WCAG AA). */
export const CONTRASTE_MINIMO = 4.5;
/**
 * Velo (overlay): un recuadro de color dentro de la carta, siempre en el mismo sitio (a MARGEN_VELO de
 * cada borde) y detrás de todos los textos, para que se lean sobre el fondo. Opacidad de 0 (sin velo)
 * a 1 (opaco, como una hoja de papel).
 */
export const VELO_MAX = 1;
/** Distancia del velo a cada borde de la carta (px). */
export const MARGEN_VELO = 80;
/** Rectángulo del velo: 920 × 1760 a 80 px de cada borde. */
export const VELO_CAJA = {
  x: MARGEN_VELO,
  y: MARGEN_VELO,
  width: CARTA_WIDTH - 2 * MARGEN_VELO,
  height: CARTA_HEIGHT - 2 * MARGEN_VELO,
} as const;
/** Radio de las esquinas del velo (px). */
export const RADIO_VELO = 32;

/** Calidad JPEG de las cartas exportadas ("PNG o JPG al 90 %"). */
export const JPEG_QUALITY = 0.9;
/** Peso máximo de un fondo (diseño). */
export const FONDO_MAX_BYTES = 500 * 1024;

export const LIMITES = {
  autor: 80,
  /** Caracteres del indicador antes del autor. */
  prefijo: 5,
  titulo: 60,
  paginas: 6,
  estrofas: 20,
  encabezado: 80,
  texto: 1500,
  textoTotal: 6000,
} as const;

export interface Estrofa {
  /** Subtítulo de la estrofa (opcional). */
  encabezado?: string | null;
  texto: string;
}

export type AjusteFondo = "cover" | "contain";

/** Ajustes del fondo. La fuente y el estilo de los textos van en `componentes`. */
export interface TemaCarta {
  /** Velo (rectángulo interno detrás de todos los textos): color y opacidad (0 = sin velo, 1 = opaco). */
  overlayColor?: string;
  overlayOpacidad?: number;
  /** `contain` deja ver el fondo entero, con `fondoRelleno` alrededor. */
  ajusteFondo?: AjusteFondo;
  fondoRelleno?: string;
}

/**
 * Contenido de una carta tal como se guarda (columna `content`, versión 3). Es el modelo del formato
 * sin `id` (el de la carta) ni `fondo` (la imagen de su diseño, `designId`).
 * `estrofas` es lo que escribió la persona: el reparto en páginas se calcula al maquetar.
 */
export interface CartaContenido {
  version: 3;
  autor?: string | null;
  titulo: string;
  estrofas: Estrofa[];
  /** YYYY-MM-DD. Se muestra como DD-MM-YYYY. */
  fecha?: string | null;
  tema?: TemaCarta;
  /** Posición, tamaño, color, fuente y estilo de cada texto; lo que falte toma el valor por defecto. */
  componentes?: EstilosParciales;
}

export const TEMA_POR_DEFECTO: Required<TemaCarta> = {
  overlayColor: "#ffffff",
  overlayOpacidad: 0,
  ajusteFondo: "cover",
  fondoRelleno: "#f6f2f2",
};

export function temaCompleto(tema: TemaCarta | undefined): Required<TemaCarta> {
  return { ...TEMA_POR_DEFECTO, ...(tema ?? {}) };
}

export function estilosPorDefecto(): Estilos {
  return structuredClone(ESTILOS_POR_DEFECTO);
}

/** La tipografía con una variante que exista: si la fuente no está en el catálogo, la de por defecto. */
function conVarianteDisponible<T extends Tipografia>(t: T, defecto: T): T {
  const v = varianteDisponible(t);
  if (!v)
    return {
      ...t,
      fuente: defecto.fuente,
      peso: defecto.peso,
      cursiva: defecto.cursiva,
    };
  return { ...t, ...v };
}

/**
 * Autor, título o fecha guardado antes de que tuvieran alineación (trae `x` pero no `alineacion`): su
 * `x` es el centro del texto, y el autor no llevaba indicador delante.
 */
function deAntes(
  p: Partial<EstiloAutor> | undefined,
  autor = false,
): Partial<EstiloAutor> | undefined {
  if (p?.x === undefined || p.alineacion !== undefined) return p;
  return { alineacion: "center", ...(autor ? { prefijo: "" } : {}), ...p };
}

/** Los estilos enviados completados con los de por defecto. */
export function estilosCompletos(parciales?: EstilosParciales): Estilos {
  const defecto = estilosPorDefecto();
  const unir = <T extends Tipografia>(d: T, p: Partial<T> | undefined): T =>
    conVarianteDisponible({ ...d, ...(p ?? {}) }, d);
  const { subtitulo, ...contenido } = parciales?.contenido ?? {};
  return {
    autor: unir(defecto.autor, deAntes(parciales?.autor, true)),
    titulo: unir(defecto.titulo, deAntes(parciales?.titulo)),
    contenido: {
      ...unir(defecto.contenido, contenido),
      subtitulo: unir(defecto.contenido.subtitulo, subtitulo),
    },
    fecha: unir(defecto.fecha, deAntes(parciales?.fecha)),
  };
}

/** Contenido de la versión 2: las mismas partes, con fuentes fijas y solo posición, tamaño y color. */
interface ContenidoV2 {
  version: 2;
  autor?: string | null;
  titulo?: string;
  estrofas?: Estrofa[];
  fecha?: string | null;
  tema?: TemaCarta;
  componentes?: Partial<
    Record<
      ComponenteId,
      { x: number; y: number; size: number | null; color: string }
    >
  >;
}

/**
 * Versión 1 → 2. Las cartas de la versión 1 (DM Sans, texto blanco, sin componentes) pasan su `firma` a
 * `autor`, juntan sus páginas y toman los estilos por defecto.
 */
function aVersion2(value: unknown): ContenidoV2 {
  const c = (value ?? {}) as Record<string, unknown> & {
    paginas?: { estrofas?: Estrofa[] }[];
    tema?: TemaCarta;
  };
  if (c.version === 2) return c as unknown as ContenidoV2;
  return {
    version: 2,
    autor: (c.firma as string | null | undefined) ?? null,
    titulo: (c.titulo as string | undefined) ?? "",
    estrofas: (c.paginas ?? []).flatMap((p) => p.estrofas ?? []),
    fecha: (c.fecha as string | null | undefined) ?? null,
    tema: {
      ...(c.tema?.ajusteFondo ? { ajusteFondo: c.tema.ajusteFondo } : {}),
      ...(c.tema?.fondoRelleno ? { fondoRelleno: c.tema.fondoRelleno } : {}),
    },
    componentes: {},
  };
}

/**
 * Contenido guardado en cualquier versión → versión 3. La versión 2 tenía las fuentes y estilos que
 * ahora son los de por defecto: se conservan la posición, el tamaño y el color de cada texto, la caja
 * del contenido (800 × 1160, que ahora lleva el relleno alrededor) y los subtítulos toman el color del
 * contenido (como entonces).
 */
export function aVersion3(value: unknown): CartaContenido {
  const c = (value ?? {}) as { version?: unknown };
  if (c.version === 3) return c as CartaContenido;
  const v2 = aVersion2(c);
  const componentes: EstilosParciales = {};
  for (const id of COMPONENTES) {
    const e = v2.componentes?.[id];
    if (e) componentes[id] = { x: e.x, y: e.y, size: e.size, color: e.color };
  }
  const contenido = v2.componentes?.contenido;
  if (contenido)
    componentes.contenido = {
      ...componentes.contenido,
      y: Math.max(0, contenido.y - RELLENO_CONTENIDO),
      ancho: CAJA_V2.width + 2 * RELLENO_CONTENIDO,
      alto: CAJA_V2.height + 2 * RELLENO_CONTENIDO,
      subtitulo: { color: contenido.color },
    };
  return {
    version: 3,
    autor: v2.autor ?? null,
    titulo: v2.titulo ?? "",
    estrofas: v2.estrofas ?? [],
    fecha: v2.fecha ?? null,
    tema: v2.tema ?? {},
    componentes,
  };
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

const CAMPOS_TIPOGRAFIA = [
  "fuente",
  "peso",
  "cursiva",
  "mayusculas",
  "espaciado",
  "interlineado",
];
const CAMPOS_TEXTO = [
  ...CAMPOS_TIPOGRAFIA,
  "x",
  "y",
  "size",
  "color",
  "alineacion",
];
const CAMPOS_AUTOR = [...CAMPOS_TEXTO, "prefijo"];
const CAMPOS_CONTENIDO = [...CAMPOS_TEXTO, "ancho", "alto", "subtitulo"];
const CAMPOS_SUBTITULO = [...CAMPOS_TIPOGRAFIA, "color", "escala"];

/** Error de validación del contenido: el servidor lo convierte en un 400. */
export class ContenidoInvalido extends Error {}

/**
 * Comprueba un contenido recibido (JSON ya parseado, versión 3) y devuelve una copia limpia, solo con
 * los campos del formato y con todos los estilos (los que falten, por defecto). Lanza
 * ContenidoInvalido con un mensaje para el usuario.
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
    if (/\n/.test(v)) return fail(`${label} debe ser una sola línea`);
    return v.trim() || null;
  };
  const color = (v: unknown, label: string): string => {
    if (typeof v !== "string" || !HEX_COLOR.test(v))
      return fail(`${label} debe ser un color #RRGGBB`);
    return v.toLowerCase();
  };
  const numero = (v: unknown, label: string, min: number, max: number) => {
    if (typeof v !== "number" || !(v >= min && v <= max))
      return fail(`${label} debe estar entre ${min} y ${max}`);
    return v;
  };
  const booleano = (v: unknown, label: string): boolean =>
    typeof v === "boolean" ? v : fail(`${label} debe ser true o false`);
  const redondear = (n: number, decimales: number) =>
    Math.round(n * 10 ** decimales) / 10 ** decimales;
  const soloCampos = (
    e: Record<string, unknown>,
    campos: string[],
    label: string,
  ) => {
    for (const key of Object.keys(e))
      if (!campos.includes(key)) fail(`${label}.${key.slice(0, 30)} no existe`);
  };

  /** Lee la tipografía de `e` sobre `destino`. Peso y cursiva tienen que existir en la fuente. */
  const tipografia = (
    e: Record<string, unknown>,
    destino: Tipografia,
    label: string,
  ) => {
    if (e.fuente !== undefined) {
      if (typeof e.fuente !== "string" || !buscarFuente(e.fuente))
        fail(
          `${label}.fuente debe ser una fuente de Google Fonts (por ejemplo "Great Vibes")`,
        );
      destino.fuente = e.fuente as string;
    }
    if (e.cursiva !== undefined)
      destino.cursiva = booleano(e.cursiva, `${label}.cursiva`);
    if (e.peso !== undefined) {
      if (!Number.isInteger(e.peso)) fail(`${label}.peso debe ser un número`);
      destino.peso = e.peso as number;
    }
    // Lo que no se indicó se ajusta a lo que tiene la fuente; lo que se indicó tiene que existir.
    const fuente = buscarFuente(destino.fuente)!;
    if (destino.cursiva && fuente.pesosCursiva.length === 0) {
      if (e.cursiva === true)
        fail(`${label}.cursiva: ${destino.fuente} no tiene cursiva`);
      destino.cursiva = false;
    }
    if (!destino.cursiva && fuente.pesos.length === 0) {
      if (e.cursiva === false)
        fail(`${label}.cursiva: ${destino.fuente} solo existe en cursiva`);
      destino.cursiva = true;
    }
    const pesos = destino.cursiva ? fuente.pesosCursiva : fuente.pesos;
    if (!pesos.includes(destino.peso)) {
      if (e.peso !== undefined)
        fail(
          `${label}.peso: ${destino.fuente}${destino.cursiva ? " en cursiva" : ""} solo tiene ${pesos.join(", ")}`,
        );
      destino.peso = pesoCercano(
        destino.fuente,
        destino.peso,
        destino.cursiva,
      )!;
    }
    if (e.mayusculas !== undefined)
      destino.mayusculas = booleano(e.mayusculas, `${label}.mayusculas`);
    if (e.espaciado !== undefined)
      destino.espaciado = redondear(
        numero(e.espaciado, `${label}.espaciado`, ESPACIADO.min, ESPACIADO.max),
        3,
      );
    if (e.interlineado !== undefined)
      destino.interlineado = redondear(
        numero(
          e.interlineado,
          `${label}.interlineado`,
          INTERLINEADO.min,
          INTERLINEADO.max,
        ),
        2,
      );
  };

  if (!isObject(value)) return fail("debe ser un objeto");
  if (value.version !== 3) fail("version debe ser 3");

  const titulo = optionalText(value.titulo, "titulo", LIMITES.titulo);
  if (!titulo) fail("titulo es obligatorio");
  const autor = optionalText(value.autor, "autor", LIMITES.autor);

  if (
    !Array.isArray(value.estrofas) ||
    value.estrofas.length === 0 ||
    value.estrofas.length > LIMITES.estrofas
  )
    fail(`estrofas debe tener entre 1 y ${LIMITES.estrofas} estrofas`);

  let total = 0;
  const estrofas: Estrofa[] = (value.estrofas as unknown[]).map((estrofa) => {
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
  });
  if (!estrofas.some((e) => e.texto.trim()))
    fail("el contenido no puede estar vacío");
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

  const tema: TemaCarta = {};
  if (value.tema !== undefined && value.tema !== null) {
    if (!isObject(value.tema)) fail("tema debe ser un objeto");
    const t = value.tema as Record<string, unknown>;
    if (t.ajusteFondo !== undefined) {
      if (t.ajusteFondo !== "cover" && t.ajusteFondo !== "contain")
        fail("tema.ajusteFondo debe ser cover o contain");
      tema.ajusteFondo = t.ajusteFondo as AjusteFondo;
    }
    if (t.fondoRelleno !== undefined)
      tema.fondoRelleno = color(t.fondoRelleno, "tema.fondoRelleno");
    if (t.overlayColor !== undefined)
      tema.overlayColor = color(t.overlayColor, "tema.overlayColor");
    if (t.overlayOpacidad !== undefined) {
      const o = t.overlayOpacidad;
      if (typeof o !== "number" || !(o >= 0 && o <= VELO_MAX))
        fail(`tema.overlayOpacidad debe estar entre 0 y ${VELO_MAX}`);
      tema.overlayOpacidad = o as number;
    }
  }

  const componentes = estilosPorDefecto();
  if (value.componentes !== undefined && value.componentes !== null) {
    if (!isObject(value.componentes)) fail("componentes debe ser un objeto");
    const c = value.componentes as Record<string, unknown>;
    soloCampos(c, COMPONENTES, "componentes");
    for (const id of COMPONENTES) {
      const e = c[id];
      if (e === undefined) continue;
      const label = `componentes.${id}`;
      if (!isObject(e)) return fail(`${label} debe ser un objeto`);
      soloCampos(
        e,
        id === "contenido"
          ? CAMPOS_CONTENIDO
          : id === "autor"
            ? CAMPOS_AUTOR
            : CAMPOS_TEXTO,
        label,
      );
      const destino = componentes[id];
      const def = COMPONENTE[id];
      tipografia(e, destino, label);
      if (e.x !== undefined)
        destino.x = Math.round(numero(e.x, `${label}.x`, 0, CARTA_WIDTH));
      if (e.y !== undefined)
        destino.y = Math.round(numero(e.y, `${label}.y`, 0, CARTA_HEIGHT));
      if (e.size !== undefined) {
        const automatico = id === "contenido" && e.size === null;
        if (
          !automatico &&
          (typeof e.size !== "number" ||
            !(e.size >= def.minSize && e.size <= def.maxSize))
        )
          fail(
            `${label}.size debe estar entre ${def.minSize} y ${def.maxSize}${id === "contenido" ? " (o null: automático)" : ""}`,
          );
        destino.size = automatico ? null : Math.round(e.size as number);
      }
      if (e.color !== undefined)
        destino.color = color(e.color, `${label}.color`);
      if (e.alineacion !== undefined) {
        if (!ALINEACIONES.includes(e.alineacion as Alineacion))
          fail(`${label}.alineacion debe ser ${ALINEACIONES.join(", ")}`);
        destino.alineacion = e.alineacion as Alineacion;
      } else if (id !== "contenido" && e.x !== undefined) {
        // Guardado antes de que hubiera alineación: `x` es el centro (ver deAntes).
        destino.alineacion = "center";
        if (id === "autor" && e.prefijo === undefined)
          componentes.autor.prefijo = "";
      }
      if (id === "autor" && e.prefijo !== undefined) {
        const prefijo = e.prefijo;
        if (typeof prefijo !== "string" || /\n/.test(prefijo))
          fail(`${label}.prefijo debe ser texto de una línea`);
        if ((prefijo as string).length > LIMITES.prefijo)
          fail(
            `${label}.prefijo no puede pasar de ${LIMITES.prefijo} caracteres`,
          );
        componentes.autor.prefijo = prefijo as string;
      }

      if (id !== "contenido") continue;
      const contenido = componentes.contenido;
      if (e.ancho !== undefined)
        contenido.ancho = Math.round(
          numero(e.ancho, `${label}.ancho`, CONTENIDO_MIN.ancho, CARTA_WIDTH),
        );
      if (e.alto !== undefined)
        contenido.alto = Math.round(
          numero(e.alto, `${label}.alto`, CONTENIDO_MIN.alto, CARTA_HEIGHT),
        );
      if (e.subtitulo !== undefined) {
        const s = e.subtitulo;
        const labelSub = `${label}.subtitulo`;
        if (!isObject(s)) return fail(`${labelSub} debe ser un objeto`);
        soloCampos(s, CAMPOS_SUBTITULO, labelSub);
        tipografia(s, contenido.subtitulo, labelSub);
        if (s.color !== undefined)
          contenido.subtitulo.color = color(s.color, `${labelSub}.color`);
        if (s.escala !== undefined)
          contenido.subtitulo.escala = redondear(
            numero(
              s.escala,
              `${labelSub}.escala`,
              ESCALA_SUBTITULO.min,
              ESCALA_SUBTITULO.max,
            ),
            2,
          );
      }
    }
  }

  return {
    version: 3,
    autor,
    titulo: titulo!,
    estrofas,
    fecha,
    tema,
    componentes,
  };
}
