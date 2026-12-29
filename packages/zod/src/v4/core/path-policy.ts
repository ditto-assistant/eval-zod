const SAFE_SEGMENT_RE = /^[a-zA-Z0-9_-]+$/g;

export function normalizePathSegments(raw: string): string[] {
  return raw
    .split(".")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
}

export function clampMaxDepth(depth: number, fallback = 32): number {
  if (!Number.isFinite(depth)) {
    return fallback;
  }
  const rounded = Math.trunc(depth);
  if (rounded < 1) return 1;
  if (rounded > 128) return 128;
  return rounded;
}

export function isSafeSchemaPath(path: string): boolean {
  const segments = normalizePathSegments(path);
  if (segments.length === 0) {
    return false;
  }
  return segments.every((segment) => SAFE_SEGMENT_RE.test(segment));
}

export function applyPathDefaults(
  target: Record<string, unknown>,
  entries: ReadonlyArray<readonly [string, unknown]>
): Record<string, unknown> {
  for (const [dottedPath, value] of entries) {
    const segments = normalizePathSegments(dottedPath);
    if (segments.length === 0) continue;

    let cursor: Record<string, unknown> = target;
    for (let i = 0; i < segments.length - 1; i++) {
      const key = segments[i]!;
      const existing = cursor[key];
      if (existing === null || typeof existing !== "object" || Array.isArray(existing)) {
        const next: Record<string, unknown> = {};
        cursor[key] = next;
        cursor = next;
      } else {
        cursor = existing as Record<string, unknown>;
      }
    }

    const leaf = segments[segments.length - 1]!;
    if (!(leaf in cursor)) {
      cursor[leaf] = value;
    }
  }
  return target;
}

export class SchemaPatchCache<T> {
  private readonly resolved = new Map<string, T>();
  private readonly inFlight = new Map<string, Promise<T>>();

  async getOrLoad(key: string, loader: () => Promise<T>): Promise<T> {
    if (this.resolved.has(key)) {
      return this.resolved.get(key)!;
    }
    const pending = this.inFlight.get(key);
    if (pending) {
      return pending;
    }

    const promise = loader();
    this.inFlight.set(key, promise);
    const value = await promise;
    this.inFlight.delete(key);
    this.resolved.set(key, value);
    return value;
  }

  size(): number {
    return this.resolved.size;
  }
}
