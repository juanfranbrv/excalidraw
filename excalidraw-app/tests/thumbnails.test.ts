import type { NonDeletedExcalidrawElement } from "@excalidraw/element/types";

import { pickMainArea } from "../awordz/thumbnails";

const el = (
  id: string,
  x: number,
  y: number,
  extra: Partial<{
    type: string;
    width: number;
    height: number;
    containerId: string;
  }> = {},
) =>
  ({
    id,
    x,
    y,
    type: "rectangle",
    width: 160,
    height: 80,
    containerId: null,
    ...extra,
  } as unknown as NonDeletedExcalidrawElement);

const ids = (elements: NonDeletedExcalidrawElement[] | null) =>
  elements?.map((e) => e.id).sort() ?? null;

describe("pickMainArea", () => {
  it("keeps the whole drawing when it fits", () => {
    expect(pickMainArea([el("a", 0, 0), el("b", 600, 300)])).toBeNull();
  });

  it("picks the busiest area of a big drawing, with its box labels", () => {
    const cluster = [
      el("t1", 5000, 3000, { type: "text", width: 300, height: 40 }),
      el("t2", 5000, 3100, { type: "text", width: 300, height: 40 }),
      el("r1", 5200, 3300),
      el("l1", 5210, 3310, {
        type: "text",
        width: 100,
        height: 20,
        containerId: "r1",
      }),
    ];
    const far = [el("lonely", 0, 0), el("other", 9000, 0)];
    expect(ids(pickMainArea([...far, ...cluster]))).toEqual(
      ["l1", "r1", "t1", "t2"].sort(),
    );
  });

  it("ignores huge background shapes when choosing", () => {
    const background = el("bg", 0, 0, { width: 8000, height: 5000 });
    const cluster = [
      el("t1", 6000, 4000, { type: "text", width: 200, height: 40 }),
      el("r1", 6100, 4100),
    ];
    const picked = ids(pickMainArea([background, ...cluster]));
    expect(picked).toEqual(["r1", "t1"]);
  });
});
