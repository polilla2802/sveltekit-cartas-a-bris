const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** true si la fecha es de las últimas 24 horas (badge "Nuevo" y página /cartas-nuevas). */
export function isNew(date: string): boolean {
  return Date.now() - new Date(date).getTime() <= ONE_DAY_MS;
}
