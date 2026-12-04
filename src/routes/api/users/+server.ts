import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, optionalString, rethrow } from "#lib/server/http.ts";
import { requireUser } from "#lib/server/permissions.ts";
import {
  assertUserNameFree,
  generateUserName,
  parseProfileFields,
} from "#lib/server/users.ts";

/**
 * Directorio de usuarios (requiere sesión). Sirve para encontrar el `id` del destinatario de una carta.
 * Solo un admin recibe los perfiles completos.
 */
export const GET: RequestHandler = async ({ locals }) => {
  const user = requireUser(locals);

  try {
    const users = user.isAdmin
      ? await prisma.user.findMany({ orderBy: { id: "asc" } })
      : await prisma.user.findMany({
          select: { id: true, userName: true, name: true },
          orderBy: { userName: "asc" },
        });
    return ok({ users });
  } catch (err) {
    rethrow(err, "No se pudieron obtener los usuarios");
  }
};

/**
 * Registra en la BD al usuario de Firebase que hace la petición (requiere su ID token).
 * firebaseUid y email salen del token, no del formulario.
 * form-data: userName, name, phoneNumber, gender (M/F/O), age.
 * Si no llega userName (registro con Google) se genera uno único a partir del nombre o del email.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
  const session = locals.user;
  if (!session)
    throw error(401, "Inicia sesión en Firebase antes de registrarte");
  if (session.id !== null) throw error(409, "Este usuario ya está registrado");

  const data = await request.formData();
  const profile = parseProfileFields(data);
  const email = session.email ?? optionalString(data.get("email"));
  if (!email) throw error(400, "email es obligatorio");

  try {
    const emailTaken = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (emailTaken) throw error(409, "Ya existe un usuario con ese email");

    let userName: string;
    if (profile.userName) {
      await assertUserNameFree(profile.userName);
      userName = profile.userName;
    } else {
      userName = await generateUserName(
        profile.name ?? session.name ?? email.split("@")[0],
      );
    }

    const user = await prisma.user.create({
      data: {
        firebaseUid: session.uid,
        email,
        userName,
        name: profile.name ?? session.name ?? userName,
        phoneNumber: profile.phoneNumber,
        gender: profile.gender,
        age: profile.age,
      },
    });

    return ok({ message: "Usuario registrado", user });
  } catch (err) {
    rethrow(err, "No se pudo registrar el usuario");
  }
};
