import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { ok, rethrow } from "#lib/server/http.ts";
import { requireUser } from "#lib/server/permissions.ts";
import {
  PIXABAY_IMAGE_TYPES,
  searchPixabay,
  type PixabayImageType,
} from "#lib/server/pixabay.ts";

/**
 * Busca imágenes en Pixabay para usarlas como diseño. Requiere sesión (protege el cupo de la API).
 * Query: q* (texto), page (1 por defecto), type (all | photo | illustration | vector).
 * Las respuestas se cachean 24 h en el servidor, como piden las condiciones de Pixabay.
 */
export const GET: RequestHandler = async ({ url, locals }) => {
  requireUser(locals);

  const page = Number(url.searchParams.get("page") ?? "1");
  if (!Number.isInteger(page) || page < 1 || page > 20)
    throw error(400, "page debe ser un número entre 1 y 20");
  const type = (url.searchParams.get("type") ?? "all") as PixabayImageType;
  if (!PIXABAY_IMAGE_TYPES.includes(type))
    throw error(400, `type debe ser uno de: ${PIXABAY_IMAGE_TYPES.join(", ")}`);

  try {
    const result = await searchPixabay(
      url.searchParams.get("q") ?? "",
      page,
      type,
    );
    return ok(
      { ...result },
      { headers: { "Cache-Control": "private, max-age=3600" } },
    );
  } catch (err) {
    rethrow(err, "No se pudo buscar en Pixabay");
  }
};
