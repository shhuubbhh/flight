import crypto from "node:crypto";
import type { GuestSession, PlayerIdentity } from "@flight404/game-types";
import { sanitizeDisplayName } from "@flight404/shared";
import { config } from "../config.js";

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function sign(payloadB64: string): string {
  return crypto
    .createHmac("sha256", config.sessionSecret)
    .update(payloadB64)
    .digest("base64url");
}

export function createGuestSession(displayName: string, avatarId: string, existingId?: string): GuestSession {
  const player: PlayerIdentity = {
    id: existingId && /^[a-zA-Z0-9_-]{8,64}$/.test(existingId) ? existingId : `usr_${crypto.randomUUID()}`,
    displayName: sanitizeDisplayName(displayName),
    avatarId: /^[a-z0-9_-]{2,24}$/.test(avatarId) ? avatarId : "pilot",
  };
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ player, expiresAt }), "utf8").toString("base64url");
  const sig = sign(payload);
  return {
    player,
    token: `${payload}.${sig}`,
    expiresAt,
  };
}

export function verifyGuestToken(token: string | undefined | null): PlayerIdentity | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  const expectedSig = sign(payloadB64);

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
      player: PlayerIdentity;
      expiresAt: number;
    };
    if (!parsed?.player?.id || !parsed.expiresAt || parsed.expiresAt < Date.now()) return null;
    return parsed.player;
  } catch {
    return null;
  }
}

/**
 * Simple in-memory sliding window rate limiter for socket events and HTTP requests.
 */
export class RateLimiter {
  private buckets = new Map<string, number[]>();

  allow(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    const history = (this.buckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      this.buckets.set(key, history);
      return false;
    }
    history.push(now);
    this.buckets.set(key, history);
    return true;
  }

  clear(prefix: string): void {
    for (const key of this.buckets.keys()) {
      if (key.startsWith(prefix)) this.buckets.delete(key);
    }
  }
}
