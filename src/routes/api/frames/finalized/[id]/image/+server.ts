import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { parseId, rethrow } from "#lib/server/http.ts";
import { canSeeFinalized, sharedWithInclude } from "#lib/server/permissions.ts";
import { readShareToken } from "#lib/server/sharing.ts";
import { imageDownloadUrl } from "#lib/server/storage.ts";

/**
 * Descarga la imagen de una carta (302 a un enlace firmado de 5 minutos).
 * Mismos permisos que ver la carta (incluido el enlace secreto `?k=`); 403 si no.
 */
export const GET: RequestHandler = async ({ params, locals, url }) => {
  const id = parseId(params.id, "Frame Finalized ID");

  let target: string;
  try {
    const frame = await prisma.frames_finalized.findUnique({
      where: { id },
      select: {
        url: true,
        name: true,
        isPublic: true,
        createdBy: true,
        createdFor: true,
        shareToken: true,
        shares: sharedWithInclude(locals.user),
      },
    });
    if (!frame) throw error(404, "Carta no encontrada");
    if (!canSeeFinalized(locals.user, frame, readShareToken(url))) {
      throw error(403, "No tienes permiso para ver esta carta");
    }
    target = await imageDownloadUrl(frame.url, frame.name);
  } catch (err) {
    rethrow(err, "No se pudo preparar la descarga");
  }
  // Response a mano: redirect() de SvelteKit no permite redirigir a otro dominio.
  return new Response(null, {
    status: 302,
    headers: { Location: target, "Cache-Control": "no-store" },
  });
};
