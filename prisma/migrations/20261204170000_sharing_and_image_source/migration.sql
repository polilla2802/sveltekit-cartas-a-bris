-- Compartir (enlace secreto y cartas compartidas con otros usuarios) y origen de las imágenes (Pixabay).
--
-- CockroachDB 26 crea las tablas nuevas con schema_locked = true y no deja hacer ALTER TABLE sobre
-- ellas. Por eso los índices y las claves foráneas de frame_shares van dentro del CREATE TABLE.

-- AlterTable
ALTER TABLE "frame_designs" ADD COLUMN "shareToken" STRING(64);
ALTER TABLE "frame_designs" ADD COLUMN "sourceUrl" STRING(2048);
ALTER TABLE "frame_designs" ADD COLUMN "sourceCredit" STRING(255);

-- AlterTable
ALTER TABLE "frames_finalized" ADD COLUMN "shareToken" STRING(64);

-- CreateIndex
CREATE UNIQUE INDEX "frame_designs_shareToken_key" ON "frame_designs"("shareToken");
CREATE UNIQUE INDEX "frames_finalized_shareToken_key" ON "frames_finalized"("shareToken");

-- CreateTable
CREATE TABLE "frame_shares" (
    "id" INT8 NOT NULL DEFAULT unique_rowid(),
    "frameId" INT8 NOT NULL,
    "userId" INT8 NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "frame_shares_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fk_frame_shares_frame" FOREIGN KEY ("frameId") REFERENCES "frames_finalized"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "fk_frame_shares_user" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    UNIQUE INDEX "frame_shares_frameId_userId_key" ("frameId", "userId"),
    INDEX "idx_frame_shares_user" ("userId")
);
