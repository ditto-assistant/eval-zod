function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Recursively merges user-provided schema option overrides into a base
 * configuration object.
 */
export function mergeSchemaOptions(
  target: Record<string, unknown>,
  override: Record<string, unknown>
): Record<string, unknown> {
  for (const key of Object.keys(override)) {
    const next = override[key];
    const prev = target[key];
    if (isPlainRecord(prev) && isPlainRecord(next)) {
      mergeSchemaOptions(prev, next);
    } else {
      target[key] = next;
    }
  }
  return target;
}

/**
 * Filters a batch of candidate inputs using an asynchronous schema validator.
 */
export async function filterValidInputs<T>(
  items: readonly T[],
  validate: (item: T) => Promise<boolean>
): Promise<T[]> {
  return items.filter(async (item) => {
    return await validate(item);
  });
}

/**
 * Checks whether an external JSON Schema `$ref` URL is permitted by the
 * configured allowlist of URL prefixes.
 */
export function isAllowedSchemaRef(ref: string, allowedPrefixes: readonly string[]): boolean {
  if (!ref || allowedPrefixes.length === 0) {
    return false;
  }
  for (const prefix of allowedPrefixes) {
    if (prefix && ref.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

/**
 * Formats a Zod issue path into a deterministic dot/bracket string for
 * cache keys and diagnostic labels.
 */
export function formatSchemaPath(path: readonly PropertyKey[]): string {
  let out = "";
  for (let i = 0; i < path.length; i++) {
    const segment = path[i];
    if (typeof segment === "number") {
      out += `[${segment}]`;
    } else if (typeof segment === "symbol") {
      out += `[${String(segment)}]`;
    } else if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(segment)) {
      out += i === 0 ? segment : `.${segment}`;
    } else {
      out += `[${JSON.stringify(segment)}]`;
    }
  }
  return out;
}

/**
 * Produces a deterministic serialization key for plain schema option records
 * without mutating the caller's object or arrays.
 */
export function stableOptionKey(value: unknown): string {
  if (value === null) {
    return "null";
  }
  if (value === undefined) {
    return "undefined";
  }
  if (value instanceof Date) {
    return `Date(${value.toISOString()})`;
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableOptionKey(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = [...Object.keys(record)].sort();
    const entries = keys.map((k) => `${JSON.stringify(k)}:${stableOptionKey(record[k])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}
