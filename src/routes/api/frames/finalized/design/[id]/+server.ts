import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, parseId, rethrow } from "#lib/server/http.ts";
import { deleteUnusedImages } from "#lib/server/storage.ts";
import {
  finalizedInclude,
  requireAdmin,
  visibleFinalizedWhere,
} from "#lib/server/permissions.ts";

/** Cartas que usan un diseño, filtradas a las que puede ver quien pregunta. */
export const GET: RequestHandler = async ({ params, locals }) => {
  const designId = parseId(params.id, "Design ID");

  try {
    const framesFinalized = await prisma.frames_finalized.findMany({
      where: { AND: [{ designId }, visibleFinalizedWhere(locals.user)] },
      include: finalizedInclude,
      orderBy: { createdAt: "desc" },
    });
    return ok({ framesFinalized });
  } catch (err) {
    rethrow(err, "No se pudieron obtener las cartas del diseño");
  }
};

/** Admin: borra todas las cartas que usan un diseño (pueden ser de distintos usuarios) y sus imágenes. */
export const DELETE: RequestHandler = async ({ params, locals }) => {
  requireAdmin(locals);
  const designId = parseId(params.id, "Design ID");

  try {
    const where = { designId };
    const [frames, { count }] = await prisma.$transaction([
      prisma.frames_finalized.findMany({ where, select: { url: true } }),
      prisma.frames_finalized.deleteMany({ where }),
    ]);
    await deleteUnusedImages(frames.map((frame) => frame.url));
    return ok({
      message: `${count} cartas del diseño ${designId} eliminadas`,
      count,
    });
  } catch (err) {
    rethrow(err, "No se pudieron eliminar las cartas del diseño");
  }
};
