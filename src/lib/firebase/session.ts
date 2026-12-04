import { browser } from "$app/environment";
import { onIdTokenChanged, type User } from "firebase/auth";
import { writable } from "svelte/store";
import { auth } from "./firebase";

/** Debe coincidir con SESSION_COOKIE en $lib/server/session.ts (Firebase Hosting solo reenvía `__session`). */
const SESSION_COOKIE = "__session";

export interface AuthState {
  user: User | null;
  /** false hasta que Firebase resuelve la sesión guardada en el navegador */
  ready: boolean;
}

/** Estado de login en el cliente. Úsalo en lugar de llamar a auth.onAuthStateChanged en cada página. */
export const authState = writable<AuthState>({ user: null, ready: false });

function writeSessionCookie(token: string) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  // El ID token dura 1 hora; Firebase lo renueva solo y onIdTokenChanged vuelve a escribir la cookie.
  document.cookie = `${SESSION_COOKIE}=${token}; Path=/; Max-Age=3600; SameSite=Lax${secure}`;
}

function clearSessionCookie() {
  document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

let started = false;

/**
 * Escucha los cambios del token de Firebase y copia el ID token a la cookie `__session`
 * para que el servidor (SSR) sepa quién está viendo la página. Se llama una vez desde +layout.svelte.
 */
export function startAuthSession() {
  if (!browser || started) return;
  started = true;

  onIdTokenChanged(auth, async (user) => {
    if (user) {
      try {
        writeSessionCookie(await user.getIdToken());
      } catch (e) {
        console.error("No se pudo obtener el ID token", e);
        clearSessionCookie();
      }
    } else {
      clearSessionCookie();
    }
    authState.set({ user, ready: true });
  });
}
