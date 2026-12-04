export enum FrameTypes {
  finalized = "finalizado",
  designs = "diseños",
}

const QR_API_URL: string = "https://api.qrserver.com/v1/create-qr-code/?data=";

/** URL de la imagen QR (api.qrserver.com) que apunta a la página de la carta o del diseño. */
export function getQRCodeImage(
  baseUrl: string,
  frameId: string,
  frameType: FrameTypes,
): string {
  return `${QR_API_URL}${encodeURIComponent(`${baseUrl}/${frameType}/${frameId}`)}&size=300x300`;
}
