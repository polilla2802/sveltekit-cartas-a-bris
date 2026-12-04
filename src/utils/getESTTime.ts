/**
 * Formatea una fecha como "dd-mm-yyyy HH:mm" en hora EST (UTC-5) todo el año.
 *
 * Antes se usaba America/New_York restando 1 hora: eso solo da EST en verano (EDT es UTC-4);
 * en invierno New York ya está en UTC-5 y la resta dejaba la hora 1 h atrasada.
 * America/Cancun está en UTC-5 fijo, sin horario de verano.
 */
export function formatToEST(dateString: string): string {
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return dateString;

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Cancun",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${get("day")}-${get("month")}-${get("year")} ${get("hour")}:${get("minute")}`;
}
