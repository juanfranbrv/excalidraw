import { Excalidraw, ExcalidrawAPIProvider } from "@excalidraw/excalidraw";
import { act, render, waitFor } from "@excalidraw/excalidraw/tests/test-utils";

import { vi } from "vitest";

import { appJotaiStore } from "../app-jotai";
import { commentsDrawingAtom } from "../awordz/comments";
import { WebMCPTools } from "../awordz/webmcp";

vi.mock("../awordz/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../awordz/api")>()),
  listDrawings: async () => [
    { id: "d1", roomKey: "k", title: "Prueba de comentarios" },
  ],
}));

type Tool = {
  name: string;
  execute: (input: any) => Promise<string>;
  annotations?: Record<string, boolean>;
};

const { h } = window;

describe("WebMCP tools", () => {
  const tools = new Map<string, Tool>();
  const aborted: AbortSignal[] = [];

  beforeEach(async () => {
    tools.clear();
    (document as any).modelContext = {
      registerTool: (tool: Tool, options?: { signal?: AbortSignal }) => {
        tools.set(tool.name, tool);
        if (options?.signal) {
          aborted.push(options.signal);
        }
      },
    };
    await render(
      <ExcalidrawAPIProvider>
        <Excalidraw />
        <WebMCPTools />
      </ExcalidrawAPIProvider>,
    );
    await waitFor(() => expect(tools.size).toBe(5));
  });

  afterEach(() => {
    delete (document as any).modelContext;
    appJotaiStore.set(commentsDrawingAtom, undefined);
  });

  const run = async (name: string, input: any) => {
    let result = "";
    await act(async () => {
      result = await tools.get(name)!.execute(input);
    });
    return result;
  };

  it("registers the tools with their hints", () => {
    expect([...tools.keys()].sort()).toEqual([
      "add_comment",
      "add_elements",
      "delete_elements",
      "draw_mermaid",
      "read_canvas",
    ]);
    expect(tools.get("read_canvas")!.annotations).toEqual({
      readOnlyHint: true,
      untrustedContentHint: true,
    });
  });

  it("adds shapes joined by a bound arrow, reads them back and deletes them", async () => {
    const added = await run("add_elements", {
      elements: [
        { type: "rectangle", id: "a", x: 0, y: 0, text: "Login" },
        { type: "rectangle", id: "b", x: 400, y: 0, text: "Home" },
        { type: "arrow", from: "a", to: "b", text: "ok" },
      ],
    });
    expect(added).toMatch(/^Added 3 elements/);

    const elements = h.elements.filter((el) => !el.isDeleted);
    const arrow = elements.find((el) => el.type === "arrow")!;
    expect(arrow.type === "arrow" && arrow.startBinding?.elementId).toBe("a");
    expect(arrow.type === "arrow" && arrow.endBinding?.elementId).toBe("b");
    expect(
      elements.filter((el) => el.type === "text").map((el: any) => el.text),
    ).toEqual(expect.arrayContaining(["Login", "Home", "ok"]));

    const read = await run("read_canvas", {});
    expect(read).toContain('rectangle id=a x=0 y=0 w=160 h=80 text="Login"');
    expect(read).toContain("from=a to=b");

    // Un id que ya existe se renombra en vez de pisar el elemento.
    const again = await run("add_elements", {
      elements: [{ type: "ellipse", id: "a", x: 0, y: 200 }],
    });
    expect(again).toMatch(/renamed: a→a-/);

    const deleted = await run("delete_elements", { ids: ["a", "nope"] });
    expect(deleted).toBe("Deleted 1 elements. Not found: nope.");
    expect(
      h.elements.filter((el) => !el.isDeleted && el.type === "text").length,
    ).toBe(2);
  });

  it("explains bad input instead of adding anything", async () => {
    const result = await run("add_elements", {
      elements: [
        { type: "rectangle", x: 0 },
        { type: "arrow", from: "missing", x2: 10, y2: 10 },
        { type: "star", x: 0, y: 0 },
      ],
    });
    expect(result).toMatch(/^Error: nothing was added/);
    expect(result).toContain("x and y are required");
    expect(result).toContain('id "missing" not found');
    expect(result).toContain("type must be one of");
    expect(h.elements.length).toBe(0);
  });

  it("names a saved drawing by its saved title", async () => {
    appJotaiStore.set(commentsDrawingAtom, "d1");
    expect(await run("read_canvas", {})).toMatch(
      /^Drawing "Prueba de comentarios": 0 elements\./,
    );
  });

  it("refuses comments on drawings that are not saved", async () => {
    expect(await run("add_comment", { text: "hola" })).toMatch(
      /only work on saved drawings/,
    );
  });
});
