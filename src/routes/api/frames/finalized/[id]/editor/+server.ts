import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, parseId, rethrow } from "#lib/server/http.ts";
import { requireOwner } from "#lib/server/permissions.ts";

/**
 * Lo necesario para volver a editar una carta con «Escribir carta»: su contenido (`content`) y los datos
 * que rellena el formulario. Solo el autor o un admin. `404` si la carta no tiene contenido (se subió
 * como imagen o se hizo con el editor libre, que ya no existe).
 */
export const GET: RequestHandler = async ({ params, locals }) => {
  const id = parseId(params.id, "Frame Finalized ID");

  try {
    const frame = await prisma.frames_finalized.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        designId: true,
        createdBy: true,
        createdFor: true,
        trackId: true,
        isPublic: true,
        content: true,
      },
    });
    if (!frame) throw error(404, "Carta no encontrada");
    requireOwner(locals, frame.createdBy);
    if (frame.content === null)
      throw error(404, "Esta carta no se hizo con «Escribir carta»");

    const { content, ...frameFinalized } = frame;
    return ok({ frameFinalized, content });
  } catch (err) {
    rethrow(err, "No se pudo obtener el contenido de la carta");
  }
};
