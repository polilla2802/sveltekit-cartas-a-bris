// Maquetación y dibujo de cartas en el formato estándar (docs/formato-cartas.md), en un <canvas> de
// 1080 × 1920. Solo funciona en el navegador. Lo usan «Escribir carta» (todo el contenido) y el editor
// (solo el fondo y el overlay).

import {
  AREA,
  CARTA_HEIGHT,
  CARTA_WIDTH,
  CUERPO,
  FECHA,
  GAP_ESTROFAS,
  GAP_ESTROFAS_MIN,
  GAP_TITULO_CUERPO,
  JPEG_QUALITY,
  LIMITES,
  TEXTO_SOMBRA,
  TITULO,
  formatoFecha,
  temaCompleto,
  type AjusteFondo,
  type CartaContenido,
  type Estrofa,
  type Pagina,
} from "./formato.ts";

export interface FondoOpciones {
  ajuste: AjusteFondo;
  relleno: string;
  overlayColor: string;
  overlayOpacidad: number;
}

type Imagen = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

const font = (weight: number, size: number, family: string) =>
  `${weight} ${size}px "${family}", sans-serif`;

/** Carga DM Sans y Lora en los pesos que se usan, para que el canvas mida y dibuje con ellas. */
export async function cargarFuentes(): Promise<void> {
  await Promise.all(
    ["DM Sans", "Lora"].flatMap((family) =>
      [400, 500, 600].map((weight) =>
        document.fonts.load(font(weight, 48, family)).catch(() => []),
      ),
    ),
  );
}

/**
 * Fondo de la carta: la imagen a sangre (`cover`, centrada) o entera (`contain`) sobre el color de
 * relleno, y encima el overlay que asegura la legibilidad del texto.
 */
export function pintarFondo(
  ctx: CanvasRenderingContext2D,
  imagen: Imagen | null,
  opciones: FondoOpciones,
): void {
  ctx.save();
  ctx.fillStyle = opciones.relleno;
  ctx.fillRect(0, 0, CARTA_WIDTH, CARTA_HEIGHT);
  if (imagen) {
    const scale = (opciones.ajuste === "cover" ? Math.max : Math.min)(
      CARTA_WIDTH / imagen.width,
      CARTA_HEIGHT / imagen.height,
    );
    const width = imagen.width * scale;
    const height = imagen.height * scale;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      imagen,
      (CARTA_WIDTH - width) / 2,
      (CARTA_HEIGHT - height) / 2,
      width,
      height,
    );
  }
  if (opciones.overlayOpacidad > 0) {
    ctx.globalAlpha = opciones.overlayOpacidad;
    ctx.fillStyle = opciones.overlayColor;
    ctx.fillRect(0, 0, CARTA_WIDTH, CARTA_HEIGHT);
  }
  ctx.restore();
}

/**
 * Parte un texto en líneas que caben en `maxWidth` y en `maxChars` caracteres. Respeta los saltos de
 * línea manuales; una palabra que no cabe sola se corta.
 */
