import { createHmac } from "crypto";
import { describe, expect, it } from "vitest";
import { parseMetaSignedRequest } from "@/lib/socials/metaSignedRequest";

const SECRET = "test-app-secret";

function base64Url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function sign(payload: Record<string, unknown>, secret: string): string {
  const encodedPayload = base64Url(JSON.stringify(payload));
  const signature = createHmac("sha256", secret).update(encodedPayload).digest();
  return `${base64Url(signature)}.${encodedPayload}`;
}

describe("parseMetaSignedRequest", () => {
  it("decodes a correctly-signed payload", () => {
    const signedRequest = sign({ user_id: "17841400000000000" }, SECRET);
    expect(parseMetaSignedRequest(signedRequest, SECRET)).toEqual({ user_id: "17841400000000000" });
  });

  it("rejects a payload signed with the wrong secret", () => {
    const signedRequest = sign({ user_id: "123" }, "a-different-secret");
    expect(parseMetaSignedRequest(signedRequest, SECRET)).toBeNull();
  });

  it("rejects a tampered payload even if the signature format still parses", () => {
    const [sig] = sign({ user_id: "123" }, SECRET).split(".");
    const tamperedPayload = base64Url(JSON.stringify({ user_id: "999" }));
    expect(parseMetaSignedRequest(`${sig}.${tamperedPayload}`, SECRET)).toBeNull();
  });

  it("rejects malformed input instead of throwing", () => {
    expect(parseMetaSignedRequest("not-a-signed-request", SECRET)).toBeNull();
    expect(parseMetaSignedRequest("", SECRET)).toBeNull();
  });
});
