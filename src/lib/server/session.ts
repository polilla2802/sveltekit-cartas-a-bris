import type { RequestEvent } from "@sveltejs/kit";
import prisma from "#lib/prisma.ts";
import { adminAuth } from "./firebaseAdmin";

/** Cookie con el ID token de Firebase. Firebase Hosting solo reenvía al SSR la cookie llamada `__session`. */
export const SESSION_COOKIE = "__session";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Obtiene el ID token de la petición.
 * - `Authorization: Bearer <token>`: lo usan el cliente (apiFetch) y Postman/curl.
 * - Cookie `__session`: solo se acepta en peticiones de lectura (SSR). Así una web ajena no puede
 *   aprovechar la cookie para escribir (CSRF), aunque `csrf.checkOrigin` esté desactivado.
 */
function readToken(event: RequestEvent): string | null {
  const header = event.request.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim() || null;
  }

  if (SAFE_METHODS.has(event.request.method)) {
    return event.cookies.get(SESSION_COOKIE) || null;
  }

  return null;
}

function adminUids(): Set<string> {
  return new Set(
    (process.env.ADMIN_UIDS ?? "")
      .split(",")
      .map((uid) => uid.trim())
      .filter(Boolean),
  );
}

export async function getSessionUser(
  event: RequestEvent,
): Promise<App.SessionUser | null> {
  const token = readToken(event);
  if (!token) return null;

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch {
    // Token caducado o inválido: se trata como visitante anónimo.
    return null;
  }

  const dbUser = await prisma.user.findUnique({
    where: { firebaseUid: decoded.uid },
    select: { id: true },
  });

  return {
    uid: decoded.uid,
    email: decoded.email ?? null,
    name: (decoded.name as string | undefined) ?? null,
    id: dbUser?.id ?? null,
    isAdmin: adminUids().has(decoded.uid),
  };
}
