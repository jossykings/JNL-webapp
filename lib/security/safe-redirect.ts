// Prevents open-redirect attacks via user-controlled callbackUrl query params.
//
// A naive string-prefix check on the *input* (reject raw strings starting
// with "//" or "/\\") is incomplete: the WHATWG URL parser strips control
// characters like tab/newline during normalization, so an input that does
// NOT literally start with "//" -- e.g. "/\t/evil.com" -- can still resolve
// to a cross-origin, protocol-relative URL once parsed.
//
// Checking only the *parsed origin* is also incomplete: dot-segment removal
// (e.g. "/.//evil.com" or "/a/..//evil.com") can normalize the pathname
// into something starting with "//" even while the origin stays unchanged,
// since the authority was already fixed before path normalization ran.
// Confirmed empirically -- both inputs parse with origin === base but a
// pathname of "//evil.com".
//
// So this validates twice: the parsed URL's origin must be unchanged, AND
// the exact string being returned must still be a genuine single-leading-
// slash relative path once reassembled.
export function safeCallbackUrl(
  callbackUrl: string | null | undefined,
  fallback = "/account"
): string {
  if (typeof callbackUrl !== "string" || !callbackUrl.startsWith("/")) {
    return fallback;
  }

  const base = "http://internal.invalid";
  let result: string;
  try {
    const parsed = new URL(callbackUrl, base);
    if (parsed.origin !== base) {
      return fallback;
    }
    result = parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return fallback;
  }

  if (!result.startsWith("/") || result.startsWith("//") || result.startsWith("/\\")) {
    return fallback;
  }

  return result;
}
