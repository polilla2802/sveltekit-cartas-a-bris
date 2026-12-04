import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, optionalString, rethrow } from "#lib/server/http.ts";
import { requireAdmin } from "#lib/server/permissions.ts";

/** Público: todos los tipos con sus diseños públicos. */
export const GET: RequestHandler = async () => {
  try {
    const frameData = await prisma.frame_types.findMany({
      include: { frame_designs: { where: { isPublic: true } } },
      orderBy: { id: "asc" },
    });
    return ok({ frameData });
  } catch (err) {
    rethrow(err, "No se pudieron obtener los tipos");
  }
};

/** Admin: crea un tipo. */
export const POST: RequestHandler = async ({ request, locals }) => {
  requireAdmin(locals);

  const data = await request.formData();
  const type = optionalString(data.get("type"));
  if (!type) throw error(400, "type es obligatorio");

  try {
    const frameType = await prisma.frame_types.create({ data: { type } });
    return ok({ message: "Tipo creado", id: frameType.id, frameType });
  } catch (err) {
    rethrow(err, "No se pudo crear el tipo");
  }
};
