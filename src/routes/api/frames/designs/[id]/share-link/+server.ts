import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, parseId, rethrow } from "#lib/server/http.ts";
import { requireOwner } from "#lib/server/permissions.ts";
import { newShareToken } from "#lib/server/sharing.ts";

async function findOwner(id: bigint): Promise<bigint | null> {
  const frame = await prisma.frame_designs.findUnique({
    where: { id },
    select: { createdBy: true },
  });
  if (!frame) throw error(404, "Diseño no encontrado");
  return frame.createdBy;
}

/**
 * Crea el enlace secreto del diseño, o lo cambia por uno nuevo si ya existía (el anterior deja de
 * funcionar). Quien tenga /diseños/<id>?k=<shareToken> lo ve aunque sea privado. Solo el autor o un admin.
 */
export const POST: RequestHandler = async ({ params, locals }) => {
  const id = parseId(params.id, "Frame Design ID");

  try {
    requireOwner(locals, await findOwner(id));
    const { shareToken } = await prisma.frame_designs.update({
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
  const id = parseId(params.id, "Frame Design ID");

  try {
    requireOwner(locals, await findOwner(id));
    await prisma.frame_designs.update({
      where: { id },
      data: { shareToken: null },
    });
    return ok({ shareToken: null });
  } catch (err) {
    rethrow(err, "No se pudo desactivar el enlace secreto");
  }
};
