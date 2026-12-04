import { error } from "@sveltejs/kit";
import { randomUUID } from "node:crypto";
import prisma from "#lib/prisma.ts";
import { adminStorage } from "./firebaseAdmin";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const DOWNLOAD_HOST = "firebasestorage.googleapis.com";

export type ImageFolder = "frame_designs" | "frames_finalized";

/** Imagen nueva de un diseño o carta. `uploaded` indica si el archivo se ha subido en esta misma petición. */
export interface ResolvedImage {
  url: string;
  uploaded: boolean;
}

/**
 * Sube una imagen a Firebase Storage con el Admin SDK y devuelve su URL pública de descarga.
 * El nombre lleva un UUID delante para que dos archivos con el mismo nombre no se sobrescriban.
 * El Admin SDK no pasa por storage.rules, así que las reglas pueden seguir bloqueando todo acceso directo.
 */
export async function uploadImage(
  folder: ImageFolder,
  file: File,
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw error(400, "El archivo debe ser una imagen");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw error(400, "La imagen no puede pesar más de 10 MB");
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${folder}/${randomUUID()}-${safeName}`;
  const token = randomUUID();

  const bucket = adminStorage.bucket();
  await bucket.file(path).save(Buffer.from(await file.arrayBuffer()), {
    resumable: false,
    metadata: {
      contentType: file.type,
      // Token de descarga de Firebase: permite construir la misma URL que da getDownloadURL en el cliente.
      metadata: { firebaseStorageDownloadTokens: token },
    },
  });

  return `https://${DOWNLOAD_HOST}/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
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
 * true si algún diseño o carta usa el archivo de esa URL. Se compara sin la parte `?alt=media&token=...`,
 * para que dos URLs del mismo archivo con distinto token cuenten como la misma imagen.
 */
export async function isImageInUse(url: string): Promise<boolean> {
  const where = { url: { startsWith: url.split("?")[0] } };
  const [designs, frames] = await Promise.all([
    prisma.frame_designs.count({ where }),
    prisma.frames_finalized.count({ where }),
  ]);
  return designs + frames > 0;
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
