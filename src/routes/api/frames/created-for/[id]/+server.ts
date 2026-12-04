import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, parseId, rethrow } from "#lib/server/http.ts";
import { deleteUnusedImages } from "#lib/server/storage.ts";
import {
  finalizedInclude,
  requireSelfOrAdmin,
} from "#lib/server/permissions.ts";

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

/** Borra todas las cartas recibidas por un usuario y sus imágenes. Solo el propio usuario o un admin. */
export const DELETE: RequestHandler = async ({ params, locals }) => {
  const userId = parseId(params.id, "User ID");
  requireSelfOrAdmin(locals, userId);

  try {
    const where = { createdFor: userId };
    const [frames, { count }] = await prisma.$transaction([
      prisma.frames_finalized.findMany({ where, select: { url: true } }),
      prisma.frames_finalized.deleteMany({ where }),
    ]);
    await deleteUnusedImages(frames.map((frame) => frame.url));
    return ok({
      message: `${count} cartas recibidas por el usuario ${userId} eliminadas`,
      count,
    });
  } catch (err) {
    rethrow(err, "No se pudieron eliminar las cartas recibidas");
  }
};
