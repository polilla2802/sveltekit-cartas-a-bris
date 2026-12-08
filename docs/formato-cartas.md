# Formato estándar de cartas

Especificación visual y de datos para todas las cartas de la app. Cualquier carta nueva debe cumplir este documento para que todas se vean uniformes en pantalla y al exportarse como imagen. «Escribir carta» lo aplica ([formato.ts](../src/lib/carta/formato.ts) y [render.ts](../src/lib/carta/render.ts)).

> **Versión 3** (diciembre de 2026). La carta tiene cuatro componentes (autor, título, contenido y fecha), cada uno con una posición, un tamaño y un color por defecto que se pueden cambiar. Cada texto (también los subtítulos de las estrofas) tiene además **su propia fuente de Google Fonts y su estilo**: grosor, cursiva, mayúsculas, espaciado e interlineado. Los valores por defecto: título caligráfico arriba, contenido manuscrito que llena el centro, abajo el autor a la izquierda (firmado «-José») y la fecha a la derecha, y texto gris oscuro sin velo. La versión 2 tenía esas mismas fuentes, pero fijas; la versión 1 (DM Sans, texto blanco con sombra y overlay) ya no se usa para cartas nuevas.

---

## 1. Lienzo

| Propiedad                  | Valor                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Proporción                 | **9:16** (vertical)                                                                                          |
| Tamaño de diseño           | **1080 × 1920 px**                                                                                           |
| Exportación miniatura      | 540 × 960 px                                                                                                 |
| Exportación para compartir | 1080 × 1920 px (PNG o JPG al 90%)                                                                            |
| Unidad de referencia       | Todas las medidas de este documento están en px sobre 1080 × 1920. En pantalla se escalan proporcionalmente. |

En CSS el contenedor de la carta usa:

```css
.carta {
  aspect-ratio: 9 / 16;
  width: 100%;
  max-width: 540px;
  container-type: inline-size; /* para escalar medidas con cqw */
}
```

> Conversión: `1 px de diseño = 100 / 1080 cqw ≈ 0.0926cqw`. Ejemplo: 80 px → `7.4cqw`.

---

## 2. Zonas y posiciones

```
┌──────────────────────────────┐
│   zona segura superior 160   │
│  ┌────────────────────────┐  │
│80│       Para Bris        │80│  título     y = 180 (centrado)
│  ┌────────────────────────┐  │
│  │       contenido        │  │  caja de 920 × 1330, y = 350
│  │   (se ajusta solo; a   │  │  (el texto, a 48 px del borde)
│  │   48 px de cada borde) │  │
│  └────────────────────────┘  │
│  │ -José       09-05-2024 │  │  autor (izq., x = 128) y fecha
│  └────────────────────────┘  │  (der., x = 952), y = 1715
│   zona segura inferior 200   │
└──────────────────────────────┘
```

| Zona                 | Medida        | Regla                                                   |
| -------------------- | ------------- | ------------------------------------------------------- |
| Margen lateral       | 80 px         | Ningún texto fuera de este margen                       |
| Zona segura superior | 160 px        | Sin texto (notch, barra de estado, UI)                  |
| Zona segura inferior | 200 px        | Sin texto importante; la fecha puede bajar hasta 120 px |
| Área útil de texto   | 920 × 1560 px | Todo el contenido vive aquí                             |
| Velo                 | 920 × 1760 px | A 80 px de cada borde, detrás de todos los textos       |

Las posiciones por defecto respetan estas zonas. Si la persona mueve un texto fuera de la carta o encima de otro, se le avisa (no impide guardar).

---

## 3. Componentes y tipografía

Valores por defecto de cada texto (los de la carta de ejemplo):

