// Miniaturas de los dibujos guardados, para reconocerlos en la lista.
//
// El servidor guarda cada escena cifrada y no puede dibujarla. La lista de
// dibujos trae la clave de cada sala, así que la miniatura se hace aquí:
// se baja la escena, se descifra y se exporta a SVG pequeño. No se guarda
// ninguna imagen en el servidor y la miniatura sale de la última versión.

import { exportScene } from "@excalidraw/excalidraw";
import { decryptData } from "@excalidraw/excalidraw/data/encryption";
import { restoreElements } from "@excalidraw/excalidraw/data/restore";

import type {
  ExcalidrawElement,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";

import type { Drawing } from "./api";

export const THUMB_WIDTH = 320;
export const THUMB_HEIGHT = 200;

export type Thumbnail = SVGSVGElement | "empty";

const fromBase64 = (b64: string) =>
  Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

const loadElements = async (drawing: Drawing) => {
  const response = await fetch(`/api/scenes/${drawing.id}`, {
    credentials: "same-origin",
  });
  if (response.status === 404) {
    return [];
  }
  if (!response.ok) {
    throw new Error(`No se pudo leer la escena (${response.status})`);
  }
  const json = await response.json();
  const decrypted = await decryptData(
    fromBase64(json.iv) as Uint8Array<ArrayBuffer>,
    fromBase64(json.ciphertext) as Uint8Array<ArrayBuffer>,
    drawing.roomKey,
  );
  const elements: ExcalidrawElement[] = JSON.parse(
    new TextDecoder().decode(new Uint8Array(decrypted)),
  );
  return restoreElements(elements, null).filter(
    (el) => !el.isDeleted,
  ) as NonDeletedExcalidrawElement[];
};

const render = async (drawing: Drawing): Promise<Thumbnail> => {
  const elements = await loadElements(drawing);
  if (!elements.length) {
    return "empty";
  }
  return exportScene({
    type: "svg",
    data: { elements, files: null },
    config: {
      width: THUMB_WIDTH,
      height: THUMB_HEIGHT,
      fit: "contain",
      padding: 16,
      canvasBackgroundColor: false,
      // Usa las fuentes que ya tiene cargadas la página.
      skipInliningFonts: true,
    },
  });
};

// Una miniatura por dibujo y versión (updatedAt cambia con cada guardado).
const cache = new Map<string, Promise<Thumbnail>>();
// Una detrás de otra, para no bloquear la página con muchos dibujos.
let queue: Promise<unknown> = Promise.resolve();

export const getThumbnail = (drawing: Drawing): Promise<Thumbnail> => {
  const key = `${drawing.id}:${drawing.updatedAt}`;
  let thumbnail = cache.get(key);
  if (!thumbnail) {
    thumbnail = queue.then(() => render(drawing));
    queue = thumbnail.catch(() => {});
    cache.set(key, thumbnail);
    // Si falla, que se pueda volver a intentar la próxima vez.
    thumbnail.catch(() => cache.delete(key));
  }
  return thumbnail;
};
