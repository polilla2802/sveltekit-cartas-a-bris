import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
} from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";

/**
 * Firebase Admin SDK (solo servidor).
 *
 * Credenciales:
 * - Si existen FIREBASE_ADMIN_CLIENT_EMAIL y FIREBASE_ADMIN_PRIVATE_KEY se usa esa cuenta de servicio
 *   (necesario en local para subir imágenes).
 * - Si no, se usan las credenciales por defecto del entorno (Cloud Functions / GOOGLE_APPLICATION_CREDENTIALS).
 *
 * Verificar tokens solo necesita el projectId, así que el login funciona aunque falten las credenciales.
 */
function createAdminApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;

  const projectId = process.env.VITE_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(
    /\\n/g,
    "\n",
  );

  return initializeApp({
    credential:
      clientEmail && privateKey
        ? cert({ projectId, clientEmail, privateKey })
        : applicationDefault(),
    projectId,
    storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
  });
}

const adminApp = createAdminApp();

export const adminAuth = getAuth(adminApp);
export const adminStorage = getStorage(adminApp);