| Texto      | Fuente             | Estilo                                            | Tamaño por defecto (rango)      | Color     | Posición por defecto     |
| ---------- | ------------------ | ------------------------------------------------- | ------------------------------- | --------- | ------------------------ |
| Autor      | Lora 500           | «-» delante, espaciado 0,04 em, interlineado 1,3  | 44 px (20–60)                   | `#6B6B6B` | Izquierda: x 128, y 1715 |
| Título     | Dancing Script 700 | Interlineado 1,25                                 | 112 px (56–150)                 | `#1F1F1F` | Centro: x 540, y 180     |
| Contenido  | Patrick Hand 400   | Centrado, interlineado 1,35; caja de 920 × 1330   | Automático (40–84 px)           | `#5F5F5F` | x 540, y 350             |
| Subtítulos | Lora 500           | MAYÚSCULAS, espaciado 0,2 em, interlineado 1,5    | 50 % del contenido (mín. 18 px) | `#5F5F5F` | Encima de su estrofa     |
| Fecha      | Lora 400           | `DD-MM-YYYY`, espaciado 0,04 em, interlineado 1,3 | 44 px (28–64)                   | `#5F5F5F` | Derecha: x 952, y 1715   |

- `y` es el borde superior del texto. `x` depende de su **alineación**: es el borde izquierdo del texto si va a la izquierda, su centro si va centrado y su borde derecho si va a la derecha. En el contenido, `x` e `y` son el centro y el borde superior de su **caja**.
- **Alineación** del autor, el título y la fecha: a la izquierda, al centro o a la derecha. Al elegirla, el texto se coloca a 128 px del borde izquierdo (donde empieza el texto del contenido con su caja por defecto: el velo, 80 px, más su relleno, 48), en el centro (540) o a 128 px del borde derecho (952). Después se puede mover. _Centrar_ lo centra.
- De cada texto se puede cambiar:
  - la **fuente**: cualquiera del catálogo de Google Fonts (ver abajo);
  - el **grosor** (los que tenga la fuente, de 100 a 900) y la **cursiva** (si la fuente la tiene);
  - las **mayúsculas**, el **espaciado** entre letras (−0,1 a 1 em) y el **interlineado** (0,8 a 3);
  - el **tamaño** (en su rango), el **color** y la **posición**. Se mueve arrastrando su indicador (o con las flechas, 4 px; con Mayúsculas, 40 px) y se pega a menos de 12 px al centro de la carta o, si va alineado a un lado, a su margen (128 px).
- **Caja del contenido**: por defecto ocupa casi toda la carta, de lado a lado con el margen lateral (80 px) y desde debajo del título hasta encima del autor y la fecha (920 × 1330 en y 350). El texto va dentro, a **48 px** de cada borde (unos 4 mm en un móvil). Se puede cambiar su **ancho** (320–1080 px, crece hacia los dos lados) y su **alto** (320 px hasta el final de la carta) arrastrando el tirador de su esquina inferior derecha (o, con el tirador seleccionado, con las flechas: 8 px; con Mayúsculas, 40 px) o con los controles «Ancho» y «Alto» del contenido.
- Las líneas del contenido se alinean a la **izquierda, al centro o a la derecha** de su caja.
- **Subtítulos de estrofa** (opcionales, p. ej. "HASTA EL ÚLTIMO MINUTO"): tienen su propia fuente, estilo y color, y su tamaño es un porcentaje del contenido (30–120 %, mínimo 18 px). Los separa del texto 0,6 × el tamaño del contenido. Mientras tengan el mismo color que el contenido, cambian de color con él.
- Autor, título y fecha van en una línea: si no caben en su ancho (920 px si van centrados; si van alineados a un lado, desde `x` hasta el otro borde del área útil), se reducen hasta su mínimo y, si aun así no caben, pasan a varias líneas.
- **Autor**: es opcional; se escribe el nombre ("José") y se firma con un **indicador delante**: `-José`. El indicador se puede cambiar (p. ej. `— `) o quitar, hasta 5 caracteres. Va abajo a la izquierda, en la misma fila que la fecha (abajo a la derecha).
- Las líneas del contenido llenan el ancho de su caja (sin límite de caracteres): para líneas más cortas, se estrecha la caja.
- Espacio entre estrofas: **0,8 × el tamaño del contenido**.

