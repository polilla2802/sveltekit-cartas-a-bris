// Plantillas de texto del editor. Las posiciones y tamaños son fracciones del lienzo, así que
// sirven para cualquier diseño. Cada línea es un texto editable (IText) o una pegatina.

export interface TemplateItem {
  text: string;
  /** Centro del texto, de 0 a 1 respecto al ancho y al alto. */
  x: number;
  y: number;
  /** Tamaño de letra como fracción del ancho del lienzo. */
  size: number;
  font: string;
  align?: "left" | "center" | "right";
  color?: string;
  /** Pegatina (emoji): no se edita como texto. */
  sticker?: boolean;
}

export interface CardTemplate {
  id: string;
  label: string;
  items: TemplateItem[];
}

const INK = "#2f4858";
const ROSE = "#b4374f";

export const TEMPLATES: CardTemplate[] = [
  {
    id: "clasica",
    label: "Carta clásica",
    items: [
      {
        text: "Para: …",
        x: 0.3,
        y: 0.14,
        size: 0.035,
        font: "Garamond",
        align: "left",
      },
      {
        text: "Querida persona",
        x: 0.5,
        y: 0.26,
        size: 0.075,
        font: "Dancing",
      },
      {
        text: "Escribe aquí tu mensaje.\nPuedes usar varias líneas\npara contar lo que sientes.",
        x: 0.5,
        y: 0.5,
        size: 0.034,
        font: "Garamond",
      },
      { text: "Con cariño,", x: 0.68, y: 0.76, size: 0.045, font: "Dancing" },
      { text: "Tu nombre", x: 0.68, y: 0.83, size: 0.05, font: "Dancing" },
    ],
  },
  {
    id: "cumple",
    label: "Cumpleaños",
    items: [
      { text: "🎂", x: 0.5, y: 0.17, size: 0.12, font: "Arial", sticker: true },
      {
        text: "¡Feliz cumpleaños!",
        x: 0.5,
        y: 0.32,
        size: 0.085,
        font: "Dancing",
        color: ROSE,
      },
      {
        text: "Que este nuevo año\nte traiga todo lo que sueñas.",
        x: 0.5,
        y: 0.52,
        size: 0.038,
        font: "Nunito",
      },
      { text: "Con amor, …", x: 0.5, y: 0.78, size: 0.05, font: "Dancing" },
    ],
  },
  {
    id: "amor",
    label: "San Valentín",
    items: [
      {
        text: "Para mi amor",
        x: 0.5,
        y: 0.26,
        size: 0.08,
        font: "Apple",
        color: ROSE,
      },
      {
        text: "Te quiero más que ayer\ny menos que mañana.",
        x: 0.5,
        y: 0.47,
        size: 0.042,
        font: "Garamond",
      },
      { text: "❤️", x: 0.5, y: 0.64, size: 0.1, font: "Arial", sticker: true },
      {
        text: "Siempre a tu lado",
        x: 0.5,
        y: 0.8,
        size: 0.05,
        font: "Dancing",
      },
    ],
  },
  {
    id: "simple",
    label: "Minimalista",
    items: [
      { text: "Gracias", x: 0.5, y: 0.45, size: 0.11, font: "Libre" },
      { text: "por estar siempre", x: 0.5, y: 0.56, size: 0.04, font: "Libre" },
    ],
  },
].map((template) => ({
  ...template,
  items: template.items.map((item) => ({
    color: INK,
    align: "center",
    ...item,
  })),
})) as CardTemplate[];
