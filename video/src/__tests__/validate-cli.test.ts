import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { runValidate } from "../validate-cli";

const example = (name: string) => fileURLToPath(new URL(`../../../examples/${name}`, import.meta.url));
const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

describe("validate CLI", () => {
  it("prints OK and the finished length for the examples", () => {
    const result = runValidate([example("demo-reel.plan.json"), example("brand.json")]);
    expect(result.code).toBe(0);
    expect(result.lines).toEqual(["OK", "Finished length: 12.86 s"]);
  });

  it("works with a plan only", () => {
    expect(runValidate([example("demo-reel.plan.json")]).code).toBe(0);
  });

  it("exits 1 with one readable line per error for the broken plan", () => {
    const file = fixture("broken.plan.json");
    const result = runValidate([file, example("brand.json")]);
    expect(result.code).toBe(1);
    expect(result.lines).toEqual([
      `${file}: scenes[0].caption.emphasis: "recipes" is missing from the caption text "Every look is a full recipe"; it must appear exactly once`,
      `${file}: scenes[0].zooms[0].at: 14.2 is after the scene ends (4.6)`,
      `${file}: scenes[1].colour: unknown key "colour"; remove it or fix the spelling`,
    ]);
  });

  it("reports a missing file as one line", () => {
    const result = runValidate(["/nonexistent/plan.json"]);
    expect(result.code).toBe(1);
    expect(result.lines).toEqual(['error: cannot read plan file "/nonexistent/plan.json": no such file']);
  });

  it("reports an unparseable file as one line", () => {
    const result = runValidate([fixture("unparseable.json")]);
    expect(result.code).toBe(1);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]).toContain("is not valid JSON");
  });

  it("reports a brand error", () => {
    const result = runValidate([example("demo-reel.plan.json"), fixture("unparseable.json")]);
    expect(result.code).toBe(1);
    expect(result.lines[0]).toContain("brand file");
  });

  it("prints usage without arguments", () => {
    const result = runValidate([]);
    expect(result.code).toBe(1);
    expect(result.lines).toHaveLength(1);
  });
});
