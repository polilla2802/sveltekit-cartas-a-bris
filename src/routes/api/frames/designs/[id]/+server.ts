import { error } from "@sveltejs/kit";
import { Prisma } from "@prisma/client";
import type { RequestHandler } from "./$types";
import prisma from "$lib/prisma";
import {
  getFile,
  ok,
  optionalString,
  parseBooleanField,
  parseCreatedAt,
  parseId,
  parseOptionalId,
  rethrow,
} from "$lib/server/http";
import { canSeeDesign, designInclude, requireOwner } from "$lib/server/permissions";
import { assertUserExists } from "$lib/server/frames";
import { uploadImage } from "$lib/server/storage";

/** 200 si es público o del usuario; 403 si es privado de otro; 404 si no existe. */
export const GET: RequestHandler = async ({ params, locals }) => {
  const id = parseId(params.id, "Frame Design ID");

  try {
    const frameDesign = await prisma.frame_designs.findUnique({
      where: { id },
      include: designInclude,
    });
    if (!frameDesign) throw error(404, "Diseño no encontrado");
    if (!canSeeDesign(locals.user, frameDesign)) throw error(403, "No tienes permiso para ver este diseño");
    return ok({ frameDesign });
  } catch (err) {
    rethrow(err, "No se pudo obtener el diseño");
  }
};

/** Solo el autor (o admin). Todos los campos son opcionales; `userId` solo lo puede cambiar un admin. */
export const PUT: RequestHandler = async ({ params, request, locals }) => {
  const id = parseId(params.id, "Frame Design ID");
  const data = await request.formData();

  try {
    const existing = await prisma.frame_designs.findUnique({ where: { id } });
    if (!existing) throw error(404, "Diseño no encontrado");
    const user = requireOwner(locals, existing.createdBy);

    const typeId = parseOptionalId(data.get("typeId"), "typeId");
    if (typeId !== undefined) {
      const type = await prisma.frame_types.findUnique({ where: { id: typeId } });
      if (!type) throw error(400, "typeId no existe");
    }

    const createdBy = parseOptionalId(data.get("userId"), "userId");
    if (createdBy !== undefined && createdBy !== existing.createdBy) {
      if (!user.isAdmin) throw error(403, "Solo un admin puede cambiar el autor");
      await assertUserExists(createdBy, "userId");
    }

    const file = getFile(data.get("file"));
    const url = file ? await uploadImage("frame_designs", file) : undefined;

    const frameDesign = await prisma.frame_designs.update({
      where: { id },
      data: {
        url,
        name: optionalString(data.get("name")),
        typeId,
        createdBy,
        isPublic: parseBooleanField(data.get("isPublic"), "isPublic"),
        createdAt: parseCreatedAt(data.get("createdAt")),
      },
      include: designInclude,
    });

    return ok({ message: "Diseño actualizado", frameDesign });
  } catch (err) {
    rethrow(err, "No se pudo actualizar el diseño");
  }
};

/** Solo el autor (o admin). Falla con 409 si alguna carta usa este diseño. */
export const DELETE: RequestHandler = async ({ params, locals }) => {
  const id = parseId(params.id, "Frame Design ID");

  try {
    const existing = await prisma.frame_designs.findUnique({
      where: { id },
      select: { createdBy: true },
    });
    if (!existing) throw error(404, "Diseño no encontrado");
    requireOwner(locals, existing.createdBy);

    await prisma.frame_designs.delete({ where: { id } });
    return ok({ message: `Diseño ${id} eliminado` });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003") {
      throw error(409, "No se puede borrar: hay cartas que usan este diseño");
    }
    rethrow(err, "No se pudo eliminar el diseño");
  }
};
