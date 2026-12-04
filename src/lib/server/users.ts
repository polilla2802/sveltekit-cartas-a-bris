import { error } from "@sveltejs/kit";
import prisma from "#lib/prisma.ts";
import { optionalString } from "./http";

const GENDERS = new Set(["M", "F", "O"]);

export interface ProfileFields {
  userName?: string;
  name?: string;
  phoneNumber?: string;
  gender?: string;
  age?: number;
}

/** Lee y valida los campos editables del perfil. Los vacíos quedan como undefined. */
export function parseProfileFields(data: FormData): ProfileFields {
  const userName = optionalString(data.get("userName"));
  const name = optionalString(data.get("name"));
  const phoneNumber = optionalString(data.get("phoneNumber"));
  const gender = optionalString(data.get("gender"))?.toUpperCase();
  const ageText = optionalString(data.get("age"));

  if (userName && userName.length > 255)
    throw error(400, "userName es demasiado largo");
  if (name && name.length > 255) throw error(400, "name es demasiado largo");
  if (phoneNumber && !/^[0-9+\-\s()]{5,20}$/.test(phoneNumber)) {
    throw error(400, "phoneNumber inválido");
  }
  if (gender && !GENDERS.has(gender))
    throw error(400, 'gender debe ser "M", "F" u "O"');

  let age: number | undefined;
  if (ageText !== undefined) {
    age = Number(ageText);
    if (!Number.isInteger(age) || age < 0 || age > 120) {
      throw error(400, "age debe ser un número entero entre 0 y 120");
    }
  }

  return { userName, name, phoneNumber, gender, age };
}

export async function assertUserNameFree(
  userName: string,
  exceptId?: bigint,
): Promise<void> {
  const taken = await prisma.user.findUnique({
    where: { userName },
    select: { id: true },
  });
  if (taken && taken.id !== exceptId)
    throw error(409, "Ese nombre de usuario ya está en uso");
}

/**
 * Para registros con Google (sin userName elegido): usa el nombre visible o el email
 * y, si ya existe, le añade un sufijo numérico.
 */
export async function generateUserName(base: string): Promise<string> {
  const clean = base.trim().slice(0, 200) || "usuario";
  let candidate = clean;
  for (let attempt = 0; attempt < 10; attempt++) {
    const taken = await prisma.user.findUnique({
      where: { userName: candidate },
      select: { id: true },
    });
    if (!taken) return candidate;
    candidate = `${clean}-${Math.floor(1000 + Math.random() * 9000)}`;
  }
  throw error(409, "No se pudo generar un nombre de usuario único");
}
