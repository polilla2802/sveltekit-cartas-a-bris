// Maquetación y dibujo de cartas en el formato estándar (docs/formato-cartas.md), en un <canvas> de
// 1080 × 1920. Lo usa «Escribir carta». Dibujar necesita el navegador; maquetar solo necesita un
// contexto 2D que mida texto (las pruebas usan uno simulado).

import {
  AREA,
  CARTA_HEIGHT,
  CARTA_WIDTH,
  COMPONENTE,
  COMPONENTES,
  ESPACIO_ESTROFAS,
  ETIQUETA,
  JPEG_QUALITY,
  LIMITES,
  RADIO_VELO,
  RELLENO_CONTENIDO,
  SEPARACION_SUBTITULO,
  SUBTITULO_MIN_SIZE,
  TEXTOS,
  VELO_CAJA,
  ZONA_SUPERIOR,
  estilosCompletos,
  formatoFecha,
  temaCompleto,
  type Alineacion,
  type CartaContenido,
  type ComponenteId,
  type EstiloContenido,
  type EstiloTexto,
  type Estilos,
  type Estrofa,
  type TemaCarta,
  type TextoId,
  type Tipografia,
} from "./formato.ts";
import { fuenteCss, type VarianteFuente } from "./fuentes.ts";

type Imagen = HTMLImageElement | HTMLCanvasElement | ImageBitmap;
type Medidor = Pick<CanvasRenderingContext2D, "font" | "measureText">;

/** Rectángulo en px del lienzo; `x` e `y` son la esquina superior izquierda. */
export interface Caja {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Una línea lista para dibujar: alineada a `x` (centrada, por la izquierda o por la derecha), con su centro vertical en `y`. */
export interface Linea {
  componente: ComponenteId;
  texto: string;
  /** Fuente en formato CSS (`700 112px "Dancing Script", cursive`). */
  font: string;
  color: string;
  x: number;
  y: number;
  alinear: Alineacion;
  /** Espacio extra entre letras (px). */
  espaciado: number;
}

export interface PaginaMaquetada {
  lineas: Linea[];
  /** Marco de cada componente en la página: lo que se elige y se mueve. El del contenido es su caja. */
  marcos: Partial<Record<ComponenteId, Caja>>;
  /**
   * Lo que ocupa el texto de cada componente (para el contraste y para ver si se encima con otro). El del
   * contenido incluye sus subtítulos; `subtitulo` es solo lo que ocupan ellos (para su contraste).
   */
  textos: Partial<Record<TextoId, Caja>>;
}

export interface Maquetacion {
  paginas: PaginaMaquetada[];
  estilos: Estilos;
  tema: Required<TemaCarta>;
  /** Tamaño con el que se dibuja cada texto: puede ser menor que el elegido para que quepa. */
  tamanos: Record<TextoId, number>;
  /** Problemas que impiden guardar (falta el título, el texto ocupa demasiadas páginas…). */
  errores: string[];
  /** Avisos que no impiden guardar (texto repartido en páginas, textos que se salen o se enciman…). */
  avisos: string[];
}

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

/** Las variantes de fuente que usan los estilos (para cargarlas antes de dibujar). */
export function variantesUsadas(estilos: Estilos): VarianteFuente[] {
  return [
    estilos.autor,
    estilos.titulo,
    estilos.contenido,
    estilos.contenido.subtitulo,
    estilos.fecha,
  ].map(({ fuente, peso, cursiva }) => ({ fuente, peso, cursiva }));
}

/** Ancho de un texto con `espaciado` px extra entre letras. */
export function anchoTexto(ctx: Medidor, texto: string, espaciado = 0): number {
  if (!espaciado) return ctx.measureText(texto).width;
  const letras = [...texto];
  return (
    letras.reduce((sum, letra) => sum + ctx.measureText(letra).width, 0) +
    espaciado * Math.max(0, letras.length - 1)
  );
}

/** Dibuja un texto alineado a `x` (con espacio entre letras si hace falta). */
function dibujarTexto(
  ctx: CanvasRenderingContext2D,
  texto: string,
  x: number,
  y: number,
  alinear: Alineacion,
  espaciado: number,
): void {
  if (!espaciado) {
    ctx.textAlign = alinear;
    ctx.fillText(texto, x, y);
    return;
  }
  ctx.textAlign = "left";
  const ancho = anchoTexto(ctx, texto, espaciado);
  let left =
    alinear === "center" ? x - ancho / 2 : alinear === "right" ? x - ancho : x;
  for (const letra of texto) {
    ctx.fillText(letra, left, y);
    left += ctx.measureText(letra).width + espaciado;
  }
}

/** Borde izquierdo de una línea de ancho `ancho` alineada a `x`. */
const izquierda = (x: number, ancho: number, alinear: Alineacion) =>
  alinear === "center" ? x - ancho / 2 : alinear === "right" ? x - ancho : x;

/**
 * Parte un texto en líneas que caben en `maxWidth` y en `maxChars` caracteres. Respeta los saltos de
 * línea manuales (una línea vacía queda como línea en blanco); una palabra que no cabe sola se corta.
 */
export function envolver(
  ctx: Medidor,
  text: string,
  maxWidth: number,
  maxChars = Infinity,
  espaciado = 0,
): string[] {
  const fits = (line: string) =>
    [...line].length <= maxChars &&
    anchoTexto(ctx, line, espaciado) <= maxWidth;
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
      let rest = [...word];
      while (rest.length > 1 && !fits(rest.join(""))) {
        let cut = rest.length - 1;
        while (cut > 1 && !fits(rest.slice(0, cut).join(""))) cut--;
        lines.push(rest.slice(0, cut).join(""));
        rest = rest.slice(cut);
      }
      line = rest.join("");
    }
    lines.push(line);
  }
  return lines;
}

