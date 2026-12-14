import { interpolate, pathParts } from '../core/binding';
import { resolveToken } from '../core/tokens';
import type { WidgetDocument, WidgetNode } from './nodes';

import { assertJson, validateImageUri, type ValidationOptions } from './safety';

export { assertJson, validateImageUri, type ValidationOptions } from './safety';

export function validateDocument(
  input: unknown,
  options: ValidationOptions = {},
): asserts input is WidgetDocument {
  assertJson(input);
  function check(ok: unknown, message: string): asserts ok {
    if (!ok) throw new Error(message);
  }
  function record(value: unknown, allowed?: string[]) {
    check(value && typeof value === 'object' && !Array.isArray(value), 'Expected object');
    if (allowed)
      for (const key of Object.keys(value)) check(allowed.includes(key), 'Unknown field ' + key);
  }
  function id(key: string) {
    check(
      typeof key === 'string' && /^[\w-]{1,128}$/.test(key) && !Object.hasOwn(Object.prototype, key),
      'Invalid id ' + key,
    );
  }
  function number(value: unknown) {
    check(typeof value === 'number' && value >= 0 && value <= 10000, 'Invalid size');
  }
  function color(value: unknown) {
    check(typeof value === 'string' && /^#[\da-f]{6}([\da-f]{2})?$/i.test(value), 'Invalid color');
  }
  const doc = input as WidgetDocument;
  record(doc, ['schemaVersion', 'id', 'root', 'actions', 'initialData', 'tokens', 'variants']);
  check(doc.schemaVersion === 1, 'Unsupported schema version');
  id(doc.id);
  if (doc.initialData !== undefined) record(doc.initialData);
  if (doc.tokens !== undefined) {
    record(doc.tokens, ['colors', 'spacing', 'radius']);
    for (const [group, entries] of Object.entries(doc.tokens)) {
      record(entries);
      for (const [key, value] of Object.entries(entries)) {
        id(key);
        if (group !== 'colors') number(value);
        else if (typeof value === 'string') color(value);
        else {
          record(value, ['light', 'dark']);
          color((value as Record<string, string>).light);
          color((value as Record<string, string>).dark);
        }
      }
    }
  }
  if (doc.actions !== undefined) {
    record(doc.actions);
    for (const [key, def] of Object.entries(doc.actions)) {
      id(key);
      record(def, ['operation', 'path', 'value']);
      pathParts(def.path);
      switch (def.operation) {
        case 'set':
          check('value' in def, 'Missing set value');
          break;
        case 'toggle':
          check(!('value' in def), 'Unexpected toggle value');
          break;
        case 'increment':
        case 'decrement':
          check(def.value === undefined || typeof def.value === 'number', 'Invalid amount');
          break;
        default:
          throw new Error('Unknown operation');
      }
    }
  }
  function token(value: unknown, group: string) {
    if (typeof value === 'string' && value.startsWith('$')) {
      check(value.startsWith('$' + group + '.') && /^\$\w+\.[\w-]+$/.test(value), 'Invalid token');
      value = resolveToken(doc.tokens, value, 'light');
    }
    if (group === 'colors') color(value);
    else number(value);
  }
  const ids = new Set<string>();
  function visit(node: WidgetNode, depth: number, insideAction = false) {
    record(node);
    id(node.id);
    check(!ids.has(node.id), 'Duplicate node ' + node.id);
    ids.add(node.id);
    check(ids.size <= 100 && depth <= 10, 'Widget tree exceeds budget');
    const fields: Record<string, string[]> = {
      row: ['children'],
      column: ['children'],
      stack: ['children'],
      spacer: [],
      divider: [],
      text: ['text', 'binding', 'defaultValue'],
      image: ['uri', 'fit'],
      icon: ['name', 'size', 'color', 'fallback', 'uri'],
      custom: ['component', 'props', 'binding'],
      button: ['label'],
      progress: ['value', 'binding', 'defaultValue'],
    };
    check(typeof node.type === 'string' && Object.hasOwn(fields, node.type), 'Unsupported node');
    record(node, [
      'type',
      'id',
      'style',
      'action',
      'accessibilityLabel',
      'visibleWhen',
      ...fields[node.type],
    ]);
    if (node.visibleWhen !== undefined) pathParts(node.visibleWhen);
    if (node.accessibilityLabel !== undefined)
      check(typeof node.accessibilityLabel === 'string', 'Invalid label');
    if (node.style !== undefined) {
      const allowed = ['width', 'height', 'padding', 'background', 'radius'];
      if ('children' in node) allowed.push('alignment');
      if (node.type === 'column' || node.type === 'row') allowed.push('gap');
      if (node.type === 'text' || node.type === 'button')
        allowed.push('fontSize', 'fontWeight', 'maxLines', 'color');
      if (node.type === 'progress') allowed.push('color');
      record(node.style, allowed);
      for (const [key, v] of Object.entries(node.style)) {
        switch (key) {
          case 'width':
          case 'height':
            if (v !== 'wrap' && v !== 'fill') number(v);
            break;
          case 'padding':
            if (typeof v === 'object') {
              record(v, ['top', 'bottom', 'leading', 'trailing']);
              Object.values(v).forEach((edge) => token(edge, 'spacing'));
            } else token(v, 'spacing');
            break;
          case 'radius':
            token(v, 'radius');
            break;
          case 'gap':
            token(v, 'spacing');
            break;
          case 'color':
          case 'background':
            token(v, 'colors');
            break;
          case 'alignment':
            check(typeof v === 'string' && ['start', 'center', 'end'].includes(v), 'Invalid alignment');
            break;
          case 'fontWeight':
            check(
              typeof v === 'string' && ['regular', 'medium', 'semibold', 'bold'].includes(v),
              'Invalid weight',
            );
            break;
          case 'maxLines':
            check(Number.isInteger(v) && Number(v) > 0 && Number(v) <= 100, 'Invalid lines');
            break;
          case 'fontSize':
            number(v);
            check(Number(v) > 0, 'Invalid font size');
            break;
        }
      }
    }
    const action = node.action;
    if (node.type === 'button') check(action, 'Missing action');
    if (action !== undefined) {
      check(!insideAction, 'Nested actions');
      record(action);
      switch (action.type) {
        case 'dispatch':
          record(action, ['type', 'name', 'payload']);
          id(action.name);
          check(doc.actions && Object.hasOwn(doc.actions, action.name), 'Unknown action');
          if (action.payload !== undefined) record(action.payload);
          break;
        case 'navigate':
          record(action, ['type', 'url']);
          check(
            typeof action.url === 'string' &&
              /^[a-z][a-z0-9+.-]*:\/\/[^\s\\]+$/i.test(action.url) &&
              !/^(javascript|data|file|intent):/i.test(action.url) &&
              options.allowedUrls?.includes(action.url),
            'URL not allowed',
          );
          break;
        case 'refresh':
          record(action, ['type']);
          break;
        default:
          throw new Error('Unknown action');
      }
    }
    if ('binding' in node) pathParts(node.binding!);
    if (node.type === 'column' || node.type === 'row' || node.type === 'stack') {
      check(Array.isArray(node.children), 'Invalid children');
      node.children.forEach((child) => visit(child, depth + 1, insideAction || !!action));
    } else if (node.type === 'image') {
      validateImageUri(node.uri, options);
      check(node.fit === undefined || node.fit === 'fill' || node.fit === 'fit', 'Invalid image fit');
    } else if (node.type === 'icon') {
      check(
        typeof node.name === 'string' && /^[A-Za-z0-9_.:/-]{1,128}$/.test(node.name),
        'Invalid icon name',
      );
      if (node.size !== undefined) {
        number(node.size);
        check(node.size > 0, 'Invalid icon size');
      }
      if (node.color !== undefined) token(node.color, 'colors');
      if (node.fallback !== undefined) check(typeof node.fallback === 'string', 'Invalid icon fallback');
      if (node.uri !== undefined) validateImageUri(node.uri, options);
    } else if (node.type === 'custom') {
      check(
        typeof node.component === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,127}$/.test(node.component),
        'Invalid component name',
      );
      if (node.props !== undefined) record(node.props);
      if (node.binding !== undefined) pathParts(node.binding);
    } else if (node.type === 'text' || node.type === 'button') {
      const text = node.type === 'text' ? node.text : node.label;
      check(
        typeof text === 'string' || (node.type === 'text' && !!node.binding && text === undefined),
        'Invalid text',
      );
      if (node.type === 'text' && 'defaultValue' in node)
        check(typeof node.defaultValue === 'string', 'Invalid default');
      interpolate(text ?? '', {});
    } else if (node.type === 'progress') {
      check(node.value !== undefined || node.binding, 'Missing progress');
      for (const v of [node.value, node.defaultValue])
        if (v !== undefined) check(typeof v === 'number' && v >= 0 && v <= 1, 'Invalid progress');
    }
  }
  visit(doc.root, 1);
  if (doc.variants !== undefined) {
    check(Array.isArray(doc.variants), 'Invalid variants');
    for (const variant of doc.variants) {
      record(variant, ['when', 'root']);
      const choices: Record<string, string[]> = {
        platform: ['ios', 'android', 'harmony'],
        family: ['compact', 'regular', 'expanded'],
        appearance: ['light', 'dark'],
        renderingMode: ['fullColor', 'accented', 'vibrant'],
        layoutDirection: ['ltr', 'rtl'],
      };
      record(variant.when, [...Object.keys(choices), 'locale']);
      for (const [key, v] of Object.entries(variant.when))
        check(
          typeof v === 'string' && (key === 'locale' || choices[key].includes(v)),
          'Invalid variant',
        );
      visit(variant.root, 1);
    }
  }
}

export function importDocument(source: string, options?: ValidationOptions) {
  if (source.length > 65536) throw new Error('Document too large');
  const doc: unknown = JSON.parse(source);
  validateDocument(doc, options);
  return doc;
}

export function exportDocument(document: WidgetDocument, options?: ValidationOptions) {
  validateDocument(document, options);
  return JSON.stringify(document);
}
