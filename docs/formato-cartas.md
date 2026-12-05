# Formato estándar de cartas

Especificación visual y de datos para todas las cartas de la app. Cualquier carta nueva debe cumplir este documento para que todas se vean uniformes en pantalla y al exportarse como imagen.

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

## 2. Zonas y márgenes

```
┌──────────────────────────────┐
│   zona segura superior 160   │
│  ┌────────────────────────┐  │
│80│        TÍTULO          │80│
│  │                        │  │
│  │        cuerpo          │  │
│  │        (estrofas)      │  │
│  │                        │  │
│  │                 fecha  │  │
│  └────────────────────────┘  │
│   zona segura inferior 200   │
└──────────────────────────────┘
```

| Zona                 | Medida        | Regla                                  |
| -------------------- | ------------- | -------------------------------------- |
| Margen lateral       | 80 px         | Ningún texto fuera de este margen      |
| Zona segura superior | 160 px        | Sin texto (notch, barra de estado, UI) |
| Zona segura inferior | 200 px        | Sin texto importante                   |
| Área útil de texto   | 920 × 1560 px | Todo el contenido vive aquí            |

---

## 3. Tipografía

| Elemento                         | Fuente          | Tamaño             | Peso | Interlineado | Alineación           |
| -------------------------------- | --------------- | ------------------ | ---- | ------------ | -------------------- |
| Título                           | `--font-titulo` | 72–88 px           | 500  | 1.1          | Centro               |
| Cuerpo                           | `--font-cuerpo` | 44–52 px (mín. 40) | 400  | 1.35         | Centro (por defecto) |
| Encabezado de estrofa (opcional) | `--font-cuerpo` | igual al cuerpo    | 600  | 1.35         | Centro               |
| Fecha / firma                    | `--font-cuerpo` | 36–40 px           | 400  | 1.2          | Derecha              |

- Fuentes por defecto: **DM Sans** (título y cuerpo). Alternativa romántica para el título: **Lora**.
- Máximo **30–35 caracteres por línea** en el cuerpo.
- Espacio entre estrofas: **60 px** (equivalente a una línea en blanco).
- Espacio entre título y cuerpo: **80 px**.
- La fecha se coloca a **120 px** del borde inferior, alineada al margen derecho.

---

## 4. Color y legibilidad

| Token                | Valor por defecto           | Uso                                        |
| -------------------- | --------------------------- | ------------------------------------------ |
| `--color-texto`      | `#FFFFFF`                   | Todo el texto                              |
| `--overlay-color`    | `#000000`                   | Capa entre fondo y texto                   |
| `--overlay-opacidad` | `0.30` (rango 0.25–0.35)    | Asegura contraste sobre fondos con detalle |
| `--texto-sombra`     | `0 2px 8px rgba(0,0,0,.35)` | Refuerzo de legibilidad                    |

Reglas:

- El overlay es **obligatorio** si el fondo tiene ilustraciones o zonas claras detrás del texto.
- Alternativa al overlay: panel con `backdrop-filter: blur(6px)` y opacidad 0.2.
- Contraste mínimo texto/fondo: **4.5:1** (WCAG AA).

---

## 5. Fondos

| Propiedad                  | Valor                                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Tamaño recomendado         | 1080 × 1920 px o mayor en 9:16                                                                                                  |
| Ajuste                     | `object-fit: cover`, centrado                                                                                                   |
| Fondos con otra proporción | Se escalan con `cover`; si el recorte afecta la ilustración, usar `contain` con el color de fondo extendido (`--fondo-relleno`) |
| Formato                    | JPG (fotos/ilustraciones) o WebP                                                                                                |
| Peso máximo                | 500 KB                                                                                                                          |

---

## 6. Texto largo

Orden de ajustes cuando el texto no cabe en el área útil:

1. Reducir el cuerpo de 52 px hasta un **mínimo de 40 px**.
2. Reducir espacio entre estrofas de 60 a 40 px.
3. Si aún no cabe, **dividir en páginas** (`paginas[]`), nunca bajar de 40 px.

---

## 7. Modelo de datos

Cada carta se guarda como datos, no como imagen. La app renderiza con este formato y exporta la imagen al final.

