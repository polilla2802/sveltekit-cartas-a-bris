import { error, isHttpError } from "@sveltejs/kit";
import { Prisma } from "#lib/server/generated/prisma/client.ts";
import { bigIntToString } from "#utils/bigIntToString.ts";

/** Respuesta JSON convirtiendo los BigInt (ids) a string. */
export function ok(
  body: Record<string, unknown>,
  init?: ResponseInit,
): Response {
  return Response.json(JSON.parse(JSON.stringify(body, bigIntToString)), init);
}

/** Convierte un parámetro de ruta en id BigInt; 400 si no es un número entero positivo. */
export function parseId(
  value: string | undefined | null,
  label = "id",
): bigint {
  if (!value || !/^\d+$/.test(value)) {
    throw error(400, `${label} inválido`);
  }
  return BigInt(value);
}

/** Igual que parseId pero para campos opcionales de un formulario. */
export function parseOptionalId(
  value: FormDataEntryValue | null,
  label: string,
): bigint | undefined {
  if (value === null || value === "") return undefined;
  return parseId(value.toString(), label);
}

export function parseBooleanField(
  value: FormDataEntryValue | null,
  label: string,
): boolean | undefined {
  if (value === null || value === "") return undefined;
  const normalized = value.toString().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  throw error(400, `${label} debe ser "true" o "false"`);
}

/** createdAt opcional en milisegundos desde epoch. */
export function parseCreatedAt(
  value: FormDataEntryValue | null,
): Date | undefined {
  if (value === null || value === "") return undefined;
  const date = new Date(Number(value));
  if (isNaN(date.getTime())) {
    throw error(400, "createdAt inválido (usa milisegundos desde epoch)");
  }
  return date;
}

export function optionalString(
  value: FormDataEntryValue | null,
): string | undefined {
  if (value === null) return undefined;
  const text = value.toString().trim();
  return text === "" ? undefined : text;
}

export function getFile(value: FormDataEntryValue | null): File | null {
  return value instanceof File && value.size > 0 ? value : null;
}

/**
 * Traduce errores a respuestas HTTP: deja pasar los `error()` de SvelteKit,
 * mapea los errores conocidos de Prisma y oculta el resto tras un 500 genérico.
 */
export function rethrow(err: unknown, fallback: string): never {
  if (isHttpError(err)) throw err;

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2025") throw error(404, "Registro no encontrado");
    if (err.code === "P2002")
      throw error(409, "Ya existe un registro con esos datos únicos");
    if (err.code === "P2003")
      throw error(409, "Operación bloqueada por registros relacionados");
  }

  console.error(err);
  throw error(500, fallback);
}
