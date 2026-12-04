import { error } from "@sveltejs/kit";
import type { Prisma } from "#lib/server/generated/prisma/client.ts";
import { tokensMatch } from "./sharing.ts";

type SessionUser = App.SessionUser;
export type RegisteredUser = SessionUser & { id: bigint };

/** Exige un usuario con sesión válida y registrado en la tabla `user`. */
export function requireUser(locals: App.Locals): RegisteredUser {
  const user = locals.user;
  if (!user) throw error(401, "Inicia sesión para continuar");
  if (user.id === null)
    throw error(403, "Tu cuenta no está registrada en Cartas a Bris");
  return user as RegisteredUser;
}

export function requireAdmin(locals: App.Locals): RegisteredUser {
  const user = requireUser(locals);
  if (!user.isAdmin) throw error(403, "Solo un administrador puede hacer esto");
  return user;
}

/** El propio usuario (por id interno) o un admin. */
export function requireSelfOrAdmin(
  locals: App.Locals,
  userId: bigint,
): RegisteredUser {
  const user = requireUser(locals);
  if (user.id !== userId && !user.isAdmin)
    throw error(403, "No tienes permiso");
  return user;
}

/** Campos de usuario que se pueden mostrar públicamente (nada de email, teléfono ni firebaseUid). */
export const publicUserSelect = {
  id: true,
  userName: true,
} satisfies Prisma.userSelect;

export const finalizedInclude = {
  frame_designs: {
    select: { id: true, name: true, url: true, isPublic: true },
  },
  userCreator: { select: publicUserSelect },
  userFor: { select: publicUserSelect },
} satisfies Prisma.frames_finalizedInclude;

export const designInclude = {
  frame_types: true,
  user: { select: publicUserSelect },
} satisfies Prisma.frame_designsInclude;

/**
 * Fila de `frame_shares` del usuario con sesión, para saber si le han compartido la carta.
 * Se añade al `include` de una carta concreta (no hace falta en los listados: ahí filtra el `where`).
 */
export function sharedWithInclude(user: SessionUser | null) {
  return user?.id
    ? { where: { userId: user.id }, select: { userId: true } }
    : (false as const);
}

/** Cartas que puede ver `user`: públicas, las suyas (creadas, recibidas o compartidas con él) o todas si es admin. */
export function visibleFinalizedWhere(
  user: SessionUser | null,
): Prisma.frames_finalizedWhereInput {
  if (user?.isAdmin) return {};
  if (!user?.id) return { isPublic: true };
  return {
    OR: [
      { isPublic: true },
      { createdBy: user.id },
      { createdFor: user.id },
      { shares: { some: { userId: user.id } } },
    ],
  };
}

/** Diseños que puede ver `user`: públicos, los suyos o todos si es admin. */
export function visibleDesignWhere(
  user: SessionUser | null,
): Prisma.frame_designsWhereInput {
  if (user?.isAdmin) return {};
  if (!user?.id) return { isPublic: true };
  return { OR: [{ isPublic: true }, { createdBy: user.id }] };
}

/**
 * Puede ver la carta si es pública, si trae el token del enlace secreto, o si es su autor,
 * su destinatario, alguien con quien se compartió (`shares`, ver sharedWithInclude) o un admin.
 */
export function canSeeFinalized(
  user: SessionUser | null,
  frame: {
    isPublic: boolean | null;
    createdBy: bigint | null;
    createdFor: bigint | null;
    shareToken?: string | null;
    shares?: { userId: bigint }[];
  },
  token: string | null = null,
): boolean {
  if (frame.isPublic) return true;
  if (tokensMatch(token, frame.shareToken)) return true;
  if (!user) return false;
  if (user.isAdmin) return true;
  const id = user.id;
  if (id === null) return false;
  return (
    frame.createdBy === id ||
    frame.createdFor === id ||
    (frame.shares?.some((share) => share.userId === id) ?? false)
  );
}

/**
 * Filtros de búsqueda de diseños desde la URL: `q` (en el nombre o en el tipo, sin distinguir
 * mayúsculas) y `typeId`. Se combinan con visibleDesignWhere mediante AND.
 */
export function designSearchWhere(url: URL): Prisma.frame_designsWhereInput {
  const q = url.searchParams.get("q")?.trim().slice(0, 100);
  const typeId = url.searchParams.get("typeId");
  const filters: Prisma.frame_designsWhereInput[] = [];
  if (q) {
    filters.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { frame_types: { type: { contains: q, mode: "insensitive" } } },
      ],
    });
  }
  if (typeId && /^\d+$/.test(typeId)) filters.push({ typeId: BigInt(typeId) });
  return { AND: filters };
}

/** Puede ver el diseño si es público, si trae el token del enlace secreto, o si es su autor o un admin. */
export function canSeeDesign(
  user: SessionUser | null,
  design: {
    isPublic: boolean | null;
    createdBy: bigint | null;
    shareToken?: string | null;
  },
  token: string | null = null,
): boolean {
  if (design.isPublic) return true;
  if (tokensMatch(token, design.shareToken)) return true;
  if (!user) return false;
  if (user.isAdmin) return true;
  return user.id !== null && design.createdBy === user.id;
}

/** Autor o admin: los que pueden ver y gestionar el enlace secreto. */
export function isOwnerOrAdmin(
  user: SessionUser | null,
  createdBy: bigint | null,
): boolean {
  return (
    !!user && (user.isAdmin || (user.id !== null && user.id === createdBy))
  );
}

/** Solo el autor (o un admin) puede editar o borrar. */
export function requireOwner(
  locals: App.Locals,
  createdBy: bigint | null,
): RegisteredUser {
  const user = requireUser(locals);
  if (createdBy !== user.id && !user.isAdmin)
    throw error(403, "No tienes permiso");
  return user;
}
