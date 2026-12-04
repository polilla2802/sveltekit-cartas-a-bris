import { defineConfig } from "prisma/config";

// Configuración del CLI de Prisma (migraciones, seed, generate).
// DATABASE_URL llega por el entorno: los scripts de npm la cargan con dotenv-cli desde
// .env.development o .env.production, y en Vercel es una variable del proyecto.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL ?? "",
  },
});
