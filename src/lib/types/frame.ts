import type { PublicUser } from "./user";

// Tipos de las respuestas JSON de la API. Los ids (BigInt en la BD) llegan como string.

export interface FrameFinalized {
  id: string;
  url: string;
  designId: string;
  name: string | null;
  trackId: string | null;
  createdAt: string;
  createdBy: string | null;
  createdFor: string | null;
  isPublic: boolean | null;
  /** Token del enlace secreto. Solo llega al autor (o a un admin) en GET /api/frames/finalized/:id. */
  shareToken?: string | null;
  /** Solo para el autor: la carta se hizo con el editor y se puede volver a abrir en él. */
  hasEditorState?: boolean;
  /** Solo para el autor: la carta se hizo con «Escribir carta» y se puede volver a editar ahí. */
  hasContent?: boolean;
  /** Imágenes de las páginas 2, 3… (la página 1 es `url`). Vacío si la carta tiene una sola página. */
  extraPageUrls?: string[];
  userCreator: PublicUser | null;
  userFor: PublicUser | null;
  frame_designs: Pick<FrameDesign, "id" | "name" | "url" | "isPublic"> | null;
}

export interface FrameDesign {
  id: string;
  url: string | null;
  typeId: string | null;
  name: string | null;
  createdAt: string;
  createdBy: string | null;
  isPublic: boolean | null;
  /** Token del enlace secreto. Solo llega al autor (o a un admin) en GET /api/frames/designs/:id. */
  shareToken?: string | null;
  /** Página de origen de la imagen (p. ej. Pixabay) y su autor, para la atribución. */
  sourceUrl?: string | null;
  sourceCredit?: string | null;
  user: PublicUser | null;
  frame_types: FrameType | null;
}

export interface FrameType {
  id: string;
  type: string | null;
}

export interface FrameDesignsData {
  frameDesigns: FrameDesign[];
  error?: string;
}

export interface FramesFinalizedData {
  framesFinalized: FrameFinalized[];
  error?: string;
}
