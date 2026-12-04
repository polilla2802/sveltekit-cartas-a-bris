import { error } from "@sveltejs/kit";
import { randomUUID } from "node:crypto";
import { adminStorage } from "./firebaseAdmin";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export type ImageFolder = "frame_designs" | "frames_finalized";

/**
 * Sube una imagen a Firebase Storage con el Admin SDK y devuelve su URL pública de descarga.
 * El nombre lleva un UUID delante para que dos archivos con el mismo nombre no se sobrescriban.
 * El Admin SDK no pasa por storage.rules, así que las reglas pueden seguir bloqueando todo acceso directo.
 */
export async function uploadImage(folder: ImageFolder, file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw error(400, "El archivo debe ser una imagen");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw error(400, "La imagen no puede pesar más de 10 MB");
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${folder}/${randomUUID()}-${safeName}`;
  const token = randomUUID();

  const bucket = adminStorage.bucket();
  await bucket.file(path).save(Buffer.from(await file.arrayBuffer()), {
    resumable: false,
    metadata: {
      contentType: file.type,
      // Token de descarga de Firebase: permite construir la misma URL que da getDownloadURL en el cliente.
      metadata: { firebaseStorageDownloadTokens: token },
    },
  });

  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
}
