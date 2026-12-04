import type { FrameDesign } from "#lib/types/frame.ts";
import { FrameTypes, getQRCodeImage } from "#utils/getQRcode.ts";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, fetch, url }) => {
  const { id } = params;

  try {
    // La API aplica los permisos con la sesión de la cookie __session (fetch la reenvía).
    const response = await fetch(
      `/api/frames/designs/${encodeURIComponent(id)}`,
    );

    if (response.status === 403) {
      return { frameDesign: null, forbidden: true, error: null, qrCode: null };
    }
    if (response.status === 400 || response.status === 404) {
      return { frameDesign: null, forbidden: false, error: null, qrCode: null };
    }
    if (!response.ok) {
      throw new Error(
        `Failed to fetch Frame Design with id ${id} (${response.status})`,
      );
    }

    const { frameDesign }: { frameDesign: FrameDesign } = await response.json();
    const qrCode = await getQRCodeImage(url.origin, id, FrameTypes.designs);

    return { frameDesign, forbidden: false, error: null, qrCode };
  } catch (error) {
    console.error("Error loading Frame Design:", error);
    return {
      frameDesign: null,
      forbidden: false,
      error: "No se pudo cargar el diseño. Inténtalo más tarde.",
      qrCode: null,
    };
  }
};
