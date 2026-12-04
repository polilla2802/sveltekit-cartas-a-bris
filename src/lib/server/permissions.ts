import { error } from "@sveltejs/kit";
import type { Prisma } from "#lib/server/generated/prisma/client.ts";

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

/** Cartas que puede ver `user`: públicas, las suyas (creadas o recibidas) o todas si es admin. */
export function visibleFinalizedWhere(
  user: SessionUser | null,
): Prisma.frames_finalizedWhereInput {
  if (user?.isAdmin) return {};
  if (!user?.id) return { isPublic: true };
  return {
    OR: [{ isPublic: true }, { createdBy: user.id }, { createdFor: user.id }],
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

export function canSeeFinalized(
  user: SessionUser | null,
  frame: {
    isPublic: boolean | null;
    createdBy: bigint | null;
    createdFor: bigint | null;
  },
): boolean {
  if (frame.isPublic) return true;
  if (!user) return false;
  if (user.isAdmin) return true;
  return (
    user.id !== null &&
    (frame.createdBy === user.id || frame.createdFor === user.id)
  );
}

export function canSeeDesign(
  user: SessionUser | null,
  design: { isPublic: boolean | null; createdBy: bigint | null },
): boolean {
  if (design.isPublic) return true;
  if (!user) return false;
  if (user.isAdmin) return true;
  return user.id !== null && design.createdBy === user.id;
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
