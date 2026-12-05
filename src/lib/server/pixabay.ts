import { error } from "@sveltejs/kit";

// Búsqueda de imágenes en Pixabay (https://pixabay.com/api/docs/).
// Condiciones de la API: cachear las respuestas 24 h, no enlazar las imágenes de forma permanente
// (al elegir una, el servidor guarda una copia en Storage) y mostrar que vienen de Pixabay.

const API_URL = "https://pixabay.com/api/";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const PER_PAGE = 24;

export const PIXABAY_IMAGE_TYPES = [
  "all",
  "photo",
  "illustration",
  "vector",
] as const;
export type PixabayImageType = (typeof PIXABAY_IMAGE_TYPES)[number];

/**
 * Orientación de las imágenes. Por defecto vertical: los diseños se recortan a 9:16 (1080 × 1920)
 * y Pixabay da como mucho 1280 px, así que una imagen horizontal quedaría muy ampliada y borrosa.
 */
export const PIXABAY_ORIENTATIONS = ["vertical", "all", "horizontal"] as const;
export type PixabayOrientation = (typeof PIXABAY_ORIENTATIONS)[number];

export interface PixabayImage {
  id: number;
  /** Página de la imagen en Pixabay (para la atribución). */
  pageUrl: string;
  /** Miniatura de 150 px para los resultados. */
  previewUrl: string;
  /** Versión de 640 px para la vista previa. */
  webformatUrl: string;
  /** Versión de 1280 px: la que se importa a Storage. */
  largeImageUrl: string;
  user: string;
  tags: string;
  width: number;
  height: number;
}

export interface PixabayResult {
  total: number;
  page: number;
  perPage: number;
  hits: PixabayImage[];
}

interface RawHit {
  id: number;
  pageURL: string;
  previewURL: string;
  webformatURL: string;
  largeImageURL: string;
  user: string;
  tags: string;
  imageWidth: number;
  imageHeight: number;
}

// Caché en memoria de cada instancia del servidor (en Vercel, de cada función en caliente).
const cache = new Map<string, { expires: number; result: PixabayResult }>();

function fromCache(key: string): PixabayResult | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expires < Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.result;
}

function toCache(key: string, result: PixabayResult): void {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    // Map conserva el orden de inserción: se borra la entrada más antigua.
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { expires: Date.now() + CACHE_TTL_MS, result });
}

/** Solo URLs https de pixabay.com o sus subdominios (cdn.pixabay.com). */
function isPixabayUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname === "pixabay.com" || url.hostname.endsWith(".pixabay.com"))
    );
  } catch {
    return false;
  }
}

export function isPixabayConfigured(): boolean {
  return !!process.env.PIXABAY_API_KEY;
}

export async function searchPixabay(
  query: string,
  page: number,
  imageType: PixabayImageType,
  orientation: PixabayOrientation = "vertical",
): Promise<PixabayResult> {
  const key = process.env.PIXABAY_API_KEY;
  if (!key) throw error(503, "La búsqueda en Pixabay no está configurada");

  const q = query.trim().slice(0, 100);
  if (!q) throw error(400, "Escribe qué imagen buscas");

  const cacheKey = `${imageType}|${orientation}|${page}|${q.toLowerCase()}`;
  const cached = fromCache(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    key,
    q,
    lang: "es",
    image_type: imageType,
    orientation,
    safesearch: "true",
    per_page: String(PER_PAGE),
    page: String(page),
  });

  let response: Response;
  try {
    response = await fetch(`${API_URL}?${params}`, {
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw error(502, "Pixabay no responde, inténtalo más tarde");
  }
  // Pixabay responde 400 cuando se pide una página más allá de los resultados.
  if (response.status === 400 && page > 1) {
    return { total: 0, page, perPage: PER_PAGE, hits: [] };
  }
  if (response.status === 429) {
    throw error(503, "Demasiadas búsquedas en Pixabay, espera un minuto");
  }
  if (!response.ok) {
    console.error("Pixabay respondió", response.status);
    throw error(502, "No se pudo buscar en Pixabay");
  }

  const data = (await response.json()) as { totalHits: number; hits: RawHit[] };
  const result: PixabayResult = {
    total: data.totalHits,
    page,
    perPage: PER_PAGE,
    hits: data.hits
      .filter(
        (hit) =>
          isPixabayUrl(hit.largeImageURL) &&
          isPixabayUrl(hit.previewURL) &&
          isPixabayUrl(hit.webformatURL) &&
          isPixabayUrl(hit.pageURL),
      )
      .map((hit) => ({
        id: hit.id,
        pageUrl: hit.pageURL,
        previewUrl: hit.previewURL,
        webformatUrl: hit.webformatURL,
        largeImageUrl: hit.largeImageURL,
        user: hit.user,
        tags: hit.tags,
        width: hit.imageWidth,
        height: hit.imageHeight,
      })),
  };
  toCache(cacheKey, result);
  return result;
}
