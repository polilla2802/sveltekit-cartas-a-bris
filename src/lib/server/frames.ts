import { error } from "@sveltejs/kit";
import prisma from "$lib/prisma";
import { canSeeDesign, type RegisteredUser } from "./permissions";

/**
 * Autor de un registro nuevo: siempre el usuario de la sesión.
 * Solo un admin puede indicar otro `userId` (para crear a nombre de otra persona).
 */
export function resolveCreator(user: RegisteredUser, requested: bigint | undefined): bigint {
  if (requested === undefined || requested === user.id) return user.id;
  if (!user.isAdmin) throw error(403, "No puedes crear contenido a nombre de otro usuario");
  return requested;
}

/** Comprueba que el diseño existe y que `user` puede usarlo (público o suyo). */
export async function assertUsableDesign(user: RegisteredUser, designId: bigint): Promise<void> {
  const design = await prisma.frame_designs.findUnique({
    where: { id: designId },
    select: { isPublic: true, createdBy: true },
  });
  if (!design) throw error(400, "designId no existe");
  if (!canSeeDesign(user, design)) throw error(403, "No puedes usar un diseño privado de otro usuario");
}

export async function assertUserExists(userId: bigint, label: string): Promise<void> {
  const exists = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!exists) throw error(400, `${label} no existe`);
}

/**
 * Acepta el id de una canción de Spotify o el enlace completo
 * (https://open.spotify.com/track/<id>?si=...) y devuelve solo el id.
 */
export function parseSpotifyTrackId(value: FormDataEntryValue | null): string | undefined {
  if (value === null) return undefined;
  const text = value.toString().trim();
  if (text === "") return undefined;

  const match = text.match(/^([A-Za-z0-9]{22})$/) ?? text.match(/track\/([A-Za-z0-9]{22})/);
  if (!match) throw error(400, "trackId debe ser un id o un enlace de canción de Spotify");
  return match[1];
}
