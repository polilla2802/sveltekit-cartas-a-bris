import sharp, { type Metadata } from "sharp";
import {
  CARTA_HEIGHT,
  CARTA_WIDTH,
  FONDO_MAX_BYTES,
} from "#lib/carta/formato.ts";
import type { ImageType } from "./images.ts";
import type { ImageFolder } from "./storage.ts";

// Todas las imágenes nuevas de diseños y cartas se guardan en el formato estándar (9:16, 1080 × 1920),
// recortadas al centro (cover), para que todas se vean iguales. Ver docs/formato-cartas.md §1 y §5.

/** Evita que una imagen gigante (p. ej. 20 000 × 20 000 px muy comprimida) agote la memoria. */
const MAX_INPUT_PIXELS = 60_000_000;
/** Calidades WebP que se prueban para dejar un fondo en 500 KB o menos. */
const WEBP_QUALITIES = [85, 78, 70, 62, 55, 48, 40];
const CARD_JPEG_QUALITY = 90;

const WEBP: ImageType = { mime: "image/webp", ext: "webp" };
const JPEG: ImageType = { mime: "image/jpeg", ext: "jpg" };

export interface NormalizedImage {
  bytes: Buffer;
  type: ImageType;
  /** false si la imagen ya cumplía el formato y se guarda tal cual. */
  changed: boolean;
}

/** Error al leer la imagen: el mensaje se muestra al usuario (400). */
export class ImageFormatError extends Error {}

/**
 * Lleva una imagen al formato: 1080 × 1920, recortada al centro (se amplía si es más pequeña).
 * - Diseños (fondos): WebP de 500 KB como máximo.
 * - Cartas: JPEG al 90 %.
 * Si ya mide 1080 × 1920 y tiene un formato y peso válidos (p. ej. la exporta el editor), no se toca.
 * La orientación EXIF se aplica antes de recortar. Los GIF animados se quedan con el primer fotograma.
 */
export async function normalizeImage(
  folder: ImageFolder,
  bytes: Buffer,
  type: ImageType,
): Promise<NormalizedImage> {
  let metadata: Metadata;
  try {
    metadata = await sharp(bytes, {
      limitInputPixels: MAX_INPUT_PIXELS,
    }).metadata();
  } catch {
    throw new ImageFormatError(
      "No se pudo leer la imagen (¿está dañada o es demasiado grande?)",
    );
  }
  // autoOrient: las fotos de móvil guardan la rotación en EXIF (orientación 5-8 = girada 90°).
  const rotated = (metadata.orientation ?? 1) >= 5;
  const width = rotated ? metadata.height : metadata.width;
  const height = rotated ? metadata.width : metadata.height;
  const isDesign = folder === "frame_designs";

  const alreadyFits =
    width === CARTA_WIDTH &&
    height === CARTA_HEIGHT &&
    (metadata.orientation ?? 1) === 1 &&
    (metadata.pages ?? 1) === 1 &&
    (isDesign
      ? ["image/webp", "image/jpeg"].includes(type.mime) &&
        bytes.byteLength <= FONDO_MAX_BYTES
      : ["image/jpeg", "image/png"].includes(type.mime));
  if (alreadyFits) return { bytes, type, changed: false };

  try {
    const pipeline = sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize(CARTA_WIDTH, CARTA_HEIGHT, { fit: "cover", position: "centre" })
      // Sin canal alfa: una zona transparente se vería negra en JPEG.
      .flatten({ background: "#ffffff" });

    if (!isDesign) {
      const out = await pipeline
        .jpeg({ quality: CARD_JPEG_QUALITY, mozjpeg: true })
        .toBuffer();
      return { bytes: out, type: JPEG, changed: true };
    }

    // Fondos: la mejor calidad que quepa en 500 KB.
    const resized = await pipeline.toBuffer();
    let out: Buffer = Buffer.alloc(0);
    for (const quality of WEBP_QUALITIES) {
      out = await sharp(resized).webp({ quality }).toBuffer();
      if (out.byteLength <= FONDO_MAX_BYTES) break;
    }
    return { bytes: out, type: WEBP, changed: true };
  } catch {
    throw new ImageFormatError("No se pudo convertir la imagen al formato");
  }
}
