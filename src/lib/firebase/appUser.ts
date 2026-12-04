import { getUserByUid } from "#utils/getUserByUid.ts";
import type { User } from "#lib/types/user.ts";

let cache: { uid: string; promise: Promise<User | null> } | null = null;

/**
 * Perfil de la BD del usuario con sesión, pedido una sola vez por uid.
 * Sirve para saber, por ejemplo, si el usuario es el autor de una carta (`createdBy === user.id`).
 */
export function getAppUser(uid: string): Promise<User | null> {
  if (cache?.uid !== uid) {
    const promise = getUserByUid(uid).catch((err) => {
      cache = null;
      throw err;
    });
    cache = { uid, promise };
  }
  return cache.promise;
}
