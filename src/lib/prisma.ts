import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "#lib/server/generated/prisma/client.ts";

// Prisma 7 se conecta con un "driver adapter". CockroachDB habla el protocolo de PostgreSQL,
// así que se usa el de pg.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
// `shareToken` (enlace secreto), `editorState` (estado del editor, puede pesar cientos de KB) y
// `content` (texto de una carta con formato; ya va dibujado en su imagen) no salen
// en las consultas salvo que se pidan con `omit: { campo: false }` o `select`: así no se filtran ni
// cargan en listados ni respuestas de la API.
const prisma = new PrismaClient({
  adapter,
  omit: {
    frames_finalized: { shareToken: true, editorState: true, content: true },
    frame_designs: { shareToken: true },
  },
});

export default prisma;
