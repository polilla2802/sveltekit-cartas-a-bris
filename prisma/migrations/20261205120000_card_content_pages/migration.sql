-- Formato estándar de cartas: contenido estructurado (título, estrofas, fecha, tema) y páginas adicionales.
-- AlterTable
ALTER TABLE "frames_finalized" ADD COLUMN     "content" JSONB;
ALTER TABLE "frames_finalized" ADD COLUMN     "extraPageUrls" STRING[] DEFAULT ARRAY[]::STRING[];
