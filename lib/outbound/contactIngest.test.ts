import { describe, expect, it } from "vitest";
import { guessColumnMap, ingestRow, type ColumnMap } from "@/lib/outbound/contactIngest";

describe("ingestRow", () => {
  const columnMap: ColumnMap = {
    "First Name": "firstName",
    "Last Name": "lastName",
    "Phone 1": "phone1",
    State: "state",
    "TCPA Consent": "consent",
  };

  it("skips a row with no valid phone across all three slots", () => {
    const result = ingestRow({ "First Name": "Jane", "Phone 1": "not a phone" }, columnMap);
    expect(result).toEqual({ ok: false, reason: "no_valid_phone" });
  });

  it("maps a valid row into the expected contact shape", () => {
    const result = ingestRow(
      {
        "First Name": "Jane",
        "Last Name": "Doe",
        "Phone 1": "5551234567",
        State: "FL",
        "TCPA Consent": "Yes",
        "Vendor Note": "cold transfer",
      },
      columnMap,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.contact.firstName).toBe("Jane");
    expect(result.contact.lastName).toBe("Doe");
    expect(result.contact.state).toBe("FL");
    expect(result.contact.consent).toBe("Yes");
    expect(result.contact.phones).toEqual([{ phoneE164: "+15551234567", priority: 1 }]);
    // Anything not in the column map lands in extra, keyed by its own header.
    expect(result.contact.extra).toEqual({ "Vendor Note": "cold transfer" });
  });

  it("produces the same rowHash for the same raw row, and a different one for an edited row", () => {
    const row = { "First Name": "Jane", "Phone 1": "5551234567" };
    const a = ingestRow(row, columnMap);
    const b = ingestRow({ ...row }, columnMap);
    const edited = ingestRow({ ...row, "First Name": "Janet" }, columnMap);
    if (!a.ok || !b.ok || !edited.ok) throw new Error("expected all three to ingest");
    expect(a.contact.rowHash).toBe(b.contact.rowHash);
    expect(a.contact.rowHash).not.toBe(edited.contact.rowHash);
  });
});

describe("guessColumnMap", () => {
  it("maps common header name variants to the right field", () => {
    const map = guessColumnMap(["First Name", "last name", "Phone 1", "DOB", "State", "TCPA Consent"]);
    expect(map["First Name"]).toBe("firstName");
    expect(map["last name"]).toBe("lastName");
    expect(map["Phone 1"]).toBe("phone1");
    expect(map["DOB"]).toBe("dob");
    expect(map["State"]).toBe("state");
    expect(map["TCPA Consent"]).toBe("consent");
  });

  it("leaves an unrecognized header unmapped", () => {
    const map = guessColumnMap(["Some Random Column"]);
    expect(map["Some Random Column"]).toBeUndefined();
  });
});
