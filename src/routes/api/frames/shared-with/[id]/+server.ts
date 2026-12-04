import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, parseId, rethrow } from "#lib/server/http.ts";
import {
  finalizedInclude,
  requireSelfOrAdmin,
} from "#lib/server/permissions.ts";

/** Cartas que otros usuarios han compartido con este usuario. Solo el propio usuario o un admin. */
export const GET: RequestHandler = async ({ params, locals }) => {
  const userId = parseId(params.id, "User ID");
  requireSelfOrAdmin(locals, userId);

  try {
    const framesFinalized = await prisma.frames_finalized.findMany({
      where: { shares: { some: { userId } } },
      include: finalizedInclude,
      orderBy: { createdAt: "desc" },
    });
    return ok({ framesFinalized });
  } catch (err) {
    rethrow(err, "No se pudieron obtener las cartas compartidas contigo");
  }
};
