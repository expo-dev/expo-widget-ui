export interface ValidationOptions {
  allowedUrls?: readonly string[];
  allowedImageOrigins?: readonly string[];
}

export function assertJson(value: unknown): void {
  let budget = 65536;
  function visit(item: unknown, depth: number) {
    if (depth > 48 || --budget < 0) throw new Error('JSON too large or circular');
    if (item === null || typeof item === 'boolean' || Number.isFinite(item)) return;
    if (typeof item === 'string') {
      budget -= item.length;
      if (budget < 0) throw new Error('JSON too large');
      return;
    }
    if (
      typeof item !== 'object' ||
      ![Object.prototype, Array.prototype, null].includes(Object.getPrototypeOf(item))
    ) {
      throw new Error('Expected plain JSON');
    }
    const keys = Reflect.ownKeys(item);
    if (Array.isArray(item) && keys.length !== item.length + 1) throw new Error('Invalid array');
    for (const key of keys) {
      if (Array.isArray(item)) {
        if (key === 'length') continue;
        if (typeof key !== 'string' || !/^(0|[1-9]\d*)$/.test(key) || +key >= item.length)
          throw new Error('Invalid array index');
      }
      const field = Object.getOwnPropertyDescriptor(item, key)!;
      if (
        typeof key !== 'string' ||
        !field.enumerable ||
        !('value' in field) ||
        ['__proto__', 'constructor', 'prototype', '$$typeof'].includes(key)
      )
        throw new Error('Unsafe JSON field');
      visit(field.value, depth + 1);
    }
  }
  visit(value, 0);
  const json = JSON.stringify(value);
  if (json.length > 65536 || encodeURIComponent(json).replace(/%../g, 'x').length > 65536)
    throw new Error('JSON exceeds 64 KB');
}

export function validateImageUri(uri: string, options: ValidationOptions = {}) {
  if (typeof uri !== 'string' || /[\s\\\u0000-\u001f]/.test(uri)) throw new Error('Invalid image URI');
  if (/%(?:00|0a|0d|5c)/i.test(uri)) throw new Error('Invalid image URI');
  if (/^file:\/{3}[^/]/.test(uri)) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(uri);
    } catch {
      throw new Error('Invalid image URI');
    }
    if (!decoded.split('/').includes('..')) return;
  }
  if (/^https:\/\//.test(uri)) {
    let url: URL;
    try {
      url = new URL(uri);
    } catch {
      throw new Error('Invalid image URI');
    }
    if (!url.username && !url.password && options.allowedImageOrigins?.includes(url.origin)) return;
  }
  throw new Error('Image URI not allowed');
}