### Fuentes (Google Fonts)

- El catálogo está en [fuentes-google.json](../src/lib/carta/fuentes-google.json): unas 1600 familias con alfabeto latino (sirven para escribir en español), con su categoría (manuscrita, serif, sans serif, decorativa o monoespaciada) y sus grosores con y sin cursiva, de la más popular a la menos. Se genera con `npm run fonts:update` a partir de la lista pública de fonts.google.com. Quedan fuera las Noto de otros alfabetos, las fuentes de color y las de símbolos.
- El selector propone primero unas **recomendadas** para cartas, busca por nombre y filtra por categoría. Cada nombre se ve escrito en su fuente (de cada una se piden a Google solo esas letras).
- Al elegir una fuente se carga su hoja de estilos de `fonts.googleapis.com` con la variante elegida (p. ej. `family=Great+Vibes:ital,wght@0,400`). Las variantes por defecto (Dancing Script 700, Patrick Hand 400 y Lora 400–700) se sirven desde `static/fonts/`.
- Al cambiar de fuente, el grosor pasa al más cercano que tenga y la cursiva se quita si no la tiene (o se pone, si solo existe en cursiva).
- El servidor solo acepta fuentes del catálogo, con un grosor y una cursiva que existan en ella.
- Las fuentes de Google Fonts son de código abierto (OFL, Apache o UFL).

---

## 4. Color y legibilidad

| Token / campo                               | Valor por defecto         | Uso                             |
| ------------------------------------------- | ------------------------- | ------------------------------- |
| `--color-autor`                             | `#6B6B6B`                 | Autor                           |
| `--color-titulo`                            | `#1F1F1F`                 | Título                          |
| `--color-texto`                             | `#5F5F5F`                 | Contenido y fecha               |
| `tema.overlayColor`, `tema.overlayOpacidad` | `#FFFFFF`, `0` (sin velo) | Velo detrás de los textos (0–1) |

Reglas:

- El texto no lleva sombra.
- **Velo**: un recuadro de color con las esquinas redondeadas (radio de 32 px), **siempre del mismo tamaño y en el mismo sitio**: a 80 px de cada borde de la carta (920 × 1760), en todas las páginas. No depende de la caja del contenido. Va **detrás de todos los textos** (autor, título, contenido, subtítulos y fecha), que se pintan siempre encima. Fuera de él, el diseño se ve tal cual. Su opacidad va de 0 (sin velo) a 1 (opaco, como una hoja de papel). Las cartas guardadas antes con un velo sobre toda la carta lo muestran así al volver a editarlas (su imagen ya guardada no cambia).
- Contraste mínimo texto/fondo: **4.5:1** (WCAG AA). Se comprueba en cada texto, en la zona que ocupa en cada página (con el velo) y con el 10 % de puntos con peor contraste. Si no llega, se avisa: hay que cambiar el color del texto o poner un velo (claro con texto oscuro, oscuro con texto claro). Se puede guardar igualmente tras confirmarlo.

---

## 5. Fondos

| Propiedad                  | Valor                                                                                                                                                    |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tamaño recomendado         | 1080 × 1920 px o mayor en 9:16                                                                                                                           |
| Ajuste                     | `object-fit: cover`, centrado                                                                                                                            |
| Fondos con otra proporción | Se escalan con `cover`; si el recorte afecta la ilustración, usar `contain` con el color de fondo extendido (`tema.fondoRelleno`, por defecto `#F6F2F2`) |
| Formato                    | JPG (fotos/ilustraciones) o WebP                                                                                                                         |
| Peso máximo                | 500 KB                                                                                                                                                   |

El servidor guarda cada diseño nuevo en este formato: 1080 × 1920, recortado al centro, en WebP de 500 KB como máximo.

---

## 6. Texto largo

El contenido se ajusta a su caja:

