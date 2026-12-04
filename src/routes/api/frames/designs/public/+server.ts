import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, rethrow } from "#lib/server/http.ts";
import { designInclude, designSearchWhere } from "#lib/server/permissions.ts";

/** Diseños públicos. Filtros opcionales: `?q=` (nombre o tipo) y `?typeId=`. */
export const GET: RequestHandler = async ({ url }) => {
  try {
    const frameDesigns = await prisma.frame_designs.findMany({
      where: { AND: [{ isPublic: true }, designSearchWhere(url)] },
      include: designInclude,
      orderBy: { createdAt: "desc" },
    });
    return ok({ frameDesigns });
  } catch (err) {
    rethrow(err, "No se pudieron obtener los diseños públicos");
  }
};
