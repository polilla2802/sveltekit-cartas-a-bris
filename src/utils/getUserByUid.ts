import { apiFetch, readApiError } from "#lib/api.ts";
import type { User } from "#lib/types/user.ts";

/** Perfil de la BD del usuario de Firebase con sesión. Devuelve null si aún no está registrado. */
export async function getUserByUid(uid: string): Promise<User | null> {
  const response = await apiFetch(
    `/api/users/firebase/${encodeURIComponent(uid)}`,
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(await readApiError(response));

  const data: { user: User } = await response.json();
  return data.user;
}
