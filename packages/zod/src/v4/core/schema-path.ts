const SCHEMA_SEGMENT_RE = /^[A-Za-z0-9_.-]+$/g;

export interface CachedSchemaRef<T> {
  value: T;
  expiresAtMs: number;
}

/**
 * Encodes a single JSON Pointer reference token per RFC 6901.
 */
export function encodePointerToken(token: string): string {
  return token.replace(/~/g, "~0").replace(/\//g, "~1");
}

/**
 * Decodes a single JSON Pointer reference token per RFC 6901.
 */
export function decodePointerToken(token: string): string {
  return token.replace(/~0/g, "~").replace(/~1/g, "/");
}

/**
 * Splits a JSON Pointer string (e.g. "/properties/user/name") into decoded segments.
 */
export function parseJsonPointer(pointer: string): string[] {
  if (pointer === "" || pointer === "/") {
    return [];
  }
  const trimmed = pointer.startsWith("/") ? pointer.slice(1) : pointer;
  return trimmed.split("/").map(decodePointerToken);
}

/**
 * Validates that every segment in a schema path uses safe identifier characters.
 */
export function validateSchemaSegments(segments: readonly string[]): boolean {
  for (const segment of segments) {
    if (!SCHEMA_SEGMENT_RE.test(segment)) {
      return false;
    }
  }
  return true;
}

/**
 * Assigns a value at the nested location described by an RFC 6901 JSON Pointer,
 * creating intermediate plain objects as needed.
 */
export function assignAtPointer(
  target: Record<string, unknown>,
  pointer: string,
  value: unknown
): Record<string, unknown> {
  const segments = parseJsonPointer(pointer);
  if (segments.length === 0) {
    return target;
  }
  let cursor: Record<string, unknown> = target;
  for (let i = 0; i < segments.length - 1; i++) {
    const key = segments[i]!;
    const existing = cursor[key];
    if (existing !== null && typeof existing === "object" && !Array.isArray(existing)) {
      cursor = existing as Record<string, unknown>;
    } else {
      const next: Record<string, unknown> = {};
      cursor[key] = next;
      cursor = next;
    }
  }
  const leaf = segments[segments.length - 1]!;
  cursor[leaf] = value;
  return target;
}

/**
 * Removes expired entries from an in-memory schema ref cache and returns the count removed.
 */
export function pruneStaleRefs<T>(cache: Map<string, CachedSchemaRef<T>>, nowMs: number): number {
  let removed = 0;
  for (const [key, entry] of cache) {
    if (entry.expiresAtMs <= nowMs) {
      cache.delete(key);
      removed++;
    }
  }
  return removed;
}
