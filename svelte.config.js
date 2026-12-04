import adapter from "@sveltejs/adapter-vercel";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

/** @type {import('@sveltejs/kit').Config} */
const config = {
  kit: {
    // Vercel con Node 22 (debe coincidir con la versión de Node del proyecto en Vercel).
    adapter: adapter({ runtime: "nodejs22.x" }),
    csrf: {
      // Desactivado para poder subir cartas/diseños con multipart/form-data desde Postman o curl
      // (no envían cabecera Origin y SvelteKit las rechazaría).
      // Es seguro porque las escrituras solo aceptan el token en `Authorization: Bearer`, nunca por
      // cookie (ver src/lib/server/session.ts), y un navegador no puede añadir ese header desde otra web.
      checkOrigin: false,
    },
    alias: {
      $lib: "src/lib",
      $utils: "src/utils",
    },
  },
  preprocess: vitePreprocess(),
};

export default config;
