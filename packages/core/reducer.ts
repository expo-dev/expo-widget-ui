import type { JsonObject, WidgetAction, JsonValue } from '../protocol/actions';
import type { WidgetDocument } from '../protocol/nodes';
import { pathParts, lookup } from './binding';

export function reduceAction(
  document: WidgetDocument,
  data: JsonObject,
  action: WidgetAction,
): JsonObject {
  if (action.type === 'navigate' || action.type === 'refresh') return data;
  if (action.type !== 'dispatch' || !document.actions || !Object.hasOwn(document.actions, action.name)) {
    throw new Error('Unknown action');
  }
  const rule = document.actions[action.name];
  const current = lookup(data, rule.path);
  let value: JsonValue;
  switch (rule.operation) {
    case 'set':
      value = rule.value;
      break;
    case 'toggle':
      value = current !== true;
      break;
    case 'increment':
    case 'decrement': {
      const amount = rule.value ?? 1;
      value =
        (typeof current === 'number' ? current : 0) +
        (rule.operation === 'increment' ? amount : -amount);
      if (!Number.isFinite(value)) return data;
      break;
    }
    default:
      throw new Error('Unknown operation');
  }
  const parts = pathParts(rule.path);
  function update(source: JsonValue | undefined, index: number): JsonValue {
    if (index === parts.length) return value;
    const key = parts[index];
    if (Array.isArray(source)) {
      if (!/^(0|[1-9]\d*)$/.test(key) || +key >= source.length) return source;
      const next = source.slice();
      next[+key] = update(next[+key], index + 1);
      return next;
    }
    const record = source && typeof source === 'object' ? source : {};
    return { ...record, [key]: update(Object.hasOwn(record, key) ? record[key] : undefined, index + 1) };
  }
  return update(data, 0) as JsonObject;
}
