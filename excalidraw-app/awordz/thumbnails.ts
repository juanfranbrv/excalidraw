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

// partial: la miniatura enseña solo la zona principal de un dibujo grande.
export type Thumbnail = { svg: SVGSVGElement; partial: boolean } | "empty";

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

// --- Zona principal de un dibujo grande -------------------------------------
// Un dibujo muy grande, encogido entero a 320×200, no se reconoce. En ese caso
// la miniatura enseña solo la zona con más contenido, a una escala legible.

// Tamaño de la zona (en unidades del lienzo): a 320 px de ancho sale a 1/4.
export const MAIN_AREA_WIDTH = 1280;
export const MAIN_AREA_HEIGHT = 800;
// Si el dibujo entero se vería a menos de esta escala, se recorta.
// (Un esquema de unos 2500 px de ancho sale a 0,13 y se lee bien entero.)
const MIN_SCALE = 0.1;

type Box = { x: number; y: number; width: number; height: number };

const boxOf = (el: NonDeletedExcalidrawElement): Box => ({
  x: Math.min(el.x, el.x + el.width),
  y: Math.min(el.y, el.y + el.height),
  width: Math.abs(el.width),
  height: Math.abs(el.height),
});

// Los textos pesan más: son lo que deja reconocer un dibujo.
const weightOf = (el: NonDeletedExcalidrawElement) =>
  el.type === "text" ? 3 : el.type === "freedraw" ? 0.5 : 1;

/**
 * Elige los elementos de la zona con más contenido si el dibujo es tan grande
 * que la miniatura entera no se leería. Devuelve null si cabe entero.
 */
export const pickMainArea = (
  elements: readonly NonDeletedExcalidrawElement[],
): NonDeletedExcalidrawElement[] | null => {
  const boxes = elements.map(boxOf);
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxX = Math.max(...boxes.map((b) => b.x + b.width));
  const maxY = Math.max(...boxes.map((b) => b.y + b.height));
  const scale = Math.min(
    THUMB_WIDTH / (maxX - minX || 1),
    THUMB_HEIGHT / (maxY - minY || 1),
  );
  if (scale >= MIN_SCALE) {
    return null;
  }

  // Centro de cada elemento; los muy grandes (fondos, marcos) no cuentan.
  const windowArea = MAIN_AREA_WIDTH * MAIN_AREA_HEIGHT;
  const points = elements
    .map((el, i) => ({ el, box: boxes[i] }))
    .filter(({ box }) => box.width * box.height < windowArea)
    .map(({ el, box }) => ({
      cx: box.x + box.width / 2,
      cy: box.y + box.height / 2,
      weight: weightOf(el),
    }));

  // Prueba una ventana centrada en cada elemento (sin salirse del dibujo) y se
  // queda con la que más pesa. A igualdad, la de más arriba y a la izquierda,
  // donde suele ir el título.
  const clamp = (value: number, min: number, max: number) =>
    Math.max(min, Math.min(value, Math.max(min, max)));
  let best = { x: minX, y: minY, score: -1 };
  for (const center of points) {
    const x = clamp(
      center.cx - MAIN_AREA_WIDTH / 2,
      minX,
      maxX - MAIN_AREA_WIDTH,
    );
    const y = clamp(
      center.cy - MAIN_AREA_HEIGHT / 2,
      minY,
      maxY - MAIN_AREA_HEIGHT,
    );
    let score = 0;
    for (const p of points) {
      if (
        p.cx >= x &&
        p.cx <= x + MAIN_AREA_WIDTH &&
        p.cy >= y &&
        p.cy <= y + MAIN_AREA_HEIGHT
      ) {
        score += p.weight;
      }
    }
    if (
      score > best.score ||
      (score === best.score && (y < best.y || (y === best.y && x < best.x)))
    ) {
      best = { x, y, score };
    }
  }

  // Los elementos que tocan la ventana, salvo los que la desbordan de largo.
  const inside = new Set<string>();
  elements.forEach((el, i) => {
    const b = boxes[i];
    const touches =
      b.x < best.x + MAIN_AREA_WIDTH &&
      b.x + b.width > best.x &&
      b.y < best.y + MAIN_AREA_HEIGHT &&
      b.y + b.height > best.y;
    if (touches && b.width * b.height < windowArea * 2) {
      inside.add(el.id);
    }
  });
  // El texto de una caja va con su caja.
  return elements.filter(
    (el) =>
      inside.has(el.id) ||
      (el.type === "text" && el.containerId && inside.has(el.containerId)),
  );
};

const render = async (drawing: Drawing): Promise<Thumbnail> => {
  const all = await loadElements(drawing);
  if (!all.length) {
    return "empty";
  }
  const main = pickMainArea(all);
  const svg = await exportScene({
    type: "svg",
    data: { elements: main ?? all, files: null },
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
  return { svg, partial: !!main };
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