```json
{
  "id": "eres",
  "titulo": "Eres",
  "paginas": [
    {
      "estrofas": [
        { "encabezado": "Eres", "texto": "Primera estrofa..." },
        { "encabezado": "Eres", "texto": "Segunda estrofa..." }
      ]
    }
  ],
  "fecha": "2026-09-21",
  "firma": null,
  "fondo": "fondos/estrellas-morado.jpg",
  "tema": {
    "fontTitulo": "DM Sans",
    "fontCuerpo": "DM Sans",
    "colorTexto": "#FFFFFF",
    "overlayColor": "#000000",
    "overlayOpacidad": 0.3,
    "alineacion": "center",
    "fondoRelleno": "#3B2A6B"
  }
}
```

### Campos

| Campo                   | Tipo                      | Requerido | Descripción                                      |
| ----------------------- | ------------------------- | --------- | ------------------------------------------------ |
| `id`                    | string                    | Sí        | Slug único (`kebab-case`)                        |
| `titulo`                | string                    | Sí        | Una línea, máx. ~20 caracteres                   |
| `paginas`               | array                     | Sí        | Al menos una página                              |
| `paginas[].estrofas`    | array                     | Sí        | Bloques de texto separados por 60 px             |
| `estrofas[].encabezado` | string \| null            | No        | Línea destacada antes de la estrofa              |
| `estrofas[].texto`      | string                    | Sí        | Saltos de línea manuales con `\n` permitidos     |
| `fecha`                 | string (ISO `YYYY-MM-DD`) | No        | Se muestra como `DD-MM-YYYY`                     |
| `firma`                 | string \| null            | No        | Se muestra en lugar de la fecha o debajo de ella |
| `fondo`                 | string (ruta/URL)         | Sí        | Imagen de fondo                                  |
| `tema`                  | object                    | No        | Si falta, se usan los valores por defecto        |
| `tema.alineacion`       | `"center"` \| `"left"`    | No        | Por defecto `center`                             |

### Tipos (TypeScript)

```ts
export interface Estrofa {
  encabezado?: string | null;
  texto: string;
}

export interface Pagina {
  estrofas: Estrofa[];
}

export interface TemaCarta {
  fontTitulo?: string;
  fontCuerpo?: string;
  colorTexto?: string;
  overlayColor?: string;
  overlayOpacidad?: number; // 0.25 – 0.35
  alineacion?: "center" | "left";
  fondoRelleno?: string;
}

export interface Carta {
  id: string;
  titulo: string;
  paginas: Pagina[];
  fecha?: string; // YYYY-MM-DD
  firma?: string | null;
  fondo: string;
  tema?: TemaCarta;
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
  --gap-titulo-cuerpo: 7.4cqw; /* 80 px */
  --gap-estrofas: 5.6cqw; /* 60 px */
  --fecha-bottom: 11.1cqw; /* 120 px */

  /* Tipografía */
  --font-titulo: "DM Sans", sans-serif;
  --font-cuerpo: "DM Sans", sans-serif;
  --size-titulo: 7.4cqw; /* 80 px */
  --size-cuerpo: 4.4cqw; /* 48 px */
  --size-cuerpo-min: 3.7cqw; /* 40 px */
  --size-fecha: 3.5cqw; /* 38 px */
  --lh-cuerpo: 1.35;

  /* Color */
  --color-texto: #ffffff;
  --overlay-color: #000000;
  --overlay-opacidad: 0.3;
  --texto-sombra: 0 2px 8px rgba(0, 0, 0, 0.35);
}
```

---

## 9. Exportación

- Renderizar la carta en un contenedor fijo de **1080 × 1920** (fuera de pantalla) y capturarla con `html-to-image` o `<canvas>`.
- Esperar a que carguen fuentes (`document.fonts.ready`) e imagen de fondo antes de capturar.
- Nombre del archivo: `carta-{id}-{fecha}.png` (ej. `carta-eres-2026-09-21.png`).
- Cartas con varias páginas: exportar una imagen por página con sufijo `-p1`, `-p2`, etc.

---

## 10. Checklist para una carta nueva

- [ ] Fondo en 9:16, ≥ 1080 × 1920, ≤ 500 KB
- [ ] Título en una línea
- [ ] Cuerpo ≥ 40 px y ≤ 35 caracteres por línea
- [ ] Ningún texto en zonas seguras ni fuera de márgenes
- [ ] Overlay aplicado si el fondo tiene detalle detrás del texto
- [ ] Contraste ≥ 4.5:1
- [ ] Fecha en formato `YYYY-MM-DD` en los datos
- [ ] Exportación revisada a 1080 × 1920
