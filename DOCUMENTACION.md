# Cartas a Bris — Documentación técnica

> Versión del proyecto: `2.2.0+13` (ver `package.json`). Describe el código de la rama `dev`.

## 1. ¿Qué es?

**Cartas a Bris** es una web para crear y compartir **cartas personalizadas** (imágenes) dirigidas a una persona concreta. Hay dos conceptos principales:

| Concepto en la UI | Modelo en BD       | Ruta pública       | Qué es                                                                                                                                                             |
| ----------------- | ------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Diseño**        | `frame_designs`    | `/diseños/[id]`    | Una plantilla o fondo (imagen) con un tipo: romántico, navidad, galáctico…                                                                                         |
| **Carta**         | `frames_finalized` | `/finalizado/[id]` | La carta terminada: imagen final hecha sobre un diseño, con autor (`createdBy`), destinatario (`createdFor`) y, opcionalmente, una canción de Spotify (`trackId`). |

Cada diseño y cada carta puede ser **pública** (aparece en las galerías) o **privada**. Una carta privada solo la ven su autor y su destinatario. Un diseño privado solo lo ve su autor.

Con sesión iniciada, los diseños y las cartas se crean desde la web (**Mis diseños → Nuevo diseño** y **Mis cartas → Subir carta**) y su autor los puede editar o borrar desde su página de detalle (**Editar**). La imagen se sube desde el dispositivo o se indica la URL de una imagen de otra web (por ejemplo de Pinterest): el servidor guarda una copia. Las imágenes se diseñan fuera, por ejemplo en Canva. También se puede usar la API directamente desde Postman o `curl` (ver la [sección 7.4](#74-ejemplo-crear-una-carta-desde-postman-o-curl)).

---

## 2. Stack

| Capa                       | Tecnología                                                                                                                   |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Framework                  | **SvelteKit 3** + **Svelte 5** con runes (TypeScript 6, Vite 8), con `@sveltejs/adapter-vercel` 7 (runtime `nodejs22.x`)     |
| Estilos                    | **Tailwind CSS 4** (tema en `@theme` de app.css) + CSS en cada componente + fuentes locales en `static/fonts`                |
| Base de datos              | **CockroachDB** (compatible con Postgres) vía **Prisma 7** (adaptador `@prisma/adapter-pg`)                                  |
| Autenticación              | **Firebase Auth** en el navegador (email/password y Google) + **Firebase Admin SDK** en el servidor para verificar el token  |
| Almacenamiento de imágenes | **Firebase Storage** (`frame_designs/` y `frames_finalized/`); las subidas las hace el servidor con el Admin SDK             |
| Hosting                    | **Vercel** (SSR en funciones serverless con Node 22)                                                                         |
| Servicios externos         | Spotify embed (reproductor) y API de Pixabay (búsqueda de imágenes). El QR se genera en el servidor con la librería `qrcode` |
| Cartas («Escribir carta»)  | `<canvas>` del navegador ([render.ts](src/lib/carta/render.ts)), sin librerías                                               |
| Formato de las imágenes    | **sharp** en el servidor: todo diseño o carta nuevo se guarda en 1080 × 1920 (sección 5.6)                                   |
| Iconos                     | `@iconify/svelte`                                                                                                            |

Importaciones internas con _subpath imports_ de Node (`imports` en package.json): `#lib/…` → `src/lib/…` y `#utils/…` → `src/utils/…`, siempre con extensión (`#lib/api.ts`). La configuración de SvelteKit está en [vite.config.ts](vite.config.ts) (en SvelteKit 3 ya no existe `svelte.config.js`).

---

## 3. Estructura de carpetas

```
├── .agents/skills/            # Agent Skills de Prisma para asistentes de IA (sección 12)
├── .claude/skills/            # Enlaces simbólicos a .agents/skills (Claude Code)
├── .windsurf/skills/          # Enlaces simbólicos a .agents/skills (Windsurf)
├── skills-lock.json           # Versión instalada de cada skill (origen y hash)
├── docs/
│   └── formato-cartas.md      # Formato estándar de cartas (9:16, componentes, tipografía, modelo de datos)
├── prisma/
│   ├── schema.prisma          # Modelo de datos (CockroachDB)
│   ├── migrations/            # Historial de migraciones SQL
│   └── seed.ts                # Seeder: carga los JSON de src/lib/seeders
├── scripts/
│   ├── get-id-token.mjs       # Obtiene un ID token de Firebase para Postman/curl
│   ├── google-fonts.mjs       # Actualiza el catálogo de Google Fonts de las cartas
│   └── storage-cleanup.mjs    # Lista (y borra) imágenes huérfanas de Storage
├── src/
│   ├── app.html               # Plantilla HTML (favicons, <title>)
│   ├── app.d.ts               # Tipos globales: App.Locals.user (App.SessionUser)
│   ├── hooks.server.ts        # Verifica el token de cada petición y rellena locals.user
│   ├── lib/
│   │   ├── api.ts             # apiFetch(): fetch con "Authorization: Bearer <token>"
│   │   ├── carta/             # Formato estándar de cartas (cliente y servidor)
│   │   │   ├── formato.ts     #   medidas, tipos (Carta, Estrofa…), validación del contenido
│   │   │   ├── fuentes.ts     #   catálogo de Google Fonts (fuentes-google.json) y variantes
│   │   │   ├── google-fonts.ts#   carga de fuentes y vistas previas (solo navegador)
│   │   │   └── render.ts      #   maquetación y dibujo en <canvas> (solo navegador)
│   │   ├── components/
│   │   │   ├── carta/         # CartaForm.svelte («Escribir carta»), SelectorFuente y ControlesTipografia
│   │   │   ├── frames/        # FrameDesign.svelte, FrameFinalized.svelte (tarjeta o vista individual)
│   │   │   ├── messages/      # Welcome.svelte (título de página)
│   │   │   └── navigation/    # Header, MobileMenu, Footer
│   │   ├── firebase/          # SDK de Firebase para el navegador
│   │   │   ├── firebase.ts    #   inicialización
│   │   │   ├── auth.ts        #   login, registro, logout
│   │   │   ├── session.ts     #   store authState + cookie __session
│   │   │   └── registration.ts#   alta del perfil en la BD tras registrarse
│   │   ├── server/            # Solo servidor (SvelteKit impide importarlo desde el cliente)
│   │   │   ├── firebaseAdmin.ts # Firebase Admin SDK (auth + storage)
│   │   │   ├── session.ts     #   lectura y verificación del token
│   │   │   ├── permissions.ts #   reglas de acceso y consultas que filtran lo visible
│   │   │   ├── http.ts        #   respuesta JSON, parseo y validación, errores
│   │   │   ├── frames.ts      #   validaciones de cartas y diseños (diseño usable, Spotify…)
│   │   │   ├── users.ts       #   validación del perfil y nombres de usuario únicos
│   │   │   ├── normalize.ts   #   paso de las imágenes al formato (1080 × 1920) con sharp
│   │   │   └── storage.ts     #   subida y borrado de imágenes
│   │   ├── prisma.ts          # Instancia única de PrismaClient (con el adaptador de pg)
│   │   ├── seeders/*.json     # Datos de ejemplo para el seed
│   │   ├── styles/app.css     # Tailwind + @font-face + estilos globales
│   │   └── types/             # Interfaces de las respuestas de la API
│   ├── routes/
│   │   ├── api/               # Endpoints REST (+server.ts)
│   │   └── …                  # Páginas (ver sección 6)
│   └── utils/                 # Auxiliares de cliente (fechas, QR, isNew, routing…)
├── static/                    # favicon, fuentes (también Lora y Patrick Hand, OFL), imágenes (sobre, "nuevo"), logos, sonidos
├── firebase.json / .firebaserc / storage.rules
├── prisma.config.ts           # CLI de Prisma: URL de la BD, migraciones y seed
└── vite.config.ts             # Configuración de SvelteKit (adapter, CSRF), carga .env.<NODE_ENV> e inyecta las variables de Firebase
```

---

## 4. Modelo de datos

Definido en [prisma/schema.prisma](prisma/schema.prisma). Todos los `id` son `BigInt` autoincrementales (en CockroachDB se generan con `unique_rowid()`, así que **no son consecutivos**).

```mermaid
erDiagram
    user ||--o{ frame_designs : "crea (createdBy → userId)"
    user ||--o{ frames_finalized : "crea (createdBy → userId)"
    user ||--o{ frames_finalized : "recibe (createdFor → forUserId)"
    frame_types ||--o{ frame_designs : "clasifica (typeId)"
    frame_designs ||--o{ frames_finalized : "se usa en (designId)"
    frames_finalized ||--o{ frame_shares : "compartida con"
    user ||--o{ frame_shares : "la ve en Compartidas conmigo"

    user {
        BigInt id PK
        String firebaseUid UK "uid de Firebase Auth"
        String userName UK
        String name
        String email UK
        String gender "M / F / O"
        Int age
        String phoneNumber
    }
    frame_types {
        BigInt id PK
        String type "romantic, christmas, galactic…"
    }
    frame_designs {
        BigInt id PK
        String url "URL de Firebase Storage"
        String name
        BigInt typeId FK
        BigInt createdBy FK "columna userId"
        Boolean isPublic
        String shareToken UK "enlace secreto (?k=)"
        String sourceUrl "origen de la imagen (Pixabay…)"
        String sourceCredit "autor, para la atribución"
    }
    frames_finalized {
        BigInt id PK
        String url "URL de Firebase Storage"
        String name
        BigInt designId FK
        String trackId "id de canción de Spotify"
        BigInt createdBy FK "columna userId"
        BigInt createdFor FK "columna forUserId"
        Boolean isPublic
        String shareToken UK "enlace secreto (?k=)"
        Json editorState "editor libre (ya no existe), solo cartas antiguas"
        Json content "autor, título, estrofas, fecha, tema y estilos (Escribir carta)"
        String[] extraPageUrls "páginas 2, 3… de la carta"
    }
    frame_shares {
        BigInt id PK
        BigInt frameId FK
        BigInt userId FK
    }
```

Notas:

- En Prisma los campos se llaman `createdBy` y `createdFor`, pero en la base de datos las columnas son `userId` y `forUserId` (por `@map`).
- Todas las tablas tienen `createdAt` y `updatedAt` (salvo `frame_types`).
- Al borrar un `frame_type` se borran sus diseños en cascada. **No** se puede borrar un diseño que tenga cartas (FK `ON DELETE RESTRICT`); la API responde `409`.
- Si se borra un usuario, sus diseños y cartas quedan con `createdBy`/`createdFor = NULL`.
- La tabla `user` **no guarda contraseñas**: la contraseña la gestiona Firebase.
- `frame_shares` tiene un índice único `(frameId, userId)` y sus filas se borran en cascada al borrar la carta o el usuario.
- **`shareToken` nunca sale de la BD por accidente**: el cliente de Prisma ([src/lib/prisma.ts](src/lib/prisma.ts)) lo omite en todas las consultas (`omit` global). Solo lo leen las comprobaciones de permisos (`omit: { shareToken: false }` o `select`) y solo se devuelve al autor o a un admin.
- **`editorState`** (JSONB) guarda los objetos de las cartas hechas con el antiguo editor libre (Fabric.js), que se quitó: ya no se puede crear ni abrir. La API solo acepta vaciarlo (`editorState` vacío) y se borra si se cambia la imagen o se vuelve a guardar la carta con _Escribir carta_. Sigue en el `omit` global (podía pesar hasta 1,5 MB).
- **`content`** (JSONB) guarda el texto de una carta hecha con _Escribir carta_ en el modelo del formato estándar (versión 3: autor, título, estrofas, fecha, tema y la posición, tamaño, color, fuente y estilo de cada texto; sección 5.6). Es `NULL` en las demás y se borra si se cambia la imagen fuera de ese formulario. También está en el `omit` global.
- **`extraPageUrls`** (`STRING[]`, `[]` por defecto) son las imágenes de las páginas 2, 3… de una carta de varias páginas; la página 1 es `url`. Se borran de Storage con la carta o al sustituirlas.

### Serialización de BigInt

`JSON.stringify` no soporta `BigInt`. Todos los endpoints responden con `ok()` ([src/lib/server/http.ts](src/lib/server/http.ts)), que convierte los BigInt a string. **En el JSON todos los ids llegan como strings** (`"id": "981234567890"`), y así están tipados en [src/lib/types](src/lib/types).

---

## 5. Cómo funciona

### 5.1 Autenticación y usuarios

Hay dos identidades enlazadas por `firebaseUid`:

1. **Firebase Auth**: gestiona el login y la sesión en el navegador (`localStorage`).
2. **Tabla `user`** en CockroachDB: perfil de la app (userName, nombre, edad…). Es la que se usa para relacionar cartas y diseños.

El servidor sabe quién hace cada petición gracias al **ID token** de Firebase:

| Desde                                        | Cómo viaja el token                    | Para qué                       |
| -------------------------------------------- | -------------------------------------- | ------------------------------ |
| Postman / curl                               | Header `Authorization: Bearer <token>` | Todo, incluidas las escrituras |
| Llamadas del navegador a la API (`apiFetch`) | Header `Authorization: Bearer <token>` | Todo, incluidas las escrituras |
| Páginas renderizadas en el servidor (SSR)    | Cookie `__session`                     | **Solo lecturas** (GET)        |

- [hooks.server.ts](src/hooks.server.ts) llama a `getSessionUser()` ([src/lib/server/session.ts](src/lib/server/session.ts)) en cada petición. Esta función verifica el token con el Admin SDK, busca el usuario en la BD y deja el resultado en `locals.user`: `{ uid, email, name, id, isAdmin }`. `id` es `null` si la cuenta de Firebase todavía no tiene perfil en la BD.
- La cookie se llama `__session` por compatibilidad con Firebase Hosting, que borra cualquier otra cookie antes de llegar al SSR. En Vercel el nombre da igual.
- La cookie solo se acepta en peticiones de lectura. Así una web ajena no puede aprovecharla para escribir (CSRF).

En el navegador, [src/lib/firebase/session.ts](src/lib/firebase/session.ts):

- Expone el store `authState` (`{ user, ready }`). Header, menú y páginas lo usan en lugar de registrar cada uno su propio `onAuthStateChanged`.
- Escucha `onIdTokenChanged` y copia el ID token a la cookie `__session`. El token dura 1 hora y Firebase lo renueva solo.
- [+layout.svelte](src/routes/+layout.svelte) compara el usuario del navegador con el que vio el servidor (`data.sessionUid`, de [+layout.server.ts](src/routes/+layout.server.ts)). Si no coinciden (login, logout o token caducado), ejecuta `refreshAll()` para que los `load` del servidor se repitan con la sesión correcta.

```mermaid
sequenceDiagram
    participant U as Navegador
    participant F as Firebase Auth
    participant API as /api/users
    participant DB as CockroachDB

    Note over U: /register (email) o Google en /register o /login
    U->>F: createUserWithEmailAndPassword / signInWithPopup(Google)
    F-->>U: UserCredential (uid + ID token)
    U->>API: POST /api/users + Authorization: Bearer <token>
    API->>API: firebaseUid y email salen del token verificado
    API->>DB: valida userName y email únicos e inserta user
    alt Falla el registro en BD (cuenta nueva)
        U->>F: deleteCurrentUser() (revierte la cuenta de Firebase)
    end
    U->>U: goto("/") → el layout resincroniza la sesión con el servidor
```

- **Registro con email** ([register/+page.svelte](src/routes/register/+page.svelte)): pide usuario, nombre, email, contraseña y, opcionalmente, teléfono, edad y sexo.
- **Google** (en `/register` o en `/login`): `ensureAppUser()` ([registration.ts](src/lib/firebase/registration.ts)) crea el perfil si no existe. El servidor genera un `userName` único a partir del nombre de Google (añade un sufijo si ya existe). Esto también repara cuentas antiguas cuyo registro en la BD había fallado.
- **Logout** ([logout/+page.svelte](src/routes/logout/+page.svelte)): `signOut`, se borra la cookie y se redirige a `/`.

### 5.2 Carga de datos en las páginas

- **SSR (`+page.server.ts`)**: las galerías públicas y las páginas de detalle cargan sus datos en el servidor llamando a la propia API con el `fetch` de SvelteKit, que reenvía la cookie `__session`. Así funcionan las meta etiquetas Open Graph y Twitter.
- **Cliente**: las páginas personales esperan a `authState.ready`, obtienen el `id` interno con `getUserByUid()` y llaman a la API con `apiFetch`.

La API devuelve los listados ya ordenados por `createdAt` descendente.

### 5.3 Permisos

Los permisos se deciden **en el servidor** ([src/lib/server/permissions.ts](src/lib/server/permissions.ts)):

| Recurso                    | Lo puede ver                                                                                               | Lo puede editar o borrar     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Carta pública              | Todos                                                                                                      | Su autor o un admin          |
| Carta privada              | Su autor, su destinatario, los usuarios con los que se compartió, quien tenga el enlace secreto o un admin | Su autor o un admin          |
| Diseño público             | Todos                                                                                                      | Su autor o un admin          |
| Diseño privado             | Su autor, quien tenga el enlace secreto o un admin                                                         | Su autor o un admin          |
| Tipos de diseño            | Todos                                                                                                      | Solo admin                   |
| Perfil de usuario completo | El propio usuario o un admin                                                                               | El propio usuario o un admin |

- En las respuestas, el autor y el destinatario solo incluyen `{ id, userName }`. Nunca se exponen email, teléfono ni `firebaseUid`.
- Al crear una carta solo se puede usar un diseño público o propio.
- El autor (`createdBy`) siempre es el usuario de la sesión. Un admin puede indicar `userId` para crear a nombre de otra persona.
- **Admin**: usuarios cuyo uid de Firebase está en la variable `ADMIN_UIDS`.
- **Enlace secreto.** `/finalizado/<id>?k=<token>` (o `/diseños/<id>?k=…`) deja ver una carta o diseño privados sin sesión. El token son 32 bytes aleatorios (base64url, 43 caracteres) y se compara en tiempo constante ([sharing.ts](src/lib/server/sharing.ts)). Lo crea, cambia o desactiva el autor; al cambiarlo, el anterior deja de funcionar. Las APIs de lectura (`GET /api/frames/.../:id` y `/image`) aceptan el mismo `?k=`.
- **Compartir con usuarios** (solo cartas). El autor añade usuarios de la app, que ven la carta en `/compartidas-conmigo` y en el listado de cartas visibles. Cada usuario puede quitarse de la lista.

En `/finalizado/[id]` y `/diseños/[id]`, si la API responde `403` el `load` devuelve `forbidden: true` **sin los datos de la carta**, y la página muestra "No tienes permiso". Mientras el navegador resincroniza la sesión con el servidor, la página muestra "Cargando…" en lugar del aviso.

### 5.4 Compartir, código QR y SEO

- **QR.** El `load` de las páginas de detalle genera el QR en el servidor con la librería `qrcode` ([getQRcode.ts](src/utils/getQRcode.ts)): un PNG en data URL que apunta a `<origin>/finalizado/<id>` o `<origin>/diseños/<id>`. No depende de ningún servicio externo y se puede descargar.
- **Vista previa al compartir.** `og:image` y `twitter:image` son la imagen de la carta o del diseño (antes era el QR). Si un diseño no tiene imagen se usa `static/images/carta-final.png`. Una carta privada no tiene vista previa en WhatsApp o en redes: quien genera la vista previa no tiene sesión y recibe el aviso de "sin permiso".
- **Botones** ([ShareBar.svelte](src/lib/components/share/ShareBar.svelte)), debajo de la carta o del diseño:
  - _Compartir_: menú nativo del sistema (Web Share API). Solo aparece en navegadores que lo soportan, sobre todo móviles. Comparte el enlace y un texto, no el archivo: Safari exige llamar a `share()` dentro del clic, sin descargas antes.
  - _WhatsApp_, _Telegram_, _Facebook_ y _X_: abren la página de compartir de cada red con el enlace.
  - _Copiar enlace_: portapapeles, o un `prompt` con el enlace si el navegador no deja.
  - _Descargar imagen_: `GET /api/frames/finalized/:id/image` o `/api/frames/designs/:id/image`. Comprueba los mismos permisos que ver la carta o el diseño y responde con un `302` a una URL firmada de Cloud Storage (V4, 5 minutos) con `Content-Disposition: attachment` y un nombre legible. La firma se hace en local con la cuenta de servicio. No se sirve la imagen desde nuestra función porque Vercel limita las respuestas a 4,5 MB y las imágenes pueden ocupar 10 MB.
  - _Descargar QR_: el PNG del QR.
- En una carta o un diseño privados se avisa de que el enlace solo funciona para quien ya puede verlos. Si hay enlace secreto, los botones, la descarga y el QR usan el enlace con `?k=`, y el aviso dice que cualquiera con el enlace puede verla.
- **Panel del autor** ([AccessPanel.svelte](src/lib/components/share/AccessPanel.svelte)), plegado bajo los botones, solo para el autor: crear, copiar, cambiar o desactivar el enlace secreto y, en las cartas, compartir con usuarios (buscador) o dejar de hacerlo. Tras cada cambio se recargan los datos de la página (`refreshAll`), porque el QR depende del enlace.

### 5.5 Búsqueda de diseños y Pixabay

- **Galería** (`/diseños`): buscador por nombre o tipo y filtro por tipo. Usa la URL (`/diseños?q=flores&typeId=…`), así que funciona sin JavaScript y la búsqueda se puede compartir. La API acepta los mismos `?q=` (sin distinguir mayúsculas, en el nombre del diseño o del tipo) y `?typeId=` en `GET /api/frames/designs` y `/public`.
- **Pixabay** ([pixabay.ts](src/lib/server/pixabay.ts), [PixabayPicker.svelte](src/lib/components/forms/PixabayPicker.svelte)): el formulario de diseño tiene una pestaña _Pixabay_ para buscar fotos, ilustraciones y vectores. Al elegir una, el formulario envía su `largeImageURL` (1280 px) como `url`, y el servidor guarda una copia en Storage como con cualquier URL. También envía `sourceUrl` (página de la imagen en Pixabay) y `sourceCredit` (autor). La página del diseño muestra "Imagen de <autor> en pixabay.com".
- El buscador pide por defecto imágenes **verticales** (`orientation=vertical`): el diseño se recorta a 9:16 y Pixabay da como mucho 1280 px, así que una imagen apaisada quedaría muy ampliada y borrosa. Se puede elegir _Cualquier forma_ u _Horizontales_.
- La clave (`PIXABAY_API_KEY`) solo la usa el servidor: el navegador llama a `GET /api/pixabay`, que pide sesión para proteger el cupo (100 peticiones por minuto).
- Condiciones de la API de Pixabay que se cumplen: las respuestas se **cachean 24 h** (en memoria de cada instancia del servidor; en Vercel, mientras la función siga en caliente), las imágenes **no se enlazan de forma permanente** (se copian) y se indica que vienen de Pixabay en el buscador y en el diseño.
- Si cambia la imagen de un diseño y no se envía `sourceUrl`, el origen se borra: la imagen nueva ya no viene de ahí.

### 5.6 Formato estándar de cartas

Todas las cartas y diseños nuevos siguen [docs/formato-cartas.md](docs/formato-cartas.md) (versión 3): lienzo vertical **9:16 de 1080 × 1920**, márgenes laterales de 80 px, zonas seguras de 160 px arriba y 200 px abajo, y cuatro **componentes** con una posición, un tamaño, un color y una **fuente de Google Fonts con su estilo** (grosor, cursiva, mayúsculas, espaciado, interlineado) por defecto, como la carta de ejemplo: **título** arriba en Dancing Script (112 px, casi negro), **contenido** manuscrito en Patrick Hand que se ajusta solo a su caja (por defecto, 920 × 1330: casi toda la carta, con el texto a 48 px del borde; de 84 a 40 px), con **subtítulos** de estrofa en Lora, y abajo, en la misma fila, el **autor** a la izquierda firmado con un indicador delante (`-José`, Lora 44 px, gris) y la **fecha** a la derecha (Lora 44 px, DD-MM-YYYY). Texto gris oscuro, sin sombra y sin velo por defecto. Las medidas, los componentes y la validación están en [formato.ts](src/lib/carta/formato.ts); los tokens CSS y la clase `.carta`, en [app.css](src/lib/styles/app.css).

- **Imágenes en el servidor** ([normalize.ts](src/lib/server/normalize.ts), con sharp): todo diseño o carta que se sube (archivo, URL o Pixabay) se convierte a 1080 × 1920 recortando al centro (_cover_; antes se aplica la rotación EXIF, y se amplía si es más pequeña). Los diseños se guardan en **WebP de 500 KB como máximo** (se baja la calidad hasta que cabe) y las cartas en **JPEG al 90 %**. Si la imagen ya cumple (1080 × 1920; JPEG o PNG en cartas, WebP o JPEG ≤ 500 KB en diseños), se guarda tal cual: así las que exporta _Escribir carta_ no se recomprimen.
- **Diseños y cartas anteriores** no se han reprocesado. Los diseños se muestran siempre en 9:16 a sangre (`object-fit: cover`), que es como se usan de fondo, así que se ven igual que los nuevos. En las listas, las cartas también se muestran en 9:16; en su página, la imagen completa. Si se usa en una carta la URL de una imagen antigua de nuestro bucket, se guarda una copia en el formato.
- Los formularios de subida muestran la vista previa ya recortada en 9:16.
- **_Escribir carta_** ([CartaForm.svelte](src/lib/components/carta/CartaForm.svelte), `/mis-cartas/escribir?designId=…`) es la única forma de crear una carta en la web (además de subir una imagen ya hecha). A la izquierda (arriba en el móvil), las páginas de la carta dibujadas en un `<canvas>` de 1080 × 1920 con [render.ts](src/lib/carta/render.ts); a la derecha, el diseño de fondo, los **textos** (_De parte de_, _Título_, el **contenido** en estrofas con subtítulo opcional y la _Fecha_), el **fondo** (velo detrás de los textos, de 0 a 100 % con su color, y ajuste _cover_ o _contain_ con color de relleno) y los datos de la carta.
  - **Componentes**: cada texto tiene un marco en la vista previa. Al tocarlo (o al escribir en su campo) se elige, y la barra de arriba cambia su **fuente** (selector de Google Fonts: recomendadas, búsqueda por nombre y categorías, con cada nombre escrito en su fuente; [SelectorFuente.svelte](src/lib/components/carta/SelectorFuente.svelte)), su **grosor**, la **cursiva**, las **mayúsculas**, el **espaciado** y el **interlineado** ([ControlesTipografia.svelte](src/lib/components/carta/ControlesTipografia.svelte)), su **tamaño** (en su rango; el contenido tiene además _Automático_) y su **color**, y tiene _Centrar_ y _Restablecer_. Cada uno tiene además su **alineación** (izquierda, centro o derecha): en el autor, el título y la fecha coloca el texto a 128 px del borde izquierdo, en el centro o a 128 px del derecho (y `x` pasa a ser su borde izquierdo, su centro o su borde derecho); en el contenido alinea sus líneas dentro de la caja. El autor tiene el campo _Antes del nombre_ con su indicador (`-` por defecto; hasta 5 caracteres, vacío para quitarlo). El contenido tiene un botón _Subtítulos_ para dar estilo propio a los subtítulos de las estrofas (también se eligen al escribir en un subtítulo); su tamaño es un porcentaje del contenido y, mientras tengan su mismo color, cambian de color con él. El **tamaño de la caja del contenido** se cambia con el **tirador** de su esquina inferior derecha (arrastrándolo, el ancho crece hacia los dos lados y el alto hacia abajo; o, seleccionado, con las flechas: 8 px, 40 con Mayúsculas) o con los controles _Ancho_ (320–1080 px) y _Alto_ (desde 320 px hasta el final de la carta). Cada texto se **mueve con su indicador** (el círculo con flechas a su izquierda): arrastrándolo (con ratón o con el dedo; se pega a menos de 12 px al centro o, si va alineado a un lado, a su margen de 128 px, y aparece una guía) o con las flechas del teclado (4 px; 40 con Mayúsculas). _Restablecer estilos_ vuelve a los valores por defecto.
  - **Fuentes** ([fuentes.ts](src/lib/carta/fuentes.ts), [google-fonts.ts](src/lib/carta/google-fonts.ts)): el catálogo ([fuentes-google.json](src/lib/carta/fuentes-google.json), unas 1600 familias con alfabeto latino) se genera con `npm run fonts:update` a partir de la lista pública de fonts.google.com, sin clave. Al elegir una fuente, el navegador añade la hoja de estilos de esa variante (`fonts.googleapis.com/css2?family=…:ital,wght@…`) y espera a que se descarguen los caracteres del texto antes de dibujar, porque el canvas no pide las fuentes por su cuenta. Las vistas previas del selector piden solo las letras del nombre (`text=`), de 15 en 15, y se registran con otro nombre (`FontFace`) para no mezclarse con la fuente completa. Las variantes por defecto se sirven desde `static/fonts/`. Si una fuente no carga, se avisa y al guardar se pide confirmar. Google recibe la IP de quien escribe la carta (no la de quien la ve: la carta es una imagen).
  - **Maquetación** (§3 y §6 del formato): el título en la primera página y la fecha en la última; el autor, en la última si está en la mitad de abajo (por defecto) o en la primera si se sube. Las cartas guardadas antes de que hubiera alineación (traen `x` sin `alineacion`) se abren con sus textos centrados en `x` y el autor sin indicador, como se veían. Autor, título y fecha se reducen si no caben en una línea (hasta su mínimo) y, si aun así no caben, pasan a dos. El contenido, en automático, usa la letra más grande con la que cabe en su caja (de 2 en 2); si no cabe ni con 40 px, se reparte en **páginas** (máx. 6) con la letra más grande que quepa en el menor número de páginas. Con un tamaño elegido, lo que no cabe pasa a la página siguiente. Las páginas siguientes no llevan autor ni título y su caja, con el mismo ancho, empieza arriba (160 px). Las líneas llenan el ancho de la caja menos el relleno de 48 px por lado (ya no hay un máximo de caracteres por línea); una estrofa pasa entera a la página siguiente si cabe; el texto va centrado en vertical en su caja.
  - **Avisos** (no impiden guardar): el texto se reparte en varias páginas, un texto se sale de la carta o dos textos se enciman. **Errores** (impiden guardar): falta el título o el contenido, o el texto ocupa más de 6 páginas.
  - **Velo**: un recuadro del color y la opacidad elegidos, con las esquinas redondeadas, siempre en el mismo sitio: a 80 px de cada borde (920 × 1760, `VELO_CAJA` en formato.ts), en todas las páginas y sin depender de la caja del contenido. Se pinta con el fondo (`pintarFondo` en render.ts), antes que los textos, así que todos quedan encima. Al 100 % es opaco, como una hoja de papel. En la vista previa, el marco de la caja del contenido queda siempre detrás de los de los demás textos (aunque esté elegido), para poder elegir y mover los que caen dentro.
  - **Contraste**: cada texto se compara con el fondo (con el velo) en la zona que ocupa en cada página, tomando el 10 % de puntos con peor contraste. Si baja de **4,5:1**, su marco se pone rojo, se avisa (cambiar el color o poner un velo) y se pide confirmar al guardar.
  - **Guardar** exporta una imagen JPEG por página: la primera va en `file` y el resto en `pages`, junto con `content` (versión 3). Si entre todas pasan de 4,2 MB, se baja la calidad (0,82 y después 0,75) por el límite de Vercel. Antes de exportar se cargan las fuentes con los caracteres del texto.
  - **Descargar PNG** baja cada página como `carta-{id}-{fecha}-p{n}.png` (el id es el de la carta o, si aún no se ha guardado, un slug del título).
  - **Borrador**: se guarda solo en el `localStorage` (`cartas-a-bris:carta-draft:<uid>`, uno por usuario), con los textos, el fondo y los estilos. Al volver aparece _Recuperar_ / _Descartar_. Los borradores de versiones anteriores del formulario se convierten.
  - **Volver a editar**: `/mis-cartas/escribir?cardId=…` (enlace _Editar el texto_ en la página de edición) carga `content` con `GET /api/frames/finalized/:id/editor` y guarda con `PUT`. Las cartas hechas con versiones anteriores del formato se abren convertidas: las de la versión 2 conservan la posición, el tamaño y el color de cada texto y la caja del contenido (800 × 1160 más el relleno), con las fuentes por defecto (las de entonces); en las de la versión 1, la firma pasa a ser el autor, las páginas se juntan y los textos toman los estilos por defecto. Al guardar se vuelven a dibujar con el formato nuevo.
  - **Fondo**: la imagen del diseño se pide a `GET /api/frames/designs/:id/image?inline=1`, que la sirve desde nuestro dominio. Un `<canvas>` con una imagen de otro origen sin CORS (Firebase Storage no envía CORS) queda "contaminado" y no se puede exportar. Ese modo tiene un límite de 4 MB porque Vercel no deja responder más de 4,5 MB; con imágenes mayores responde `413`.
- **Editor libre (quitado)**: hasta la versión anterior había un editor con Fabric.js (texto libre, pegatinas, capas, plantillas) en `/mis-cartas/editor`. Se quitó para que todas las cartas sigan el mismo formato. Las cartas hechas con él se siguen viendo y descargando como siempre (son imágenes), pero ya no se pueden volver a abrir en un editor: se puede cambiar su imagen o sus datos desde su página de edición.
- **Cartas de varias páginas**: la página de la carta muestra todas las páginas, una debajo de otra, y enlaces _Descargar página N_ (`GET /api/frames/finalized/:id/image?page=N`). En las listas y en `og:image` se usa la página 1.
- No se generan miniaturas de 540 × 960: las listas usan la imagen completa.

### 5.7 Otros detalles de UI

- **Badge "Nuevo"**: [isNew.ts](src/utils/isNew.ts) marca lo creado en las **últimas 24 h**. `/cartas-nuevas` solo muestra cartas recibidas en las últimas 24 h.
- **Fechas**: [getESTTime.ts](src/utils/getESTTime.ts) muestra `dd-mm-yyyy HH:mm` en hora EST (UTC-5) todo el año, con la zona `America/Cancun`.
- **Spotify**: si la carta tiene `trackId`, se incrusta `open.spotify.com/embed/track/<trackId>` encima de la carta.
- **Sonidos**: al abrir una carta o el menú móvil suena `static/sounds/page-*.mp3`.

---

## 6. Páginas

| Ruta                      | Archivo                                                                                      | Datos                                                                                                                                  | ¿Requiere sesión?  |
| ------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `/`                       | [routes/+page.svelte](src/routes/+page.svelte)                                               | SSR → `GET /api/frames/finalized/public`                                                                                               | No                 |
| `/diseños`                | [routes/diseños/+page.svelte](src/routes/diseños/+page.svelte)                               | SSR → `GET /api/frames/designs/public`                                                                                                 | No                 |
| `/diseños/[id]`           | [routes/diseños/[id]/+page.svelte](src/routes/diseños/[id]/+page.svelte)                     | SSR → `GET /api/frames/designs/:id` + QR                                                                                               | Solo si es privado |
| `/finalizado/[id]`        | [routes/finalizado/[id]/+page.svelte](src/routes/finalizado/[id]/+page.svelte)               | SSR → `GET /api/frames/finalized/:id` + QR + Spotify                                                                                   | Solo si es privada |
| `/cartas-nuevas`          | [routes/cartas-nuevas/+page.svelte](src/routes/cartas-nuevas/+page.svelte)                   | Cliente → `GET /api/frames/created-for/:userId`, filtrado a < 24 h                                                                     | Sí                 |
| `/cartas-para-mi`         | [routes/cartas-para-mi/+page.svelte](src/routes/cartas-para-mi/+page.svelte)                 | Cliente → `GET /api/frames/created-for/:userId`                                                                                        | Sí                 |
| `/compartidas-conmigo`    | [routes/compartidas-conmigo/+page.svelte](src/routes/compartidas-conmigo/+page.svelte)       | Cliente → `GET /api/frames/shared-with/:userId`                                                                                        | Sí                 |
| `/mis-cartas`             | [routes/mis-cartas/+page.svelte](src/routes/mis-cartas/+page.svelte)                         | Cliente → `GET /api/users/frames/:userId`                                                                                              | Sí                 |
| `/mis-diseños`            | [routes/mis-diseños/+page.svelte](src/routes/mis-diseños/+page.svelte)                       | Cliente → `GET /api/users/designs/:userId`                                                                                             | Sí                 |
| `/mis-diseños/nuevo`      | [routes/mis-diseños/nuevo/+page.svelte](src/routes/mis-diseños/nuevo/+page.svelte)           | Formulario → `POST /api/frames/designs`                                                                                                | Sí                 |
| `/mis-cartas/nueva`       | [routes/mis-cartas/nueva/+page.svelte](src/routes/mis-cartas/nueva/+page.svelte)             | Formulario → `POST /api/frames/finalized` (`?designId=` preselecciona el diseño)                                                       | Sí                 |
| `/mis-cartas/escribir`    | [routes/mis-cartas/escribir/+page.svelte](src/routes/mis-cartas/escribir/+page.svelte)       | _Escribir carta_ (formato estándar) → `POST /api/frames/finalized` (`?designId=` elige el fondo; `?cardId=` vuelve a editar con `PUT`) | Sí                 |
| `/diseños/[id]/editar`    | [routes/diseños/[id]/editar/+page.svelte](src/routes/diseños/[id]/editar/+page.svelte)       | Formulario → `PUT` / `DELETE /api/frames/designs/:id`                                                                                  | Sí (autor)         |
| `/finalizado/[id]/editar` | [routes/finalizado/[id]/editar/+page.svelte](src/routes/finalizado/[id]/editar/+page.svelte) | Formulario → `PUT` / `DELETE /api/frames/finalized/:id`                                                                                | Sí (autor)         |
| `/login`                  | [routes/login/+page.svelte](src/routes/login/+page.svelte)                                   | Firebase Auth (+ alta del perfil con Google)                                                                                           | —                  |
| `/register`               | [routes/register/+page.svelte](src/routes/register/+page.svelte)                             | Firebase Auth + `POST /api/users`                                                                                                      | —                  |
| `/logout`                 | [routes/logout/+page.svelte](src/routes/logout/+page.svelte)                                 | Firebase Auth                                                                                                                          | —                  |

Layout común: [routes/+layout.svelte](src/routes/+layout.svelte) (Header, contenido con borde y Footer, más la sincronización de la sesión).

Los formularios están en [src/lib/components/forms/](src/lib/components/forms/): `DesignForm` y `CardForm` (crear o editar), `ImageInput` (pestañas _Archivo_ / _URL_ / _Pixabay_, con vista previa recortada a 9:16) y `UserPicker` (destinatario con buscador, desde `GET /api/users`). El botón _Editar_ de las páginas de detalle solo se muestra al autor ([appUser.ts](src/lib/firebase/appUser.ts) guarda en caché el perfil del usuario con sesión); el servidor vuelve a comprobar el permiso al guardar.

---

## 7. API REST

Convenciones de todos los endpoints (`src/routes/api/**/+server.ts`):

- **Entrada**: `multipart/form-data`, no JSON.
- **Salida**: JSON con ids como strings. No hay cabeceras CORS: la API solo la usan esta web (mismo origen) y Postman/curl.
- **Autenticación**: `Authorization: Bearer <ID token de Firebase>`. En peticiones GET también vale la cookie `__session`.
- **Fechas**: `createdAt` es opcional y se envía como **epoch en milisegundos**. Si no se envía, se usa la fecha actual.
- **Booleanos**: `isPublic` acepta `"true"` o `"false"` (otro valor → `400`).
- **PUT**: actualización parcial; los campos que no se envían conservan su valor.
- **Errores**: la respuesta es `{ "message": "…" }` con estos códigos:

| Código | Significado                                                                       |
| ------ | --------------------------------------------------------------------------------- |
| `400`  | Dato inválido o falta un campo (incluye ids no numéricos)                         |
| `401`  | Falta el token o no es válido                                                     |
| `403`  | Sin permiso, o la cuenta de Firebase no tiene perfil en la BD                     |
| `404`  | El registro no existe                                                             |
| `409`  | Conflicto: dato único repetido, o un borrado bloqueado por registros relacionados |
| `500`  | Error inesperado (el detalle solo se ve en los logs del servidor)                 |

### 7.1 Endpoints

Leyenda de acceso: 🌐 público · 👤 con sesión · 🔒 dueño (autor o el propio usuario) o admin · 🛡️ solo admin.

| Método             | Ruta                                       | Acceso                 | Descripción                                                                                                                                                                                                                                   | Clave de respuesta                 |
| ------------------ | ------------------------------------------ | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| GET                | `/api/frames/types`                        | 🌐                     | Tipos con sus diseños públicos                                                                                                                                                                                                                | `frameData`                        |
| POST               | `/api/frames/types`                        | 🛡️                     | Crea un tipo. Campos: `type`*                                                                                                                                                                                                                 | `id`, `frameType`                  |
| GET                | `/api/frames/types/:id`                    | 🌐                     | Un tipo                                                                                                                                                                                                                                       | `frameType`                        |
| PUT / DELETE       | `/api/frames/types/:id`                    | 🛡️                     | Edita o borra un tipo (borra sus diseños en cascada)                                                                                                                                                                                          | `frameType`                        |
| GET                | `/api/frames/designs`                      | 🌐                     | Diseños visibles para quien pregunta (públicos + propios). Filtros: `?q=` y `?typeId=`                                                                                                                                                        | `frameDesigns`                     |
| POST               | `/api/frames/designs`                      | 👤                     | Crea un diseño. Campos: `file`_ o `url`_, `typeId`_, `isPublic`*, `name`, `sourceUrl`, `sourceCredit`, `createdAt`, `userId` (solo admin)                                                                                                     | `frameDesign`, `url`               |
| GET                | `/api/frames/designs/public`               | 🌐                     | Diseños públicos. Filtros: `?q=` y `?typeId=`                                                                                                                                                                                                 | `frameDesigns`                     |
| GET                | `/api/frames/designs/:id`                  | 🌐 / 🔒 si es privado  | Un diseño (`403` si es privado y no es tuyo). Acepta `?k=` (enlace secreto); `shareToken` solo se devuelve al autor                                                                                                                           | `frameDesign`                      |
| GET                | `/api/frames/designs/:id/image`            | 🌐 / 🔒 si es privado  | Descarga la imagen: `302` a una URL firmada de 5 minutos (`Content-Disposition: attachment`). Con `?inline=1`, los bytes desde nuestro dominio para _Escribir carta_ (máx. 4 MB, `413` si pasa)                                               | redirección                        |
| POST / DELETE      | `/api/frames/designs/:id/share-link`       | 🔒                     | Crea (o cambia por uno nuevo) / desactiva el enlace secreto                                                                                                                                                                                   | `shareToken`                       |
| PUT / DELETE       | `/api/frames/designs/:id`                  | 🔒                     | Edita o borra (`409` si tiene cartas). La imagen se cambia con `file` **o** con `url` (https)                                                                                                                                                 | `frameDesign`                      |
| GET                | `/api/frames/finalized`                    | 🌐                     | Cartas visibles para quien pregunta (públicas + creadas o recibidas)                                                                                                                                                                          | `framesFinalized`                  |
| POST               | `/api/frames/finalized`                    | 👤                     | Crea una carta. Campos: `file`_ o `url`_, `name`_, `designId`_, `createdForId`_, `isPublic`*, `trackId`, `content` (versión 3), `pages` (páginas 2 a 6), `createdAt`, `userId` (solo admin)                                                   | `frameFinalized`, `url`            |
| GET                | `/api/frames/finalized/public`             | 🌐                     | Cartas públicas                                                                                                                                                                                                                               | `framesFinalized`                  |
| GET                | `/api/frames/finalized/:id`                | 🌐 / 🔒 si es privada  | Una carta (`403` si es privada y no eres autor, destinatario ni alguien con quien se compartió). Acepta `?k=` (enlace secreto); `shareToken` y `hasContent` solo se devuelven al autor                                                        | `frameFinalized`                   |
| GET                | `/api/frames/finalized/:id/image`          | 🌐 / 🔒 si es privada  | Descarga la imagen: `302` a una URL firmada de 5 minutos (`Content-Disposition: attachment`). `?page=N` para las páginas 2, 3… (`404` si no existe)                                                                                           | redirección                        |
| POST / DELETE      | `/api/frames/finalized/:id/share-link`     | 🔒                     | Crea (o cambia por uno nuevo) / desactiva el enlace secreto                                                                                                                                                                                   | `shareToken`                       |
| GET / POST         | `/api/frames/finalized/:id/shares`         | 🔒                     | Usuarios con los que está compartida / compartir con `userId`*. `400` si es el autor o el destinatario                                                                                                                                        | `shares` / `share`                 |
| DELETE             | `/api/frames/finalized/:id/shares/:userId` | 🔒 o el propio usuario | Deja de compartirla con ese usuario (`404` si no lo estaba)                                                                                                                                                                                   | `message`                          |
| GET                | `/api/frames/finalized/:id/editor`         | 🔒                     | Para volver a editarla con _Escribir carta_: su `content` y los datos del formulario; `404` si no tiene contenido                                                                                                                             | `frameFinalized`, `content`        |
| PUT / DELETE       | `/api/frames/finalized/:id`                | 🔒 (autor)             | Edita o borra una carta. La imagen se cambia con `file` **o** con `url` (https). `content` (vacío, lo borra), `editorState` (solo vacío) y `pages` (sustituyen a las anteriores). Si cambia la imagen sin ellos, se borran y queda una página | `frameFinalized`                   |
| GET                | `/api/frames/finalized/design/:designId`   | 🌐                     | Cartas visibles que usan un diseño                                                                                                                                                                                                            | `framesFinalized`                  |
| DELETE             | `/api/frames/finalized/design/:designId`   | 🛡️                     | Borra todas las cartas de un diseño                                                                                                                                                                                                           | `count`                            |
| GET / DELETE       | `/api/frames/created-for/:userId`          | 🔒                     | Cartas recibidas por el usuario                                                                                                                                                                                                               | `framesFinalized` / `count`        |
| GET                | `/api/frames/shared-with/:userId`          | 🔒                     | Cartas compartidas con el usuario (_Compartidas conmigo_)                                                                                                                                                                                     | `framesFinalized`                  |
| GET                | `/api/users`                               | 👤                     | Directorio `{ id, userName, name }` para encontrar destinatarios (admin: perfiles completos)                                                                                                                                                  | `users`                            |
| POST               | `/api/users`                               | Token de Firebase      | Alta del perfil propio. `firebaseUid` y `email` salen del token. Campos: `userName`, `name`, `phoneNumber`, `gender` (M/F/O), `age` (0–120)                                                                                                   | `user`                             |
| GET / PUT / DELETE | `/api/users/:id`                           | 🔒                     | Perfil propio. En PUT no se puede cambiar `firebaseUid` ni `email`                                                                                                                                                                            | `user`                             |
| GET                | `/api/users/firebase/:uid`                 | 🔒                     | Perfil por uid de Firebase (`404` si aún no está registrado)                                                                                                                                                                                  | `user`                             |
| GET / DELETE       | `/api/users/frames/:userId`                | 🔒                     | Cartas creadas por el usuario                                                                                                                                                                                                                 | `framesFinalized` / `count`        |
| GET / DELETE       | `/api/users/designs/:userId`               | 🔒                     | Diseños del usuario (DELETE → `409` si alguno tiene cartas)                                                                                                                                                                                   | `frameDesigns` / `count`           |
| GET                | `/api/pixabay`                             | 👤                     | Busca en Pixabay: `q`*, `page` (1-20), `type` (`all`, `photo`, `illustration`, `vector`), `orientation` (`vertical` por defecto, `all`, `horizontal`). Respuestas cacheadas 24 h                                                              | `hits`, `total`, `page`, `perPage` |

`*` = obligatorio.

### 7.2 Subida de imágenes

[src/lib/server/storage.ts](src/lib/server/storage.ts) sube la imagen con el **Admin SDK** a `frame_designs/<uuid>-<nombre>` o `frames_finalized/<uuid>-<nombre>`. Después guarda en la BD la URL de descarga (`…?alt=media&token=…`).

- Solo acepta **JPEG, PNG, GIF, WebP y AVIF** de hasta **10 MB**. El tipo se comprueba por el contenido del archivo (sus primeros bytes), no por la extensión ni por el `Content-Type` que envía el cliente; el SVG se rechaza porque puede llevar scripts.
- **Formato estándar**: antes de guardarla, la imagen se convierte a 1080 × 1920 recortada al centro (WebP de hasta 500 KB en los diseños, JPEG al 90 % en las cartas; ver sección 5.6). La extensión del archivo guardado es la del formato final.
- El UUID evita que dos archivos con el mismo nombre se sobrescriban.
- El Admin SDK no pasa por [storage.rules](storage.rules), que siguen bloqueando todo acceso directo desde el navegador. Las URLs con token funcionan igual.
- **Imagen por URL.** En el POST y en el PUT se puede enviar `url` en lugar de `file` (no los dos a la vez: `400`). Debe ser `https://` y tener como máximo 2048 caracteres.
  - Si la URL ya es de nuestro bucket (`frame_designs/` o `frames_finalized/`) y el archivo existe, se reutiliza tal cual cuando ya cumple el formato. Si no (por ejemplo, un diseño antiguo, o un diseño WebP usado como carta), se guarda una copia en el formato.
  - Si es de otra web, [src/lib/server/images.ts](src/lib/server/images.ts) **descarga una copia** y la guarda en Storage como si fuera un archivo subido. Así la carta no se rompe si la otra web borra la imagen o bloquea el hotlinking.
  - Protecciones de la descarga (contra SSRF): solo `https` al puerto 443, sin usuario ni contraseña en la URL; se rechazan las IPs privadas, de loopback, link-local (incluida la de metadatos `169.254.169.254`), reservadas y multicast, también en IPv6. La IP se comprueba al conectar (`lookup` propio), no solo al validar la URL, y cada redirección (máx. 3) se valida de nuevo. Límite de 10 s y de 10 MB, cortando la descarga si el servidor miente en `Content-Length`. Solo se acepta un `200` con una imagen de los tipos de arriba.
  - Cualquier fallo de la descarga devuelve `400` con el motivo (por ejemplo «La URL no apunta a una imagen JPEG, PNG, GIF, WebP o AVIF»).
- **Borrado de imágenes viejas.** Al cambiar la imagen de una carta o un diseño, o al borrarlos (también en los borrados masivos por usuario, por diseño o por tipo), el servidor borra el archivo anterior de Storage. Solo lo hace si el archivo es de nuestro bucket y ningún otro registro usa esa imagen (se compara la URL sin el token, y también las páginas adicionales de las cartas). Las páginas 2, 3… de una carta se borran igual, al borrarla o al sustituirlas. Primero se guarda el cambio en la BD y después se borra el archivo; si el borrado falla, queda en el log y la petición no falla.
- Si la imagen se sube pero falla el guardado en la BD, se borra el archivo recién subido (`saveWithImage`).
- **Huérfanas.** `npm run storage:clean:dev` (o `:prod`) compara el bucket con la BD y lista los archivos de `frame_designs/` y `frames_finalized/` que no usa nadie (ni como imagen principal ni como página adicional), los registros cuya imagen ya no existe y los que apuntan a otra web. Solo borra con `-- --delete` (pide escribir el id del proyecto para confirmar, o `--yes`), y nunca toca archivos de menos de 24 h (`--min-age-hours=N`), que podrían ser subidas en curso. Los buckets tienen la papelera (soft delete) de Google Cloud activada: un archivo borrado se puede recuperar durante 7 días.

### 7.3 Spotify

`trackId` acepta el id de la canción (22 caracteres) o el enlace completo `https://open.spotify.com/track/<id>?si=…`. En la BD se guarda solo el id.

### 7.4 Ejemplo: crear una carta desde Postman o curl

1. **Obtener un token** (dura 1 hora):
   - Cuenta con email y contraseña: `npm run token:dev -- tu@email.com` (o `token:prod`). Pide la contraseña y escribe el token.
   - Cuenta de Google: `npm run token:dev -- --google tu@gmail.com` (o `token:prod`). No pide contraseña: usa la cuenta de servicio del `.env` para generar un token de ese usuario. También puedes copiar la cookie `__session` desde DevTools con la sesión iniciada en la web.
2. **Buscar el id del destinatario**: `GET /api/users` con el token.
3. **Crear la carta**:

```bash
TOKEN="<id token>"
curl -X POST http://localhost:3000/api/frames/finalized \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@./mi-carta.png" \
  -F "name=Feliz aniversario" \
  -F "designId=<id del diseño>" \
  -F "createdForId=<id del destinatario>" \
  -F "isPublic=false" \
  -F "trackId=https://open.spotify.com/track/<id>"   # opcional
```

En Postman: pestaña **Authorization** → tipo _Bearer Token_; pestaña **Body** → _form-data_. O mejor, usa la colección de la sección siguiente.

### 7.5 Colección de Postman

En [postman/](postman/) hay una colección con todos los endpoints y dos entornos. Impórtalos en Postman con _Import_:

| Archivo                                       | Contenido                                                                                                           |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `cartas-a-bris.postman_collection.json`       | Las 31 peticiones de la API agrupadas por recurso, más una petición para obtener el token y otra para ver tu perfil |
| `cartas-a-bris-dev.postman_environment.json`  | `baseUrl = http://localhost:3000`                                                                                   |
| `cartas-a-bris-prod.postman_environment.json` | `baseUrl = https://www.cartasabris.com`                                                                             |

- La colección usa `Authorization: Bearer {{token}}`. Si rellenas `firebaseApiKey`, `firebaseEmail` y `firebasePassword` (secreta) en el entorno, un script renueva el token antes de cada petición. Con cuenta de Google, genera el token con `npm run -s token:dev -- --google tu@gmail.com` y pégalo en `token` (dura 1 hora).
- Al crear un diseño, una carta, un tipo o tu perfil, los tests guardan el id en el entorno (`designId`, `frameId`, `typeId`, `userId`), así que las peticiones siguientes ya lo usan.
- Los tokens y los ids se guardan por entorno porque dev y prod son proyectos de Firebase y bases de datos distintos.
- ⚠️ Hay peticiones DELETE que borran datos reales: no ejecutes la colección entera con el Runner.

---

## 8. Entornos y variables

Hay dos archivos de entorno, ignorados por git: `.env.development` y `.env.production`.

| Variable                                                                                                                                                                      | Uso                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                                                                                                                | Conexión a CockroachDB (Prisma)                                                                                                                                                                          |
| `VITE_PORT`                                                                                                                                                                   | Puerto del servidor de desarrollo y de `preview` (por defecto 5173)                                                                                                                                      |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` | Configuración de Firebase. Se inyectan con `define` en [vite.config.ts](vite.config.ts). El servidor también usa `PROJECT_ID` y `STORAGE_BUCKET`                                                         |
| `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY`                                                                                                                   | **Nuevas.** Cuenta de servicio del Admin SDK. **Necesarias para subir imágenes, en local y en Vercel** (Vercel no tiene credenciales de Google por defecto). La clave va en una línea con `\n` escapados |
| `ADMIN_UIDS`                                                                                                                                                                  | **Nueva, opcional.** Uids de Firebase separados por comas con permisos de admin (tipos de diseño, borrados globales, crear a nombre de otro)                                                             |
| `PIXABAY_API_KEY`                                                                                                                                                             | Clave de la API de Pixabay (solo servidor). Sin ella, la pestaña Pixabay responde «La búsqueda en Pixabay no está configurada» (`503`)                                                                   |
| `APP_ENV`                                                                                                                                                                     | Definida, pero no se usa en el código                                                                                                                                                                    |
| `VITE_MEASUREMENT_ID`                                                                                                                                                         | Solo en producción; no se usa (Analytics no está inicializado)                                                                                                                                           |

Para obtener la cuenta de servicio: Consola de Firebase → Configuración del proyecto → **Cuentas de servicio** → _Generar nueva clave privada_. Del JSON descargado, copia `client_email` y `private_key`. Genera una por proyecto (dev y prod).

Verificar tokens solo necesita el `projectId`, así que el login funciona aunque falten las credenciales del Admin SDK. Lo que falla sin ellas es la subida de imágenes.

Proyectos de Firebase ([.firebaserc](.firebaserc)):

| Alias              | Proyecto            |
| ------------------ | ------------------- |
| `dev`              | `cartas-a-bris-dev` |
| `prod` / `default` | `cartas-a-bris`     |

---

## 9. Comandos

```bash
npm install
npm run dev          # servidor de desarrollo (.env.development)
npm run build        # prisma generate + vite build (production)
npm run preview      # sirve el build
npm run check        # svelte-check (tipos)
npm run format       # prettier --write
npm run token:dev -- tu@email.com            # ID token para Postman (token:prod para producción)
npm run token:dev -- --google tu@gmail.com   # ídem para cuentas de Google
npm run storage:clean:dev                    # lista imágenes huérfanas de Storage (-- --delete para borrarlas)
npm run fonts:update                         # actualiza el catálogo de Google Fonts de «Escribir carta»
```

Prisma (cada script elige el `.env` con `dotenv-cli`):

| Script                          | Entorno | Qué hace                                                                                                        |
| ------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------- |
| `prisma:migrate:dev`            | dev     | Crea una migración nueva a partir de `schema.prisma` y la aplica. ⚠️ Hoy falla con CockroachDB 26 (ver abajo)   |
| `prisma:diff:dev`               | dev     | Imprime el SQL que falta para que la BD de dev coincida con `schema.prisma` (no cambia nada)                    |
| `prisma:migrate:deploy`         | **dev** | Aplica las migraciones pendientes (sin crear nuevas). Ojo: el nombre no dice "dev", pero usa `.env.development` |
| `prisma:migrate:prod`           | prod    | Aplica las migraciones pendientes en producción                                                                 |
| `prisma:generate:dev` / `:prod` | —       | Regenera el cliente de Prisma                                                                                   |
| `prisma:pull:dev` / `:prod`     | —       | Introspección: actualiza el schema desde la BD                                                                  |
| `prisma:reset:dev` / `:prod`    | —       | ⚠️ **Borra la BD** y reaplica las migraciones (`reset:prod` borra producción)                                   |
| `prisma:seed:dev` / `:prod`     | —       | Ejecuta [prisma/seed.ts](prisma/seed.ts) con los JSON de `src/lib/seeders`                                      |

La URL de la BD que usa el CLI está en [prisma.config.ts](prisma.config.ts) (la toma de `DATABASE_URL`). Desde Prisma 7, `migrate dev` ya no ejecuta el seed ni `prisma generate` por su cuenta.

Flujo para cambiar el esquema:

1. Editar `prisma/schema.prisma`.
2. Crear la carpeta `prisma/migrations/<AAAAMMDDhhmmss>_<nombre>/` y guardar en ella el SQL de `npm run -s prisma:diff:dev > …/migration.sql`. Revisarlo (ver la nota de abajo).
3. `npm run prisma:migrate:deploy` (aplica en dev) y comprobar con `npm run prisma:diff:dev` que ya no falta nada (`-- This is an empty migration.`).
4. Commit de la carpeta de la migración.
5. **Antes de integrar en `main`**: `npm run prisma:migrate:prod`. Si se despliega el código antes que la migración, las consultas fallan por columnas que no existen.

**Por qué no `migrate dev`.** `prisma migrate dev` reaplica todas las migraciones en una BD temporal (shadow database). CockroachDB 26 crea las tablas nuevas con `schema_locked = true`, y una migración antigua que hace `ALTER TABLE` sobre una tabla recién creada falla con _"this schema change is disallowed because table … is locked"_. Las tablas reales de dev y prod son antiguas y no están bloqueadas, así que `migrate deploy` funciona. Por la misma razón, en una migración **los índices y las claves foráneas de una tabla nueva van dentro del `CREATE TABLE`** (ver `20261204170000_sharing_and_image_source`).

---

## 10. Despliegue

- **Vercel**, con [`@sveltejs/adapter-vercel`](vite.config.ts) y runtime `nodejs22.x`. La versión de Node del proyecto en Vercel debe ser **22.x** (SvelteKit 3 pide 22.17 o superior): si la cambias, cambia también `runtime` en `vite.config.ts`.
  - Antes se usaba `adapter-auto`, que instala `adapter-vercel@4` en cada build. Esa versión solo admite Node 18 y 20, por eso el build fallaba con Node 22 (`Unsupported Node.js version`).
- Cada push a `main` despliega producción. El build ejecuta `npm run build` (`prisma generate` + `vite build`).
- **sharp** usa binarios nativos por plataforma (`@img/sharp-linux-x64` en Vercel). `package-lock.json` incluye los de Linux y Vercel los instala en el build.
- Prisma 7 genera el cliente como TypeScript en `src/lib/server/generated/prisma` (no está en git: lo crean `postinstall` y el build). No usa binarios por plataforma, así que funciona igual en local y en Vercel.
- **Variables de entorno** en Vercel (_Settings → Environment Variables_): las de la [sección 8](#8-entornos-y-variables). Las `VITE_FIREBASE_*` hacen falta durante el build. `FIREBASE_ADMIN_CLIENT_EMAIL` y `FIREBASE_ADMIN_PRIVATE_KEY` son obligatorias para subir imágenes y para firmar los enlaces de descarga: Vercel no tiene credenciales de Google.
- [firebase.json](firebase.json) y [.firebaserc](.firebaserc) se siguen usando para Storage: `firebase deploy --only storage` publica [storage.rules](storage.rules), que bloquean todo acceso directo. Es lo esperado: las subidas las hace el servidor.
- Convención de versiones: commits "Build X.Y.Z+N" que actualizan `version` en `package.json`.
- Ramas: se trabaja en `dev` y se integra en `main`.
- Dominio de producción referenciado en las meta etiquetas: `https://www.cartasabris.com`.

---

## 11. Cambios de seguridad y bugs corregidos

| Problema anterior                                                                                        | Solución                                                                                                         |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| La API no pedía login; cualquiera podía crear, editar o borrar                                           | Token de Firebase verificado en [hooks.server.ts](src/hooks.server.ts) y permisos en cada endpoint (sección 5.3) |
| `GET /api/frames/finalized` devolvía todas las cartas privadas                                           | Devuelve solo las visibles para quien pregunta                                                                   |
| Las páginas de cartas o diseños privados enviaban los datos aunque se mostrara "No tienes permiso"       | El servidor decide y no envía la carta si no hay permiso                                                         |
| Las respuestas públicas incluían email, teléfono y `firebaseUid` de autor y destinatario                 | Solo `{ id, userName }`                                                                                          |
| `hooks.server.ts` usaba el SDK cliente en el servidor (`currentUser` siempre `null`)                     | Admin SDK                                                                                                        |
| Las subidas usaban el SDK cliente sin autenticar; mismo nombre de archivo = sobrescritura                | Admin SDK + nombre con UUID + validación de tipo y tamaño                                                        |
| CORS `*` en todas las respuestas                                                                         | Eliminado                                                                                                        |
| `DELETE /api/users/frames/:id` y `/api/users/designs/:id` borraban registros equivocados                 | Filtran por `createdBy` en la tabla correcta                                                                     |
| Los `404` dentro de `try` salían como `500`; los mensajes internos llegaban al cliente                   | Helper `rethrow()`: códigos correctos y mensaje genérico en los `500`                                            |
| Ids no numéricos provocaban `500`                                                                        | `400`                                                                                                            |
| Login con Google: `phoneNumber` se guardaba como `"null"` y un `displayName` repetido rompía el registro | El perfil se crea con los datos del token y un `userName` único generado                                         |
| `age` vacía llegaba como `NaN`                                                                           | Validación de `age`, `gender` y `phoneNumber`                                                                    |
| `formatToEST` restaba 1 h a la hora de New York (solo era correcto en verano)                            | Zona `America/Cancun` (UTC-5 todo el año)                                                                        |
| `/diseños` devolvía `sortedDesigns` en caso de error                                                     | Corregido                                                                                                        |
| Seed sin el tipo 15 ni `createdFor`/`isPublic`/`trackId`                                                 | Corregido                                                                                                        |
| Dependencias y código sin uso (next-auth, Auth.js, utilidades, endpoint vacío `finalized/last`)          | Eliminados                                                                                                       |

### Pendiente o a tener en cuenta

- Las URLs de descarga de Storage son públicas para quien las tenga: una carta privada es segura mientras nadie comparta la URL de la imagen.
- Formato estándar: los diseños y cartas anteriores no se han reprocesado (se muestran en 9:16 con _cover_) y no hay miniaturas de 540 × 960.
- `csrf.trustedOrigins: ["*"]` permite subir desde Postman sin cabecera `Origin` (equivale al antiguo `checkOrigin: false`). Es seguro porque las escrituras solo aceptan el header `Authorization` (ver el comentario en [vite.config.ts](vite.config.ts)).

---

## 12. Asistentes de IA: Agent Skills de Prisma

El repositorio incluye las **Agent Skills oficiales de Prisma** ([github.com/prisma/skills](https://github.com/prisma/skills)), instaladas con el CLI `skills`:

```bash
npx skills add prisma/skills
```

### Qué son y para qué sirven

Una _skill_ es una carpeta con un `SKILL.md` (nombre, descripción y guía) y documentos de referencia. No es código de la app: **no se ejecuta, no entra en el build ni en Vercel**. La leen los asistentes de programación con IA (Claude Code, Windsurf, Cursor…) cuando la tarea tiene que ver con Prisma. Así trabajan con la documentación de Prisma 7 al día, y no con lo que recuerdan de versiones anteriores (Prisma 7 cambió mucho: `prisma.config.ts`, generador `prisma-client`, driver adapters, ESM).

Cada asistente carga solo la descripción de cada skill. Lee el contenido completo cuando la tarea lo pide (por ejemplo, al escribir una consulta con `findMany` o al crear una migración).

### Archivos

| Ruta                | Qué es                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `.agents/skills/`   | Las skills (los archivos reales)                                                                                 |
| `.claude/skills/`   | Enlaces simbólicos a `.agents/skills/` para Claude Code                                                          |
| `.windsurf/skills/` | Enlaces simbólicos a `.agents/skills/` para Windsurf                                                             |
| `skills-lock.json`  | Origen (`prisma/skills` en GitHub) y hash de cada skill instalada, para saber qué versión hay y detectar cambios |

Son enlaces simbólicos: en Windows hace falta `git config core.symlinks true` (y permisos para crear enlaces) para que funcionen al clonar.

### Cuáles aplican a este proyecto

| Skill                                             | ¿Sirve aquí?                                                                                                      |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `prisma-cli`                                      | **Sí.** Comandos de Prisma 7: `generate`, `migrate deploy`, `migrate diff`, `migrate status`, `db pull`, `studio` |
| `prisma-client-api`                               | **Sí.** Consultas: filtros, relaciones, `omit`, transacciones, consultas SQL directas                             |
| `prisma-orm-setup`                                | **Sí**, su referencia de CockroachDB con Prisma 7. Ignorar lo que recomienda para apps nuevas (Prisma 8)          |
| `prisma-upgrade-v7`                               | Ya aplicada (el proyecto pasó a Prisma 7). Útil como referencia de los cambios                                    |
| `prisma-driver-adapter-implementation`            | No: es para programar un adaptador nuevo. Aquí se usa el oficial `@prisma/adapter-pg`                             |
| `prisma-postgres-setup`, `prisma-postgres`        | No: son para Prisma Postgres (base de datos alojada por Prisma). Aquí se usa CockroachDB                          |
| `prisma-postgres-upgrade`, `prisma-compute`       | No: pasar a Prisma 8 o desplegar en Prisma Compute. El proyecto sigue en Prisma 7 y en Vercel                     |
| `prisma-mongodb-upgrade`, `prisma-database-setup` | No: MongoDB y un nombre antiguo de `prisma-orm-setup`                                                             |

**Decisión del proyecto:** Prisma 7 + CockroachDB + Vercel. Si un asistente propone pasar a Prisma 8, a Prisma Postgres o a Prisma Compute siguiendo estas skills, no es un requisito: es lo que esas skills recomiendan por defecto.

### Seguridad

- `prisma-cli` explica la protección de Prisma 7.9+ ante asistentes de IA: `prisma migrate reset` y `prisma db push --force-reset` o `--accept-data-loss` se bloquean si los ejecuta un agente, hasta que la persona da su consentimiento explícito. Aquí eso importa: `prisma:reset:prod` **borra la BD de producción**.
- Las skills son instrucciones que los asistentes siguen. Antes de añadir o actualizar skills de otro origen, revisa su contenido como revisarías una dependencia.
- No contienen secretos ni datos del proyecto.

### Actualizar o quitar

- **Actualizar:** `npx skills add prisma/skills` otra vez. Revisa el diff (`git diff .agents skills-lock.json`) antes de hacer commit.
- **Quitar:** borrar sus carpetas de `.agents/skills/`, `.claude/skills/` y `.windsurf/skills/`, y su entrada de `skills-lock.json`.
