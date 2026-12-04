import type { LayoutServerLoad } from "./$types";

/** uid que vio el servidor en esta carga; el layout lo compara con el del cliente para resincronizar. */
export const load: LayoutServerLoad = ({ locals }) => {
  return { sessionUid: locals.user?.uid ?? null };
};
