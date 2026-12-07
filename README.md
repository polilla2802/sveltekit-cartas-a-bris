# Cartas a Bris 💌

Web para crear y compartir **cartas personalizadas**: imágenes hechas sobre un diseño, dirigidas a una persona y, opcionalmente, con una canción de Spotify. Las cartas y los diseños pueden ser públicos (aparecen en la galería) o privados (solo los ven el autor y el destinatario).

**Stack:** SvelteKit 3 · Svelte 5 · TypeScript · Tailwind 4 · Prisma 7 + CockroachDB · Firebase (Auth, Storage) · Vercel

📖 La documentación técnica completa (arquitectura, modelo de datos, permisos, API y despliegue) está en **[DOCUMENTACION.md](DOCUMENTACION.md)**.

## Puesta en marcha

Requisitos: Node 22.17 o superior (la versión de Vercel; `nvm use` toma la de `.nvmrc`) y acceso a los proyectos de Firebase y a la base de datos.

```bash
npm install
# crea .env.development (ver variables abajo)
npm run prisma:migrate:deploy   # aplica las migraciones en la BD de dev
npm run dev
```

### Variables de entorno

Van en `.env.development` y `.env.production`, que no se suben a git.

```bash
VITE_PORT=3000
DATABASE_URL=postgresql://...

# Firebase (web)
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=

# Firebase Admin SDK (servidor). Necesario para subir imágenes, en local y en Vercel.
FIREBASE_ADMIN_CLIENT_EMAIL=
FIREBASE_ADMIN_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# Opcional: uids de Firebase con permisos de admin, separados por comas
ADMIN_UIDS=

# Búsqueda de imágenes en Pixabay (pestaña Pixabay del formulario de diseño)
PIXABAY_API_KEY=
```

## Scripts útiles

| Comando                                      | Qué hace                                                                         |
| -------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm run dev`                                | Servidor de desarrollo                                                           |
| `npm run build` / `npm run preview`          | Build de producción y vista previa                                               |
| `npm run check`                              | Chequeo de tipos (svelte-check)                                                  |
| `npm run token:dev -- tu@email.com`          | ID token de Firebase para usar la API desde Postman/curl                         |
| `npm run token:dev -- --google tu@gmail.com` | Lo mismo para cuentas de Google (usa la cuenta de servicio)                      |
| `npm run storage:clean:dev`                  | Lista las imágenes de Storage que ya no usa nadie (`-- --delete` para borrarlas) |
| `npm run fonts:update`                       | Actualiza el catálogo de Google Fonts que ofrece «Escribir carta»                |
| `npm run prisma:migrate:dev -- --name x`     | Crea y aplica una migración en dev                                               |
| `npm run prisma:migrate:prod`                | Aplica las migraciones en producción                                             |
| `npm run prisma:seed:dev`                    | Carga los datos de ejemplo                                                       |

## Crear cartas y diseños

Todas las cartas y diseños nuevos siguen el **[formato estándar](docs/formato-cartas.md)**: 9:16 a 1080 × 1920, con los mismos márgenes y cuatro textos con su posición, tamaño, color y fuente por defecto: autor (Lora, en mayúsculas), título (Dancing Script), contenido manuscrito (Patrick Hand) que se ajusta solo, y fecha. Cada texto puede llevar cualquier fuente de Google Fonts y su propio estilo. El servidor convierte cualquier imagen subida a ese tamaño, recortando al centro.

Con sesión iniciada: **Mis diseños → Nuevo diseño**, **Mis cartas → Escribir carta** (autor, título, contenido y fecha sobre un diseño: cada texto puede llevar su fuente de Google Fonts, grosor, cursiva, mayúsculas, espaciado, interlineado, tamaño y color, y se mueve con su indicador; el contenido se ajusta a su caja y, si no cabe, sigue en otra página; borrador en el navegador, descarga en PNG y se puede volver a editar) o **Mis cartas → Subir carta**. La imagen puede ser un archivo, la URL de una imagen de otra web o, en los diseños, una imagen buscada en Pixabay (en los dos últimos casos el servidor guarda una copia). Desde la página de una carta se puede compartir (WhatsApp, Telegram, Facebook, X, enlace, QR), crear un enlace secreto para las privadas o compartirla con otros usuarios. El autor ve un botón **Editar** en la página de la carta o del diseño.

También se pueden crear con la API, enviando el token de Firebase (con `-F "url=https://…"` en lugar de `file` para usar una imagen de otra web):

```bash
curl -X POST http://localhost:3000/api/frames/finalized \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@./carta.png" -F "name=Feliz aniversario" \
  -F "designId=<id>" -F "createdForId=<id del destinatario>" -F "isPublic=false"
```

Todos los endpoints y sus permisos están en [DOCUMENTACION.md § 7](DOCUMENTACION.md#7-api-rest).

**Postman:** importa los tres archivos de [postman/](postman/) (colección + entornos dev y prod). Con `firebaseApiKey`, `firebaseEmail` y `firebasePassword` rellenos en el entorno, el token se obtiene y renueva solo.

## Asistentes de IA

El repo incluye las [Agent Skills oficiales de Prisma](https://github.com/prisma/skills) (`.agents/skills/`, con enlaces en `.claude/skills/` y `.windsurf/skills/`): guías de Prisma 7 que leen asistentes como Claude Code o Windsurf al trabajar con la base de datos. No forman parte de la app. Ver [DOCUMENTACION.md § 12](DOCUMENTACION.md#12-asistentes-de-ia-agent-skills-de-prisma).

## Despliegue

**Vercel**, con `@sveltejs/adapter-vercel` y runtime `nodejs22.x` (ver `vite.config.ts`). Cada push a `main` despliega producción. Las variables de entorno se configuran en _Settings → Environment Variables_ del proyecto en Vercel.

Si cambias la versión de Node en Vercel, cambia también `runtime` en `vite.config.ts`.

Las reglas de Storage se publican con `firebase deploy --only storage`.

Se trabaja en la rama `dev` y se integra en `main`.
