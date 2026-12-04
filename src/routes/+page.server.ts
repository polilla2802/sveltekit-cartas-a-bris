import type { FramesFinalizedData } from "#lib/types/frame.ts";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ fetch }) => {
  try {
    const response = await fetch(`/api/frames/finalized/public`);
    if (!response.ok) {
      throw new Error(
        `Failed to fetch Public Frames Finalized (${response.status})`,
      );
    }

    // La API ya las devuelve ordenadas por fecha (más recientes primero).
    const { framesFinalized }: FramesFinalizedData = await response.json();
    return { framesFinalized, error: null };
  } catch (error) {
    console.error("Error loading Public Frames Finalized:", error);
    return {
      framesFinalized: null,
      error: "No se pudieron cargar las cartas. Inténtalo más tarde.",
    };
  }
};
