import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import {
  getFile,
  ok,
  optionalString,
  parseBooleanField,
  parseCreatedAt,
  parseOptionalId,
  rethrow,
} from "#lib/server/http.ts";
import {
  finalizedInclude,
  requireUser,
  visibleFinalizedWhere,
} from "#lib/server/permissions.ts";
import {
  assertUsableDesign,
  assertUserExists,
  parseSpotifyTrackId,
  resolveCreator,
} from "#lib/server/frames.ts";
import { saveWithImage, uploadImage } from "#lib/server/storage.ts";

/** Cartas visibles para quien pregunta: públicas + creadas o recibidas por él (todas si es admin). */
export const GET: RequestHandler = async ({ locals }) => {
  try {
    const framesFinalized = await prisma.frames_finalized.findMany({
      where: visibleFinalizedWhere(locals.user),
      include: finalizedInclude,
      orderBy: { createdAt: "desc" },
    });
    return ok({ framesFinalized });
  } catch (err) {
    rethrow(err, "No se pudieron obtener las cartas");
  }
};

/**
 * Crea una carta. Requiere sesión.
 * form-data: file*, name*, designId*, createdForId*, isPublic*, trackId (id o enlace de Spotify),
 *            createdAt (ms), userId (solo admin, para crear a nombre de otro)
 */
export const POST: RequestHandler = async ({ request, locals }) => {
  const user = requireUser(locals);
  const data = await request.formData();

  const file = getFile(data.get("file"));
  const name = optionalString(data.get("name"));
  const designId = parseOptionalId(data.get("designId"), "designId");
  const createdFor = parseOptionalId(data.get("createdForId"), "createdForId");
  const isPublic = parseBooleanField(data.get("isPublic"), "isPublic");
  const trackId = parseSpotifyTrackId(data.get("trackId"));
  const createdBy = resolveCreator(
    user,
    parseOptionalId(data.get("userId"), "userId"),
  );

  if (!file) throw error(400, "file es obligatorio");
  if (!name) throw error(400, "name es obligatorio");
  if (designId === undefined) throw error(400, "designId es obligatorio");
  if (createdFor === undefined) throw error(400, "createdForId es obligatorio");
  if (isPublic === undefined) throw error(400, "isPublic es obligatorio");

  try {
    await assertUsableDesign(user, designId);
    await assertUserExists(createdFor, "createdForId");
    if (createdBy !== user.id) await assertUserExists(createdBy, "userId");

    const url = await uploadImage("frames_finalized", file);

    // Si falla el guardado, se borra la imagen recién subida.
    const frameFinalized = await saveWithImage({ url, uploaded: true }, () =>
      prisma.frames_finalized.create({
        data: {
          url,
          name,
          trackId,
          designId,
          createdBy,
          createdFor,
          isPublic,
          createdAt: parseCreatedAt(data.get("createdAt")),
        },
        include: finalizedInclude,
      }),
    );

    return ok({ frameFinalized, message: "Carta creada", url });
  } catch (err) {
    rethrow(err, "No se pudo crear la carta");
  }
};
