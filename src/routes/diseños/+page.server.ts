import type { FrameDesignsData } from "#lib/types/frame.ts";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ fetch }) => {
  try {
    const response = await fetch(`/api/frames/designs/public`);
    if (!response.ok) {
      throw new Error(`Failed to fetch Frame Designs (${response.status})`);
    }

    // La API ya los devuelve ordenados por fecha (más recientes primero).
    const { frameDesigns }: FrameDesignsData = await response.json();
    return { frameDesigns, error: null };
  } catch (error) {
    console.error("Error loading frame designs:", error);
    return {
      frameDesigns: null,
      error: "No se pudieron cargar los diseños. Inténtalo más tarde.",
    };
  }
};
