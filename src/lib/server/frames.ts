import { error } from "@sveltejs/kit";
import { Prisma } from "#lib/server/generated/prisma/client.ts";
import prisma from "#lib/prisma.ts";
import { canSeeDesign, type RegisteredUser } from "./permissions";
import { getFile } from "./http";
import {
  CARTA_HEIGHT,
  CARTA_WIDTH,
  ContenidoInvalido,
  LIMITES,
  OVERLAY_MAX,
  OVERLAY_MIN,
  validarContenido,
} from "#lib/carta/formato.ts";
import {
  deleteUnusedImages,
  normalizeStoredImage,
  importImageFromUrl,
  storagePathFromUrl,
  uploadImage,
  type ImageFolder,
  type ResolvedImage,
} from "./storage";

/**
 * Autor de un registro nuevo: siempre el usuario de la sesión.
 * Solo un admin puede indicar otro `userId` (para crear a nombre de otra persona).
 */
export function resolveCreator(
  user: RegisteredUser,
  requested: bigint | undefined,
): bigint {
  if (requested === undefined || requested === user.id) return user.id;
  if (!user.isAdmin)
    throw error(403, "No puedes crear contenido a nombre de otro usuario");
  return requested;
}

/** Comprueba que el diseño existe y que `user` puede usarlo (público o suyo). */
export async function assertUsableDesign(
  user: RegisteredUser,
  designId: bigint,
): Promise<void> {
  const design = await prisma.frame_designs.findUnique({
    where: { id: designId },
    select: { isPublic: true, createdBy: true },
  });
  if (!design) throw error(400, "designId no existe");
  if (!canSeeDesign(user, design))
    throw error(403, "No puedes usar un diseño privado de otro usuario");
}

export async function assertUserExists(
  userId: bigint,
  label: string,
): Promise<void> {
  const exists = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!exists) throw error(400, `${label} no existe`);
}

/**
 * Acepta el id de una canción de Spotify o el enlace completo
 * (https://open.spotify.com/track/<id>?si=...) y devuelve solo el id.
 */
export function parseSpotifyTrackId(
  value: FormDataEntryValue | null,
): string | undefined {
  if (value === null) return undefined;
  const text = value.toString().trim();
  if (text === "") return undefined;

  const match =
    text.match(/^([A-Za-z0-9]{22})$/) ?? text.match(/track\/([A-Za-z0-9]{22})/);
  if (!match)
    throw error(
      400,
      "trackId debe ser un id o un enlace de canción de Spotify",
    );
  return match[1];
}

/**
 * URL de imagen enviada en el campo `url`. Solo https: una imagen de otra web se descarga
 * (ver importImageFromUrl) y una de nuestro Storage se guarda tal cual.
 */
export function parseImageUrl(
  value: FormDataEntryValue | null,
): string | undefined {
  if (value === null) return undefined;
  const text = value.toString().trim();
  if (text === "") return undefined;

  if (text.length > 2048)
    throw error(400, "url no puede tener más de 2048 caracteres");

  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    throw error(400, "url no es una URL válida");
  }
  if (parsed.protocol !== "https:")
    throw error(400, "url debe empezar por https://");

  return text;
}

/**
 * Imagen de un diseño o carta a partir del formulario: un archivo (`file`) o una URL (`url`),
 * nunca las dos cosas. undefined si no se envía ninguna.
 * - `file`: se sube a Storage.
 * - `url` de nuestro Storage: se comprueba que existe y se guarda tal cual.
 * - `url` de otra web (Pinterest, Pixabay…): se descarga y se guarda una copia en Storage.
 */
export async function resolveImage(
  data: FormData,
  folder: ImageFolder,
): Promise<ResolvedImage | undefined> {
  const file = getFile(data.get("file"));
  const url = parseImageUrl(data.get("url"));

  if (file && url) throw error(400, "Envía file o url, no los dos");
  if (file) return { url: await uploadImage(folder, file), uploaded: true };
  if (!url) return undefined;

  // Una imagen nuestra se reutiliza si ya cumple el formato; si no, se guarda una copia que lo cumpla.
  if (storagePathFromUrl(url)) return normalizeStoredImage(folder, url);
  return { url: await importImageFromUrl(folder, url), uploaded: true };
}