const mayusculas = (texto: string) => texto.toLocaleUpperCase("es");

interface BloqueLinea {
  lineas: string[];
  size: number;
  ancho: number;
  alto: number;
}

/** El texto como se escribe con su tipografía (en mayúsculas o no). */
const escrito = (texto: string, t: Tipografia) =>
  t.mayusculas ? mayusculas(texto) : texto;

/**
 * Ancho del que dispone un texto de una línea: el del área útil si va centrado; si va alineado a un
 * lado, desde `x` hasta el otro borde del área (como mínimo, la mitad del área).
 */
function anchoDisponible(estilo: EstiloTexto): number {
  if (estilo.alineacion === "center") return AREA.width;
  const hasta =
    estilo.alineacion === "left"
      ? AREA.x + AREA.width - estilo.x
      : estilo.x - AREA.x;
  return Math.max(AREA.width / 2, hasta);
}

/**
 * Autor, título o fecha: una línea del tamaño elegido. Si no cabe en su ancho disponible, se reduce
 * (hasta el mínimo del componente) y, si aun así no cabe, pasa a varias líneas.
 */
function bloqueLinea(
  ctx: Medidor,
  id: ComponenteId,
  estilo: EstiloTexto,
  texto: string,
): BloqueLinea {
  const def = COMPONENTE[id];
  const t = escrito(texto, estilo);
  const medir = (size: number) => {
    ctx.font = fuenteCss(estilo, size);
    return anchoTexto(ctx, t, estilo.espaciado * size);
  };
  let size = clamp(
    Math.round(estilo.size ?? def.minSize),
    def.minSize,
    def.maxSize,
  );
  const disponible = anchoDisponible(estilo);
  while (size > def.minSize && medir(size) > disponible)
    size = Math.max(def.minSize, size - 2);
  ctx.font = fuenteCss(estilo, size);
  const espaciado = estilo.espaciado * size;
  const lineas = envolver(ctx, t, disponible, Infinity, espaciado);
  return {
    lineas,
    size,
    ancho: Math.max(0, ...lineas.map((l) => anchoTexto(ctx, l, espaciado))),
    alto: lineas.length * size * estilo.interlineado,
  };
}

