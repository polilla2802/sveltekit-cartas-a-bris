// Formato estándar de cartas (docs/formato-cartas.md): medidas, componentes, tipos y validación del
// contenido. Lo usan el servidor (validación) y el navegador (maquetación), así que no importa nada de
// ninguno de los dos.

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

// --- Componentes ---

/** Las partes de una carta. Cada una tiene posición, tamaño y color propios; la fuente es fija. */
export type ComponenteId = "autor" | "titulo" | "contenido" | "fecha";
export const COMPONENTES: ComponenteId[] = [
  "autor",
  "titulo",
  "contenido",
  "fecha",
];

export interface EstiloComponente {
  /** Centro horizontal (px). */
  x: number;
  /** Borde superior (px). */
  y: number;
  /** Tamaño de letra (px). En el contenido, `null` = automático: se ajusta a su caja. */
  size: number | null;
  /** Color del texto (#RRGGBB). */
  color: string;
}

export interface DefinicionComponente {
  label: string;
  family: string;
  weight: number;
  lineHeight: number;
  /** Se escribe en mayúsculas. */
  mayusculas: boolean;
  /** Espacio entre letras, en fracciones del tamaño (0,25 = 0,25 em). */
  espaciado: number;
  minSize: number;
  maxSize: number;
  defecto: EstiloComponente;
}

/**
 * Estilo y posición por defecto de cada componente, como en la carta de ejemplo: autor arriba en
 * mayúsculas espaciadas, título caligráfico grande, contenido manuscrito centrado que llena su caja
 * y fecha abajo, todo centrado y en tonos oscuros.
 */
export const COMPONENTE: Record<ComponenteId, DefinicionComponente> = {
  autor: {
    label: "Autor",
    family: "Lora",
    weight: 500,
    lineHeight: 1.4,
    mayusculas: true,
    espaciado: 0.25,
    minSize: 20,
    maxSize: 60,
    defecto: { x: 540, y: 215, size: 30, color: "#6b6b6b" },
  },
  titulo: {
    label: "Título",
    family: "Dancing Script",
    weight: 700,
    lineHeight: 1.25,
    mayusculas: false,
    espaciado: 0,
    minSize: 56,
    maxSize: 150,
    defecto: { x: 540, y: 290, size: 112, color: "#1f1f1f" },
  },
  contenido: {
    label: "Contenido",
    family: "Patrick Hand",
    weight: 400,
    lineHeight: 1.35,
    mayusculas: false,
    espaciado: 0,
    minSize: 40,
    maxSize: 84,
    defecto: { x: 540, y: 500, size: null, color: "#5f5f5f" },
  },
  fecha: {
    label: "Fecha",
    family: "Lora",
    weight: 400,
    lineHeight: 1.3,
    mayusculas: false,
    espaciado: 0.04,
    minSize: 28,
    maxSize: 64,
    defecto: { x: 540, y: 1715, size: 44, color: "#5f5f5f" },
  },
};

/** Caja del contenido: el texto se ajusta a ella (y lo que no cabe pasa a otra página). */
export const CONTENIDO_CAJA = { width: 800, height: 1160 } as const;
/** Borde inferior del contenido en las páginas siguientes (que no llevan autor ni título). */
export const CONTENIDO_FONDO = 1660;
/** Máximo de caracteres por línea del contenido. */
export const MAX_CARACTERES_LINEA = 35;
/** Espacio entre estrofas, respecto al tamaño del contenido. */
export const ESPACIO_ESTROFAS = 0.8;

/** Subtítulo de una estrofa (`encabezado`): mayúsculas espaciadas en Lora, más pequeño que el texto. */
export const SUBTITULO = {
  family: "Lora",
  weight: 500,
  /** Tamaño respecto al del contenido. */
  escala: 0.5,
  minSize: 22,
  maxSize: 40,
  lineHeight: 1.5,
  espaciado: 0.2,
  /** Espacio entre el subtítulo y el texto, respecto al tamaño del contenido. */
  separacion: 0.6,
} as const;

/** Fuentes que usa el formato (para precargarlas antes de dibujar). */
export const FUENTES = [
  { family: "Dancing Script", weight: 700 },
  { family: "Lora", weight: 400 },
  { family: "Lora", weight: 500 },
  { family: "Patrick Hand", weight: 400 },
] as const;

/** Contraste mínimo texto/fondo (WCAG AA). */
export const CONTRASTE_MINIMO = 4.5;
/** Velo (overlay) entre el fondo y el texto: 0 = sin velo. */
export const VELO_MAX = 0.6;

/** Calidad JPEG de las cartas exportadas ("PNG o JPG al 90 %"). */
export const JPEG_QUALITY = 0.9;
/** Peso máximo de un fondo (diseño). */
export const FONDO_MAX_BYTES = 500 * 1024;

