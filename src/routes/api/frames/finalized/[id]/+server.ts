import { error } from "@sveltejs/kit";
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
  parseSpotifyTrackId,
  resolveImage,
} from "#lib/server/frames.ts";
import { deleteUnusedImages, saveWithImage } from "#lib/server/storage.ts";

/**
 * 200 si es pública, si trae el token del enlace secreto (`?k=`) o si el usuario es autor, destinatario
 * o alguien con quien se compartió; 403 si no; 404 si no existe.
 * `shareToken` solo se devuelve al autor (o a un admin).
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
    return ok({
      frameFinalized: isOwnerOrAdmin(locals.user, frame.createdBy)
        ? { ...frameFinalized, shareToken }
        : frameFinalized,
    });
  } catch (err) {
    rethrow(err, "No se pudo obtener la carta");
  }
};

/**
 * Solo el autor (o admin). Todos los campos son opcionales; `userId` solo lo puede cambiar un admin.
 * La imagen se cambia subiendo `file` o indicando `url` (https; si es de otra web se guarda una copia), no las dos cosas.
 * Si cambia, la imagen anterior se borra de Storage cuando ya no la usa nadie.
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
    const image = await resolveImage(data, "frames_finalized");

    const frameFinalized = await saveWithImage(image, () =>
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
        },
        include: finalizedInclude,
      }),
    );
    if (image && image.url !== existing.url)
      await deleteUnusedImages([existing.url]);

    return ok({ message: "Carta actualizada", frameFinalized });
  } catch (err) {
    rethrow(err, "No se pudo actualizar la carta");
  }
};

/** Solo el autor (o admin). También borra su imagen de Storage. */
export const DELETE: RequestHandler = async ({ params, locals }) => {
  const id = parseId(params.id, "Frame Finalized ID");

  try {
    const existing = await prisma.frames_finalized.findUnique({
      where: { id },
      select: { createdBy: true, url: true },
    });
    if (!existing) throw error(404, "Carta no encontrada");
    requireOwner(locals, existing.createdBy);

    await prisma.frames_finalized.delete({ where: { id } });
    await deleteUnusedImages([existing.url]);
    return ok({ message: `Carta ${id} eliminada` });
  } catch (err) {
    rethrow(err, "No se pudo eliminar la carta");
  }
};
