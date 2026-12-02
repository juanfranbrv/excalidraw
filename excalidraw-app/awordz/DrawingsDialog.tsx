// Ventana "Dibujos del equipo": todos los dibujos guardados, con miniatura.
// Cada dibujo guardado es una sala de colaboración permanente: al abrirlo, todo
// el que lo tenga abierto ve los cambios de los demás en directo, y el servidor
// guarda la escena sola cada pocos segundos.

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useExcalidrawAPI } from "@excalidraw/excalidraw";

import { generateCollaborationLinkData } from "../data";
import { atom, useAtom, useAtomValue } from "../app-jotai";
import { collabAPIAtom } from "../collab/Collab";

import {
  createDrawing,
  deleteDrawing,
  getCurrentRoom,
  getMe,
  listDrawings,
  openDrawing,
  renameDrawing,
  signOut,
} from "./api";
import { getThumbnail } from "./thumbnails";

import type { Drawing } from "./api";
import type { Thumbnail } from "./thumbnails";

// true mientras la ventana está abierta.
export const drawingsDialogAtom = atom(false);

const formatDate = (ms: number) =>
  new Date(ms).toLocaleString("es-ES", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

const normalize = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const DrawingThumbnail = ({ drawing }: { drawing: Drawing }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "empty" | "error">(
    "loading",
  );
  const [partial, setPartial] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    getThumbnail(drawing)
      .then((thumbnail: Thumbnail) => {
        if (cancelled || !ref.current) {
          return;
        }
        ref.current.replaceChildren();
        if (thumbnail === "empty") {
          setState("empty");
          return;
        }
        // Copia: la misma miniatura puede estar en más de un sitio.
        ref.current.appendChild(thumbnail.svg.cloneNode(true));
        setPartial(thumbnail.partial);
        setState("ready");
      })
      .catch(() => !cancelled && setState("error"));
    return () => {
      cancelled = true;
    };
  }, [drawing]);

  return (
    <div className={`awordz-gallery__thumb is-${state}`} aria-hidden="true">
      <div ref={ref} className="awordz-gallery__svg" />
      {state === "loading" && <span>Cargando…</span>}
      {state === "empty" && <span>Vacío</span>}
      {state === "error" && <span>Sin vista previa</span>}
      {state === "ready" && partial && (
        <em className="awordz-gallery__partial">Zona principal</em>
      )}
    </div>
  );
};