/** Una línea del contenido (o el espacio entre dos estrofas). */
interface Item {
  tipo: "subtitulo" | "texto" | "espacio";
  texto: string;
  /** Ancho de la línea, con el espacio entre letras. */
  ancho: number;
  /** Alto de la línea. */
  altoLinea: number;
  /** Alto que ocupa (la última línea del subtítulo incluye el espacio hasta el texto). */
  alto: number;
}

interface PaginaContenido {
  items: Item[];
  alto: number;
}

/** Tamaño de los subtítulos con el contenido a `size` px. */
const tamSubtitulo = (size: number, contenido: EstiloContenido) =>
  Math.max(SUBTITULO_MIN_SIZE, Math.round(size * contenido.subtitulo.escala));

/** Las estrofas partidas en líneas de `ancho` px con el tamaño `size`. */
function bloquesContenido(
  ctx: Medidor,
  estrofas: Estrofa[],
  size: number,
  contenido: EstiloContenido,
  ancho: number,
): Item[][] {
  const sub = contenido.subtitulo;
  const subSize = tamSubtitulo(size, contenido);
  return estrofas.map((estrofa) => {
    const items: Item[] = [];
    const encabezado = estrofa.encabezado?.trim();
    if (encabezado) {
      ctx.font = fuenteCss(sub, subSize);
      const espaciado = sub.espaciado * subSize;
      const lineas = envolver(
        ctx,
        escrito(encabezado, sub),
        ancho,
        Infinity,
        espaciado,
      );
      lineas.forEach((texto, i) => {
        const altoLinea = subSize * sub.interlineado;
        items.push({
          tipo: "subtitulo",
          texto,
          ancho: anchoTexto(ctx, texto, espaciado),
          altoLinea,
          alto:
            altoLinea +
            (i === lineas.length - 1 ? size * SEPARACION_SUBTITULO : 0),
        });
      });
    }
    ctx.font = fuenteCss(contenido, size);
    const espaciado = contenido.espaciado * size;
    for (const texto of envolver(
      ctx,
      escrito(estrofa.texto.trim(), contenido),
      ancho,
      Infinity,
      espaciado,
    )) {
      const altoLinea = size * contenido.interlineado;
      items.push({
        tipo: "texto",
        texto,
        ancho: anchoTexto(ctx, texto, espaciado),
        altoLinea,
        alto: altoLinea,
      });
    }
    return items;
  });
}

/**
 * Reparte las estrofas en páginas. Una estrofa pasa entera a la página siguiente si cabe en ella; si no
 * cabe ni en una página, se parte por líneas (sin dejar un subtítulo solo al final de una página).
 */
function paginar(
  bloques: Item[][],
  espacio: number,
  capacidad: (pagina: number) => number,
): PaginaContenido[] {
  const paginas: PaginaContenido[] = [{ items: [], alto: 0 }];
  let actual = paginas[0];
  const nueva = () => {
    actual = { items: [], alto: 0 };
    paginas.push(actual);
  };
  const cap = () => capacidad(paginas.length - 1);
  const agregar = (item: Item) => {
    actual.items.push(item);
    actual.alto += item.alto;
  };
  const separar = () => {
    if (actual.items.length)
      agregar({
        tipo: "espacio",
        texto: "",
        ancho: 0,
        altoLinea: 0,
        alto: espacio,
      });
  };

  for (const bloque of bloques) {
    const alto = bloque.reduce((sum, item) => sum + item.alto, 0);
    const sep = actual.items.length ? espacio : 0;
    if (actual.alto + sep + alto > cap()) {
      if (actual.items.length && alto <= capacidad(paginas.length)) nueva();
    }
    if (actual.alto + (actual.items.length ? espacio : 0) + alto <= cap()) {
      separar();
      bloque.forEach(agregar);
      continue;
    }
    // No cabe ni en una página entera: se parte por líneas.
    separar();
    bloque.forEach((item, k) => {
      const siguiente =
        item.tipo === "subtitulo" ? (bloque[k + 1]?.alto ?? 0) : 0;
      if (actual.items.length && actual.alto + item.alto + siguiente > cap()) {
        // El espacio entre estrofas no se queda al final de la página.
        if (actual.items.at(-1)?.tipo === "espacio") {
          actual.alto -= actual.items.pop()!.alto;
        }
        nueva();
      }
      // Una línea en blanco no empieza una página.
      if (!actual.items.length && item.tipo === "texto" && !item.texto) return;
      agregar(item);
    });
  }
  return paginas;
}

