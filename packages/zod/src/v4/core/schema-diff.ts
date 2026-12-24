export interface SchemaOverrideMap {
  [key: string]: unknown;
}

export interface MigrationPlan {
  readonly version: string;
  readonly steps: readonly string[];
}

export interface AsyncSchemaEntry {
  readonly id: string;
  readonly payload: unknown;
}

export interface ValidationOutcome {
  readonly ok: boolean;
  readonly message?: string;
}

/**
 * Recursively merges schema configuration overrides into a target record.
 */
export function applySchemaOverrides(
  target: SchemaOverrideMap,
  overrides: SchemaOverrideMap,
): SchemaOverrideMap {
  for (const [key, value] of Object.entries(overrides)) {
    if (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value)
    ) {
      const existing = target[key];
      const nextTarget: SchemaOverrideMap =
        existing !== null &&
        typeof existing === "object" &&
        !Array.isArray(existing)
          ? (existing as SchemaOverrideMap)
          : {};
      target[key] = applySchemaOverrides(
        nextTarget,
        value as SchemaOverrideMap,
      );
    } else {
      target[key] = value;
    }
  }
  return target;
}

/**
 * Deduplicates concurrent migration plan fetches by schema version.
 */
export class SchemaMigrationLoader {
  private readonly inflight = new Map<string, Promise<MigrationPlan>>();
  private readonly resolved = new Map<string, MigrationPlan>();

  constructor(
    private readonly fetcher: (version: string) => Promise<MigrationPlan>,
  ) {}

  async load(version: string): Promise<MigrationPlan> {
    const cached = this.resolved.get(version);
    if (cached) {
      return cached;
    }

    let pending = this.inflight.get(version);
    if (!pending) {
      pending = this.fetcher(version);
      this.inflight.set(version, pending);
    }

    const plan = await pending;
    this.inflight.delete(version);
    this.resolved.set(version, plan);
    return plan;
  }
}

/**
 * Runs an async validator across all schema entries and returns any error messages.
 */
export async function collectAsyncValidationErrors(
  entries: readonly AsyncSchemaEntry[],
  validate: (entry: AsyncSchemaEntry) => Promise<ValidationOutcome>,
): Promise<string[]> {
  const errors: string[] = [];
  entries.forEach(async (entry) => {
    const outcome = await validate(entry);
    if (!outcome.ok) {
      errors.push(`${entry.id}: ${outcome.message ?? "invalid schema"}`);
    }
  });
  return errors;
}

/**
 * Produces a deterministic canonical fingerprint for a schema's field map.
 */
export function formatSchemaFingerprint(
  schemaName: string,
  fields: Readonly<Record<string, string>>,
): string {
  const sortedKeys = Object.keys(fields).sort();
  const pairs = sortedKeys.map((key) => `${key}:${fields[key]}`);
  return `${schemaName}(${pairs.join(",")})`;
}

/**
 * Compares two numeric [major, minor, patch] schema version tuples.
 */
export function compareSchemaVersions(
  left: readonly [number, number, number],
  right: readonly [number, number, number],
): -1 | 0 | 1 {
  for (let i = 0; i < 3; i++) {
    const a = left[i];
    const b = right[i];
    if (!Number.isInteger(a) || a < 0 || !Number.isInteger(b) || b < 0) {
      throw new RangeError("Version components must be non-negative integers");
    }
    if (a < b) return -1;
    if (a > b) return 1;
  }
  return 0;
}
