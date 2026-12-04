import type { User as FirebaseUser } from "firebase/auth";
import { apiFetch, readApiError } from "#lib/api.ts";
import { getUserByUid } from "#utils/getUserByUid.ts";
import { deleteCurrentUser } from "./auth";

export interface RegistrationProfile {
  userName?: string;
  name?: string;
  phoneNumber?: string;
  gender?: string;
  age?: number | null;
}

/**
 * Crea el perfil en la BD para el usuario de Firebase con sesión (POST /api/users).
 * El servidor toma firebaseUid y email del token. Si falla y `rollback` es true,
 * borra la cuenta de Firebase recién creada para no dejarla a medias.
 */
export async function registerAppUser(
  profile: RegistrationProfile = {},
  rollback = true,
): Promise<void> {
  const formData = new FormData();
  for (const [key, value] of Object.entries(profile)) {
    if (value !== undefined && value !== null && value !== "") {
      formData.append(key, String(value));
    }
  }

  const response = await apiFetch("/api/users", {
    method: "POST",
    body: formData,
  });
  if (!response.ok) {
    const message = await readApiError(response);
    if (rollback) await deleteCurrentUser().catch((e) => console.error(e));
    throw new Error(message);
  }
}

/**
 * Para logins con Google: registra el perfil si todavía no existe en la BD.
 * También repara cuentas antiguas cuyo registro en la BD falló.
 * Solo se borra la cuenta de Firebase si era nueva.
 */
export async function ensureAppUser(
  user: FirebaseUser,
  isNewUser: boolean,
): Promise<void> {
  const existing = await getUserByUid(user.uid);
  if (existing) return;
  await registerAppUser({}, isNewUser);
}
