import { error } from "@sveltejs/kit";
import { Prisma } from "#lib/server/generated/prisma/client.ts";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import {
  ok,
  optionalString,
  parseBooleanField,
  parseCreatedAt,
  parseId,
  parseOptionalId,
  rethrow,
} from "#lib/server/http.ts";
import {
  canSeeFinalized,
  finalizedInclude,
  isOwnerOrAdmin,
  requireOwner,
  sharedWithInclude,
} from "#lib/server/permissions.ts";
import { readShareToken } from "#lib/server/sharing.ts";
import {
  assertUsableDesign,
  assertUserExists,
  getExtraPageFiles,
  isSet,
  parseCardContent,
  parseEditorState,
  parseSpotifyTrackId,
  resolveImage,
  uploadExtraPages,
} from "#lib/server/frames.ts";
import {
  deleteUnusedImages,
  saveWithImage,
  saveWithPages,
} from "#lib/server/storage.ts";

/**
 * 200 si es pública, si trae el token del enlace secreto (`?k=`) o si el usuario es autor, destinatario
 * o alguien con quien se compartió; 403 si no; 404 si no existe.
 * `shareToken`, `hasEditorState` y `hasContent` solo se devuelven al autor (o a un admin).
 */
export const GET: RequestHandler = async ({ params, locals, url }) => {
  const id = parseId(params.id, "Frame Finalized ID");

  try {
    const frame = await prisma.frames_finalized.findUnique({
      where: { id },
      include: { ...finalizedInclude, shares: sharedWithInclude(locals.user) },
      omit: { shareToken: false },
    });
    if (!frame) throw error(404, "Carta no encontrada");
    if (!canSeeFinalized(locals.user, frame, readShareToken(url))) {
      throw error(403, "No tienes permiso para ver esta carta");
    }
    const { shareToken, shares: _shares, ...frameFinalized } = frame;
    if (!isOwnerOrAdmin(locals.user, frame.createdBy))
      return ok({ frameFinalized });

    // Al autor también se le dice si la carta se puede volver a abrir en el editor o en «Escribir carta».
    const [withState, withContent] = await Promise.all([
      prisma.frames_finalized.count({
        where: { id, NOT: { editorState: { equals: Prisma.AnyNull } } },
      }),
      prisma.frames_finalized.count({
        where: { id, NOT: { content: { equals: Prisma.AnyNull } } },
      }),
    ]);
    return ok({
      frameFinalized: {
        ...frameFinalized,
        shareToken,
        hasEditorState: withState > 0,
        hasContent: withContent > 0,
      },
    });
  } catch (err) {
    rethrow(err, "No se pudo obtener la carta");
  }
};

/**
 * Solo el autor (o admin). Todos los campos son opcionales; `userId` solo lo puede cambiar un admin.
 * La imagen se cambia subiendo `file` o indicando `url` (https; si es de otra web se guarda una copia), no las dos cosas.
 * Si cambia, la imagen anterior se borra de Storage cuando ya no la usa nadie.
 * `editorState` (estado del editor) y `content` (texto de «Escribir carta»): vacíos para borrarlos.
 * `pages`: nuevas páginas 2, 3… (sustituyen a las anteriores).
 * Si cambia la imagen y no se envía alguno de los tres, se borra: ya no corresponde a la imagen nueva.
 * Todas las imágenes se guardan en el formato estándar (1080 × 1920, recortadas al centro).
 */
export const PUT: RequestHandler = async ({ params, request, locals }) => {
  const id = parseId(params.id, "Frame Finalized ID");
  const data = await request.formData();

  try {
    const existing = await prisma.frames_finalized.findUnique({
      where: { id },
    });
    if (!existing) throw error(404, "Carta no encontrada");
    const user = requireOwner(locals, existing.createdBy);

    const designId = parseOptionalId(data.get("designId"), "designId");
    if (designId !== undefined && designId !== existing.designId) {
      await assertUsableDesign(user, designId);
    }

    const createdFor = parseOptionalId(
      data.get("createdForId"),
      "createdForId",
    );
    if (createdFor !== undefined)
      await assertUserExists(createdFor, "createdForId");

    const createdBy = parseOptionalId(data.get("userId"), "userId");
    if (createdBy !== undefined && createdBy !== existing.createdBy) {
      if (!user.isAdmin)
        throw error(403, "Solo un admin puede cambiar el autor");
      await assertUserExists(createdBy, "userId");
    }

    const trackId = parseSpotifyTrackId(data.get("trackId"));
    // Se valida antes de importar la imagen, para no dejar archivos huérfanos si falla.
    const sentEditorState = parseEditorState(data.get("editorState"));
    const sentContent = parseCardContent(data.get("content"));
    if (isSet(sentEditorState) && isSet(sentContent))
      throw error(400, "Envía editorState o content, no los dos");
    const extraPageFiles = getExtraPageFiles(data);
    const image = await resolveImage(data, "frames_finalized");
    // Imagen nueva sin estado del editor o contenido: la carta ya no corresponde a lo guardado.
    const imageChanged = !!image && image.url !== existing.url;
    const editorState =
      imageChanged && sentEditorState === undefined
        ? Prisma.DbNull
        : sentEditorState;
    const content =
      imageChanged && sentContent === undefined ? Prisma.DbNull : sentContent;
    const newPageUrls = extraPageFiles
      ? await saveWithImage(image, () => uploadExtraPages(extraPageFiles))
      : undefined;
    // Sin páginas nuevas, una imagen nueva deja la carta con una sola página.
    const extraPageUrls = newPageUrls ?? (imageChanged ? [] : undefined);

    const frameFinalized = await saveWithImage(image, () =>
      saveWithPages(newPageUrls ?? [], () =>
        prisma.frames_finalized.update({
          where: { id },
          data: {
            url: image?.url,
            name: optionalString(data.get("name")),
            trackId,
            designId,
            createdBy,
            createdFor,
            isPublic: parseBooleanField(data.get("isPublic"), "isPublic"),
            createdAt: parseCreatedAt(data.get("createdAt")),
            editorState,
            content,
            extraPageUrls,
          },
          include: finalizedInclude,
        }),
      ),
    );
    await deleteUnusedImages([
      ...(imageChanged ? [existing.url] : []),
      ...(extraPageUrls ? existing.extraPageUrls : []),
    ]);

    return ok({ message: "Carta actualizada", frameFinalized });
  } catch (err) {
    rethrow(err, "No se pudo actualizar la carta");
  }
};

/** Solo el autor (o admin). También borra sus imágenes (y las de sus páginas) de Storage. */
export const DELETE: RequestHandler = async ({ params, locals }) => {
  const id = parseId(params.id, "Frame Finalized ID");

  try {
    const existing = await prisma.frames_finalized.findUnique({
      where: { id },
      select: { createdBy: true, url: true, extraPageUrls: true },
    });
    if (!existing) throw error(404, "Carta no encontrada");
    requireOwner(locals, existing.createdBy);

    await prisma.frames_finalized.delete({ where: { id } });
    await deleteUnusedImages([existing.url, ...existing.extraPageUrls]);
    return ok({ message: `Carta ${id} eliminada` });
  } catch (err) {
    rethrow(err, "No se pudo eliminar la carta");
  }
};
