import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "#lib/server/generated/prisma/client.ts";

// Prisma 7 se conecta con un "driver adapter". CockroachDB habla el protocolo de PostgreSQL,
// así que se usa el de pg.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

export default prisma;
