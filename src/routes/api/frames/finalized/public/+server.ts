import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, rethrow } from "#lib/server/http.ts";
import { finalizedInclude } from "#lib/server/permissions.ts";

export const GET: RequestHandler = async () => {
  try {
    const framesFinalized = await prisma.frames_finalized.findMany({
      where: { isPublic: true },
      include: finalizedInclude,
      orderBy: { createdAt: "desc" },
    });
    return ok({ framesFinalized });
  } catch (err) {
    rethrow(err, "No se pudieron obtener las cartas públicas");
  }
};