/**
 * Origen de la imagen de un diseño, para la atribución (p. ej. la página de Pixabay y su autor).
 * `sourceUrl` debe ser https (se muestra como enlace) y `sourceCredit` necesita `sourceUrl`.
 * Si cambia la imagen y no se envía origen, se borra: la imagen nueva ya no viene de ahí.
 */
export function parseImageSource(
  data: FormData,
  imageChanged: boolean,
): { sourceUrl?: string | null; sourceCredit?: string | null } {
  const sourceUrl = data.get("sourceUrl")?.toString().trim() ?? "";
  const sourceCredit = data.get("sourceCredit")?.toString().trim() ?? "";

  if (!sourceUrl) {
    if (sourceCredit) throw error(400, "sourceCredit necesita sourceUrl");
    return imageChanged ? { sourceUrl: null, sourceCredit: null } : {};
  }
  if (sourceUrl.length > 2048)
    throw error(400, "sourceUrl no puede tener más de 2048 caracteres");
  let parsed: URL;
  try {
    parsed = new URL(sourceUrl);
  } catch {
    throw error(400, "sourceUrl no es una URL válida");
  }
  if (parsed.protocol !== "https:")
    throw error(400, "sourceUrl debe empezar por https://");
  if (sourceCredit.length > 255)
    throw error(400, "sourceCredit no puede tener más de 255 caracteres");

  return { sourceUrl: parsed.href, sourceCredit: sourceCredit || null };
}

/** Máximo del estado del editor: con las imágenes propias (data URL) puede pesar bastante. */
const MAX_EDITOR_STATE_CHARS = 1_500_000;
const EDITOR_OBJECT_TYPES = new Set([
  "itext",
  "i-text",
  "text",
  "textbox",
  "image",
]);
const DATA_IMAGE_URL =
  /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

/**
 * Estado del editor de cartas (campo `editorState`, JSON) para poder volver a editar la carta:
 * `{ version: 1, width: 1080, height: 1920, fondo?, objects: [...] }` con los objetos de Fabric.js
 * (textos, pegatinas e imágenes propias) y el ajuste del fondo y el overlay (`fondo`).
 * El lienzo siempre es el del formato estándar (1080 × 1920). Solo se aceptan esos tipos, y las imágenes solo como data URL: al volver a
 * abrirlo, el navegador no pide nada a otras webs.
 *
 * Devuelve `undefined` si no se envía, `Prisma.DbNull` si se envía vacío (borrar) y el JSON si es válido.
 */
export function parseEditorState(
  value: FormDataEntryValue | null,
): Prisma.InputJsonValue | typeof Prisma.DbNull | undefined {
  if (value === null) return undefined;
  const text = value.toString();
  if (text.trim() === "") return Prisma.DbNull;
  if (text.length > MAX_EDITOR_STATE_CHARS)
    throw error(400, "El estado del editor es demasiado grande (máx. 1,5 MB)");

  let state: unknown;
  try {
    state = JSON.parse(text);
  } catch {
    throw error(400, "editorState no es un JSON válido");
  }
  const invalid = (reason: string) =>
    error(400, `editorState no es válido: ${reason}`);
  if (typeof state !== "object" || state === null || Array.isArray(state))
    throw invalid("debe ser un objeto");
  const { version, width, height, objects, fondo } = state as Record<
    string,
    unknown
  >;
  if (version !== 1) throw invalid("version debe ser 1");
  if (width !== CARTA_WIDTH || height !== CARTA_HEIGHT)
    throw invalid(`el lienzo debe medir ${CARTA_WIDTH} × ${CARTA_HEIGHT}`);
  const cleanFondo = parseEditorBackground(fondo, invalid);
  if (!Array.isArray(objects) || objects.length > 300)
    throw invalid("objects debe ser una lista de como mucho 300 objetos");
  for (const object of objects) {
    if (typeof object !== "object" || object === null || Array.isArray(object))
      throw invalid("cada objeto debe ser un objeto");
    const { type, src } = object as Record<string, unknown>;
    if (
      typeof type !== "string" ||
      !EDITOR_OBJECT_TYPES.has(type.toLowerCase())
    )
      throw invalid(
        `tipo de objeto no permitido (${String(type).slice(0, 30)})`,
      );
    if (
      type.toLowerCase() === "image" &&
      (typeof src !== "string" || !DATA_IMAGE_URL.test(src))
    )
      throw invalid(
        "las imágenes deben ir como data URL (PNG, JPEG, WebP o GIF)",
      );
  }
  return {
    version,
    width,
    height,
    ...(cleanFondo ? { fondo: cleanFondo } : {}),
    objects,
  } as Prisma.InputJsonValue;
}