export function envolver(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxChars: number = CUERPO.maxCharsPerLine,
): string[] {
  const fits = (line: string) =>
    line.length <= maxChars && ctx.measureText(line).width <= maxWidth;
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r/g, "").split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (fits(candidate)) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      // Palabra demasiado larga: se corta por caracteres.
      let rest = word;
      while (!fits(rest)) {
        let cut = rest.length - 1;
        while (cut > 1 && !fits(rest.slice(0, cut))) cut--;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

interface Bloque {
  encabezado: string[];
  lineas: string[];
  /** Estrofa que se guarda para esta parte (si una estrofa se parte entre páginas, cada trozo es una). */
  estrofa: Estrofa;
}

export interface PaginaMaquetada {
  conTitulo: boolean;
  conFecha: boolean;
  bloques: Bloque[];
}

export interface Maquetacion {
  paginas: PaginaMaquetada[];
  tituloSize: number;
  cuerpoSize: number;
  gap: number;
  /** Problemas que impiden guardar (título demasiado largo, texto que no cabe…). */
  errores: string[];
  /** Ajustes que se han hecho (tamaño reducido, páginas añadidas). */
  avisos: string[];
  /** Contenido a guardar: las páginas ya maquetadas (una por imagen). */
  contenido: CartaContenido;
}

/** Combinaciones de tamaño de cuerpo y espacio entre estrofas, en el orden del §6 del formato. */
function* ajustes(): Generator<[number, number]> {
  for (let size = CUERPO.size; size >= CUERPO.minSize; size -= 2)
    yield [size, GAP_ESTROFAS];
  for (let gap = GAP_ESTROFAS - 10; gap >= GAP_ESTROFAS_MIN; gap -= 10)
    yield [CUERPO.minSize, gap];
}

/**
 * Maqueta una carta según el formato:
 * 1. Título en una línea, de 80 px (hasta 72 si no cabe).
 * 2. Cuerpo de 48 px; si no cabe, se reduce hasta 40 px y después el espacio entre estrofas de 60 a 40 px.
 * 3. Si aún no cabe, lo que sobra pasa a páginas nuevas (nunca por debajo de 40 px).
 * El tamaño es el mismo en todas las páginas. El título va en la primera; la fecha y la firma, en la última.
 */
export function maquetar(
  ctx: CanvasRenderingContext2D,
  borrador: Omit<CartaContenido, "version">,
): Maquetacion {
  const tema = temaCompleto(borrador.tema);
  const errores: string[] = [];
  const avisos: string[] = [];
  const titulo = borrador.titulo.trim();

  let tituloSize: number = TITULO.size;
  ctx.font = font(TITULO.weight, tituloSize, tema.fontTitulo);
  while (
    tituloSize > TITULO.minSize &&
    ctx.measureText(titulo).width > AREA.width
  ) {
    tituloSize -= 2;
    ctx.font = font(TITULO.weight, tituloSize, tema.fontTitulo);
  }
  if (!titulo) errores.push("Escribe un título");
  else if (ctx.measureText(titulo).width > AREA.width)
    errores.push("El título no cabe en una línea: acórtalo");
  const tituloAlto = tituloSize * TITULO.lineHeight + GAP_TITULO_CUERPO;

  const fuentes: Estrofa[][] = borrador.paginas
    .map((p) => p.estrofas.filter((e) => e.texto.trim()))
    .filter((estrofas) => estrofas.length > 0);
  if (fuentes.length === 0) errores.push("Escribe al menos una estrofa");

  const bloquesCon = (size: number): Bloque[][] =>
    fuentes.map((estrofas) =>
      estrofas.map((estrofa) => {
        ctx.font = font(CUERPO.encabezadoWeight, size, tema.fontCuerpo);
        const encabezado = estrofa.encabezado?.trim()
          ? envolver(ctx, estrofa.encabezado.trim(), AREA.width)
          : [];
        ctx.font = font(CUERPO.weight, size, tema.fontCuerpo);
        return {
          encabezado,
          lineas: envolver(ctx, estrofa.texto.trim(), AREA.width),
          estrofa,
        };
      }),
    );
  const alto = (bloques: Bloque[], size: number, gap: number) =>
    bloques.reduce(
      (sum, b, i) =>
        sum +
        (i > 0 ? gap : 0) +
        (b.encabezado.length + b.lineas.length) * size * CUERPO.lineHeight,
      0,
    );
  const capacidad = (i: number) => AREA.height - (i === 0 ? tituloAlto : 0);

  // 1 y 2: el mayor tamaño con el que caben todas las páginas.
  let elegido: [number, number] | null = null;
  for (const [size, gap] of ajustes()) {
    const bloques = bloquesCon(size);
    if (bloques.every((b, i) => alto(b, size, gap) <= capacidad(i))) {
      elegido = [size, gap];
      break;
    }
  }
  const [cuerpoSize, gap] = elegido ?? [CUERPO.minSize, GAP_ESTROFAS_MIN];
  if (cuerpoSize < CUERPO.size)
    avisos.push(`Para que quepa, el texto se ha reducido a ${cuerpoSize} px.`);

  // 3: reparto en páginas (respetando las páginas que puso la persona).
  const lineaAlto = cuerpoSize * CUERPO.lineHeight;
  const paginas: PaginaMaquetada[] = [];
  for (const bloquesPagina of bloquesCon(cuerpoSize)) {
    let actual: PaginaMaquetada = {
      conTitulo: paginas.length === 0,
      conFecha: false,
      bloques: [],
    };
    paginas.push(actual);
    let usado = 0;
    const nueva = () => {
      actual = { conTitulo: false, conFecha: false, bloques: [] };
      paginas.push(actual);
      usado = 0;
    };
    for (const bloque of bloquesPagina) {
      const libre = () =>
        capacidad(paginas.length - 1) -
        usado -
        (actual.bloques.length ? gap : 0);
      const altoBloque =
        (bloque.encabezado.length + bloque.lineas.length) * lineaAlto;
      if (altoBloque <= libre()) {
        usado += (actual.bloques.length ? gap : 0) + altoBloque;
        actual.bloques.push(bloque);
        continue;
      }
      if (altoBloque <= AREA.height && actual.bloques.length > 0) {
        nueva();
        usado = altoBloque;
        actual.bloques.push(bloque);
        continue;
      }
      // La estrofa no cabe ni en una página entera: se parte por líneas.
      let lineas = [
        ...bloque.encabezado.map((l) => `\u0000${l}`),
        ...bloque.lineas,
      ];
      let primera = true;
      while (lineas.length > 0) {
        const caben = Math.floor(libre() / lineaAlto);
        if (caben < 1) {
          nueva();
          continue;
        }
        const trozo = lineas.slice(0, caben);
        lineas = lineas.slice(caben);
        const encabezado = trozo
          .filter((l) => l.startsWith("\u0000"))
          .map((l) => l.slice(1));
        const texto = trozo.filter((l) => !l.startsWith("\u0000"));
        usado += (actual.bloques.length ? gap : 0) + trozo.length * lineaAlto;
        actual.bloques.push({
          encabezado,
          lineas: texto,
          estrofa: {
            ...(primera && bloque.estrofa.encabezado
              ? { encabezado: bloque.estrofa.encabezado }
              : {}),
            texto: texto.join("\n"),
          },
        });
        primera = false;
        if (lineas.length > 0) nueva();
      }
    }
  }
  const vacias = paginas.filter((p) => p.bloques.length === 0);
  for (const vacia of vacias) {
    if (!vacia.conTitulo) paginas.splice(paginas.indexOf(vacia), 1);
  }
  if (paginas.length > 0) paginas[paginas.length - 1].conFecha = true;
  if (paginas.length > fuentes.length && fuentes.length > 0)
    avisos.push(
      `No cabía en ${fuentes.length === 1 ? "una página" : `${fuentes.length} páginas`}: se ha repartido en ${paginas.length}.`,
    );
  if (paginas.length > LIMITES.paginas)
    errores.push(
      `El texto es demasiado largo: ocupa ${paginas.length} páginas y el máximo es ${LIMITES.paginas}.`,
    );

  const contenido: CartaContenido = {
    version: 1,
    titulo,
    paginas: paginas.map((p): Pagina => ({
      estrofas: p.bloques.map((b) => b.estrofa),
    })),
    fecha: borrador.fecha || null,
    firma: borrador.firma?.trim() || null,
    tema: borrador.tema,
  };
  return { paginas, tituloSize, cuerpoSize, gap, errores, avisos, contenido };
}

/** Dibuja una página de la carta (fondo, overlay y texto) en un canvas de 1080 × 1920. */
export function dibujarPagina(
  canvas: HTMLCanvasElement,
  fondo: Imagen | null,
  maquetacion: Maquetacion,
  indice: number,
): void {
  const { contenido, tituloSize, cuerpoSize, gap } = maquetacion;
  const pagina = maquetacion.paginas[indice];
  const tema = temaCompleto(contenido.tema);
  canvas.width = CARTA_WIDTH;
  canvas.height = CARTA_HEIGHT;
  const ctx = canvas.getContext("2d")!;
  pintarFondo(ctx, fondo, {
    ajuste: tema.ajusteFondo,
    relleno: tema.fondoRelleno,
    overlayColor: tema.overlayColor,
    overlayOpacidad: tema.overlayOpacidad,
  });
  if (!pagina) return;

  ctx.save();
  ctx.fillStyle = tema.colorTexto;
  ctx.shadowColor = TEXTO_SOMBRA.color;
  ctx.shadowOffsetX = TEXTO_SOMBRA.offsetX;
  ctx.shadowOffsetY = TEXTO_SOMBRA.offsetY;
  ctx.shadowBlur = TEXTO_SOMBRA.blur;
  ctx.textBaseline = "middle";
  const left = tema.alineacion === "left";
  ctx.textAlign = left ? "left" : "center";
  const x = left ? AREA.x : CARTA_WIDTH / 2;

  let top: number = AREA.y;
  if (pagina.conTitulo) {
    ctx.font = font(TITULO.weight, tituloSize, tema.fontTitulo);
    const alto = tituloSize * TITULO.lineHeight;
    // El título siempre centrado, como en el formato.
    ctx.textAlign = "center";
    ctx.fillText(contenido.titulo, CARTA_WIDTH / 2, top + alto / 2);
    ctx.textAlign = left ? "left" : "center";
    top += alto + GAP_TITULO_CUERPO;
  }

  // El cuerpo se centra en vertical en el espacio que queda.
  const lineaAlto = cuerpoSize * CUERPO.lineHeight;
  const altoCuerpo = pagina.bloques.reduce(
    (sum, b, i) =>
      sum +
      (i > 0 ? gap : 0) +
      (b.encabezado.length + b.lineas.length) * lineaAlto,
    0,
  );
  let y = top + Math.max(0, (AREA.y + AREA.height - top - altoCuerpo) / 2);
  pagina.bloques.forEach((bloque, i) => {
    if (i > 0) y += gap;
    ctx.font = font(CUERPO.encabezadoWeight, cuerpoSize, tema.fontCuerpo);
    for (const linea of bloque.encabezado) {
      ctx.fillText(linea, x, y + lineaAlto / 2);
      y += lineaAlto;
    }
    ctx.font = font(CUERPO.weight, cuerpoSize, tema.fontCuerpo);
    for (const linea of bloque.lineas) {
      ctx.fillText(linea, x, y + lineaAlto / 2);
      y += lineaAlto;
    }
  });

  if (pagina.conFecha) {
    const lineas = [
      contenido.fecha ? formatoFecha(contenido.fecha) : null,
      contenido.firma,
    ].filter((l): l is string => !!l);
    const alto = FECHA.size * FECHA.lineHeight;
    ctx.font = font(FECHA.weight, FECHA.size, tema.fontCuerpo);
    ctx.textAlign = "right";
    let yFecha = CARTA_HEIGHT - FECHA.bottom - lineas.length * alto;
    for (const linea of lineas) {
      ctx.fillText(linea, AREA.x + AREA.width, yFecha + alto / 2);
      yFecha += alto;
    }
  }
  ctx.restore();
}

function luminancia(r: number, g: number, b: number): number {
  const c = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Contraste (WCAG) entre el color del texto y el fondo ya pintado (con overlay) en una zona del canvas.
 * Devuelve el del 10 % de puntos con peor contraste, para no fiarse de la media cuando hay zonas claras.
 */
export function contraste(
  canvas: HTMLCanvasElement,
  colorTexto: string,
  zona: { x: number; y: number; width: number; height: number } = AREA,
): number {
  const sample = document.createElement("canvas");
  sample.width = Math.max(1, Math.round(zona.width / 10));
  sample.height = Math.max(1, Math.round(zona.height / 10));
  const ctx = sample.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(
    canvas,
    zona.x,
    zona.y,
    zona.width,
    zona.height,
    0,
    0,
    sample.width,
    sample.height,
  );
  const { data } = ctx.getImageData(0, 0, sample.width, sample.height);
  const texto = luminancia(...hexRgb(colorTexto));
  const ratios: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    const fondo = luminancia(data[i], data[i + 1], data[i + 2]);
    const [hi, lo] = texto > fondo ? [texto, fondo] : [fondo, texto];
    ratios.push((hi + 0.05) / (lo + 0.05));
  }
  ratios.sort((a, b) => a - b);
  return ratios[Math.floor(ratios.length * 0.1)] ?? 21;
}

/** Vercel no acepta peticiones de más de 4,5 MB: se deja margen para el resto del formulario. */
const MAX_UPLOAD_BYTES = 4_200_000;

/**
 * Exporta las páginas a JPEG (90 %, como pide el formato). Si entre todas pasan del límite de subida,
 * se baja la calidad un poco; si aun así no caben, error.
 */
export async function exportarJpeg(
  canvases: HTMLCanvasElement[],
): Promise<Blob[]> {
  for (const quality of [JPEG_QUALITY, 0.82, 0.75]) {
    const blobs = await Promise.all(
      canvases.map(
        (canvas) =>
          new Promise<Blob>((resolve, reject) =>
            canvas.toBlob(
              (blob) =>
                blob ? resolve(blob) : reject(new Error("No se pudo exportar")),
              "image/jpeg",
              quality,
            ),
          ),
      ),
    );
    if (blobs.reduce((sum, b) => sum + b.size, 0) <= MAX_UPLOAD_BYTES)
      return blobs;
  }
  throw new Error(
    "Las páginas pesan demasiado para subirlas juntas (máx. 4,5 MB). Prueba con menos páginas.",
  );
}

/** Descarga un canvas como PNG con el nombre indicado. */
export function descargarPng(canvas: HTMLCanvasElement, nombre: string): void {
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = nombre;
  link.click();
}

/** Imagen de un diseño servida desde nuestro dominio (para poder exportar el canvas). */
export async function cargarFondo(designId: string): Promise<ImageBitmap> {
  const response = await fetch(
    `/api/frames/designs/${designId}/image?inline=1`,
  );
  if (!response.ok) {
    let message = `Error ${response.status}`;
    try {
      message = (await response.json()).message ?? message;
    } catch {
      /* respuesta sin JSON */
    }
    throw new Error(message);
  }
  return createImageBitmap(await response.blob());
}