1. **Automático** (por defecto): el tamaño más grande, de 84 a 40 px (de 2 en 2), con el que cabe en la caja.
2. Si no cabe ni con 40 px, **se reparte en páginas** (como mucho 6), con el tamaño más grande con el que cabe en el menor número de páginas posible.
3. Con un tamaño elegido, se mantiene ese tamaño y lo que no cabe pasa a la página siguiente.

- Las páginas siguientes no llevan título: su caja, con el mismo ancho, va desde la zona segura superior (160 px; o desde donde empiece la de la primera, si está más arriba) hasta el final de la caja de la primera. La fecha va en la última página, y el autor también (como una firma) si está en la mitad de abajo de la carta; si se sube a la mitad de arriba, va en la primera.
- Una estrofa pasa entera a la página siguiente si cabe en ella; si no, se parte por líneas, sin dejar un subtítulo solo al final de una página.
- El texto va centrado en vertical en su caja, a 48 px de sus bordes como mínimo.

---

## 7. Modelo de datos

Cada carta se guarda como imagen (una por página) y con su contenido (columna `content`), para poder volver a editarla.

```json
{
  "version": 3,
  "autor": "José",
  "titulo": "Para Bris",
  "estrofas": [
    {
      "encabezado": "Hasta el último minuto",
      "texto": "Gracias por estar conmigo..."
    }
  ],
  "fecha": "2024-05-09",
  "tema": {
    "overlayColor": "#ffffff",
    "overlayOpacidad": 0,
    "ajusteFondo": "cover",
    "fondoRelleno": "#f6f2f2"
  },
  "componentes": {
    "autor": {
      "x": 128,
      "y": 1715,
      "size": 44,
      "color": "#6b6b6b",
      "alineacion": "left",
      "prefijo": "-",
      "fuente": "Lora",
      "peso": 500,
      "cursiva": false,
      "mayusculas": false,
      "espaciado": 0.04,
      "interlineado": 1.3
    },
    "titulo": {
      "x": 540,
      "y": 180,
      "size": 112,
      "color": "#1f1f1f",
      "alineacion": "center",
      "fuente": "Great Vibes",
      "peso": 400,
      "cursiva": false,
      "mayusculas": false,
      "espaciado": 0,
      "interlineado": 1.25
    },
    "contenido": {
      "x": 540,
      "y": 350,
      "size": null,
      "color": "#5f5f5f",
      "fuente": "Patrick Hand",
      "peso": 400,
      "cursiva": false,
      "mayusculas": false,
      "espaciado": 0,
      "interlineado": 1.35,
      "ancho": 920,
      "alto": 1330,
      "alineacion": "center",
      "subtitulo": {
        "color": "#5f5f5f",
        "escala": 0.5,
        "fuente": "Lora",
        "peso": 500,
        "cursiva": false,
        "mayusculas": true,
        "espaciado": 0.2,
        "interlineado": 1.5
      }
    },
    "fecha": {
      "x": 952,
      "y": 1715,
      "size": 44,
      "color": "#5f5f5f",
      "alineacion": "right",
      "fuente": "Lora",
      "peso": 400,
      "cursiva": false,
      "mayusculas": false,
      "espaciado": 0.04,
      "interlineado": 1.3
    }
  }
}
```

El `id` y el `fondo` no van en el contenido: son el id de la carta y la imagen de su diseño (`designId`).

### Campos

