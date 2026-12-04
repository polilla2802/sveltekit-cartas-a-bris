import QRCode from "qrcode";

export enum FrameTypes {
  finalized = "finalizado",
  designs = "diseños",
}

/** Enlace a la página de la carta o del diseño; con `shareToken`, el enlace secreto (`?k=`). */
export function getFrameLink(
  baseUrl: string,
  frameId: string,
  frameType: FrameTypes,
  shareToken: string | null = null,
): string {
  const link = `${baseUrl}/${frameType}/${encodeURIComponent(frameId)}`;
  return shareToken ? `${link}?k=${encodeURIComponent(shareToken)}` : link;
}

/**
 * QR (PNG en data URL) que apunta a la página de la carta o del diseño (al enlace secreto si se
 * pasa `shareToken`).
 * Se genera en el servidor con la librería `qrcode`: no depende de ningún servicio externo
 * y se puede descargar desde el navegador (mismo origen).
 */
export function getQRCodeImage(
  baseUrl: string,
  frameId: string,
  frameType: FrameTypes,
  shareToken: string | null = null,
): Promise<string> {
  return QRCode.toDataURL(
    getFrameLink(baseUrl, frameId, frameType, shareToken),
    {
      width: 300,
      margin: 2,
      errorCorrectionLevel: "M",
    },
  );
}
