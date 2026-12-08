import { describe, expect, it } from "bun:test";
import { isOtherDeployment } from "../utils";

describe("isOtherDeployment", () => {
  it("is true when the server runs another deployment than the page", () => {
    expect(isOtherDeployment("dpl_a", "dpl_b")).toBe(true);
  });

  it("is false when the server runs the page's deployment", () => {
    expect(isOtherDeployment("dpl_a", "dpl_a")).toBe(false);
  });

  it("is false when the page has no deployment ID", () => {
    expect(isOtherDeployment(undefined, "dpl_b")).toBe(false);
    expect(isOtherDeployment("", "dpl_b")).toBe(false);
  });

  it("is false when the server has no deployment ID", () => {
    expect(isOtherDeployment("dpl_a", null)).toBe(false);
    expect(isOtherDeployment("dpl_a", "")).toBe(false);
  });
});
