import { error } from "@sveltejs/kit";
import { randomUUID } from "node:crypto";
import prisma from "#lib/prisma.ts";
import { adminStorage } from "./firebaseAdmin";
import {
  detectImageType,
  downloadImage,
  ImageImportError,
  MAX_IMAGE_BYTES,
  type ImageType,
} from "./images.ts";
import { ImageFormatError, normalizeImage } from "./normalize.ts";

const DOWNLOAD_HOST = "firebasestorage.googleapis.com";

export type ImageFolder = "frame_designs" | "frames_finalized";
const APP_FOLDERS: ImageFolder[] = ["frame_designs", "frames_finalized"];

/** Imagen nueva de un diseño o carta. `uploaded` indica si el archivo se ha subido en esta misma petición. */
export interface ResolvedImage {
  url: string;
  uploaded: boolean;
}

/**
 * Nombre de archivo seguro para la ruta: sin acentos ni símbolos, como mucho 40 caracteres y con la
 * extensión del tipo real. Así la URL de descarga cabe en la columna `url` (255 caracteres).
 */
function safeFileName(name: string, type: ImageType): string {
  const base = name
    .replace(/\.[^.]*$/, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return `${base || "imagen"}.${type.ext}`;
}

/**
 * Guarda los bytes en Firebase Storage con el Admin SDK y devuelve la URL pública de descarga.
 * El nombre lleva un UUID delante para que dos archivos con el mismo nombre no se sobrescriban.
 * El Admin SDK no pasa por storage.rules, así que las reglas pueden seguir bloqueando todo acceso directo.
 */
async function saveImage(
  folder: ImageFolder,
  bytes: Buffer,
  type: ImageType,
  name: string,
): Promise<string> {
  const path = `${folder}/${randomUUID()}-${safeFileName(name, type)}`;
  const token = randomUUID();

  const bucket = adminStorage.bucket();
  await bucket.file(path).save(bytes, {
    resumable: false,
    metadata: {
      contentType: type.mime,
      // La ruta es única y nunca se sobrescribe: el navegador puede guardarla en caché un año.
      cacheControl: "public, max-age=31536000, immutable",
      // Token de descarga de Firebase: permite construir la misma URL que da getDownloadURL en el cliente.
      metadata: { firebaseStorageDownloadTokens: token },
    },
  });

  return `https://${DOWNLOAD_HOST}/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
}

/** Pasa la imagen al formato estándar (ver normalize.ts) y la guarda. */
async function saveNormalized(
  folder: ImageFolder,
  bytes: Buffer,
  type: ImageType,
  name: string,
): Promise<string> {
  let normalized;
  try {
    normalized = await normalizeImage(folder, bytes, type);
  } catch (err) {
    if (err instanceof ImageFormatError) throw error(400, err.message);
    throw err;
  }
  return saveImage(folder, normalized.bytes, normalized.type, name);
}

/**
 * Sube un archivo enviado en el formulario. Se comprueba el contenido real (JPEG, PNG, GIF, WebP o AVIF),
 * no el tipo que declara el navegador, y que no pase de 10 MB.
 */
export async function uploadImage(
  folder: ImageFolder,
  file: File,
): Promise<string> {
  if (file.size > MAX_IMAGE_BYTES) {
    throw error(400, "La imagen no puede pesar más de 10 MB");
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type)
    throw error(
      400,
      "El archivo debe ser una imagen JPEG, PNG, GIF, WebP o AVIF",
    );

  return saveNormalized(folder, bytes, type, file.name);
}

/**
 * Descarga una imagen de otra web (ver downloadImage en images.ts) y guarda una copia en Storage,
 * para que el diseño o la carta no dependan de que el original siga existiendo.
 */
export async function importImageFromUrl(
  folder: ImageFolder,
  url: string,
): Promise<string> {
  try {
    const image = await downloadImage(url);
    return await saveNormalized(
      folder,
      Buffer.from(image.bytes),
      image.type,
      image.name,
    );
  } catch (err) {
    if (err instanceof ImageImportError) throw error(400, err.message);
    throw err;
  }
}

/** 400 si la URL de nuestro Storage no apunta a una imagen existente de las carpetas de la app. */
export async function assertStoredImage(url: string): Promise<void> {
  const path = storagePathFromUrl(url);
  if (!path || !APP_FOLDERS.some((folder) => path.startsWith(`${folder}/`))) {
    throw error(400, "url no es una imagen de Cartas a Bris");
  }
  if (url.length > 255)
    throw error(400, "url no puede tener más de 255 caracteres");
  const [exists] = await adminStorage.bucket().file(path).exists();
  if (!exists) throw error(400, "Esa imagen ya no existe en Storage");
}

/**
 * Imagen que ya está en nuestro Storage (campo `url` con una URL nuestra). Si cumple el formato se
 * reutiliza; si no (p. ej. un diseño antiguo), se guarda una copia en el formato y se usa esa.
 */
export async function normalizeStoredImage(
  folder: ImageFolder,
  url: string,
): Promise<ResolvedImage> {
  await assertStoredImage(url);
  const path = storagePathFromUrl(url)!;
  const [bytes] = await adminStorage.bucket().file(path).download();
  const type = detectImageType(bytes);
  if (!type) throw error(400, "Esa imagen de Storage no es válida");
  let normalized;
  try {
    normalized = await normalizeImage(folder, bytes, type);
  } catch (err) {
    if (err instanceof ImageFormatError) throw error(400, err.message);
    throw err;
  }
  if (!normalized.changed) return { url, uploaded: false };
  const name = path
    .split("/")
    .pop()!
    .replace(/^[0-9a-f-]{36}-/, "");
  return {
    url: await saveImage(folder, normalized.bytes, normalized.type, name),
    uploaded: true,
  };
}

/**
 * Ruta del archivo dentro de nuestro bucket a partir de su URL de descarga de Firebase
 * (https://firebasestorage.googleapis.com/v0/b/<bucket>/o/<ruta codificada>?alt=media&token=...).
 * Devuelve null si la imagen está en otro bucket o en otra web: esas no se borran nunca.
 * scripts/storage-cleanup.mjs tiene una copia de esta función.
 */
export function storagePathFromUrl(
  url: string | null | undefined,
  bucketName: string = adminStorage.bucket().name,
): string | null {
  if (!url) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== DOWNLOAD_HOST)
    return null;

  const match = parsed.pathname.match(/^\/v0\/b\/([^/]+)\/o\/([^/]+)$/);
  if (!match || match[1] !== bucketName) return null;

  try {
    return decodeURIComponent(match[2]);
  } catch {
    return null;
  }
}

/**
 * true si algún diseño o carta usa el archivo de esa URL (como imagen principal o, en las cartas,
 * como página adicional). La imagen principal se compara sin la parte `?alt=media&token=...`, para que
 * dos URLs del mismo archivo con distinto token cuenten como la misma imagen.
 */
export async function isImageInUse(url: string): Promise<boolean> {
  const where = { url: { startsWith: url.split("?")[0] } };
  const [designs, frames, pages] = await Promise.all([
    prisma.frame_designs.count({ where }),
    prisma.frames_finalized.count({ where }),
    prisma.frames_finalized.count({ where: { extraPageUrls: { has: url } } }),
  ]);
  return designs + frames + pages > 0;
}

/**
 * Borra de Storage las imágenes que ya no usa ningún diseño ni carta.
 * Hay que llamarla después de guardar el cambio en la BD. Nunca lanza: si algo falla queda en el log,
 * y `npm run storage:clean:dev` (o `:prod`) encontrará el archivo como huérfano.
 */
export async function deleteUnusedImages(
  urls: Array<string | null | undefined>,
): Promise<void> {
  const unique = new Map<string, string>(); // ruta en el bucket → URL
  for (const url of urls) {
    const path = storagePathFromUrl(url);
    if (url && path) unique.set(path, url);
  }

  await Promise.all(
    [...unique].map(async ([path, url]) => {
      try {
        if (await isImageInUse(url)) return;
        await adminStorage.bucket().file(path).delete({ ignoreNotFound: true });
      } catch (err) {
        console.error(`No se pudo borrar la imagen ${path} de Storage`, err);
      }
    }),
  );
}

/**
 * Ejecuta `save` (la escritura en la BD). Si falla y la imagen se acaba de subir en esta petición,
 * borra el archivo para no dejarlo huérfano y relanza el error.
 */
export async function saveWithImage<T>(
  image: ResolvedImage | undefined,
  save: () => Promise<T>,
): Promise<T> {
  try {
    return await save();
  } catch (err) {
    if (image?.uploaded) await deleteUnusedImages([image.url]);
    throw err;
  }
}

/** Como saveWithImage, para las páginas adicionales de una carta (todas se subieron en esta petición). */
export async function saveWithPages<T>(
  urls: string[],
  save: () => Promise<T>,
): Promise<T> {
  try {
    return await save();
  } catch (err) {
    await deleteUnusedImages(urls);
    throw err;
  }
}

const DOWNLOAD_LINK_TTL_MS = 5 * 60 * 1000;

/**
 * Enlace para descargar la imagen de una carta o diseño como archivo, con un nombre legible.
 * Si la imagen es de nuestro bucket se firma una URL de Cloud Storage de 5 minutos con
 * `Content-Disposition: attachment` (el atributo `download` de <a> no funciona entre orígenes).
 * La firma se hace en local con la cuenta de servicio, sin llamar a Google.
 * Si la imagen es de otra web (registros antiguos), se devuelve su URL tal cual.
 */
export async function imageDownloadUrl(
  url: string,
  name: string | null,
): Promise<string> {
  const path = storagePathFromUrl(url);
  if (!path) return url;

  const ext = path.match(/\.([a-z0-9]+)$/i)?.[1] ?? "png";
  const fileName = safeFileName(name ?? "", {
    mime: "",
    ext: ext.toLowerCase(),
  });
  const [signed] = await adminStorage
    .bucket()
    .file(path)
    .getSignedUrl({
      version: "v4",
      action: "read",
      expires: Date.now() + DOWNLOAD_LINK_TTL_MS,
      responseDisposition: `attachment; filename="${fileName}"`,
    });
  return signed;
}

/** Vercel no deja responder más de 4,5 MB desde una función. */
const INLINE_MAX_BYTES = 4 * 1024 * 1024;

/**
 * Respuesta con los bytes de la imagen servidos desde nuestro dominio. La usa el editor: un <canvas>
 * con una imagen de otro origen sin CORS no se puede exportar. `413` si pasa de 4 MB.
 */
export async function inlineImageResponse(
  url: string,
  isPublic: boolean,
): Promise<Response> {
  let bytes: Uint8Array;
  const path = storagePathFromUrl(url);
  if (path) {
    const file = adminStorage.bucket().file(path);
    const [exists] = await file.exists();
    if (!exists) throw error(404, "La imagen ya no existe");
    const [metadata] = await file.getMetadata();
    if (Number(metadata.size) > INLINE_MAX_BYTES)
      throw error(
        413,
        "La imagen es demasiado grande para el editor (máx. 4 MB)",
      );
    [bytes] = await file.download();
  } else {
    // Registros antiguos con la imagen en otra web: se descarga con las mismas protecciones.
    try {
      ({ bytes } = await downloadImage(url));
    } catch (err) {
      if (err instanceof ImageImportError) throw error(502, err.message);
      throw err;
    }
    if (bytes.byteLength > INLINE_MAX_BYTES)
      throw error(
        413,
        "La imagen es demasiado grande para el editor (máx. 4 MB)",
      );
  }

  const type = detectImageType(bytes);
  if (!type) throw error(502, "El archivo guardado no es una imagen válida");
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": type.mime,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": `${isPublic ? "public" : "private"}, max-age=3600`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
