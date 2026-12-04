import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, parseId, rethrow } from "#lib/server/http.ts";
import { requireOwner } from "#lib/server/permissions.ts";
import { newShareToken } from "#lib/server/sharing.ts";

async function findOwner(id: bigint): Promise<bigint | null> {
  const frame = await prisma.frames_finalized.findUnique({
    where: { id },
    select: { createdBy: true },
  });
  if (!frame) throw error(404, "Carta no encontrada");
  return frame.createdBy;
}

/**
 * Crea el enlace secreto de la carta, o lo cambia por uno nuevo si ya existía (el anterior deja de
 * funcionar). Quien tenga /finalizado/<id>?k=<shareToken> la ve aunque sea privada. Solo el autor o un admin.
 */
export const POST: RequestHandler = async ({ params, locals }) => {
  const id = parseId(params.id, "Frame Finalized ID");

  try {
    requireOwner(locals, await findOwner(id));
    const { shareToken } = await prisma.frames_finalized.update({
      where: { id },
      data: { shareToken: newShareToken() },
      select: { shareToken: true },
    });
    return ok({ shareToken });
  } catch (err) {
    rethrow(err, "No se pudo crear el enlace secreto");
  }
};

/** Desactiva el enlace secreto. Solo el autor o un admin. */
export const DELETE: RequestHandler = async ({ params, locals }) => {
  const id = parseId(params.id, "Frame Finalized ID");

  try {
    requireOwner(locals, await findOwner(id));
    await prisma.frames_finalized.update({
      where: { id },
      data: { shareToken: null },
    });
    return ok({ shareToken: null });
  } catch (err) {
    rethrow(err, "No se pudo desactivar el enlace secreto");
  }
};
