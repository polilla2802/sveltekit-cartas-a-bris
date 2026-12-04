import type { RequestHandler } from "./$types";
import prisma from "$lib/prisma";
import { ok, parseId, rethrow } from "$lib/server/http";
import { finalizedInclude, requireSelfOrAdmin } from "$lib/server/permissions";

/** Cartas recibidas por un usuario (incluye privadas). Solo el propio usuario o un admin. */
export const GET: RequestHandler = async ({ params, locals }) => {
  const userId = parseId(params.id, "User ID");
  requireSelfOrAdmin(locals, userId);

  try {
    const framesFinalized = await prisma.frames_finalized.findMany({
      where: { createdFor: userId },
      include: finalizedInclude,
      orderBy: { createdAt: "desc" },
    });
    return ok({ framesFinalized });
  } catch (err) {
    rethrow(err, "No se pudieron obtener las cartas recibidas");
  }
};

/** Borra todas las cartas recibidas por un usuario. Solo el propio usuario o un admin. */
export const DELETE: RequestHandler = async ({ params, locals }) => {
  const userId = parseId(params.id, "User ID");
  requireSelfOrAdmin(locals, userId);

  try {
    const { count } = await prisma.frames_finalized.deleteMany({ where: { createdFor: userId } });
    return ok({ message: `${count} cartas recibidas por el usuario ${userId} eliminadas`, count });
  } catch (err) {
    rethrow(err, "No se pudieron eliminar las cartas recibidas");
  }
};
