import { describe, expect, it } from "vitest";
import { planView } from "../src/plan-chat-view";

const pdf = {
  path: "plans.pdf",
  kind: "pdf",
  pages: [{ path: "p1.jpg", page: 1 }],
  tiles: [],
  symbolZones: [
    { path: "hg.jpg", page: 1, x: 0, y: 0, w: 1241, h: 877 },
    { path: "hd.jpg", page: 1, x: 1015, y: 0, w: 1241, h: 877 },
    { path: "bg.jpg", page: 1, x: 0, y: 718, w: 1241, h: 877 },
    { path: "bd.jpg", page: 1, x: 1015, y: 718, w: 1241, h: 877 },
  ],
};
const photo = {
  path: "photo.jpg",
  kind: "jpg",
  pages: [],
  tiles: [1, 2, 3].flatMap((col) =>
    [1, 2].map((row) => ({ path: `t${col}${row}.jpg`, col, row, cols: 3, rows: 2 })),
  ),
  symbolZones: [],
};

describe("plan à regarder", () => {
  it("page entière : image rendue, photo, ou PDF quand la page n'a pas d'image", () => {
    expect(planView(pdf, 1, "tout")).toEqual({ path: "p1.jpg", kind: "image", part: "page" });
    expect(planView(photo, 1, "tout")?.path).toBe("photo.jpg");
    expect(planView(pdf, 2, "tout")).toEqual({ path: "plans.pdf", kind: "pdf", part: "page" });
    expect(planView(photo, 2, "tout")).toBeNull();
  });

  it("zone agrandie la plus proche du coin demandé", () => {
    expect(planView(pdf, 1, "haut_droite")).toEqual({
      path: "hd.jpg",
      kind: "image",
      part: "zone",
    });
    expect(planView(pdf, 1, "bas_gauche")?.path).toBe("bg.jpg");
    expect(planView(photo, 1, "bas_droite")?.path).toBe("t32.jpg");
    expect(planView(photo, 1, "centre")?.path).toBe("t21.jpg");
  });

  it("sans zone agrandie, la page entière", () => {
    expect(planView(pdf, 2, "centre")).toEqual({ path: "plans.pdf", kind: "pdf", part: "page" });
    expect(planView({ ...photo, tiles: [] }, 1, "centre")?.part).toBe("page");
  });
});
