import { describe, expect, it } from "vitest";
import { escapeLike } from "../../src/common/escape-like.js";

describe("escapeLike", () => {
  it("échappe % _ et \\", () => {
    expect(escapeLike("100%")).toBe("100\\%");
    expect(escapeLike("a_b")).toBe("a\\_b");
    expect(escapeLike("a\\b")).toBe("a\\\\b");
  });
  it("laisse le texte ordinaire intact", () => {
    expect(escapeLike("Dupont SRL")).toBe("Dupont SRL");
  });
});
