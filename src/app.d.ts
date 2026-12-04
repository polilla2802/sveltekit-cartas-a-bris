// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
declare global {
  namespace App {
    /** Usuario autenticado en el servidor (token de Firebase verificado con el Admin SDK). */
    interface SessionUser {
      /** uid de Firebase Auth */
      uid: string;
      email: string | null;
      name: string | null;
      /** id interno en la tabla `user`; null si aún no completó el registro */
      id: bigint | null;
      /** su uid está en la variable de entorno ADMIN_UIDS */
      isAdmin: boolean;
    }

    interface Locals {
      user: SessionUser | null;
    }
  }
}

export {};
