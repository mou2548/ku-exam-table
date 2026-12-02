import { describe, expect, it } from "vitest";
import { clearDraft, loadDraft, saveDraft } from "./ownDraft";
import { storageKey } from "./own";

const value = {
  courseKey: "",
  endTouched: false,
  draft: { examType: "final" as const, title: "Quiz", code: "", date: "2027-03-20", start: "", end: "", room: "", note: "" },
};

describe("own exam draft", () => {
  it("round-trips for the same student", () => {
    saveDraft("6810200000", value, 1000);
    expect(loadDraft("6810200000", 2000)).toEqual({ ...value, at: 1000 });
  });

  it("is private to the student who typed it", () => {
    saveDraft("6810200000", value, 1000);
    expect(loadDraft("6810200999", 2000)).toBeNull();
  });

  it("is forgotten after three days", () => {
    saveDraft("6810200000", value, 0);
    expect(loadDraft("6810200000", 3 * 24 * 60 * 60 * 1000)).toBeNull();
  });

  it("is cleared on request", () => {
    saveDraft("6810200000", value);
    clearDraft("6810200000");
    expect(loadDraft("6810200000")).toBeNull();
  });

  it("ignores damaged data", () => {
    localStorage.setItem(storageKey("own-draft", "6810200000"), JSON.stringify({ draft: { title: 3 } }));
    expect(loadDraft("6810200000")).toBeNull();
    localStorage.setItem(storageKey("own-draft", "6810200000"), "{oops");
    expect(loadDraft("6810200000")).toBeNull();
  });
});
