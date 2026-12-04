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
