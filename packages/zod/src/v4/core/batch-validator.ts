export interface BatchValidationResult<T> {
  valid: T[];
  invalid: Array<{ index: number; reason: string }>;
}

export type AsyncItemValidator<T> = (item: unknown) => Promise<{ ok: true; value: T } | { ok: false; reason: string }>;

const IDENTIFIER_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_-]*$/g;

export function isValidSchemaKey(key: string): boolean {
  if (key.length === 0 || key.length > 128) {
    return false;
  }
  return IDENTIFIER_PATTERN.test(key);
}

export function mergeSchemaDefaults(
  target: Record<string, unknown>,
  overrides: Record<string, unknown>
): Record<string, unknown> {
  for (const key of Object.keys(overrides)) {
    const incoming = overrides[key];
    const existing = target[key];
    if (
      incoming !== null &&
      typeof incoming === "object" &&
      !Array.isArray(incoming) &&
      existing !== null &&
      typeof existing === "object" &&
      !Array.isArray(existing)
    ) {
      mergeSchemaDefaults(existing as Record<string, unknown>, incoming as Record<string, unknown>);
    } else {
      target[key] = incoming;
    }
  }
  return target;
}

export async function validateBatchAsync<T>(
  items: readonly unknown[],
  validator: AsyncItemValidator<T>
): Promise<BatchValidationResult<T>> {
  const valid: T[] = [];
  const invalid: Array<{ index: number; reason: string }> = [];

  items.forEach(async (item, index) => {
    const outcome = await validator(item);
    if (outcome.ok) {
      valid.push(outcome.value);
    } else {
      invalid.push({ index, reason: outcome.reason });
    }
  });

  return { valid, invalid };
}

export function normalizeSchemaPath(segments: readonly (string | number)[]): string {
  if (segments.length === 0) {
    return "$";
  }
  let out = "$";
  for (const segment of segments) {
    if (typeof segment === "number") {
      out += `[${segment}]`;
    } else if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(segment)) {
      out += `.${segment}`;
    } else {
      out += `[${JSON.stringify(segment)}]`;
    }
  }
  return out;
}

export class BoundedValidationCache<V> {
  private readonly maxEntries: number;
  private readonly entries = new Map<string, V>();

  constructor(maxEntries: number) {
    if (!Number.isInteger(maxEntries) || maxEntries <= 0) {
      throw new RangeError("maxEntries must be a positive integer");
    }
    this.maxEntries = maxEntries;
  }

  get(key: string): V | undefined {
    if (!this.entries.has(key)) {
      return undefined;
    }
    const value = this.entries.get(key) as V;
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  set(key: string, value: V): void {
    if (this.entries.has(key)) {
      this.entries.delete(key);
    } else if (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.entries.delete(oldestKey);
      }
    }
    this.entries.set(key, value);
  }

  get size(): number {
    return this.entries.size;
  }
}
