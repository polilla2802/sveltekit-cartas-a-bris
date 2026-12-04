import type { FrameDesignsData, FrameType } from "#lib/types/frame.ts";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ fetch, url }) => {
  // Búsqueda desde la URL (?q=&typeId=), así funciona sin JavaScript y se puede compartir.
  const q = url.searchParams.get("q")?.trim() ?? "";
  const typeId = url.searchParams.get("typeId") ?? "";
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (typeId) params.set("typeId", typeId);

  try {
    const [designsResponse, typesResponse] = await Promise.all([
      fetch(`/api/frames/designs/public?${params}`),
      fetch("/api/frames/types"),
    ]);
    if (!designsResponse.ok) {
      throw new Error(
        `Failed to fetch Frame Designs (${designsResponse.status})`,
      );
    }

    // La API ya los devuelve ordenados por fecha (más recientes primero).
    const { frameDesigns }: FrameDesignsData = await designsResponse.json();
    const types: FrameType[] = typesResponse.ok
      ? (await typesResponse.json()).frameData.map(
          ({ id, type }: FrameType) => ({ id, type }),
        )
      : [];
    return { frameDesigns, types, q, typeId, error: null };
  } catch (error) {
    console.error("Error loading frame designs:", error);
    return {
      frameDesigns: null,
      types: [],
      q,
      typeId,
      error: "No se pudieron cargar los diseños. Inténtalo más tarde.",
    };
  }
};
