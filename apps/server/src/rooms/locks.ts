import { Redis } from "ioredis";
import crypto from "node:crypto";
import { config } from "../config.js";

/**
 * Distributed lock & room state coordinator.
 * Uses Redis when REDIS_URL is configured; cleanly uses an in-process FIFO mutex locally.
 */
export class LockManager {
  private redis: Redis | null = null;
  private localQueues = new Map<string, Promise<void>>();
  public readonly mode: "redis" | "memory";

  constructor() {
    if (config.redisUrl) {
      this.redis = new Redis(config.redisUrl, {
        maxRetriesPerRequest: 2,
        lazyConnect: true,
      });
      this.redis.connect().catch((err: unknown) => {
        console.warn("[LockManager] Redis connection failed, falling back to memory:", err);
        this.redis = null;
      });
      this.mode = "redis";
    } else {
      this.mode = "memory";
    }
  }

  async withLock<T>(key: string, fn: () => Promise<T> | T, ttlMs = 5000): Promise<T> {
    if (this.redis && this.redis.status === "ready") {
      const token = crypto.randomUUID();
      const lockKey = `f404:lock:${key}`;
      const deadline = Date.now() + ttlMs;
      while (Date.now() < deadline) {
        const ok = await this.redis.set(lockKey, token, "PX", ttlMs, "NX");
        if (ok === "OK") {
          try {
            return await fn();
          } finally {
            const lua =
              "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";
            await this.redis.eval(lua, 1, lockKey, token).catch(() => undefined);
          }
        }
        await new Promise((r) => setTimeout(r, 15));
      }
      throw new Error(`Lock timeout for ${key}`);
    }

    // In-process serialized mutex queue
    const prev = this.localQueues.get(key) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.localQueues.set(key, prev.then(() => next));

    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.localQueues.get(key) === next) {
        this.localQueues.delete(key);
      }
    }
  }

  async publishRoomSnapshot(roomId: string, payload: unknown): Promise<void> {
    if (this.redis && this.redis.status === "ready") {
      await this.redis
        .set(`f404:room:${roomId}`, JSON.stringify(payload), "EX", 3600)
        .catch(() => undefined);
    }
  }

  async close(): Promise<void> {
    if (this.redis) {
      await this.redis.quit().catch(() => undefined);
    }
  }
}