const intersecan = (a: Caja, b: Caja) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

const dentro = (c: Caja) =>
  c.x >= -0.5 &&
  c.y >= -0.5 &&
  c.x + c.width <= CARTA_WIDTH + 0.5 &&
  c.y + c.height <= CARTA_HEIGHT + 0.5;

/** Caja que envuelve varias. */
function unir(cajas: Caja[]): Caja | undefined {
  if (cajas.length === 0) return undefined;
  const x = Math.min(...cajas.map((c) => c.x));
  const y = Math.min(...cajas.map((c) => c.y));
  return {
    x,
    y,
    width: Math.max(...cajas.map((c) => c.x + c.width)) - x,
    height: Math.max(...cajas.map((c) => c.y + c.height)) - y,
  };
}

/**
 * Maqueta una carta:
 * - El título en la primera página; la fecha (DD-MM-YYYY) en la última, y el autor («-José») en la
 *   última si está en la mitad de abajo (por defecto, abajo a la izquierda) o en la primera si está
 *   arriba. Cada uno en su posición y con su alineación, su fuente, su tamaño (reducido si no cabe en
 *   una línea) y su color.
 * - El contenido se ajusta a su caja (920 × 1330 px por defecto; el texto va a 48 px del borde): en
 *   automático, con la letra más grande con la que cabe (de 84 a 40 px); si no cabe ni con 40, se
 *   reparte en más páginas (hasta 6), que no llevan autor ni título y aprovechan desde arriba. Con un
 *   tamaño elegido, lo que no cabe pasa a otra página. El texto va centrado en vertical en su caja, y
 *   cada línea alineada como se eligió.
 */
