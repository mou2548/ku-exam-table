import { describe, expect, it } from "vitest";
import en from "./en.json";
import th from "./th.json";

function keysOf(tree: object, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "object" && value !== null ? keysOf(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
}

describe("locales", () => {
  it("have the same keys in English and Thai, except the English singular forms", () => {
    const english = keysOf(en).filter((key) => !key.endsWith("_one"));
    expect(english.sort()).toEqual(keysOf(th).sort());
  });

  it("never leave a translation empty", () => {
    for (const tree of [en, th]) {
      for (const key of keysOf(tree)) {
        const value = key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], tree);
        expect(value, key).not.toBe("");
      }
    }
  });
});
