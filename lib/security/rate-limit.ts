type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function rateLimit({
  name,
  ip,
  windowMs,
  max,
}: {
  name: string;
  ip: string;
  windowMs: number;
  max: number;
}): { ok: boolean; retryAfterSeconds: number } {
  const key = `${name}:${ip}`;
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count++;
  const ok = bucket.count <= max;
  return { ok, retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
}