export function maquetar(
  ctx: Medidor,
  contenido: Omit<CartaContenido, "version">,
): Maquetacion {
  const estilos = estilosCompletos(contenido.componentes);
  const tema = temaCompleto(contenido.tema);
  const errores: string[] = [];
  const avisos: string[] = [];

  const titulo = contenido.titulo.trim();
  const autor = contenido.autor?.trim() ?? "";
  const fecha = contenido.fecha ? formatoFecha(contenido.fecha) : "";
  const estrofas = contenido.estrofas.filter((e) => e.texto.trim());
  if (!titulo) errores.push("Escribe un título");
  if (estrofas.length === 0) errores.push("Escribe el contenido de la carta");

  const lineasDe: Partial<Record<ComponenteId, BloqueLinea>> = {};
  // El autor lleva su indicador delante: «-José».
  if (autor)
    lineasDe.autor = bloqueLinea(
      ctx,
      "autor",
      estilos.autor,
      `${estilos.autor.prefijo}${autor}`,
    );
  if (titulo)
    lineasDe.titulo = bloqueLinea(ctx, "titulo", estilos.titulo, titulo);
  if (fecha) lineasDe.fecha = bloqueLinea(ctx, "fecha", estilos.fecha, fecha);

  // Contenido: la primera página usa la caja; las siguientes, desde arriba (la zona segura o la caja,
  // si empieza más arriba) hasta el final de la caja. El texto va a RELLENO_CONTENIDO de sus bordes.
  const defContenido = COMPONENTE.contenido;
  const caja = estilos.contenido;
  const fondoCaja = caja.y + caja.alto;
  const arribaSiguientes = Math.min(caja.y, ZONA_SUPERIOR);
  const altoCaja = (pagina: number) =>
    pagina === 0 ? caja.alto : fondoCaja - arribaSiguientes;
  const anchoTextos = Math.max(1, caja.ancho - 2 * RELLENO_CONTENIDO);
  const capacidad = (pagina: number) =>
    Math.max(1, altoCaja(pagina) - 2 * RELLENO_CONTENIDO);
  const paginarCon = (size: number) =>
    paginar(
      bloquesContenido(ctx, estrofas, size, caja, anchoTextos),
      size * ESPACIO_ESTROFAS,
      capacidad,
    );

  let size: number;
  let contenidoPaginas: PaginaContenido[];
  const automatico = caja.size === null;
  if (!automatico) {
    size = clamp(
      Math.round(caja.size!),
      defContenido.minSize,
      defContenido.maxSize,
    );
    contenidoPaginas = paginarCon(size);
  } else {
    // El tamaño más grande (de 2 en 2) con el que el texto ocupa el mínimo de páginas posible.
    const { minSize, maxSize } = defContenido;
    const minimo = paginarCon(minSize).length;
    let lo = 0;
    let hi = Math.floor((maxSize - minSize) / 2);
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (paginarCon(minSize + mid * 2).length <= minimo) lo = mid;
      else hi = mid - 1;
    }
    size = minSize + lo * 2;
    contenidoPaginas = paginarCon(size);
  }

  const subSize = tamSubtitulo(size, caja);
  const fuenteTexto = fuenteCss(caja, size);
  const fuenteSubtitulo = fuenteCss(caja.subtitulo, subSize);
  // Las líneas se alinean al centro de la caja o a uno de sus bordes.
  const alinear = caja.alineacion;
  const xLineas =
    alinear === "center"
      ? caja.x
      : alinear === "left"
        ? caja.x - anchoTextos / 2
        : caja.x + anchoTextos / 2;

  const paginas: PaginaMaquetada[] = contenidoPaginas.map((pc, i) => {
    const pagina: PaginaMaquetada = { lineas: [], marcos: {}, textos: {} };
    const top = i === 0 ? caja.y : arribaSiguientes;
    pagina.marcos.contenido = {
      x: caja.x - caja.ancho / 2,
      y: top,
      width: caja.ancho,
      height: altoCaja(i),
    };
    const alto = capacidad(i);
    let y = top + RELLENO_CONTENIDO + Math.max(0, (alto - pc.alto) / 2);
    const lineas: Caja[] = [];
    const subtitulos: Caja[] = [];
    for (const item of pc.items) {
      if (item.tipo !== "espacio") {
        const subtitulo = item.tipo === "subtitulo";
        pagina.lineas.push({
          componente: "contenido",
          texto: item.texto,
          font: subtitulo ? fuenteSubtitulo : fuenteTexto,
          color: subtitulo ? caja.subtitulo.color : caja.color,
          x: xLineas,
          y: y + item.altoLinea / 2,
          alinear,
          espaciado: subtitulo
            ? caja.subtitulo.espaciado * subSize
            : caja.espaciado * size,
        });
        const linea = {
          x: izquierda(xLineas, item.ancho, alinear),
          y,
          width: item.ancho,
          height: item.altoLinea,
        };
        lineas.push(linea);
        if (subtitulo) subtitulos.push(linea);
      }
      y += item.alto;
    }
    const textos = unir(lineas);
    if (textos) pagina.textos.contenido = textos;
    const textosSubtitulos = unir(subtitulos);
    if (textosSubtitulos) pagina.textos.subtitulo = textosSubtitulos;
    return pagina;
  });

  const colocar = (pagina: PaginaMaquetada, id: ComponenteId) => {
    const bloque = lineasDe[id];
    if (!bloque) return;
    const estilo = estilos[id];
    const altoLinea = bloque.size * estilo.interlineado;
    bloque.lineas.forEach((texto, k) =>
      pagina.lineas.push({
        componente: id,
        texto,
        font: fuenteCss(estilo, bloque.size),
        color: estilo.color,
        x: estilo.x,
        y: estilo.y + (k + 0.5) * altoLinea,
        alinear: estilo.alineacion,
        espaciado: estilo.espaciado * bloque.size,
      }),
    );
    const marco = {
      x: izquierda(estilo.x, bloque.ancho, estilo.alineacion),
      y: estilo.y,
      width: bloque.ancho,
      height: bloque.alto,
    };
    pagina.marcos[id] = marco;
    pagina.textos[id] = marco;
  };
  // El título va en la primera página y la fecha en la última. El autor, como una firma, en la última si
  // está en la mitad de abajo de la carta (por defecto) y en la primera si está arriba.
  const ultima = paginas[paginas.length - 1];
  colocar(estilos.autor.y > CARTA_HEIGHT / 2 ? ultima : paginas[0], "autor");
  colocar(paginas[0], "titulo");
  colocar(ultima, "fecha");

  if (paginas.length > 1) {
    avisos.push(
      automatico
        ? `El contenido no cabe en una página: se reparte en ${paginas.length}, con letra de ${size} px.`
        : `Con letra de ${size} px el contenido ocupa ${paginas.length} páginas. Usa el tamaño automático para que quepa en menos.`,
    );
  }
  if (paginas.length > LIMITES.paginas)
    errores.push(
      `El texto es demasiado largo: ocupa ${paginas.length} páginas y el máximo es ${LIMITES.paginas}.`,
    );

  const fuera = new Set<ComponenteId>();
  const encimados = new Set<string>();
  for (const pagina of paginas) {
    const ids = COMPONENTES.filter((id) => pagina.textos[id]);
    for (const [n, a] of ids.entries()) {
      if (!dentro(pagina.textos[a]!)) fuera.add(a);
      for (const b of ids.slice(n + 1))
        if (intersecan(pagina.textos[a]!, pagina.textos[b]!))
          encimados.add(`${a}|${b}`);
    }
  }
  for (const id of fuera)
    avisos.push(`${ETIQUETA[id]}: se sale de la carta. Muévelo hacia dentro.`);
  for (const par of encimados) {
    const [a, b] = par.split("|") as ComponenteId[];
    avisos.push(
      `${ETIQUETA[a]} y ${ETIQUETA[b].toLowerCase()} se enciman: muévelos o reduce su tamaño.`,
    );
  }

  return {
    paginas,
    estilos,
    tema,
    tamanos: {
      autor: lineasDe.autor?.size ?? estilos.autor.size!,
      titulo: lineasDe.titulo?.size ?? estilos.titulo.size!,
      contenido: size,
      subtitulo: subSize,
      fecha: lineasDe.fecha?.size ?? estilos.fecha.size!,
    },
    errores,
    avisos,
  };
}

