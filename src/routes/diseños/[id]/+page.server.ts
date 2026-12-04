import type { FrameDesign } from "#lib/types/frame.ts";
import { FrameTypes, getQRCodeImage } from "#utils/getQRcode.ts";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, fetch, url }) => {
  const { id } = params;

  try {
    // La API aplica los permisos con la sesión de la cookie __session (fetch la reenvía).
    // Enlace secreto (?k=): se pasa a la API, que lo comprueba.
    const key = url.searchParams.get("k");
    const query = key ? `?k=${encodeURIComponent(key)}` : "";
    const response = await fetch(
      `/api/frames/designs/${encodeURIComponent(id)}${query}`,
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
    // En una privada, el QR lleva el enlace secreto (el del autor, o el que se usó para entrar).
    const qrToken = frameDesign.isPublic
      ? null
      : (frameDesign.shareToken ?? key);
    const qrCode = await getQRCodeImage(
      url.origin,
      id,
      FrameTypes.designs,
      qrToken,
    );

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
