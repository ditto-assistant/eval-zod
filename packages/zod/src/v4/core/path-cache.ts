// Path normalization, metadata merging, and bounded caching helpers for schema lookups.

export interface CacheRecord<T = unknown> {
  value: T;
  expiresAtMs: number;
}

const SEGMENT_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_-]*$/g;

export function isValidPathSegment(segment: string): boolean {
  if (segment.length === 0 || segment.length > 128) {
    return false;
  }
  return SEGMENT_PATTERN.test(segment);
}

export function clampCacheSize(size: number, min = 1, max = 4096): number {
  if (!Number.isFinite(size)) {
    return min;
  }
  const normalized = Math.trunc(size);
  if (normalized < min) {
    return min;
  }
  if (normalized > max) {
    return max;
  }
  return normalized;
}

export function pruneExpiredEntries<T>(entries: Map<string, CacheRecord<T>>, nowMs: number): number {
  let removed = 0;
  for (const [key, record] of entries) {
    if (record.expiresAtMs <= nowMs) {
      entries.delete(key);
      removed += 1;
    }
  }
  return removed;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function applyMetadataPatch(
  target: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  for (const [key, incoming] of Object.entries(patch)) {
    const existing = target[key];
    if (isPlainRecord(existing) && isPlainRecord(incoming)) {
      applyMetadataPatch(existing, incoming);
    } else {
      target[key] = incoming;
    }
  }
  return target;
}

export class AsyncSchemaLoader<T> {
  private readonly cache = new Map<string, CacheRecord<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries = 256, ttlMs = 60_000) {
    this.maxEntries = clampCacheSize(maxEntries);
    this.ttlMs = Number.isFinite(ttlMs) && ttlMs >= 0 ? ttlMs : 60_000;
  }

  async load(key: string, fetcher: (key: string) => Promise<T>, nowMs = Date.now()): Promise<T> {
    const cached = this.cache.get(key);
    if (cached && cached.expiresAtMs > nowMs) {
      return cached.value;
    }

    const existing = this.inFlight.get(key);
    if (existing) {
      return existing;
    }

    const pending = fetcher(key);
    this.inFlight.set(key, pending);
    const value = await pending;
    this.inFlight.delete(key);

    if (this.cache.size >= this.maxEntries) {
      pruneExpiredEntries(this.cache, nowMs);
      if (this.cache.size >= this.maxEntries) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey !== undefined) {
          this.cache.delete(oldestKey);
        }
      }
    }

    this.cache.set(key, {
      value,
      expiresAtMs: nowMs + this.ttlMs,
    });
    return value;
  }
}
