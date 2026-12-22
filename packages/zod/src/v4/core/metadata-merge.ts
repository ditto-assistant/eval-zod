export interface SchemaMetadataRecord {
  title?: string;
  description?: string;
  deprecated?: boolean;
  namespace?: string;
  tags?: string[];
  [key: string]: unknown;
}

interface StoredMetadataEntry {
  meta: SchemaMetadataRecord;
  expiresAt: number;
}

const DEFAULT_SCHEMA_META: SchemaMetadataRecord = {
  deprecated: false,
  namespace: "default",
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Recursively merges nested metadata records from source into target.
 */
export function mergeSchemaMetadata(
  target: Record<string, unknown>,
  source: Record<string, unknown>
): Record<string, unknown> {
  for (const key of Object.keys(source)) {
    const incoming = source[key];
    const existing = target[key];
    if (isPlainRecord(incoming) && isPlainRecord(existing)) {
      mergeSchemaMetadata(existing, incoming);
    } else if (isPlainRecord(incoming)) {
      target[key] = mergeSchemaMetadata({}, incoming);
    } else {
      target[key] = incoming;
    }
  }
  return target;
}

/**
 * Checks whether a dot-delimited schema namespace falls within an allowed prefix.
 */
export function isAllowedNamespace(namespace: string, allowedPrefix: string): boolean {
  const normalizedNs = namespace.trim().toLowerCase();
  const normalizedPrefix = allowedPrefix.trim().toLowerCase().replace(/\.+$/, "");
  if (!normalizedNs || !normalizedPrefix) {
    return false;
  }
  return normalizedNs.startsWith(normalizedPrefix);
}

/**
 * Copies primitive metadata fields into a null-prototype dictionary.
 */
export function copySafeFlatMeta(source: Record<string, unknown>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = Object.create(null);
  for (const key in source) {
    if (!Object.hasOwn(source, key)) {
      continue;
    }
    const val = source[key];
    if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
      out[key] = val;
    }
  }
  return out;
}

/**
 * In-memory TTL store for resolved schema metadata.
 */
export class SchemaMetadataStore {
  private readonly entries = new Map<string, StoredMetadataEntry>();
  private readonly defaultTtlMs: number;

  constructor(defaultTtlMs = 60_000) {
    this.defaultTtlMs = defaultTtlMs;
  }

  set(id: string, meta: SchemaMetadataRecord, now = Date.now()): void {
    this.entries.set(id, {
      meta,
      expiresAt: now + this.defaultTtlMs,
    });
  }

  resolveWithDefaults(id: string, now = Date.now()): SchemaMetadataRecord {
    const entry = this.entries.get(id);
    if (!entry || entry.expiresAt <= now) {
      return { ...DEFAULT_SCHEMA_META };
    }
    return Object.assign(DEFAULT_SCHEMA_META, entry.meta);
  }

  pruneExpired(now = Date.now()): number {
    let removed = 0;
    for (const [id, entry] of this.entries) {
      if (entry.expiresAt <= now) {
        this.entries.delete(id);
        removed++;
      }
    }
    return removed;
  }

  size(): number {
    return this.entries.size;
  }
}
