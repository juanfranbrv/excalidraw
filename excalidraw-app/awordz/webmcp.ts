// Herramientas WebMCP: dejan que el agente de IA del navegador lea el lienzo
// abierto y dibuje en él (diagramas Mermaid, formas, flechas, notas y
// comentarios). Así cualquiera del equipo puede pedir a su IA que le explique
// algo dibujándolo, y los demás lo ven en directo si el dibujo está guardado.
//
// Solo se activan si el navegador tiene WebMCP (document.modelContext): Chrome
// con el origin trial o con chrome://flags/#enable-webmcp-testing. El agente
// actúa con la sesión de quien tiene la página abierta.
//
// Las descripciones van en inglés porque las lee el modelo, no las personas.

import { useEffect } from "react";

import { randomId } from "@excalidraw/common";
import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  getCommonBounds,
  newElementWith,
  useExcalidrawAPI,
} from "@excalidraw/excalidraw";

import type { ExcalidrawElementSkeleton } from "@excalidraw/element";
import type {
  ExcalidrawElement,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";
import type {
  BinaryFiles,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import { appJotaiStore } from "../app-jotai";

import { listDrawings } from "./api";
import {
  commentsAtom,
  commentsDrawingAtom,
  commentsRefreshAtom,
  postComment,
} from "./comments";

// --- API de WebMCP (no hay tipos oficiales en el proyecto) ---------------------

type ToolDefinition = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: {
    readOnlyHint?: boolean;
    untrustedContentHint?: boolean;
    consequentialHint?: boolean;
  };
  execute: (input: any) => Promise<string>;
};

type ModelContext = {
  registerTool: (
    tool: ToolDefinition,
    options?: { signal?: AbortSignal },
  ) => unknown;
};

const getModelContext = (): ModelContext | null =>
  (document as any).modelContext ?? (navigator as any).modelContext ?? null;

// --- Utilidades ----------------------------------------------------------------

type API = ExcalidrawImperativeAPI;
type Rect = { x: number; y: number; width: number; height: number };

const MAX_READ_CHARS = 6000;
const GAP = 120;
const SHAPES = ["rectangle", "ellipse", "diamond", "stickynote"] as const;
const LINES = ["arrow", "line"] as const;
const TYPES = [...SHAPES, "text", ...LINES] as const;

const round = (n: number) => Math.round(n);

const truncate = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max)}…` : text;

const newId = () => randomId();

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

// Texto de un elemento: el suyo si es texto, o el de su etiqueta si es forma o flecha.
const labelOf = (
  element: ExcalidrawElement,
  elementsMap: ReturnType<API["getSceneElementsMapIncludingDeleted"]>,
) => {
  if (element.type === "text") {
    return element.text;
  }
  const bound = element.boundElements?.find((b) => b.type === "text");
  const text = bound ? elementsMap.get(bound.id) : null;
  return text && text.type === "text" && !text.isDeleted ? text.text : null;
};

const describe = (
  element: NonDeletedExcalidrawElement,
  elementsMap: ReturnType<API["getSceneElementsMapIncludingDeleted"]>,
) => {
  const parts = [
    `${element.type} id=${element.id}`,
    `x=${round(element.x)} y=${round(element.y)} w=${round(
      element.width,
    )} h=${round(element.height)}`,
  ];
  if (element.type === "arrow") {
    if (element.startBinding) {
      parts.push(`from=${element.startBinding.elementId}`);
    }
    if (element.endBinding) {
      parts.push(`to=${element.endBinding.elementId}`);
    }
  }
  const label = labelOf(element, elementsMap);
  if (label) {
    parts.push(`text=${JSON.stringify(truncate(label, 200))}`);
  }
  return parts.join(" ");
};

// Desplaza los elementos nuevos a la derecha de lo que ya hay en el lienzo.
const placeBesideContent = (
  api: API,
  elements: readonly ExcalidrawElement[],
) => {
  const existing = api.getSceneElements();
  if (!existing.length || !elements.length) {
    return elements;
  }
  const [, existingMinY, existingMaxX] = getCommonBounds(existing);
  const [newMinX, newMinY] = getCommonBounds(elements);
  const dx = existingMaxX + GAP - newMinX;
  const dy = existingMinY - newMinY;
  return elements.map((el) => ({ ...el, x: el.x + dx, y: el.y + dy }));
};

// Añade elementos al lienzo (se puede deshacer) y los enseña en pantalla.
const insert = (
  api: API,
  elements: readonly ExcalidrawElement[],
  files?: BinaryFiles,
) => {
  if (files && Object.keys(files).length) {
    api.addFiles(Object.values(files));
  }
  api.updateScene({
    elements: [...api.getSceneElementsIncludingDeleted(), ...elements],
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  // updateScene se aplica en el siguiente render.
  window.setTimeout(() => {
    const ids = new Set(elements.map((el) => el.id));
    const target = api.getSceneElements().filter((el) => ids.has(el.id));
    if (target.length) {
      api.setViewport({ target, fit: "scale-down" });
    }
  }, 50);
};

const notify = (api: API, message: string) =>
  api.setToast({ message: `IA: ${message}`, duration: 4000 });

// Punto del borde de un rectángulo en la dirección de otro punto.
const edgePoint = (rect: Rect, toward: { x: number; y: number }) => {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  if (dx === 0 && dy === 0) {
    return { x: cx, y: cy };
  }
  const t = Math.min(
    dx === 0 ? Infinity : (rect.width / 2 + 6) / Math.abs(dx),
    dy === 0 ? Infinity : (rect.height / 2 + 6) / Math.abs(dy),
  );
  return { x: cx + dx * t, y: cy + dy * t };
};

const center = (rect: Rect) => ({
  x: rect.x + rect.width / 2,
  y: rect.y + rect.height / 2,
});

// --- Herramientas ----------------------------------------------------------------

const readCanvas = (api: API): ToolDefinition => ({
  name: "read_canvas",
  description:
    "Read what is on the whiteboard: every shape, text and arrow with its id, position, size and text, plus the open comment threads. Call it before adding to an existing drawing so new content fits with what is there.",
  inputSchema: { type: "object", properties: {} },
  annotations: { readOnlyHint: true, untrustedContentHint: true },
  execute: async () => {
    const elementsMap = api.getSceneElementsMapIncludingDeleted();
    const elements = api
      .getSceneElements()
      .filter((el) => !(el.type === "text" && el.containerId));
    const drawingId = appJotaiStore.get(commentsDrawingAtom);
    // En un dibujo guardado vale su título; si no, el nombre del lienzo.
    let title = api.getName();
    if (drawingId) {
      const saved = await listDrawings()
        .then((list) => list.find((d) => d.id === drawingId))
        .catch(() => undefined);
      title = saved?.title || title;
    }
    const lines = [`Drawing "${title}": ${elements.length} elements.`];
    if (elements.length) {
      const [minX, minY, maxX, maxY] = getCommonBounds(elements);
      lines.push(
        `Content bounds: x=${round(minX)}..${round(maxX)} y=${round(
          minY,
        )}..${round(maxY)}`,
      );
    }
    let used = lines.join("\n").length;
    let shown = 0;
    for (const el of elements) {
      const line = describe(el, elementsMap);
      if (used + line.length > MAX_READ_CHARS) {
        break;
      }
      lines.push(line);
      used += line.length + 1;
      shown++;
    }
    if (shown < elements.length) {
      lines.push(`…and ${elements.length - shown} more elements not listed.`);
    }

    if (!drawingId) {
      lines.push("Comments: not available (this drawing is not saved).");
    } else {
      const comments = appJotaiStore.get(commentsAtom);
      const open = comments.filter((c) => !c.parentId && !c.resolvedAt);
      lines.push(`Open comment threads: ${open.length}`);
      for (const c of open) {
        const replies = comments.filter((r) => r.parentId === c.id).length;
        lines.push(
          `comment id=${c.id} x=${round(c.x ?? 0)} y=${round(c.y ?? 0)} by ${
            c.authorName
          } (${replies} replies): ${JSON.stringify(truncate(c.text, 300))}`,
        );
      }
    }
    return lines.join("\n");
  },
});

const drawMermaid = (api: API): ToolDefinition => ({
  name: "draw_mermaid",
  description:
    "Draw a diagram from Mermaid syntax (flowchart, sequenceDiagram, classDiagram, erDiagram, stateDiagram, mindmap...). Best way to explain processes, architectures or relationships. The result is placed to the right of the existing content and becomes editable shapes.",
  inputSchema: {
    type: "object",
    properties: {
      definition: {
        type: "string",
        description:
          "Mermaid source, e.g. 'flowchart LR\\n A[Login] --> B[Home]'",
      },
    },
    required: ["definition"],
  },
  execute: async ({ definition }) => {
    if (typeof definition !== "string" || !definition.trim()) {
      return "Error: 'definition' must be a non-empty Mermaid string.";
    }
    const lib = await import("@excalidraw/mermaid-to-excalidraw");
    let parsed: Awaited<ReturnType<typeof lib.parseMermaidToExcalidraw>>;
    try {
      parsed = await lib.parseMermaidToExcalidraw(definition, {
        elbow: { flowchart: true },
      });
    } catch (error: any) {
      return `Error: the Mermaid definition could not be parsed (${truncate(
        String(error?.message || error),
        300,
      )}). Fix the syntax and call draw_mermaid again.`;
    }
    const elements = placeBesideContent(
      api,
      convertToExcalidrawElements(parsed.elements, { regenerateIds: true }),
    );
    insert(api, elements, parsed.files);
    notify(api, `ha dibujado un diagrama (${elements.length} elementos).`);
    const [minX, minY, maxX, maxY] = getCommonBounds(elements);
    return `Diagram drawn: ${elements.length} elements at x=${round(
      minX,
    )}..${round(maxX)} y=${round(minY)}..${round(
      maxY,
    )}. The user can undo it with Ctrl+Z.`;
  },
});

type ElementInput = {
  type?: string;
  id?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  text?: string;
  x2?: number;
  y2?: number;
  from?: string;
  to?: string;
  color?: string;
  background?: string;
  font_size?: number;
};

const addElements = (api: API): ToolDefinition => ({
  name: "add_elements",
  description:
    "Add shapes, sticky notes, text and arrows at exact canvas coordinates (x grows right, y grows down, a shape is ~160x80). Give shapes an id and connect them with arrows using from/to. Use it to annotate or extend a drawing; for whole diagrams draw_mermaid is easier.",
  inputSchema: {
    type: "object",
    properties: {
      elements: {
        type: "array",
        minItems: 1,
        maxItems: 200,
        items: {
          type: "object",
          properties: {
            type: { type: "string", enum: [...TYPES] },
            id: {
              type: "string",
              description: "Your id for this element, to connect arrows to it.",
            },
            x: { type: "number", description: "Left edge (start for arrows)." },
            y: { type: "number", description: "Top edge (start for arrows)." },
            width: { type: "number" },
            height: { type: "number" },
            text: {
              type: "string",
              description: "Text, or the label of a shape, note or arrow.",
            },
            x2: { type: "number", description: "Arrow/line end x." },
            y2: { type: "number", description: "Arrow/line end y." },
            from: {
              type: "string",
              description: "Arrow start: id of a shape here or on the canvas.",
            },
            to: {
              type: "string",
              description: "Arrow end: id of a shape here or on the canvas.",
            },
            color: {
              type: "string",
              description: "Stroke color, e.g. #1971c2",
            },
            background: {
              type: "string",
              description: "Fill color, e.g. #a5d8ff",
            },
            font_size: { type: "number", description: "Default 20." },
          },
          required: ["type"],
        },
      },
    },
    required: ["elements"],
  },
  execute: async ({ elements: input }) => {
    if (!Array.isArray(input) || input.length === 0) {
      return "Error: 'elements' must be a non-empty array.";
    }
    const sceneMap = api.getSceneElementsMapIncludingDeleted();
    const sceneRect = (id: string): Rect | null => {
      const el = sceneMap.get(id);
      return el && !el.isDeleted ? el : null;
    };

    // Ids definitivos: el que pide el agente si está libre; si no, uno nuevo.
    const idMap = new Map<string, string>();
    const items = input as ElementInput[];
    items.forEach((item) => {
      if (item && typeof item.id === "string" && item.id) {
        idMap.set(
          item.id,
          sceneMap.has(item.id) || [...idMap.values()].includes(item.id)
            ? `${item.id}-${newId().slice(0, 6)}`
            : item.id,
        );
      }
    });
    const batchRects = new Map<string, Rect>();
    const errors: string[] = [];
    const skeleton: ExcalidrawElementSkeleton[] = [];
    const finalIds: string[] = [];

    // Primero las formas y textos (las flechas necesitan sus posiciones).
    items.forEach((item, i) => {
      const type = item?.type;
      if (!type || !(TYPES as readonly string[]).includes(type)) {
        errors.push(`elements[${i}]: type must be one of ${TYPES.join(", ")}.`);
        return;
      }
      if ((LINES as readonly string[]).includes(type)) {
        return;
      }
      if (!isFiniteNumber(item.x) || !isFiniteNumber(item.y)) {
        errors.push(`elements[${i}] (${type}): x and y are required numbers.`);
        return;
      }
      const id = (item.id && idMap.get(item.id)) || newId();
      const style = {
        ...(item.color ? { strokeColor: item.color } : {}),
        ...(item.background
          ? { backgroundColor: item.background, fillStyle: "solid" as const }
          : {}),
      };
      const fontSize = isFiniteNumber(item.font_size) ? item.font_size : 20;
      if (type === "text") {
        if (!item.text) {
          errors.push(`elements[${i}] (text): 'text' is required.`);
          return;
        }
        skeleton.push({
          type: "text",
          id,
          x: item.x,
          y: item.y,
          text: item.text,
          fontSize,
          ...style,
        } as ExcalidrawElementSkeleton);
      } else {
        const isNote = type === "stickynote";
        const width = isFiniteNumber(item.width)
          ? item.width
          : isNote
          ? 200
          : 160;
        const height = isFiniteNumber(item.height)
          ? item.height
          : isNote
          ? 200
          : 80;
        batchRects.set(id, { x: item.x, y: item.y, width, height });
        skeleton.push({
          type,
          id,
          x: item.x,
          y: item.y,
          width,
          height,
          ...(item.text ? { label: { text: item.text, fontSize } } : {}),
          ...style,
        } as ExcalidrawElementSkeleton);
      }
      finalIds.push(id);
    });

    // Después las flechas y líneas.
    items.forEach((item, i) => {
      const type = item?.type;
      if (!type || !(LINES as readonly string[]).includes(type)) {
        return;
      }
      const resolve = (ref: string | undefined, end: "from" | "to") => {
        if (!ref) {
          return { rect: null, batchId: null };
        }
        const batchId = idMap.get(ref);
        if (batchId && batchRects.has(batchId)) {
          return { rect: batchRects.get(batchId)!, batchId };
        }
        const rect = sceneRect(ref);
        if (!rect) {
          errors.push(
            `elements[${i}] (${type}): '${end}' id "${ref}" not found.`,
          );
        }
        return { rect, batchId: null };
      };
      const from = resolve(item.from, "from");
      const to = resolve(item.to, "to");
      let start = from.rect
        ? center(from.rect)
        : isFiniteNumber(item.x) && isFiniteNumber(item.y)
        ? { x: item.x, y: item.y }
        : null;
      let end = to.rect
        ? center(to.rect)
        : isFiniteNumber(item.x2) && isFiniteNumber(item.y2)
        ? { x: item.x2, y: item.y2 }
        : null;
      if (!start || !end) {
        errors.push(
          `elements[${i}] (${type}): give 'from' or x,y for the start and 'to' or x2,y2 for the end.`,
        );
        return;
      }
      // Las flechas salen del borde de las formas, no de su centro.
      const rawStart = start;
      if (from.rect) {
        start = edgePoint(from.rect, end);
      }
      if (to.rect) {
        end = edgePoint(to.rect, rawStart);
      }
      const id = (item.id && idMap.get(item.id)) || newId();
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      skeleton.push({
        type,
        id,
        x: start.x,
        y: start.y,
        width: Math.abs(dx),
        height: Math.abs(dy),
        points: [
          [0, 0],
          [dx, dy],
        ],
        ...(item.color ? { strokeColor: item.color } : {}),
        ...(item.text ? { label: { text: item.text } } : {}),
        // Solo se unen a formas creadas en esta misma llamada.
        ...(type === "arrow" && from.batchId
          ? { start: { id: from.batchId } }
          : {}),
        ...(type === "arrow" && to.batchId ? { end: { id: to.batchId } } : {}),
      } as unknown as ExcalidrawElementSkeleton);
      finalIds.push(id);
    });

    if (errors.length) {
      return `Error: nothing was added.\n${errors.slice(0, 20).join("\n")}`;
    }
    const elements = convertToExcalidrawElements(skeleton, {
      regenerateIds: false,
    });
    insert(api, elements);
    notify(api, `ha añadido ${finalIds.length} elementos.`);
    const renamed = [...idMap.entries()]
      .filter(([given, actual]) => given !== actual)
      .map(([given, actual]) => `${given}→${actual}`);
    return `Added ${finalIds.length} elements. Ids: ${finalIds.join(", ")}.${
      renamed.length
        ? ` Some ids were taken and were renamed: ${renamed.join(", ")}.`
        : ""
    }`;
  },
});

const deleteElements = (api: API): ToolDefinition => ({
  name: "delete_elements",
  description:
    "Delete elements from the whiteboard by id (ids come from read_canvas or add_elements). Shape labels are deleted with their shape. The user can undo it with Ctrl+Z.",
  inputSchema: {
    type: "object",
    properties: {
      ids: { type: "array", items: { type: "string" }, minItems: 1 },
    },
    required: ["ids"],
  },
  execute: async ({ ids }) => {
    if (!Array.isArray(ids) || ids.length === 0) {
      return "Error: 'ids' must be a non-empty array of element ids.";
    }
    const all = api.getSceneElementsIncludingDeleted();
    const wanted = new Set(ids.map(String));
    const found = all.filter((el) => !el.isDeleted && wanted.has(el.id));
    const toDelete = new Set(found.map((el) => el.id));
    for (const el of found) {
      el.boundElements
        ?.filter((b) => b.type === "text")
        .forEach((b) => toDelete.add(b.id));
    }
    const missing = [...wanted].filter(
      (id) => !found.some((el) => el.id === id),
    );
    if (found.length) {
      api.updateScene({
        elements: all.map((el) =>
          toDelete.has(el.id) ? newElementWith(el, { isDeleted: true }) : el,
        ),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      notify(api, `ha borrado ${found.length} elementos.`);
    }
    return `Deleted ${found.length} elements.${
      missing.length ? ` Not found: ${missing.join(", ")}.` : ""
    }`;
  },
});

const addComment = (api: API): ToolDefinition => ({
  name: "add_comment",
  description:
    "Leave a comment pinned on the whiteboard for the team, or reply to an existing thread. Use it to explain a part of the drawing. It is posted under the signed-in user's name. Only works on saved drawings.",
  inputSchema: {
    type: "object",
    properties: {
      text: { type: "string" },
      x: { type: "number", description: "Canvas x. Default: screen center." },
      y: { type: "number", description: "Canvas y. Default: screen center." },
      reply_to: {
        type: "string",
        description: "Comment thread id (from read_canvas) to reply to.",
      },
    },
    required: ["text"],
  },
  execute: async ({ text, x, y, reply_to }) => {
    if (typeof text !== "string" || !text.trim()) {
      return "Error: 'text' is required.";
    }
    const drawingId = appJotaiStore.get(commentsDrawingAtom);
    if (!drawingId) {
      return "Error: comments only work on saved drawings. Ask the user to save it first (sidebar, tab 'Dibujos', button 'Guardar el actual').";
    }
    if (reply_to) {
      await postComment(drawingId, { text, parentId: String(reply_to) });
    } else {
      const { scrollX, scrollY, zoom, width, height } = api.getAppState();
      await postComment(drawingId, {
        text,
        x: isFiniteNumber(x) ? x : width / 2 / zoom.value - scrollX,
        y: isFiniteNumber(y) ? y : height / 2 / zoom.value - scrollY,
      });
    }
    appJotaiStore.set(commentsRefreshAtom, (n) => n + 1);
    notify(api, "ha dejado un comentario.");
    return reply_to ? "Reply posted." : "Comment posted.";
  },
});

const buildTools = (api: API) => [
  readCanvas(api),
  drawMermaid(api),
  addElements(api),
  deleteElements(api),
  addComment(api),
];

// Errores dentro de una herramienta: se devuelven como texto para que el
// modelo pueda corregir y reintentar.
const safe = (tool: ToolDefinition): ToolDefinition => ({
  ...tool,
  execute: async (input) => {
    try {
      return await tool.execute(input ?? {});
    } catch (error: any) {
      return `Error: ${truncate(String(error?.message || error), 500)}`;
    }
  },
});

export const WebMCPTools = () => {
  const api = useExcalidrawAPI();

  useEffect(() => {
    const modelContext = getModelContext();
    if (!api || !modelContext) {
      return;
    }
    const controller = new AbortController();
    for (const tool of buildTools(api)) {
      Promise.resolve()
        .then(() =>
          modelContext.registerTool(safe(tool), { signal: controller.signal }),
        )
        .catch((error) =>
          console.warn(`WebMCP: no se pudo registrar ${tool.name}`, error),
        );
    }
    return () => controller.abort();
  }, [api]);

  return null;
};
