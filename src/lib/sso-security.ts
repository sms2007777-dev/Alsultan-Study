import type { JWTPayload } from "jose";

const trustedOrigins = new Set([
  "https://sultan-smart.shop",
  "https://www.sultan-smart.shop",
  "https://learnflow-rtl.lovable.app",
  "https://id-preview--4de04f85-d073-4f41-bada-6d1197a7bc21.lovable.app",
  "http://localhost:8080",
]);

export function trustedSsoOrigin(request: Request) {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  if (forwardedHost) {
    const protocol = request.headers.get("x-forwarded-proto") ?? "https";
    const candidate = `${protocol}://${forwardedHost}`;
    if (trustedOrigins.has(candidate)) return candidate;
    throw new Error("untrusted_origin");
  }
  if (!trustedOrigins.has(url.origin)) throw new Error("untrusted_origin");
  return url.origin;
}

export function verifiedSsoIdentity(claims: JWTPayload, nonce: string, clientId: string) {
  if (claims["nonce"] !== nonce) throw new Error("nonce_mismatch");
  if (!claims.sub) throw new Error("subject_missing");
  if (Array.isArray(claims.aud) && claims.aud.length > 1 && claims["azp"] !== clientId)
    throw new Error("audience_mismatch");
  if (claims["email_verified"] !== true) throw new Error("email_unverified");
  if (typeof claims["email"] !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims["email"]))
    throw new Error("no_email");
  return {
    email: claims["email"].trim().toLowerCase(),
    name: typeof claims["name"] === "string" ? claims["name"] : null,
  };
}
