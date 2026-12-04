-- Estado del editor de cartas (objetos de Fabric.js) para poder volver a editar una carta.

-- AlterTable
ALTER TABLE "frames_finalized" ADD COLUMN "editorState" JSONB;
