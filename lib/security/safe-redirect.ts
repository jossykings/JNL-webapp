// Prevents open-redirect attacks via user-controlled callbackUrl query params.
//
// A naive string-prefix check (reject values starting with "//" or "/\\")
// is incomplete: the WHATWG URL parser (and browsers) strip control
// characters like tab/newline during normalization, so a raw string that
// does NOT literally start with "//" -- e.g. "/\t/evil.com" -- can still
// resolve to a cross-origin, protocol-relative URL once parsed. Validating
// the *parsed* result against a fixed fake origin, rather than pattern
// matching the raw string, closes that gap.
export function safeCallbackUrl(
  callbackUrl: string | null | undefined,
  fallback = "/account"
): string {
  if (typeof callbackUrl !== "string" || !callbackUrl.startsWith("/")) {
    return fallback;
  }

  const base = "http://internal.invalid";
  try {
    const parsed = new URL(callbackUrl, base);
    if (parsed.origin !== base) {
      return fallback;
    }
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return fallback;
  }
}
