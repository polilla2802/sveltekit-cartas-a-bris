import { randomBytes, timingSafeEqual } from "node:crypto";

/** Parámetro de la URL con el token del enlace secreto: /finalizado/<id>?k=<token>. */
export const SHARE_TOKEN_PARAM = "k";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,64}$/;

/** Token nuevo para un enlace secreto: 32 bytes aleatorios en base64url (43 caracteres). */
export function newShareToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Token de la URL (`?k=`) si tiene el formato correcto; si no, null. */
export function readShareToken(url: URL): string | null {
  const token = url.searchParams.get(SHARE_TOKEN_PARAM);
  return token && TOKEN_PATTERN.test(token) ? token : null;
}

/** Compara dos tokens en tiempo constante. */
export function tokensMatch(
  given: string | null | undefined,
  stored: string | null | undefined,
): boolean {
  if (!given || !stored) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(stored);
  return a.length === b.length && timingSafeEqual(a, b);
}
