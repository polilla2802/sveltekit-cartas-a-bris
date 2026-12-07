import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import {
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
  getExtraPageFiles,
  parseCardContent,
  parseEditorState,
  parseSpotifyTrackId,
  resolveCreator,
  resolveImage,
  uploadExtraPages,
} from "#lib/server/frames.ts";
import { saveWithImage, saveWithPages } from "#lib/server/storage.ts";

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
 * form-data: file* o url*, (url: imagen de otra web, que se copia a Storage, o de nuestro Storage),
 *            name*, designId*, createdForId*, isPublic*, trackId (id o enlace de Spotify),
 *            createdAt (ms), userId (solo admin, para crear a nombre de otro),
 *            content (JSON del formato estándar, para poder volver a editarla con «Escribir carta»;
 *            ver parseCardContent),
 *            pages (archivos de las páginas 2, 3…; uno por campo, máx. 5)
 * Todas las imágenes se guardan en el formato estándar: 1080 × 1920, recortadas al centro.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
  const user = requireUser(locals);
  const data = await request.formData();

  const name = optionalString(data.get("name"));
  const designId = parseOptionalId(data.get("designId"), "designId");
  const createdFor = parseOptionalId(data.get("createdForId"), "createdForId");
  const isPublic = parseBooleanField(data.get("isPublic"), "isPublic");
  const trackId = parseSpotifyTrackId(data.get("trackId"));
  const createdBy = resolveCreator(
    user,
    parseOptionalId(data.get("userId"), "userId"),
  );

  if (!data.get("file") && !data.get("url")?.toString().trim()) {
    throw error(400, "Envía la imagen: file (archivo) o url");
  }
  if (!name) throw error(400, "name es obligatorio");
  if (designId === undefined) throw error(400, "designId es obligatorio");
  if (createdFor === undefined) throw error(400, "createdForId es obligatorio");
  if (isPublic === undefined) throw error(400, "isPublic es obligatorio");
  // editorState (editor libre, ya no existe): solo se admite vacío.
  parseEditorState(data.get("editorState"));
  const content = parseCardContent(data.get("content"));
  const extraPageFiles = getExtraPageFiles(data);

  try {
    await assertUsableDesign(user, designId);
    await assertUserExists(createdFor, "createdForId");
    if (createdBy !== user.id) await assertUserExists(createdBy, "userId");

    const image = await resolveImage(data, "frames_finalized");
    if (!image) throw error(400, "Envía la imagen: file (archivo) o url");
    const { url } = image;
    const extraPageUrls = extraPageFiles
      ? await saveWithImage(image, () => uploadExtraPages(extraPageFiles))
      : [];

    // Si falla el guardado, se borran las imágenes recién subidas (si se subieron en esta petición).
    const frameFinalized = await saveWithImage(image, () =>
      saveWithPages(extraPageUrls, () =>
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
            content,
            extraPageUrls,
          },
          include: finalizedInclude,
        }),
      ),
    );

    return ok({ frameFinalized, message: "Carta creada", url });
  } catch (err) {
    rethrow(err, "No se pudo crear la carta");
  }
};
