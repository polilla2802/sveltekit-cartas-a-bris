import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, rethrow } from "#lib/server/http.ts";
import { designInclude } from "#lib/server/permissions.ts";

export const GET: RequestHandler = async () => {
  try {
    const frameDesigns = await prisma.frame_designs.findMany({
      where: { isPublic: true },
      include: designInclude,
      orderBy: { createdAt: "desc" },
    });
    return ok({ frameDesigns });
  } catch (err) {
    rethrow(err, "No se pudieron obtener los diseños públicos");
  }
};