| Campo                             | Tipo                          | Requerido | Descripción                                                                                                                          |
| --------------------------------- | ----------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `version`                         | `3`                           | Sí        | Versión del formato                                                                                                                  |
| `autor`                           | string \| null                | No        | Una línea, máx. 80 caracteres                                                                                                        |
| `titulo`                          | string                        | Sí        | Una línea, máx. 60 caracteres                                                                                                        |
| `estrofas`                        | array                         | Sí        | De 1 a 20, al menos una con texto. Máx. 1500 caracteres por estrofa y 6000 en total                                                  |
| `estrofas[].encabezado`           | string \| null                | No        | Subtítulo de la estrofa, una línea, máx. 80 caracteres                                                                               |
| `estrofas[].texto`                | string                        | Sí        | Saltos de línea manuales con `\n` permitidos                                                                                         |
| `fecha`                           | string (`YYYY-MM-DD`) \| null | No        | Se muestra como `DD-MM-YYYY`                                                                                                         |
| `tema`                            | object                        | No        | Velo y ajuste del fondo; lo que falte toma el valor por defecto                                                                      |
| `componentes`                     | object                        | No        | `autor`, `titulo`, `contenido` y `fecha`. Todo lo que falte (un componente o un campo) toma el valor por defecto                     |
| `componentes.*.x`, `.y`           | number                        | No        | Posición horizontal según la alineación (0–1080) y borde superior (0–1920)                                                           |
| `componentes.*.size`              | number \| null                | No        | Dentro del rango del componente; `null` (automático) solo en el contenido                                                            |
| `componentes.*.color`             | string `#RRGGBB`              | No        | Color del texto                                                                                                                      |
| `componentes.*.fuente`            | string                        | No        | Familia del catálogo de Google Fonts (`"Great Vibes"`)                                                                               |
| `componentes.*.peso`              | number                        | No        | Grosor (100–900) que tenga la fuente, con o sin cursiva. Si no se envía, el más cercano al de por defecto                            |
| `componentes.*.cursiva`           | boolean                       | No        | Solo si la fuente tiene cursiva                                                                                                      |
| `componentes.*.mayusculas`        | boolean                       | No        | Escribir en mayúsculas                                                                                                               |
| `componentes.*.espaciado`         | number                        | No        | Espacio entre letras, en em (−0,1 a 1)                                                                                               |
| `componentes.*.interlineado`      | number                        | No        | Alto de línea respecto al tamaño (0,8 a 3)                                                                                           |
| `componentes.contenido.ancho`     | number                        | No        | Ancho de la caja del contenido (320–1080)                                                                                            |
| `componentes.contenido.alto`      | number                        | No        | Alto de la caja del contenido (320–1920)                                                                                             |
| `componentes.*.alineacion`        | `left` \| `center` \| `right` | No        | En autor, título y fecha, qué es `x`: el borde izquierdo, el centro o el borde derecho. En el contenido, la de sus líneas en la caja |
| `componentes.autor.prefijo`       | string                        | No        | Indicador antes del nombre del autor (`-` por defecto; `""`, ninguno). Máx. 5 caracteres                                             |
| `componentes.contenido.subtitulo` | object                        | No        | Subtítulos: los campos de tipografía (`fuente`, `peso`…), `color` y `escala` (tamaño respecto al contenido, 0,3–1,2)                 |

El servidor devuelve y guarda los estilos completos (con los valores por defecto donde faltaban) y rechaza los campos que no existen.

El autor, el título y la fecha que traen `x` sin `alineacion` (las cartas guardadas antes de que tuvieran alineación) se centran en `x`, como entonces, y el autor de esas cartas va sin indicador.

Las cartas guardadas con la versión 2 (fuentes fijas) se abren con sus posiciones, tamaños y colores y con las fuentes por defecto, que eran las de entonces; su contenido conserva la caja de entonces (800 × 1160, ahora con el relleno de 48 px alrededor: 896 × 1256) y sus subtítulos toman el color del contenido. Las de la versión 1 (`paginas`, `firma` y otro `tema`) también: la firma pasa a ser el autor, las páginas se juntan y los textos toman los estilos por defecto. La API solo acepta la versión 3.

### Tipos (TypeScript)

