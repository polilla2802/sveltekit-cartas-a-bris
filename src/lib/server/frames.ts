import { error } from "@sveltejs/kit";
import prisma from "#lib/prisma.ts";
import { canSeeDesign, type RegisteredUser } from "./permissions";
import { getFile } from "./http";
import {
  assertStoredImage,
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

  if (storagePathFromUrl(url)) {
    await assertStoredImage(url);
    return { url, uploaded: false };
  }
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
