import { describe, expect, it } from "vitest";
import { splitBatch } from "@/lib/queue";

describe("splitBatch", () => {
  it("splits a batch evenly between BDRs and caps at the batch size", () => {
    const plan = splitBatch(["a", "b", "c", "d", "e"], ["x", "y"], 4);
    expect(plan.get("x")).toEqual(["a", "c"]);
    expect(plan.get("y")).toEqual(["b", "d"]);
  });
});
