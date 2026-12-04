import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import https from "node:https";
import net from "node:net";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const DOWNLOAD_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

export interface ImageType {
  mime: string;
  ext: string;
}

/** Error de una importación por URL: el mensaje se muestra al usuario tal cual (400). */
export class ImageImportError extends Error {}

/**
 * Tipo real de la imagen según sus primeros bytes (no se fía del nombre ni de la cabecera).
 * Solo formatos que muestran todos los navegadores. SVG no se acepta: puede llevar scripts.
 */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...bytes.subarray(start, end));

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return { mime: "image/jpeg", ext: "jpg" };
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
      (b, i) => bytes[i] === b,
    )
  ) {
    return { mime: "image/png", ext: "png" };
  }
  if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a")
    return { mime: "image/gif", ext: "gif" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP")
    return { mime: "image/webp", ext: "webp" };
  if (ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12)))
    return { mime: "image/avif", ext: "avif" };
  return null;
}

// Rangos a los que el servidor nunca debe conectarse al importar una imagen: red local, loopback,
// metadatos de la nube (169.254.169.254), redes privadas, reservadas y multicast.
const blockedRanges = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blockedRanges.addSubnet(address, prefix, "ipv4");
}
// Ojo: no se añaden ::ffff:0:0/96 (IPv4 mapeada) ni 64:ff9b::/96 (NAT64), porque BlockList también
// aplica las reglas IPv6 a las direcciones IPv4 y bloquearía todas. Esas formas se comprueban como
// IPv4 en isBlockedAddress.
for (const [address, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blockedRanges.addSubnet(address, prefix, "ipv6");
}

export function isBlockedAddress(address: string): boolean {
  const family = net.isIP(address);
  if (family === 0) return true;
  if (family === 4) return blockedRanges.check(address, "ipv4");

  const lower = address.toLowerCase();
  // IPv4 mapeada (::ffff:1.2.3.4) o NAT64 (64:ff9b::1.2.3.4): se comprueba la IPv4 de dentro.
  const embedded = lower.match(
    /^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/,
  )?.[1];
  if (embedded) return isBlockedAddress(embedded);
  // Las mismas en forma hexadecimal (::ffff:7f00:1): no se arriesga.
  if (lower.startsWith("::ffff:") || lower.startsWith("64:ff9b:")) return true;
  return blockedRanges.check(address, "ipv6");
}

/**
 * Resolución DNS que rechaza las direcciones bloqueadas. Se usa como `lookup` de la conexión,
 * así la comprobación se hace con la IP a la que de verdad se conecta (evita el DNS rebinding).
 */
function safeLookup(
  hostname: string,
  options: { all?: boolean; family?: number | string },
  callback: (
    err: NodeJS.ErrnoException | null,
    address: string | LookupAddress[],
    family?: number,
  ) => void,
): void {
  dnsLookup(
    hostname,
    { ...options, all: true } as { all: true },
    (err, addresses) => {
      if (err) return callback(err, "");
      if (
        addresses.length === 0 ||
        addresses.some((a) => isBlockedAddress(a.address))
      ) {
        return callback(
          new ImageImportError("La URL apunta a una dirección no permitida"),
          "",
        );
      }
      if (options.all) callback(null, addresses);
      else callback(null, addresses[0].address, addresses[0].family);
    },
  );
}

function assertAllowedUrl(url: URL): void {
  if (url.protocol !== "https:")
    throw new ImageImportError("La URL de la imagen debe empezar por https://");
  if (url.username || url.password)
    throw new ImageImportError("La URL no puede llevar usuario ni contraseña");
  if (url.port && url.port !== "443")
    throw new ImageImportError("La URL no puede usar otro puerto");
  // Con una IP escrita en la URL no hay resolución DNS (safeLookup no se llama): se comprueba aquí.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) && isBlockedAddress(host)) {
    throw new ImageImportError("La URL apunta a una dirección no permitida");
  }
}

function get(
  url: URL,
  signal: AbortSignal,
  redirectsLeft: number,
): Promise<Buffer> {
  assertAllowedUrl(url);

  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        lookup: safeLookup as unknown as typeof dnsLookup,
        signal,
        headers: {
          "user-agent": "CartasABris/1.0 (+https://www.cartasabris.com)",
          accept: "image/*",
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;

        if (status >= 300 && status < 400 && response.headers.location) {
          response.resume();
          if (redirectsLeft === 0)
            return reject(
              new ImageImportError("La URL redirige demasiadas veces"),
            );
          let next: URL;
          try {
            next = new URL(response.headers.location, url);
          } catch {
            return reject(
              new ImageImportError("La URL redirige a una dirección no válida"),
            );
          }
          return get(next, signal, redirectsLeft - 1).then(resolve, reject);
        }

        if (status !== 200) {
          response.resume();
          return reject(
            new ImageImportError(
              `No se pudo descargar la imagen (HTTP ${status})`,
            ),
          );
        }

        const declared = Number(response.headers["content-length"] ?? 0);
        if (declared > MAX_IMAGE_BYTES) {
          response.destroy();
          return reject(
            new ImageImportError("La imagen no puede pesar más de 10 MB"),
          );
        }

        const chunks: Buffer[] = [];
        let total = 0;
        response.on("data", (chunk: Buffer) => {
          total += chunk.length;
          if (total > MAX_IMAGE_BYTES) {
            response.destroy();
            reject(
              new ImageImportError("La imagen no puede pesar más de 10 MB"),
            );
            return;
          }
          chunks.push(chunk);
        });
        response.on("end", () => resolve(Buffer.concat(chunks)));
        response.on("error", reject);
      },
    );
    request.on("error", reject);
  });
}

/**
 * Descarga una imagen de otra web para guardar una copia en Storage.
 * Protecciones: solo https y puerto 443, sin IPs internas (comprobado al conectar), como mucho
 * 3 redirecciones (cada una se vuelve a comprobar), 10 segundos, 10 MB, y el contenido tiene que ser
 * de verdad una imagen (JPEG, PNG, GIF, WebP o AVIF).
 */
export async function downloadImage(
  rawUrl: string,
): Promise<{ bytes: Buffer; type: ImageType; name: string }> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ImageImportError("url no es una URL válida");
  }

  let bytes: Buffer;
  try {
    bytes = await get(
      url,
      AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
      MAX_REDIRECTS,
    );
  } catch (err) {
    if (err instanceof ImageImportError) throw err;
    const name = (err as Error)?.name;
    if (name === "TimeoutError" || name === "AbortError") {
      throw new ImageImportError("La imagen tardó demasiado en descargarse");
    }
    // El error de safeLookup puede llegar envuelto por el socket.
    if ((err as Error)?.message?.includes("no permitida")) {
      throw new ImageImportError("La URL apunta a una dirección no permitida");
    }
    throw new ImageImportError("No se pudo descargar la imagen de esa URL");
  }

  const type = detectImageType(bytes);
  if (!type)
    throw new ImageImportError(
      "La URL no es una imagen JPEG, PNG, GIF, WebP o AVIF",
    );

  let name = url.pathname.split("/").pop() ?? "";
  try {
    name = decodeURIComponent(name);
  } catch {
    // nombre mal codificado: se usa tal cual (safeFileName lo limpia)
  }
  return { bytes, type, name: name || "imagen" };
}