/**
 * Fondo de la carta: la imagen a sangre (`cover`, centrada) o entera (`contain`) sobre el color de
 * relleno y, si se eligió, el velo (un rectángulo interno). Se pinta antes que los textos: todos van
 * encima.
 */
export function pintarFondo(
  ctx: CanvasRenderingContext2D,
  imagen: Imagen | null,
  tema: Required<TemaCarta>,
): void {
  ctx.save();
  ctx.fillStyle = tema.fondoRelleno;
  ctx.fillRect(0, 0, CARTA_WIDTH, CARTA_HEIGHT);
  if (imagen) {
    const scale = (tema.ajusteFondo === "cover" ? Math.max : Math.min)(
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
  ctx.restore();
  pintarVelo(ctx, tema);
}

/**
 * Velo: un recuadro del color y la opacidad elegidos, con las esquinas redondeadas, siempre en el mismo
 * sitio (VELO_CAJA: a 80 px de cada borde) y en todas las páginas.
 */
function pintarVelo(
  ctx: CanvasRenderingContext2D,
  tema: Required<TemaCarta>,
): void {
  if (tema.overlayOpacidad <= 0) return;
  const caja = VELO_CAJA;
  ctx.save();
  ctx.globalAlpha = Math.min(1, tema.overlayOpacidad);
  ctx.fillStyle = tema.overlayColor;
  ctx.beginPath();
  const radio = Math.min(RADIO_VELO, caja.width / 2, caja.height / 2);
  if (typeof ctx.roundRect === "function")
    ctx.roundRect(caja.x, caja.y, caja.width, caja.height, radio);
  else ctx.rect(caja.x, caja.y, caja.width, caja.height);
  ctx.fill();
  ctx.restore();
}

/** Dibuja una página de la carta (fondo con su velo y, encima, los textos) en un canvas de 1080 × 1920. */
export function dibujarPagina(
  canvas: HTMLCanvasElement,
  fondo: Imagen | null,
  maquetacion: Maquetacion,
  indice: number,
): void {
  canvas.width = CARTA_WIDTH;
  canvas.height = CARTA_HEIGHT;
  const ctx = canvas.getContext("2d")!;
  pintarFondo(ctx, fondo, maquetacion.tema);
  const pagina = maquetacion.paginas[indice];
  if (!pagina) return;
  ctx.save();
  ctx.textBaseline = "middle";
  for (const linea of pagina.lineas) {
    ctx.font = linea.font;
    ctx.fillStyle = linea.color;
    dibujarTexto(
      ctx,
      linea.texto,
      linea.x,
      linea.y,
      linea.alinear,
      linea.espaciado,
    );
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
 * Contraste (WCAG) entre un color de texto y el fondo ya pintado (con su velo) en una zona del canvas.
 * Devuelve el del 10 % de puntos con peor contraste, para no fiarse de la media cuando hay zonas claras
 * y oscuras.
 */
export function contraste(
  canvas: HTMLCanvasElement,
  colorTexto: string,
  zona: Caja,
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

/**
 * El peor contraste de cada texto con el fondo de la carta (`fondo`: la imagen del diseño, que se pinta
 * con el velo) en todas las páginas donde aparece.
 */
export function contrastes(
  fondo: Imagen | null,
  maquetacion: Maquetacion,
): Partial<Record<TextoId, number>> {
  const { estilos } = maquetacion;
  const color: Record<TextoId, string> = {
    autor: estilos.autor.color,
    titulo: estilos.titulo.color,
    contenido: estilos.contenido.color,
    subtitulo: estilos.contenido.subtitulo.color,
    fecha: estilos.fecha.color,
  };
  const peor: Partial<Record<TextoId, number>> = {};
  const base = document.createElement("canvas");
  base.width = CARTA_WIDTH;
  base.height = CARTA_HEIGHT;
  pintarFondo(base.getContext("2d")!, fondo, maquetacion.tema);
  for (const pagina of maquetacion.paginas) {
    for (const id of TEXTOS) {
      const caja = pagina.textos[id];
      if (!caja) continue;
      // Solo la parte que queda dentro de la carta.
      const x = Math.max(0, caja.x);
      const y = Math.max(0, caja.y);
      const width = Math.min(CARTA_WIDTH, caja.x + caja.width) - x;
      const height = Math.min(CARTA_HEIGHT, caja.y + caja.height) - y;
      if (width < 1 || height < 1) continue;
      const c = contraste(base, color[id], {
        x,
        y,
        width,
        height,
      });
      peor[id] = Math.min(peor[id] ?? Infinity, c);
    }
  }
  return peor;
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
