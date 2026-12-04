import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import {
  getFile,
  ok,
  optionalString,
  parseBooleanField,
  parseCreatedAt,
  parseOptionalId,
  rethrow,
} from "#lib/server/http.ts";
import {
  designInclude,
  requireUser,
  visibleDesignWhere,
} from "#lib/server/permissions.ts";
import { resolveCreator } from "#lib/server/frames.ts";
import { saveWithImage, uploadImage } from "#lib/server/storage.ts";

/** Diseños visibles para quien pregunta: públicos + los suyos (todos si es admin). */
export const GET: RequestHandler = async ({ locals }) => {
  try {
    const frameDesigns = await prisma.frame_designs.findMany({
      where: visibleDesignWhere(locals.user),
      include: designInclude,
      orderBy: { createdAt: "desc" },
    });
    return ok({ frameDesigns });
  } catch (err) {
    rethrow(err, "No se pudieron obtener los diseños");
  }
};

/**
 * Crea un diseño. Requiere sesión.
 * form-data: file*, typeId*, isPublic*, name, createdAt (ms), userId (solo admin, para crear a nombre de otro)
 */
export const POST: RequestHandler = async ({ request, locals }) => {
  const user = requireUser(locals);
  const data = await request.formData();

  const file = getFile(data.get("file"));
  const typeId = parseOptionalId(data.get("typeId"), "typeId");
  const isPublic = parseBooleanField(data.get("isPublic"), "isPublic");
  const createdBy = resolveCreator(
    user,
    parseOptionalId(data.get("userId"), "userId"),
  );

  if (!file) throw error(400, "file es obligatorio");
  if (typeId === undefined) throw error(400, "typeId es obligatorio");
  if (isPublic === undefined) throw error(400, "isPublic es obligatorio");

  try {
    const type = await prisma.frame_types.findUnique({ where: { id: typeId } });
    if (!type) throw error(400, "typeId no existe");

    const url = await uploadImage("frame_designs", file);

    // Si falla el guardado, se borra la imagen recién subida.
    const frameDesign = await saveWithImage({ url, uploaded: true }, () =>
      prisma.frame_designs.create({
        data: {
          url,
          name: optionalString(data.get("name")),
          typeId,
          createdBy,
          isPublic,
          createdAt: parseCreatedAt(data.get("createdAt")),
        },
        include: designInclude,
      }),
    );

    return ok({ frameDesign, message: "Diseño creado", url });
  } catch (err) {
    rethrow(err, "No se pudo crear el diseño");
  }
};
