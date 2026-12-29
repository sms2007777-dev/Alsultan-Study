import { describe, expect, it } from "vitest";
import { trustedSsoOrigin, verifiedSsoIdentity } from "./sso-security";

describe("Sultan identity security", () => {
  const claims = {
    sub: "identity",
    nonce: "one-time",
    email: "staff@example.com",
    email_verified: true,
    aud: "client",
  };
  it("rejects an unverified mailbox", () => {
    expect(() =>
      verifiedSsoIdentity({ ...claims, email_verified: false }, "one-time", "client"),
    ).toThrow("email_unverified");
  });
  it("requires the exact nonce including when absent", () => {
    expect(() =>
      verifiedSsoIdentity({ ...claims, nonce: undefined }, "one-time", "client"),
    ).toThrow("nonce_mismatch");
    expect(() => verifiedSsoIdentity({ ...claims, nonce: "other" }, "one-time", "client")).toThrow(
      "nonce_mismatch",
    );
  });
  it("accepts a verified identity", () =>
    expect(verifiedSsoIdentity(claims, "one-time", "client").email).toBe("staff@example.com"));
  it("rejects forged forwarded hosts before registration or redirects", () => {
    expect(() =>
      trustedSsoOrigin(
        new Request("https://sultan-smart.shop", {
          headers: { "x-forwarded-host": "attacker.example" },
        }),
      ),
    ).toThrow("untrusted_origin");
  });
  it("accepts the school's published origin", () =>
    expect(trustedSsoOrigin(new Request("https://sultan-smart.shop"))).toBe(
      "https://sultan-smart.shop",
    ));
});
