import { vi } from "vitest";

import type { FileId } from "@excalidraw/element/types";

import { saveFilesToFirebase } from "../data/firebase";

// Los archivos ya no van a Firebase sino al servidor propio (PUT /api/files).
describe("saveFilesToFirebase", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports the files the server could not save", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => ({
        ok: !url.endsWith("/bad"),
        status: 500,
      })),
    );
    const result = await saveFilesToFirebase({
      prefix: "/files/shareLinks/id",
      files: [
        { id: "good" as FileId, buffer: new Uint8Array([1]) },
        { id: "bad" as FileId, buffer: new Uint8Array([2]) },
      ],
    });
    expect(result).toEqual({ savedFiles: ["good"], erroredFiles: ["bad"] });
  });

  it("marks every file as errored when the server is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    const result = await saveFilesToFirebase({
      prefix: "/files/shareLinks/id",
      files: [{ id: "file" as FileId, buffer: new Uint8Array([1]) }],
    });
    expect(result).toEqual({ savedFiles: [], erroredFiles: ["file"] });
  });
});
