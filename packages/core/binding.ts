import type { JsonObject, JsonValue } from '../protocol/actions';

export function pathParts(path: string): string[] {
  if (typeof path !== 'string' || !/^(?:\$\.)?[\w-]+(?:(?:\.[\w-]+)|(?:\[\d{1,4}\]))*$/.test(path)) {
    throw new Error('Invalid binding path');
  }
  const parts = path
    .replace(/^\$\./, '')
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.');
  if (
    parts.length > 24 ||
    parts.some((key) => ['__proto__', 'prototype', 'constructor'].includes(key))
  ) {
    throw new Error('Unsafe path');
  }
  return parts;
}

export function lookup(data: JsonObject, path: string): JsonValue | undefined {
  let value: JsonValue = data;
  for (const key of pathParts(path)) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key)) return;
    value = (value as JsonObject)[key];
  }
  return value;
}

export function interpolate(template: string, data: JsonObject, fallback = ''): string {
  let budget = 65536;
  return template.replace(/\{\{([^{}]*)\}\}/g, (_, path: string) => {
    const value = lookup(data, path.trim());
    const result = value == null || typeof value === 'object' ? fallback : String(value);
    budget -= result.length;
    if (budget < 0) throw new Error('Expanded text too large');
    return result;
  });
}
