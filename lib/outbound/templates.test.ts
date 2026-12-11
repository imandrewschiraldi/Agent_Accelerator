import { describe, expect, it } from "vitest";
import { renderTemplate } from "@/lib/outbound/templates";

const baseContact = {
  firstName: "Jane",
  lastName: "Doe",
  city: "Tampa",
  state: "FL",
  productInterest: "Final Expense",
  extra: { vendor: "Acme Leads" } as Record<string, string>,
};

describe("renderTemplate", () => {
  it("substitutes mapped contact fields", () => {
    expect(renderTemplate("Hi {{firstName}} from {{city}}, {{state}}!", baseContact, "Andrew")).toBe(
      "Hi Jane from Tampa, FL!",
    );
  });

  it("substitutes the agent's own name", () => {
    expect(renderTemplate("This is {{agentName}}.", baseContact, "Andrew")).toBe("This is Andrew.");
  });

  it("substitutes a field that only lives in extra", () => {
    expect(renderTemplate("Source: {{vendor}}", baseContact, "Andrew")).toBe("Source: Acme Leads");
  });

  it("is case/whitespace-insensitive on the chip name", () => {
    expect(renderTemplate("Hi {{ FirstName }}", baseContact, "Andrew")).toBe("Hi Jane");
  });

  it("leaves an unknown placeholder untouched instead of dropping it", () => {
    expect(renderTemplate("Hi {{nickname}}", baseContact, "Andrew")).toBe("Hi {{nickname}}");
  });
});
