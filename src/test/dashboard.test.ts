import { describe, expect, it } from "vitest";
import { defaultLayout, moveLayoutItem, nextLayoutSize, normalizeLayout } from "@/lib/dashboard";

 describe("dashboard layouts", () => {
  it("keeps only unique widgets available to the role", () => {
    const normalized = normalizeLayout([
      { id: "overview", size: "full" },
      { id: "overview", size: "small" },
      { id: "leaderboard", size: "small" },
      { id: "shift", size: "medium" },
    ], "bdr");
    expect(normalized).toEqual([
      { id: "overview", size: "full" },
      { id: "shift", size: "medium" },
    ]);
  });

  it("moves widgets without losing their settings", () => {
    const layout = defaultLayout("bdr");
    const first = layout[0];
    const moved = moveLayoutItem(layout, "overview", 1);
    expect(first).toEqual({ id: "overview", size: "full" });
    expect(moved[1]).toEqual(first);
    expect(moved[0]).toEqual(layout[1]);
  });

  it("cycles through every widget size", () => {
    expect(nextLayoutSize("small")).toBe("medium");
    expect(nextLayoutSize("medium")).toBe("large");
    expect(nextLayoutSize("large")).toBe("full");
    expect(nextLayoutSize("full")).toBe("small");
  });
});
