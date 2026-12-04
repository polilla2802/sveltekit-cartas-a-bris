import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, parseId, rethrow } from "#lib/server/http.ts";
import { requireSelfOrAdmin } from "#lib/server/permissions.ts";
import { assertUserNameFree, parseProfileFields } from "#lib/server/users.ts";

/** Perfil completo. Solo el propio usuario o un admin. */
export const GET: RequestHandler = async ({ params, locals }) => {
  const id = parseId(params.id, "User ID");
  requireSelfOrAdmin(locals, id);

  try {
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw error(404, "Usuario no encontrado");
    return ok({ user });
  } catch (err) {
    rethrow(err, "No se pudo obtener el usuario");
  }
};

/**
 * Edita el perfil. Solo el propio usuario o un admin.
 * form-data opcional: userName, name, phoneNumber, gender, age.
 * firebaseUid y email no se pueden cambiar aquí (vienen de Firebase Auth).
 */
export const PUT: RequestHandler = async ({ params, request, locals }) => {
  const id = parseId(params.id, "User ID");
  requireSelfOrAdmin(locals, id);

  const profile = parseProfileFields(await request.formData());

  try {
    if (profile.userName) await assertUserNameFree(profile.userName, id);

    const user = await prisma.user.update({
      where: { id },
      data: profile,
    });
    return ok({ message: "Usuario actualizado", user });
  } catch (err) {
    rethrow(err, "No se pudo actualizar el usuario");
  }
};

/**
 * Borra el usuario de la BD (sus cartas y diseños quedan sin autor). No borra la cuenta de Firebase.
 * Solo el propio usuario o un admin.
 */
export const DELETE: RequestHandler = async ({ params, locals }) => {
  const id = parseId(params.id, "User ID");
  requireSelfOrAdmin(locals, id);

  try {
    await prisma.user.delete({ where: { id } });
    return ok({ message: `Usuario ${id} eliminado` });
  } catch (err) {
    rethrow(err, "No se pudo eliminar el usuario");
  }
};
