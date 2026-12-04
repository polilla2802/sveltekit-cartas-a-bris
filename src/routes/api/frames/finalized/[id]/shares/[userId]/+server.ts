import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, parseId, rethrow } from "#lib/server/http.ts";
import { requireUser } from "#lib/server/permissions.ts";

/**
 * Deja de compartir la carta con un usuario. Lo puede hacer el autor (o un admin) y también el propio
 * usuario, para quitarla de su lista de "Compartidas conmigo".
 */
export const DELETE: RequestHandler = async ({ params, locals }) => {
  const id = parseId(params.id, "Frame Finalized ID");
  const userId = parseId(params.userId, "User ID");
  const user = requireUser(locals);

  try {
    const frame = await prisma.frames_finalized.findUnique({
      where: { id },
      select: { createdBy: true },
    });
    if (!frame) throw error(404, "Carta no encontrada");
    if (!user.isAdmin && user.id !== frame.createdBy && user.id !== userId)
      throw error(403, "No tienes permiso");

    const { count } = await prisma.frame_shares.deleteMany({
      where: { frameId: id, userId },
    });
    if (count === 0)
      throw error(404, "La carta no estaba compartida con ese usuario");
    return ok({ message: "Carta ya no compartida con ese usuario" });
  } catch (err) {
    rethrow(err, "No se pudo dejar de compartir la carta");
  }
};
