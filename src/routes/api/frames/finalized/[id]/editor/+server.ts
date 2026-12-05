import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, parseId, rethrow } from "#lib/server/http.ts";
import { requireOwner } from "#lib/server/permissions.ts";

/**
 * Lo necesario para volver a editar una carta: el estado del editor (`editorState`) si se hizo con el
 * editor, o el contenido (`content`) si se hizo con «Escribir carta», junto con los datos que rellena
 * el formulario. Solo el autor o un admin. `404` si no se hizo de ninguna de las dos formas.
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
        editorState: true,
        content: true,
      },
    });
    if (!frame) throw error(404, "Carta no encontrada");
    requireOwner(locals, frame.createdBy);
    if (frame.editorState === null && frame.content === null)
      throw error(
        404,
        "Esta carta no se hizo con el editor ni con «Escribir carta»",
      );

    const { editorState, content, ...frameFinalized } = frame;
    return ok({ frameFinalized, editorState, content });
  } catch (err) {
    rethrow(err, "No se pudo obtener el estado del editor");
  }
};
