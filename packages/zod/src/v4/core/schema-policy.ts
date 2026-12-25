export interface PolicyEntry<T> {
  value: T;
  expiresAt: number;
}

const SAFE_SCHEMA_ID_RE = /^[a-zA-Z0-9._-]+$/g;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validates that a schema identifier contains only safe characters and fits
 * within the registry length limit.
 */
export function isSafeSchemaId(id: string): boolean {
  if (id.length === 0 || id.length > 128) {
    return false;
  }
  return SAFE_SCHEMA_ID_RE.test(id);
}

/**
 * Recursively merges schema policy metadata overrides onto a base record.
 */
export function mergePolicyMetadata(
  base: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base };
  for (const key of Object.keys(patch)) {
    const incoming = patch[key];
    const existing = result[key];
    if (isPlainRecord(existing) && isPlainRecord(incoming)) {
      result[key] = mergePolicyMetadata(existing, incoming);
    } else {
      result[key] = incoming;
    }
  }
  return result;
}

/**
 * Checks whether an external $ref URI stays within the configured namespace
 * prefix.
 */
export function isAllowedRefNamespace(refUri: string, allowedPrefix: string): boolean {
  const prefix = allowedPrefix.replace(/\/+$/, "");
  if (prefix.length === 0) {
    return false;
  }
  return refUri.startsWith(prefix);
}

/**
 * Normalizes, deduplicates, and sorts policy tags without mutating the input.
 */
export function normalizePolicyTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const raw of tags) {
    const normalized = raw.trim().toLowerCase();
    if (normalized.length > 0) {
      seen.add(normalized);
    }
  }
  return [...seen].sort();
}

/**
 * Removes expired cache entries in place and returns the number of entries
 * evicted.
 */
export function pruneExpiredEntries<T>(cache: Map<string, PolicyEntry<T>>, nowMs: number = Date.now()): number {
  let removed = 0;
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= nowMs) {
      cache.delete(key);
      removed++;
    }
  }
  return removed;
}
