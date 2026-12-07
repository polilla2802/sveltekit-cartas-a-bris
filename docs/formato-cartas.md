# Formato estándar de cartas

Especificación visual y de datos para todas las cartas de la app. Cualquier carta nueva debe cumplir este documento para que todas se vean uniformes en pantalla y al exportarse como imagen. «Escribir carta» lo aplica ([formato.ts](../src/lib/carta/formato.ts) y [render.ts](../src/lib/carta/render.ts)).

> **Versión 2** (diciembre de 2026). La carta tiene cuatro componentes (autor, título, contenido y fecha), cada uno con una posición, un tamaño y un color por defecto que se pueden cambiar. El estilo sigue la carta de ejemplo: título caligráfico, autor en mayúsculas espaciadas, contenido manuscrito que llena el centro y texto gris oscuro sin velo. La versión 1 (DM Sans, texto blanco con sombra y overlay) ya no se usa para cartas nuevas.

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
│80│    DE TU NOVIO JOSÉ    │80│  autor      y = 215
│  │       Para Bris        │  │  título     y = 290
│  │ ┌────────────────────┐ │  │
│  │ │     contenido      │ │  │  caja de 800 × 1160, y = 500
│  │ │  (se ajusta solo)  │ │  │
│  │ └────────────────────┘ │  │
│  │       09-05-2024       │  │  fecha      y = 1715
│  └────────────────────────┘  │
│   zona segura inferior 200   │
└──────────────────────────────┘
```

| Zona                 | Medida        | Regla                                                   |
| -------------------- | ------------- | ------------------------------------------------------- |
| Margen lateral       | 80 px         | Ningún texto fuera de este margen                       |
| Zona segura superior | 160 px        | Sin texto (notch, barra de estado, UI)                  |
| Zona segura inferior | 200 px        | Sin texto importante; la fecha puede bajar hasta 120 px |
| Área útil de texto   | 920 × 1560 px | Todo el contenido vive aquí                             |

Las posiciones por defecto respetan estas zonas. Si la persona mueve un texto fuera de la carta o encima de otro, se le avisa (no impide guardar).

---

## 3. Componentes y tipografía

| Componente | Fuente             | Estilo                                            | Tamaño por defecto (rango) | Color     | Posición por defecto |
| ---------- | ------------------ | ------------------------------------------------- | -------------------------- | --------- | -------------------- |
| Autor      | Lora 500           | MAYÚSCULAS, espaciado 0,25 em, interlineado 1,4   | 30 px (20–60)              | `#6B6B6B` | x 540, y 215         |
| Título     | Dancing Script 700 | Interlineado 1,25                                 | 112 px (56–150)            | `#1F1F1F` | x 540, y 290         |
| Contenido  | Patrick Hand 400   | Interlineado 1,35; caja de 800 × 1160             | Automático (40–84 px)      | `#5F5F5F` | x 540, y 500         |
| Fecha      | Lora 400           | `DD-MM-YYYY`, espaciado 0,04 em, interlineado 1,3 | 44 px (28–64)              | `#5F5F5F` | x 540, y 1715        |

- `x` es el centro horizontal del texto e `y` su borde superior. Todo va centrado.
- De cada componente se puede cambiar **solo el tamaño, el color y la posición**; la fuente es fija. Se mueve arrastrando su indicador (o con las flechas, 4 px; con Mayúsculas, 40 px) y se pega al centro de la carta a menos de 12 px.
- Autor, título y fecha van en una línea: si no caben en 920 px, se reducen hasta su mínimo y, si aun así no caben, pasan a varias líneas.
- El autor es opcional y se escribe normal ("De tu novio José"): se muestra en mayúsculas.
- **Subtítulo de estrofa** (opcional, p. ej. "HASTA EL ÚLTIMO MINUTO"): Lora 500, mayúsculas, espaciado 0,2 em e interlineado 1,5, a la mitad del tamaño del contenido (entre 22 y 40 px). Lo separa del texto 0,6 × el tamaño del contenido.
- Máximo **35 caracteres por línea** en el contenido.
- Espacio entre estrofas: **0,8 × el tamaño del contenido**.

Todas las fuentes tienen licencia OFL y se sirven desde `static/fonts/`.

---

## 4. Color y legibilidad

| Token / campo                               | Valor por defecto         | Uso                                    |
| ------------------------------------------- | ------------------------- | -------------------------------------- |
| `--color-autor`                             | `#6B6B6B`                 | Autor                                  |
| `--color-titulo`                            | `#1F1F1F`                 | Título                                 |
| `--color-texto`                             | `#5F5F5F`                 | Contenido y fecha                      |
| `tema.overlayColor`, `tema.overlayOpacidad` | `#FFFFFF`, `0` (sin velo) | Velo entre el fondo y el texto (0–0,6) |

Reglas:

- El texto no lleva sombra.
- Contraste mínimo texto/fondo: **4.5:1** (WCAG AA). Se comprueba en cada componente, en la zona de su texto y con el 10 % de puntos con peor contraste. Si no llega, se avisa: hay que cambiar el color del texto o poner un velo (claro con texto oscuro, oscuro con texto claro). Se puede guardar igualmente tras confirmarlo.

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

