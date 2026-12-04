import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "#lib/server/generated/prisma/client.ts";

// Prisma 7 se conecta con un "driver adapter". CockroachDB habla el protocolo de PostgreSQL,
// así que se usa el de pg.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
// `shareToken` (enlace secreto) nunca sale en las consultas salvo que se pida con
// `omit: { shareToken: false }` o `select`: así no se filtra en listados ni respuestas de la API.
const prisma = new PrismaClient({
  adapter,
  omit: {
    frames_finalized: { shareToken: true },
    frame_designs: { shareToken: true },
  },
});

export default prisma;
