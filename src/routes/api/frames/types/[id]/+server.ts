import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "$lib/prisma";
import { ok, optionalString, parseId, rethrow } from "$lib/server/http";
import { requireAdmin } from "$lib/server/permissions";

export const GET: RequestHandler = async ({ params }) => {
  const id = parseId(params.id, "Frame Type ID");

  try {
    const frameType = await prisma.frame_types.findUnique({ where: { id } });
    if (!frameType) throw error(404, "Tipo no encontrado");
    return ok({ frameType });
  } catch (err) {
    rethrow(err, "No se pudo obtener el tipo");
  }
};

export const PUT: RequestHandler = async ({ params, request, locals }) => {
  requireAdmin(locals);
  const id = parseId(params.id, "Frame Type ID");

  const data = await request.formData();
  const type = optionalString(data.get("type"));

  try {
    const frameType = await prisma.frame_types.update({
      where: { id },
      data: { type },
    });
    return ok({ message: "Tipo actualizado", frameType });
  } catch (err) {
    rethrow(err, "No se pudo actualizar el tipo");
  }
};

/** Admin. Ojo: borra en cascada los diseños de ese tipo (y falla si alguno tiene cartas). */
export const DELETE: RequestHandler = async ({ params, locals }) => {
  requireAdmin(locals);
  const id = parseId(params.id, "Frame Type ID");

  try {
    await prisma.frame_types.delete({ where: { id } });
    return ok({ message: `Tipo ${id} eliminado` });
  } catch (err) {
    rethrow(err, "No se pudo eliminar el tipo");
  }
};