- Las páginas siguientes no llevan autor ni título: su caja va desde la zona segura superior (160 px) hasta el final de la caja de la primera. La fecha va en la última página.
- Una estrofa pasa entera a la página siguiente si cabe en ella; si no, se parte por líneas, sin dejar un subtítulo solo al final de una página.
- El texto va centrado en vertical en su caja.

---

## 7. Modelo de datos

Cada carta se guarda como imagen (una por página) y con su contenido (columna `content`), para poder volver a editarla.

```json
{
  "version": 2,
  "autor": "De tu novio José",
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
    "autor": { "x": 540, "y": 215, "size": 30, "color": "#6b6b6b" },
    "titulo": { "x": 540, "y": 290, "size": 112, "color": "#1f1f1f" },
    "contenido": { "x": 540, "y": 500, "size": null, "color": "#5f5f5f" },
    "fecha": { "x": 540, "y": 1715, "size": 44, "color": "#5f5f5f" }
  }
}
```

El `id` y el `fondo` no van en el contenido: son el id de la carta y la imagen de su diseño (`designId`).

### Campos

| Campo                   | Tipo                          | Requerido | Descripción                                                                         |
| ----------------------- | ----------------------------- | --------- | ----------------------------------------------------------------------------------- |
| `version`               | `2`                           | Sí        | Versión del formato                                                                 |
| `autor`                 | string \| null                | No        | Una línea, máx. 80 caracteres                                                       |
| `titulo`                | string                        | Sí        | Una línea, máx. 60 caracteres                                                       |
| `estrofas`              | array                         | Sí        | De 1 a 20, al menos una con texto. Máx. 1500 caracteres por estrofa y 6000 en total |
| `estrofas[].encabezado` | string \| null                | No        | Subtítulo de la estrofa, una línea, máx. 80 caracteres                              |
| `estrofas[].texto`      | string                        | Sí        | Saltos de línea manuales con `\n` permitidos                                        |
| `fecha`                 | string (`YYYY-MM-DD`) \| null | No        | Se muestra como `DD-MM-YYYY`                                                        |
| `tema`                  | object                        | No        | Velo y ajuste del fondo; lo que falte toma el valor por defecto                     |
| `componentes`           | object                        | No        | `autor`, `titulo`, `contenido` y `fecha`; lo que falte toma el valor por defecto    |
| `componentes.*.x`, `.y` | number                        | Sí        | Centro horizontal (0–1080) y borde superior (0–1920)                                |
| `componentes.*.size`    | number \| null                | Sí        | Dentro del rango del componente; `null` (automático) solo en el contenido           |
| `componentes.*.color`   | string `#RRGGBB`              | Sí        | Color del texto                                                                     |

Las cartas guardadas con la versión 1 (`paginas`, `firma` y otro `tema`) se pueden volver a abrir: la firma pasa a ser el autor, las páginas se juntan y los textos toman los estilos por defecto. La API solo acepta la versión 2.

### Tipos (TypeScript)

```ts
export type ComponenteId = "autor" | "titulo" | "contenido" | "fecha";

export interface EstiloComponente {
  x: number; // centro horizontal
  y: number; // borde superior
  size: number | null; // null: automático (solo el contenido)
  color: string; // #RRGGBB
}

export interface Estrofa {
  encabezado?: string | null;
  texto: string;
}

export interface TemaCarta {
  overlayColor?: string;
  overlayOpacidad?: number; // 0 – 0.6
  ajusteFondo?: "cover" | "contain";
  fondoRelleno?: string;
}

export interface CartaContenido {
  version: 2;
  autor?: string | null;
  titulo: string;
  estrofas: Estrofa[];
  fecha?: string | null; // YYYY-MM-DD
  tema?: TemaCarta;
  componentes?: Partial<Record<ComponenteId, EstiloComponente>>;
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

  /* Tipografía */
  --font-autor: "Lora", serif; /* 500, mayúsculas, letter-spacing 0.25em */
  --font-titulo: "Dancing Script", cursive; /* 700 */
  --font-cuerpo: "Patrick Hand", cursive;
  --font-fecha: "Lora", serif;
  --size-autor: 2.78cqw; /* 30 px */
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

- La carta se dibuja en un `<canvas>` de **1080 × 1920** después de cargar las fuentes (`document.fonts.load`) y la imagen de fondo.
- Se guarda en JPEG al 90 %, una imagen por página. Si todas juntas pasan del límite de subida (4,5 MB), la calidad baja al 82 % o al 75 %. La descarga es en PNG.
- Nombre del archivo: `carta-{id}-{fecha}.png` (ej. `carta-para-bris-2024-05-09.png`).
- Cartas con varias páginas: una imagen por página con sufijo `-p1`, `-p2`, etc.

---

## 10. Checklist para una carta nueva

- [ ] Fondo en 9:16, ≥ 1080 × 1920, ≤ 500 KB (el servidor lo convierte)
- [ ] Título en una línea
- [ ] Contenido ≥ 40 px y ≤ 35 caracteres por línea
- [ ] Ningún texto fuera de la carta ni encima de otro
- [ ] Contraste ≥ 4.5:1 en cada texto (o un velo)
- [ ] Fecha en formato `YYYY-MM-DD` en los datos
- [ ] Como mucho 6 páginas
- [ ] Exportación revisada a 1080 × 1920
