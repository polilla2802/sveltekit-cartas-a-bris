import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { parseId, rethrow } from "#lib/server/http.ts";
import { canSeeDesign } from "#lib/server/permissions.ts";
import { readShareToken } from "#lib/server/sharing.ts";
import { imageDownloadUrl, inlineImageResponse } from "#lib/server/storage.ts";

/**
 * Descarga la imagen de un diseño (302 a un enlace firmado de 5 minutos).
 * Con `?inline=1` responde con los bytes desde nuestro dominio (para el editor; máx. 4 MB).
 * Mismos permisos que ver el diseño (incluido el enlace secreto `?k=`); 403 si no.
 */
export const GET: RequestHandler = async ({ params, locals, url }) => {
  const id = parseId(params.id, "Frame Design ID");

  let target: string;
  try {
    const design = await prisma.frame_designs.findUnique({
      where: { id },
      select: {
        url: true,
        name: true,
        isPublic: true,
        createdBy: true,
        shareToken: true,
      },
    });
    if (!design) throw error(404, "Diseño no encontrado");
    if (!canSeeDesign(locals.user, design, readShareToken(url))) {
      throw error(403, "No tienes permiso para ver este diseño");
    }
    if (!design.url) throw error(404, "El diseño no tiene imagen");
    if (url.searchParams.get("inline") === "1")
      return await inlineImageResponse(design.url, !!design.isPublic);
    target = await imageDownloadUrl(design.url, design.name);
  } catch (err) {
    rethrow(err, "No se pudo preparar la descarga");
  }
  // Response a mano: redirect() de SvelteKit no permite redirigir a otro dominio.
  return new Response(null, {
    status: 302,
    headers: { Location: target, "Cache-Control": "no-store" },
  });
};