export const DrawingsDialog = () => {
  const excalidrawAPI = useExcalidrawAPI();
  const collabAPI = useAtomValue(collabAPIAtom);
  const [isOpen, setOpen] = useAtom(drawingsDialogAtom);
  const [drawings, setDrawings] = useState<Drawing[] | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const currentRoom = getCurrentRoom();

  // El nombre de la sesión es el que ven los demás en la colaboración.
  useEffect(() => {
    getMe()
      .then(({ name }) => {
        setMe(name);
        if (collabAPI && collabAPI.getUsername() !== name) {
          collabAPI.setUsername(name);
        }
      })
      .catch(() => {});
  }, [collabAPI]);

  const refresh = useCallback(() => {
    listDrawings()
      .then((list) => {
        setDrawings(list);
        setError(null);
      })
      .catch(() => setError("No se pudo cargar la lista."));
  }, []);

  // La lista se carga al abrir y se refresca mientras está abierta.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    refresh();
    searchRef.current?.focus();
    const timer = window.setInterval(refresh, 30000);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [isOpen, refresh, setOpen]);

  const visible = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return (drawings ?? []).filter((d) => {
      const haystack = normalize(
        `${d.title} ${d.createdBy} ${d.updatedBy ?? ""}`,
      );
      return words.every((word) => haystack.includes(word));
    });
  }, [drawings, query]);

  if (!isOpen) {
    return null;
  }

  const currentIsSaved =
    !!currentRoom && !!drawings?.some((d) => d.id === currentRoom.roomId);

  const onOpen = (drawing: Drawing) => {
    if (currentRoom?.roomId === drawing.id) {
      setOpen(false);
      return;
    }
    openDrawing(drawing);
  };

  const onNew = async () => {
    const title = window.prompt("Nombre del dibujo nuevo:", "Sin título");
    if (title === null) {
      return;
    }
    const { roomId, roomKey } = await generateCollaborationLinkData();
    await createDrawing(roomId, roomKey, title);
    openDrawing({ id: roomId, roomKey });
  };

  const onSaveCurrent = async () => {
    if (!excalidrawAPI || !collabAPI) {
      return;
    }
    const title = window.prompt(
      "Nombre para guardar este dibujo:",
      excalidrawAPI.getName() || "Sin título",
    );
    if (title === null) {
      return;
    }
    let room = getCurrentRoom();
    if (!room) {
      // Convierte la pizarra local en una sala: sube la escena al servidor.
      await collabAPI.startCollaboration(null);
      room = getCurrentRoom();
    }
    if (!room) {
      setError("No se pudo guardar el dibujo.");
      return;
    }
    await createDrawing(room.roomId, room.roomKey, title);
    refresh();
  };

  const onRename = async (drawing: Drawing) => {
    const title = window.prompt("Nuevo nombre:", drawing.title);
    if (!title) {
      return;
    }
    await renameDrawing(drawing.id, title);
    refresh();
  };

  const onDelete = async (drawing: Drawing) => {
    if (
      !window.confirm(
        `¿Borrar "${drawing.title}" para todo el equipo? No se puede deshacer.`,
      )
    ) {
      return;
    }
    await deleteDrawing(drawing.id);
    if (currentRoom?.roomId === drawing.id) {
      window.location.assign("/");
      return;
    }
    refresh();
  };

  const onLogout = async () => {
    await signOut().catch(() => {});
    window.location.assign("/");
  };

  return (
    <div
      className="awordz-gallery__backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) {
          setOpen(false);
        }
      }}
    >
      <div
        className="awordz-gallery"
        role="dialog"
        aria-modal="true"
        aria-labelledby="awordz-gallery-title"
      >
        <header className="awordz-gallery__header">
          <h2 id="awordz-gallery-title">
            Dibujos del equipo
            {drawings && (
              <span className="awordz-gallery__count">{drawings.length}</span>
            )}
          </h2>
          <input
            ref={searchRef}
            type="search"
            className="awordz-gallery__search"
            placeholder="Buscar por nombre o autor"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="awordz-gallery__actions">
            {!currentIsSaved && (
              <button
                type="button"
                className="is-secondary"
                onClick={onSaveCurrent}
              >
                Guardar el actual
              </button>
            )}
            <button type="button" onClick={onNew}>
              + Dibujo nuevo
            </button>
          </div>
          <button
            type="button"
            className="awordz-gallery__close"
            onClick={() => setOpen(false)}
            title="Cerrar (Esc)"
            aria-label="Cerrar"
          >
            ×
          </button>
        </header>

        {error && <p className="awordz-gallery__error">{error}</p>}

        <div className="awordz-gallery__body">
          {drawings === null ? (
            <p className="awordz-gallery__empty">Cargando…</p>
          ) : drawings.length === 0 ? (
            <p className="awordz-gallery__empty">
              Aún no hay dibujos guardados.
            </p>
          ) : visible.length === 0 ? (
            <p className="awordz-gallery__empty">
              Ningún dibujo coincide con «{query}».
            </p>
          ) : (
            <ul className="awordz-gallery__grid">
              {visible.map((d) => {
                const isCurrent = currentRoom?.roomId === d.id;
                return (
                  <li
                    key={d.id}
                    className={`awordz-gallery__card${
                      isCurrent ? " is-current" : ""
                    }`}
                  >
                    <button
                      type="button"
                      className="awordz-gallery__open"
                      onClick={() => onOpen(d)}
                      title={isCurrent ? "Es el dibujo abierto" : "Abrir"}
                    >
                      <DrawingThumbnail drawing={d} />
                      <span className="awordz-gallery__title">{d.title}</span>
                      <span className="awordz-gallery__meta">
                        {formatDate(d.updatedAt)} · {d.updatedBy || d.createdBy}
                      </span>
                      {isCurrent && (
                        <span className="awordz-gallery__badge">Abierto</span>
                      )}
                    </button>
                    <div className="awordz-gallery__tools">
                      <button
                        type="button"
                        onClick={() => onRename(d)}
                        title="Cambiar nombre"
                        aria-label={`Cambiar nombre de ${d.title}`}
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(d)}
                        title="Borrar"
                        aria-label={`Borrar ${d.title}`}
                      >
                        🗑
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="awordz-gallery__footer">
          {me && <span>Sesión: {me}</span>}
          <button type="button" onClick={onLogout}>
            Salir
          </button>
        </footer>
      </div>
    </div>
  );
};
