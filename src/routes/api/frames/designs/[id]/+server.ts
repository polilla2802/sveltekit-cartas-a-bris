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
  canSeeDesign,
  designInclude,
  isOwnerOrAdmin,
  requireOwner,
} from "#lib/server/permissions.ts";
import { readShareToken } from "#lib/server/sharing.ts";
import {
  assertUserExists,
  parseImageSource,
  resolveImage,
} from "#lib/server/frames.ts";
import { deleteUnusedImages, saveWithImage } from "#lib/server/storage.ts";

/**
 * 200 si es público, si trae el token del enlace secreto (`?k=`) o es del usuario; 403 si no;
 * 404 si no existe. `shareToken` solo se devuelve al autor (o a un admin).
 */
export const GET: RequestHandler = async ({ params, locals, url }) => {
  const id = parseId(params.id, "Frame Design ID");

  try {
    const design = await prisma.frame_designs.findUnique({
      where: { id },
      include: designInclude,
      omit: { shareToken: false },
    });
    if (!design) throw error(404, "Diseño no encontrado");
    if (!canSeeDesign(locals.user, design, readShareToken(url)))
      throw error(403, "No tienes permiso para ver este diseño");
    const { shareToken, ...frameDesign } = design;
    return ok({
      frameDesign: isOwnerOrAdmin(locals.user, design.createdBy)
        ? { ...frameDesign, shareToken }
        : frameDesign,
    });
  } catch (err) {
    rethrow(err, "No se pudo obtener el diseño");
  }
};

/**
 * Solo el autor (o admin). Todos los campos son opcionales; `userId` solo lo puede cambiar un admin.
 * La imagen se cambia subiendo `file` o indicando `url` (https; si es de otra web se guarda una copia), no las dos cosas.
 * Si cambia, la imagen anterior se borra de Storage cuando ya no la usa nadie.
 */
export const PUT: RequestHandler = async ({ params, request, locals }) => {
  const id = parseId(params.id, "Frame Design ID");
  const data = await request.formData();

  try {
    const existing = await prisma.frame_designs.findUnique({ where: { id } });
    if (!existing) throw error(404, "Diseño no encontrado");
    const user = requireOwner(locals, existing.createdBy);

    const typeId = parseOptionalId(data.get("typeId"), "typeId");
    if (typeId !== undefined) {
      const type = await prisma.frame_types.findUnique({
        where: { id: typeId },
      });
      if (!type) throw error(400, "typeId no existe");
    }

    const createdBy = parseOptionalId(data.get("userId"), "userId");
    if (createdBy !== undefined && createdBy !== existing.createdBy) {
      if (!user.isAdmin)
        throw error(403, "Solo un admin puede cambiar el autor");
      await assertUserExists(createdBy, "userId");
    }

    // Se valida el origen antes de importar la imagen, para no dejar archivos huérfanos si falla.
    const sentSource = parseImageSource(data, false);
    const image = await resolveImage(data, "frame_designs");
    const imageChanged = !!image && image.url !== existing.url;
    const source =
      imageChanged && sentSource.sourceUrl === undefined
        ? parseImageSource(data, true)
        : sentSource;

    const frameDesign = await saveWithImage(image, () =>
      prisma.frame_designs.update({
        where: { id },
        data: {
          url: image?.url,
          name: optionalString(data.get("name")),
          typeId,
          createdBy,
          isPublic: parseBooleanField(data.get("isPublic"), "isPublic"),
          createdAt: parseCreatedAt(data.get("createdAt")),
          ...source,
        },
        include: designInclude,
      }),
    );
    if (image && image.url !== existing.url)
      await deleteUnusedImages([existing.url]);

    return ok({ message: "Diseño actualizado", frameDesign });
  } catch (err) {
    rethrow(err, "No se pudo actualizar el diseño");
  }
};

/** Solo el autor (o admin). Falla con 409 si alguna carta usa este diseño. También borra su imagen de Storage. */
export const DELETE: RequestHandler = async ({ params, locals }) => {
  const id = parseId(params.id, "Frame Design ID");

  try {
    const existing = await prisma.frame_designs.findUnique({
      where: { id },
      select: { createdBy: true, url: true },
    });
    if (!existing) throw error(404, "Diseño no encontrado");
    requireOwner(locals, existing.createdBy);

    await prisma.frame_designs.delete({ where: { id } });
    await deleteUnusedImages([existing.url]);
    return ok({ message: `Diseño ${id} eliminado` });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2003"
    ) {
      throw error(409, "No se puede borrar: hay cartas que usan este diseño");
    }
    rethrow(err, "No se pudo eliminar el diseño");
  }
};
