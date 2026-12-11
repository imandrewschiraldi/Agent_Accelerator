import { describe, expect, it } from "vitest";
import { isOptOutMessage } from "@/lib/outbound/optOutKeywords";

describe("isOptOutMessage", () => {
  it("matches CTIA canonical keywords case-insensitively", () => {
    expect(isOptOutMessage("STOP")).toBe(true);
    expect(isOptOutMessage("stop")).toBe(true);
    expect(isOptOutMessage("Unsubscribe")).toBe(true);
    expect(isOptOutMessage("Cancel")).toBe(true);
    expect(isOptOutMessage("End")).toBe(true);
    expect(isOptOutMessage("Quit")).toBe(true);
    expect(isOptOutMessage("STOPALL")).toBe(true);
  });

  it("tolerates surrounding whitespace and trailing punctuation", () => {
    expect(isOptOutMessage("  stop  ")).toBe(true);
    expect(isOptOutMessage("Stop!")).toBe(true);
    expect(isOptOutMessage("stop.")).toBe(true);
  });

  it("does not match the word inside a normal sentence", () => {
    expect(isOptOutMessage("please stop by my house later")).toBe(false);
    expect(isOptOutMessage("can we end the call early")).toBe(false);
  });

  it("does not match an unrelated reply", () => {
    expect(isOptOutMessage("Yes, morning works great!")).toBe(false);
  });
});
