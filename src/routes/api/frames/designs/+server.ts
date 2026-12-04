import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import prisma from "#lib/prisma.ts";
import {
  ok,
  optionalString,
  parseBooleanField,
  parseCreatedAt,
  parseOptionalId,
  rethrow,
} from "#lib/server/http.ts";
import {
  designInclude,
  designSearchWhere,
  requireUser,
  visibleDesignWhere,
} from "#lib/server/permissions.ts";
import {
  parseImageSource,
  resolveCreator,
  resolveImage,
} from "#lib/server/frames.ts";
import { saveWithImage } from "#lib/server/storage.ts";

/**
 * Diseños visibles para quien pregunta: públicos + los suyos (todos si es admin).
 * Filtros opcionales: `?q=` (nombre o tipo) y `?typeId=`.
 */
export const GET: RequestHandler = async ({ locals, url }) => {
  try {
    const frameDesigns = await prisma.frame_designs.findMany({
      where: { AND: [visibleDesignWhere(locals.user), designSearchWhere(url)] },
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
 * form-data: file* o url*, (url: imagen de otra web, que se copia a Storage, o de nuestro Storage),
 *            typeId*, isPublic*, name, createdAt (ms), userId (solo admin, para crear a nombre de otro),
 *            sourceUrl y sourceCredit (origen de la imagen y su autor, p. ej. de Pixabay, para la atribución)
 */
export const POST: RequestHandler = async ({ request, locals }) => {
  const user = requireUser(locals);
  const data = await request.formData();

  const typeId = parseOptionalId(data.get("typeId"), "typeId");
  const isPublic = parseBooleanField(data.get("isPublic"), "isPublic");
  const createdBy = resolveCreator(
    user,
    parseOptionalId(data.get("userId"), "userId"),
  );

  if (!data.get("file") && !data.get("url")?.toString().trim()) {
    throw error(400, "Envía la imagen: file (archivo) o url");
  }
  if (typeId === undefined) throw error(400, "typeId es obligatorio");
  if (isPublic === undefined) throw error(400, "isPublic es obligatorio");
  const source = parseImageSource(data, true);

  try {
    const type = await prisma.frame_types.findUnique({ where: { id: typeId } });
    if (!type) throw error(400, "typeId no existe");

    const image = await resolveImage(data, "frame_designs");
    if (!image) throw error(400, "Envía la imagen: file (archivo) o url");
    const { url } = image;

    // Si falla el guardado, se borra la imagen recién subida (si se subió en esta petición).
    const frameDesign = await saveWithImage(image, () =>
      prisma.frame_designs.create({
        data: {
          url,
          name: optionalString(data.get("name")),
          typeId,
          createdBy,
          isPublic,
          createdAt: parseCreatedAt(data.get("createdAt")),
          ...source,
        },
        include: designInclude,
      }),
    );

    return ok({ frameDesign, message: "Diseño creado", url });
  } catch (err) {
    rethrow(err, "No se pudo crear el diseño");
  }
};
