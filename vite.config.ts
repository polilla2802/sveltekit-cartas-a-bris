import adapter from "@sveltejs/adapter-vercel";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import * as dotenv from "dotenv";

dotenv.config({ path: `.env.${process.env.NODE_ENV}` });

// Get the port from the environment variables, default to 8000 if not set
const port = process.env.VITE_PORT ? parseInt(process.env.VITE_PORT) : 5173;

export default defineConfig({
  define: {
    "process.env.VITE_FIREBASE_API_KEY": JSON.stringify(
      process.env.VITE_FIREBASE_API_KEY,
    ),
    "process.env.VITE_FIREBASE_AUTH_DOMAIN": JSON.stringify(
      process.env.VITE_FIREBASE_AUTH_DOMAIN,
    ),
    "process.env.VITE_FIREBASE_PROJECT_ID": JSON.stringify(
      process.env.VITE_FIREBASE_PROJECT_ID,
    ),
    "process.env.VITE_FIREBASE_STORAGE_BUCKET": JSON.stringify(
      process.env.VITE_FIREBASE_STORAGE_BUCKET,
    ),
    "process.env.VITE_FIREBASE_MESSAGING_SENDER_ID": JSON.stringify(
      process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    ),
    "process.env.VITE_FIREBASE_APP_ID": JSON.stringify(
      process.env.VITE_FIREBASE_APP_ID,
    ),
  },
  plugins: [
    sveltekit({
      preprocess: vitePreprocess(),
      // Vercel con Node 22 (debe coincidir con la versión de Node del proyecto en Vercel).
      adapter: adapter({ runtime: "nodejs22.x" }),

      csrf: {
        // Se confía en cualquier origen para poder subir cartas/diseños con multipart/form-data desde
        // Postman o curl (no envían cabecera Origin y SvelteKit las rechazaría). Equivale al antiguo
        // `checkOrigin: false` de SvelteKit 2.
        // Es seguro porque las escrituras solo aceptan el token en `Authorization: Bearer`, nunca por
        // cookie (ver src/lib/server/session.ts), y un navegador no puede añadir ese header desde otra web.
        trustedOrigins: ["*"],
      },
    }),
  ],
  server: { port },
  preview: { port },
});