```ts
export type ComponenteId = "autor" | "titulo" | "contenido" | "fecha";
export type Alineacion = "left" | "center" | "right";

export interface Tipografia {
  fuente: string; // familia de Google Fonts
  peso: number; // 100–900
  cursiva: boolean;
  mayusculas: boolean;
  espaciado: number; // em
  interlineado: number;
}

export interface EstiloTexto extends Tipografia {
  x: number; // borde izquierdo, centro o borde derecho, según la alineación
  y: number; // borde superior
  size: number | null; // null: automático (solo el contenido)
  color: string; // #RRGGBB
  alineacion: Alineacion; // en el contenido, la de sus líneas en la caja
}

export interface EstiloAutor extends EstiloTexto {
  prefijo: string; // "-" por defecto
}

export interface EstiloSubtitulo extends Tipografia {
  color: string;
  escala: number; // tamaño respecto al contenido
}

export interface EstiloContenido extends EstiloTexto {
  // x, y: centro y borde superior de la caja
  ancho: number; // 320 – 1080
  alto: number; // 320 – 1920
  subtitulo: EstiloSubtitulo;
}

export interface Estrofa {
  encabezado?: string | null;
  texto: string;
}

export interface TemaCarta {
  overlayColor?: string;
  overlayOpacidad?: number; // 0 – 1; el velo es un rectángulo a 80 px de los bordes
  ajusteFondo?: "cover" | "contain";
  fondoRelleno?: string;
}

export interface CartaContenido {
  version: 3;
  autor?: string | null;
  titulo: string;
  estrofas: Estrofa[];
  fecha?: string | null; // YYYY-MM-DD
  tema?: TemaCarta;
  componentes?: {
    autor?: Partial<EstiloAutor>;
    titulo?: Partial<EstiloTexto>;
    contenido?: Partial<EstiloContenido>; // subtitulo también parcial
    fecha?: Partial<EstiloTexto>;
  };
}
```

---

## 8. Tokens CSS

```css
:root {
  /* Lienzo */
  --carta-ratio: 9 / 16;

  /* Espaciado (en cqw, base 1080) */
  --margen-lateral: 7.4cqw; /* 80 px */
  --zona-superior: 14.8cqw; /* 160 px */
  --zona-inferior: 18.5cqw; /* 200 px */

  /* Tipografía (valores por defecto: cada texto puede tener otra fuente) */
  --font-autor: "Lora", serif; /* 500, letter-spacing 0.04em, con «-» delante */
  --font-titulo: "Dancing Script", cursive; /* 700 */
  --font-cuerpo: "Patrick Hand", cursive;
  --font-fecha: "Lora", serif;
  --size-autor: 4.07cqw; /* 44 px */
  --size-titulo: 10.37cqw; /* 112 px */
  --size-cuerpo-max: 7.78cqw; /* 84 px */
  --size-cuerpo-min: 3.7cqw; /* 40 px */
  --size-fecha: 4.07cqw; /* 44 px */
  --lh-cuerpo: 1.35;

  /* Color */
  --color-autor: #6b6b6b;
  --color-titulo: #1f1f1f;
  --color-texto: #5f5f5f;
}
```

---

## 9. Exportación

- La carta se dibuja en un `<canvas>` de **1080 × 1920** después de cargar la imagen de fondo y las fuentes de los textos (`document.fonts.load`, con los caracteres del texto; las de Google Fonts, con su hoja de estilos). Si una fuente de Google Fonts no carga (sin conexión, por ejemplo), se avisa: se vería con la genérica de su categoría, y al guardar se pide confirmar.
- Se guarda en JPEG al 90 %, una imagen por página. Si todas juntas pasan del límite de subida (4,5 MB), la calidad baja al 82 % o al 75 %. La descarga es en PNG.
- Nombre del archivo: `carta-{id}-{fecha}.png` (ej. `carta-para-bris-2024-05-09.png`).
- Cartas con varias páginas: una imagen por página con sufijo `-p1`, `-p2`, etc.

---

## 10. Checklist para una carta nueva

- [ ] Fondo en 9:16, ≥ 1080 × 1920, ≤ 500 KB (el servidor lo convierte)
- [ ] Título en una línea
- [ ] Contenido ≥ 40 px, dentro de su caja
- [ ] Ningún texto fuera de la carta ni encima de otro
- [ ] Contraste ≥ 4.5:1 en cada texto (o un velo)
- [ ] Fecha en formato `YYYY-MM-DD` en los datos
- [ ] Como mucho 6 páginas
- [ ] Exportación revisada a 1080 × 1920
