// Borradores del editor en el navegador (localStorage), por usuario. Se guardan solos mientras
// se edita y se borran al guardar la carta. No salen del dispositivo.

import type { FondoOpciones } from "#lib/carta/render.ts";

export interface EditorState {
  version: 1;
  /** 1080 × 1920 (formato estándar). Los borradores antiguos pueden tener otro tamaño: se escalan. */
  width: number;
  height: number;
  /** Ajuste del fondo y overlay. Falta en borradores y cartas anteriores al formato. */
  fondo?: FondoOpciones;
  objects: Record<string, unknown>[];
}

export interface Draft {
  id: string;
  designId: string;
  /** Carta que se está volviendo a editar, si es el caso. */
  cardId: string | null;
  /** Datos del formulario de la carta. */
  form: {
    name: string;
    createdForId: string;
    track: string;
    isPublic: boolean;
  };
  state: EditorState;
  updatedAt: number;
}

const MAX_DRAFTS = 10;
const key = (uid: string) => `cartas-a-bris:editor-drafts:${uid}`;

export function listDrafts(uid: string): Draft[] {
  try {
    const drafts = JSON.parse(localStorage.getItem(key(uid)) ?? "[]");
    return Array.isArray(drafts)
      ? drafts.sort((a: Draft, b: Draft) => b.updatedAt - a.updatedAt)
      : [];
  } catch {
    return [];
  }
}

function write(uid: string, drafts: Draft[]): void {
  // Si no cabe (localStorage tiene ~5 MB), se van quitando los más antiguos.
  let list = drafts.slice(0, MAX_DRAFTS);
  while (list.length > 0) {
    try {
      localStorage.setItem(key(uid), JSON.stringify(list));
      return;
    } catch {
      list = list.slice(0, -1);
    }
  }
  localStorage.removeItem(key(uid));
}

export function saveDraft(uid: string, draft: Draft): void {
  write(uid, [draft, ...listDrafts(uid).filter((d) => d.id !== draft.id)]);
}

export function deleteDraft(uid: string, id: string): void {
  write(
    uid,
    listDrafts(uid).filter((d) => d.id !== id),
  );
}
