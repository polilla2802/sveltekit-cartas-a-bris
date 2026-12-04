import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, rethrow } from "#lib/server/http.ts";

/** Perfil por uid de Firebase. Solo el propio usuario (o un admin). 404 si aún no está registrado. */
export const GET: RequestHandler = async ({ params, locals }) => {
  const session = locals.user;
  if (!session) throw error(401, "Inicia sesión para continuar");
  if (session.uid !== params.uid && !session.isAdmin)
    throw error(403, "No tienes permiso");

  try {
    const user = await prisma.user.findUnique({
      where: { firebaseUid: params.uid },
    });
    if (!user) throw error(404, "Usuario no registrado");
    return ok({ user });
  } catch (err) {
    rethrow(err, "No se pudo obtener el usuario");
  }
};
