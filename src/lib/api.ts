import { auth } from "#lib/firebase/firebase.ts";

/**
 * fetch a la API propia añadiendo `Authorization: Bearer <ID token>` si hay sesión.
 * Las escrituras (POST/PUT/DELETE) solo aceptan el token por este header, nunca por cookie.
 */
export async function apiFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = await auth.currentUser?.getIdToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(input, { ...init, headers });
}

/** Lee el mensaje de error que devuelve SvelteKit en `{ message }`. */
export async function readApiError(response: Response): Promise<string> {
  try {
    const body = await response.json();
    if (typeof body?.message === "string") return body.message;
  } catch {
    // respuesta sin JSON
  }
  return `Error ${response.status}`;
}
