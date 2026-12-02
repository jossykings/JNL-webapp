export function isSandboxMode(): boolean {
  const key = process.env.STRIPE_SECRET_KEY || "";
  if (!key) return true;
  const isLiveKey = key.startsWith("sk_live_");
  const liveAllowed = process.env.ALLOW_LIVE_PAYMENTS === "true";
  return isLiveKey && !liveAllowed;
}