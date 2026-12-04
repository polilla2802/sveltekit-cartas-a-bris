import { error } from "@sveltejs/kit";
import { Prisma } from "#lib/server/generated/prisma/client.ts";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, parseId, rethrow } from "#lib/server/http.ts";
import { deleteUnusedImages } from "#lib/server/storage.ts";
import { designInclude, requireSelfOrAdmin } from "#lib/server/permissions.ts";

/** Diseños creados por un usuario (incluye privados). Solo el propio usuario o un admin. */
export const GET: RequestHandler = async ({ params, locals }) => {
  const userId = parseId(params.id, "User ID");
  requireSelfOrAdmin(locals, userId);

  try {
    const frameDesigns = await prisma.frame_designs.findMany({
      where: { createdBy: userId },
      include: designInclude,
      orderBy: { createdAt: "desc" },
    });
    return ok({ frameDesigns });
  } catch (err) {
    rethrow(err, "No se pudieron obtener los diseños del usuario");
  }
};

/** Borra todos los diseños de un usuario y sus imágenes. Falla con 409 si alguno tiene cartas. */
export const DELETE: RequestHandler = async ({ params, locals }) => {
  const userId = parseId(params.id, "User ID");
  requireSelfOrAdmin(locals, userId);

  try {
    const where = { createdBy: userId };
    const [designs, { count }] = await prisma.$transaction([
      prisma.frame_designs.findMany({ where, select: { url: true } }),
      prisma.frame_designs.deleteMany({ where }),
    ]);
    await deleteUnusedImages(designs.map((design) => design.url));
    return ok({
      message: `${count} diseños del usuario ${userId} eliminados`,
      count,
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2003"
    ) {
      throw error(
        409,
        "No se puede borrar: hay cartas que usan alguno de estos diseños",
      );
    }
    rethrow(err, "No se pudieron eliminar los diseños del usuario");
  }
};
