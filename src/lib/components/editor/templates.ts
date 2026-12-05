// Plantillas del editor en el formato estándar (docs/formato-cartas.md), en px sobre 1080 × 1920:
// título de 80 px en la parte alta del área útil, cuerpo de 48 px (interlineado 1,35) 80 px más abajo
// y fecha o firma de 38 px alineada a la derecha a 120 px del borde inferior. Texto blanco con sombra.
// `{fecha}` se sustituye por la fecha de hoy (DD-MM-YYYY) al aplicar la plantilla.

import {
  AREA,
  CARTA_HEIGHT,
  CARTA_WIDTH,
  CUERPO,
  FECHA,
  GAP_TITULO_CUERPO,
  TITULO,
} from "#lib/carta/formato.ts";

export interface TemplateItem {
  text: string;
  left: number;
  top: number;
  originX?: "left" | "center" | "right";
  originY?: "top" | "center" | "bottom";
  size: number;
  font: string;
  weight?: number;
  lineHeight?: number;
  align?: "left" | "center" | "right";
  color?: string;
  /** Pegatina (emoji): no se edita como texto y puede ir fuera del área útil. */
  sticker?: boolean;
}

export interface CardTemplate {
  id: string;
  label: string;
  items: TemplateItem[];
}

const CENTER = CARTA_WIDTH / 2;
const RIGHT = AREA.x + AREA.width;
const TITLE_HEIGHT = TITULO.size * TITULO.lineHeight;

const title = (text: string, font = "DM Sans"): TemplateItem => ({
  text,
  left: CENTER,
  top: AREA.y + TITLE_HEIGHT / 2,
  size: TITULO.size,
  font,
  weight: TITULO.weight,
  lineHeight: TITULO.lineHeight,
});

const body = (
  text: string,
  top = AREA.y + TITLE_HEIGHT + GAP_TITULO_CUERPO,
): TemplateItem => ({
  text,
  left: CENTER,
  top,
  originY: "top",
  size: CUERPO.size,
  font: "DM Sans",
  lineHeight: CUERPO.lineHeight,
});

const footer = (text: string): TemplateItem => ({
  text,
  left: RIGHT,
  top: CARTA_HEIGHT - FECHA.bottom,
  originX: "right",
  originY: "bottom",
  size: FECHA.size,
  font: "DM Sans",
  lineHeight: FECHA.lineHeight,
  align: "right",
});

const sticker = (
  text: string,
  left: number,
  top: number,
  size = 140,
): TemplateItem => ({
  text,
  left,
  top,
  size,
  font: "Arial",
  sticker: true,
});

export const TEMPLATES: CardTemplate[] = [
  {
    id: "clasica",
    label: "Carta clásica",
    items: [
      title("Querida persona", "Lora"),
      body(
        "Escribe aquí tu mensaje.\nPuedes usar varias líneas\npara contar lo que sientes.\n\nCon todo mi cariño.",
      ),
      footer("{fecha}"),
    ],
  },
  {
    id: "cumple",
    label: "Cumpleaños",
    items: [
      title("¡Feliz cumpleaños!"),
      sticker("🎂", CENTER, 560),
      body(
        "Que este año te traiga\ntodo lo que deseas.\n\n¡Disfruta tu día!",
        700,
      ),
      footer("Con cariño, …"),
    ],
  },
  {
    id: "amor",
    label: "Amor",
    items: [
      title("Para ti", "Lora"),
      body("Eres mi lugar favorito.\n\nGracias por cada día\na tu lado."),
      sticker("❤️", CENTER, 1500, 120),
      footer("Siempre a tu lado"),
    ],
  },
  {
    id: "sencilla",
    label: "Sencilla",
    items: [title("Título"), body("Escribe aquí tu mensaje.")],
  },
];
