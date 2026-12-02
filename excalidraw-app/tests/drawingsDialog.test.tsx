import { Excalidraw, ExcalidrawAPIProvider } from "@excalidraw/excalidraw";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@excalidraw/excalidraw/tests/test-utils";
import { vi } from "vitest";

import { appJotaiStore, Provider } from "../app-jotai";
import { DrawingsDialog, drawingsDialogAtom } from "../awordz/DrawingsDialog";

const openDrawing = vi.fn();

vi.mock("../awordz/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../awordz/api")>()),
  getMe: async () => ({ name: "Juanfran", email: "j@awordz.com" }),
  listDrawings: async () => [
    {
      id: "d1",
      roomKey: "k1",
      title: "Monorepo",
      createdBy: "Adrián",
      createdAt: 1,
      updatedAt: 2,
      updatedBy: "Adrián",
    },
    {
      id: "d2",
      roomKey: "k2",
      title: "Para Vicent",
      createdBy: "Juanfran",
      createdAt: 3,
      updatedAt: 4,
      updatedBy: "Juanfran",
    },
  ],
  openDrawing: (drawing: unknown) => openDrawing(drawing),
}));

vi.mock("../awordz/thumbnails", () => ({
  getThumbnail: async () => "empty",
}));

describe("DrawingsDialog", () => {
  beforeEach(async () => {
    openDrawing.mockClear();
    await render(
      <Provider store={appJotaiStore}>
        <ExcalidrawAPIProvider>
          <Excalidraw>
            <DrawingsDialog />
          </Excalidraw>
        </ExcalidrawAPIProvider>
      </Provider>,
    );
    act(() => appJotaiStore.set(drawingsDialogAtom, true));
    await waitFor(() => expect(screen.getByText("Monorepo")).toBeTruthy());
  });

  afterEach(() => {
    act(() => appJotaiStore.set(drawingsDialogAtom, false));
  });

  const cards = () => document.querySelectorAll(".awordz-gallery__card").length;

  it("shows every drawing as a card with its thumbnail area", async () => {
    expect(cards()).toBe(2);
    expect(document.querySelectorAll(".awordz-gallery__thumb").length).toBe(2);
    expect(screen.getByText("Para Vicent")).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText("Vacío").length).toBe(2));
  });

  it("filters by title or author, ignoring accents", () => {
    const search = screen.getByPlaceholderText("Buscar por nombre o autor");
    fireEvent.change(search, { target: { value: "adrian" } });
    expect(cards()).toBe(1);
    expect(screen.getByText("Monorepo")).toBeTruthy();
    fireEvent.change(search, { target: { value: "nada de esto" } });
    expect(cards()).toBe(0);
    expect(screen.getByText(/Ningún dibujo coincide/)).toBeTruthy();
  });

  it("opens a drawing when its card is clicked", () => {
    fireEvent.click(screen.getByText("Para Vicent"));
    expect(openDrawing).toHaveBeenCalledWith(
      expect.objectContaining({ id: "d2", roomKey: "k2" }),
    );
  });

  it("closes with Escape", async () => {
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(document.querySelector(".awordz-gallery")).toBeNull(),
    );
  });
});
