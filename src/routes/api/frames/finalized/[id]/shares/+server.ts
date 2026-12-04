import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import { ok, parseId, rethrow } from "#lib/server/http.ts";
import { assertUserExists } from "#lib/server/frames.ts";
import { requireOwner } from "#lib/server/permissions.ts";

const shareSelect = {
  createdAt: true,
  user: { select: { id: true, userName: true, name: true } },
} as const;

async function findFrame(id: bigint) {
  const frame = await prisma.frames_finalized.findUnique({
    where: { id },
    select: { createdBy: true, createdFor: true },
  });
  if (!frame) throw error(404, "Carta no encontrada");
  return frame;
}

/** Usuarios con los que se ha compartido la carta. Solo el autor o un admin. */
export const GET: RequestHandler = async ({ params, locals }) => {
  const id = parseId(params.id, "Frame Finalized ID");

  try {
    requireOwner(locals, (await findFrame(id)).createdBy);
    const shares = await prisma.frame_shares.findMany({
      where: { frameId: id },
      select: shareSelect,
      orderBy: { createdAt: "asc" },
    });
    return ok({ shares });
  } catch (err) {
    rethrow(err, "No se pudo obtener con quién está compartida la carta");
  }
};

/**
 * Comparte la carta con otro usuario de la app (campo `userId`): la verá en "Compartidas conmigo".
 * Si ya estaba compartida con él no cambia nada. Solo el autor o un admin.
 */
export const POST: RequestHandler = async ({ params, locals, request }) => {
  const id = parseId(params.id, "Frame Finalized ID");
  const data = await request.formData();
  const userId = parseId(data.get("userId")?.toString(), "userId");

  try {
    const frame = await findFrame(id);
    requireOwner(locals, frame.createdBy);
    if (userId === frame.createdBy)
      throw error(400, "No hace falta compartirla con su autor");
    if (userId === frame.createdFor)
      throw error(400, "Es el destinatario: ya puede verla");
    await assertUserExists(userId, "userId");

    const share = await prisma.frame_shares.upsert({
      where: { frameId_userId: { frameId: id, userId } },
      create: { frameId: id, userId },
      update: {},
      select: shareSelect,
    });
    return ok({ share });
  } catch (err) {
    rethrow(err, "No se pudo compartir la carta");
  }
};