export const LIMITES = {
  autor: 80,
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
  /** Velo entre el fondo y el texto: color y opacidad (0 = sin velo). */
  overlayColor?: string;
  overlayOpacidad?: number;
  /** `contain` deja ver el fondo entero, con `fondoRelleno` alrededor. */
  ajusteFondo?: AjusteFondo;
  fondoRelleno?: string;
}

/**
 * Contenido de una carta tal como se guarda (columna `content`, versión 2). Es el modelo del formato
 * sin `id` (el de la carta) ni `fondo` (la imagen de su diseño, `designId`).
 * `estrofas` es lo que escribió la persona: el reparto en páginas se calcula al maquetar.
 */
export interface CartaContenido {
  version: 2;
  autor?: string | null;
  titulo: string;
  estrofas: Estrofa[];
  /** YYYY-MM-DD. Se muestra como DD-MM-YYYY. */
  fecha?: string | null;
  tema?: TemaCarta;
  /** Posición, tamaño y color de cada componente; lo que falte toma el valor por defecto. */
  componentes?: Partial<Record<ComponenteId, EstiloComponente>>;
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

export function estilosPorDefecto(): Record<ComponenteId, EstiloComponente> {
  return {
    autor: { ...COMPONENTE.autor.defecto },
    titulo: { ...COMPONENTE.titulo.defecto },
    contenido: { ...COMPONENTE.contenido.defecto },
    fecha: { ...COMPONENTE.fecha.defecto },
  };
}

export function estilosCompletos(
  componentes: CartaContenido["componentes"],
): Record<ComponenteId, EstiloComponente> {
  const estilos = estilosPorDefecto();
  for (const id of COMPONENTES) {
    if (componentes?.[id]) estilos[id] = { ...estilos[id], ...componentes[id] };
  }
  return estilos;
}

/**
 * Contenido guardado en cualquier versión → versión 2. Las cartas de la versión 1 (DM Sans, texto
 * blanco, sin componentes) pasan su `firma` a `autor`, juntan sus páginas y toman los estilos por defecto.
 */
export function aVersion2(value: unknown): CartaContenido {
  const c = (value ?? {}) as Record<string, unknown> & {
    paginas?: { estrofas?: Estrofa[] }[];
    tema?: TemaCarta;
  };
  if (c.version === 2) return c as unknown as CartaContenido;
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
 * Comprueba un contenido recibido (JSON ya parseado, versión 2) y devuelve una copia limpia, solo con
 * los campos del formato. Lanza ContenidoInvalido con un mensaje para el usuario.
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

  if (!isObject(value)) return fail("debe ser un objeto");
  if (value.version !== 2) fail("version debe ser 2");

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

  const componentes: Partial<Record<ComponenteId, EstiloComponente>> = {};
  if (value.componentes !== undefined && value.componentes !== null) {
    if (!isObject(value.componentes)) fail("componentes debe ser un objeto");
    const c = value.componentes as Record<string, unknown>;
    for (const key of Object.keys(c)) {
      if (!COMPONENTES.includes(key as ComponenteId))
        fail(`componente desconocido: ${key.slice(0, 30)}`);
    }
    for (const id of COMPONENTES) {
      const e = c[id];
      if (e === undefined) continue;
      if (!isObject(e)) fail(`componentes.${id} debe ser un objeto`);
      const { x, y, size } = e as Record<string, unknown>;
      const def = COMPONENTE[id];
      if (typeof x !== "number" || !(x >= 0 && x <= CARTA_WIDTH))
        fail(`componentes.${id}.x debe estar entre 0 y ${CARTA_WIDTH}`);
      if (typeof y !== "number" || !(y >= 0 && y <= CARTA_HEIGHT))
        fail(`componentes.${id}.y debe estar entre 0 y ${CARTA_HEIGHT}`);
      const automatico = id === "contenido" && size === null;
      if (
        !automatico &&
        (typeof size !== "number" ||
          !(size >= def.minSize && size <= def.maxSize))
      )
        fail(
          `componentes.${id}.size debe estar entre ${def.minSize} y ${def.maxSize}${id === "contenido" ? " (o null: automático)" : ""}`,
        );
      componentes[id] = {
        x: Math.round(x as number),
        y: Math.round(y as number),
        size: automatico ? null : Math.round(size as number),
        color: color(
          (e as Record<string, unknown>).color,
          `componentes.${id}.color`,
        ),
      };
    }
  }

  return {
    version: 2,
    autor,
    titulo: titulo!,
    estrofas,
    fecha,
    tema,
    componentes,
  };
}
