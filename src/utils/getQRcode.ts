import QRCode from "qrcode";

export enum FrameTypes {
  finalized = "finalizado",
  designs = "diseños",
}

/** Enlace a la página de la carta o del diseño. */
export function getFrameLink(
  baseUrl: string,
  frameId: string,
  frameType: FrameTypes,
): string {
  return `${baseUrl}/${frameType}/${encodeURIComponent(frameId)}`;
}

/**
 * QR (PNG en data URL) que apunta a la página de la carta o del diseño.
 * Se genera en el servidor con la librería `qrcode`: no depende de ningún servicio externo
 * y se puede descargar desde el navegador (mismo origen).
 */
export function getQRCodeImage(
  baseUrl: string,
  frameId: string,
  frameType: FrameTypes,
): Promise<string> {
  return QRCode.toDataURL(getFrameLink(baseUrl, frameId, frameType), {
    width: 300,
    margin: 2,
    errorCorrectionLevel: "M",
  });
}
