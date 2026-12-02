// Prevents open-redirect attacks via user-controlled callbackUrl query params.
// Only a same-origin relative path is allowed through; anything else (an
// absolute URL, or a protocol-relative "//host" / "/\\host" path that
// browsers will still treat as cross-origin) falls back to a safe default.
export function safeCallbackUrl(
  callbackUrl: string | null | undefined,
  fallback = "/account"
): string {
  if (
    typeof callbackUrl === "string" &&
    callbackUrl.startsWith("/") &&
    !callbackUrl.startsWith("//") &&
    !callbackUrl.startsWith("/\\")
  ) {
    return callbackUrl;
  }
  return fallback;
}
