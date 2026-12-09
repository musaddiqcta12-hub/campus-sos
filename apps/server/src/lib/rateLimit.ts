import { createHash } from 'crypto';
import { env } from '../env';

const buckets = new Map<string, number[]>();

export function hashIp(ip: string): string {
  return createHash('sha256').update(`${env.ipSalt}:${ip}`).digest('hex').slice(0, 32);
}

export function rateLimit(
  key: string,
  max: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const existing = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (existing.length >= max) {
    const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - existing[0])) / 1000));
    buckets.set(key, existing);
    return { allowed: false, retryAfterSeconds };
  }
  existing.push(now);
  buckets.set(key, existing);
  return { allowed: true, retryAfterSeconds: 0 };
}

export function resetRateLimits() {
  buckets.clear();
}