/** `fondo` del estado del editor: ajuste de la imagen, color de relleno y overlay. */
function parseEditorBackground(
  value: unknown,
  invalid: (reason: string) => Error,
): Record<string, string | number> | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "object" || Array.isArray(value))
    throw invalid("fondo debe ser un objeto");
  const { ajuste, relleno, overlayColor, overlayOpacidad } = value as Record<
    string,
    unknown
  >;
  const hex = /^#[0-9a-f]{6}$/i;
  if (ajuste !== "cover" && ajuste !== "contain")
    throw invalid("fondo.ajuste debe ser cover o contain");
  if (typeof relleno !== "string" || !hex.test(relleno))
    throw invalid("fondo.relleno debe ser un color #RRGGBB");
  if (typeof overlayColor !== "string" || !hex.test(overlayColor))
    throw invalid("fondo.overlayColor debe ser un color #RRGGBB");
  if (
    typeof overlayOpacidad !== "number" ||
    !(
      overlayOpacidad === 0 ||
      (overlayOpacidad >= OVERLAY_MIN && overlayOpacidad <= OVERLAY_MAX)
    )
  )
    throw invalid(
      `fondo.overlayOpacidad debe ser 0 o estar entre ${OVERLAY_MIN} y ${OVERLAY_MAX}`,
    );
  return { ajuste, relleno, overlayColor, overlayOpacidad };
}

/** true si se envió un valor (no vacío) para guardar. */
export function isSet(value: unknown): boolean {
  return value !== undefined && value !== Prisma.DbNull;
}

/** El contenido es solo texto: 100 KB sobran. */
const MAX_CONTENT_CHARS = 100_000;

/**
 * Contenido de una carta hecha con «Escribir carta» (campo `content`, JSON con el formato estándar:
 * título, páginas con estrofas, fecha, firma y tema; ver src/lib/carta/formato.ts).
 * Devuelve `undefined` si no se envía, `Prisma.DbNull` si se envía vacío (borrar) y el JSON limpio si es válido.
 */
export function parseCardContent(
  value: FormDataEntryValue | null,
): Prisma.InputJsonValue | typeof Prisma.DbNull | undefined {
  if (value === null) return undefined;
  const text = value.toString();
  if (text.trim() === "") return Prisma.DbNull;
  if (text.length > MAX_CONTENT_CHARS)
    throw error(400, "content es demasiado grande (máx. 100 KB)");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw error(400, "content no es un JSON válido");
  }
  try {
    return validarContenido(parsed) as unknown as Prisma.InputJsonValue;
  } catch (err) {
    if (err instanceof ContenidoInvalido) throw error(400, err.message);
    throw err;
  }
}

/**
 * Archivos de las páginas 2, 3… de una carta (campo `pages`, repetido una vez por página).
 * Devuelve `undefined` si no se envía ninguno. Se comprueban antes de subir nada.
 */
export function getExtraPageFiles(data: FormData): File[] | undefined {
  const files = data
    .getAll("pages")
    .map(getFile)
    .filter((file): file is File => file !== null);
  if (files.length === 0) return undefined;
  if (files.length > LIMITES.paginas - 1)
    throw error(
      400,
      `Una carta puede tener como mucho ${LIMITES.paginas} páginas`,
    );
  return files;
}

/** Sube las páginas adicionales (en el formato, como la imagen principal) y devuelve sus URLs. */
export async function uploadExtraPages(files: File[]): Promise<string[]> {
  const urls: string[] = [];
  try {
    for (const file of files)
      urls.push(await uploadImage("frames_finalized", file));
  } catch (err) {
    // Si falla una, se borran las que ya se subieron.
    await deleteUnusedImages(urls);
    throw err;
  }
  return urls;
}
