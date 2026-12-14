import type { WidgetDocument, WidgetNode, RenderEnvironment } from '../protocol/nodes';
import type { JsonObject, WidgetAction } from '../protocol/actions';
import { assertJson, validateDocument, type ValidationOptions } from '../protocol/schema';
import type { CustomSceneTemplate, SceneNode, SceneStyle, WidgetSpec } from './scene';
import type { WidgetExtensions } from './extensions';
import { interpolate, lookup } from './binding';
import { resolveToken } from './tokens';
import { familyForSize } from './family';

export type NormalizedWidgetNode = WidgetSpec<WidgetAction>;

export function selectRoot(document: WidgetDocument, env: RenderEnvironment) {
  const family = env.family ?? familyForSize(env.size);
  return (
    document.variants?.find((variant) =>
      Object.entries(variant.when).every(
        ([key, value]) => (key === 'family' ? family : env[key as keyof RenderEnvironment]) === value,
      ),
    )?.root ?? document.root
  );
}

function commonStyles(style: WidgetNode['style'], resolve: (value: string | number) => string | number): SceneStyle[] {
  const styles: SceneStyle[] = [];
  if (!style) return styles;
  if (style.padding !== undefined) {
    styles.push([
      'padding',
      typeof style.padding === 'object'
        ? Object.fromEntries(Object.entries(style.padding).map(([key, value]) => [key, Number(resolve(value))]))
        : { all: Number(resolve(style.padding)) },
    ]);
  }
  const fixed: { width?: number; height?: number } = {};
  const flexible: { maxWidth?: 'fill'; maxHeight?: 'fill' } = {};
  if (typeof style.width === 'number') fixed.width = style.width;
  if (typeof style.height === 'number') fixed.height = style.height;
  if (style.width === 'fill') flexible.maxWidth = 'fill';
  if (style.height === 'fill') flexible.maxHeight = 'fill';
  if (Object.keys(fixed).length) styles.push(['frame', fixed]);
  if (Object.keys(flexible).length) styles.push(['frame', flexible]);
  if (style.background) styles.push(['background', String(resolve(style.background))]);
  if (style.radius !== undefined) styles.push(['clip', 'roundedRectangle', Number(resolve(style.radius))]);
  return styles;
}

// Pure lowering pass shared with the generated runtime. External input enters via normalizeDocument.
export function lowerDocument(
  document: WidgetDocument,
  data: JsonObject,
  env: RenderEnvironment,
  extensions?: WidgetExtensions,
): NormalizedWidgetNode {
  const elements: Record<string, SceneNode<WidgetAction>> = {};
  const resolve = (input: string | number) => resolveToken(document.tokens, input, env.appearance);
  const root = selectRoot(document, env);
  let templateIndex = 0;
  const templateId = (prefix: string) => prefix + ':' + templateIndex++;

  function emit(id: string, item: SceneNode<WidgetAction>, action: WidgetAction | undefined) {
    if (!action) {
      elements[id] = item;
      return id;
    }
    const content = id + ':content';
    elements[content] = item;
    elements[id] = {
      type: 'Button',
      target: id,
      action,
      children: [content],
      styles: [['buttonStyle', 'plain']],
      ...(action.type === 'navigate' && env.host === 'widget' ? { destination: action.url } : {}),
    };
    return id;
  }

  function lowerTemplate(
    node: CustomSceneTemplate<WidgetAction>,
    id: string,
    extra: SceneStyle[],
  ): string {
    let item: SceneNode<WidgetAction>;
    switch (node.type) {
      case 'Row':
      case 'Column':
      case 'Box':
        item = {
          type: node.type,
          alignment: node.alignment,
          gap: node.gap ?? 0,
          children: node.children.map((child) => lowerTemplate(child, templateId(id), [])),
        };
        break;
      case 'Text':
        item = { type: 'Text', text: node.text, ...(node.role === undefined ? {} : { role: node.role }) };
        break;
      case 'Image':
        item = {
          type: 'Image',
          uri: node.uri,
          ...(node.bind === undefined ? {} : { bind: node.bind }),
        };
        break;
      case 'Icon': {
        const mapped = extensions?.icons?.[node.name];
        const fallback =
          node.fallback ?? (typeof mapped === 'string' && mapped.length > 0 ? mapped : undefined);
        item = {
          type: 'Icon',
          name: node.name,
          size: node.size,
          color: node.color,
          ...(fallback === undefined ? {} : { fallback }),
          ...(node.uri === undefined ? {} : { uri: node.uri }),
          ...(node.role === undefined ? {} : { role: node.role }),
        };
        break;
      }
      case 'Shape':
        item = { type: 'Shape', shape: node.shape };
        break;
      case 'Spacer':
        item = {
          type: 'Spacer',
          ...(node.minLength === undefined ? {} : { minLength: node.minLength }),
        };
        break;
      case 'Divider':
        item = { type: 'Divider' };
        break;
      case 'Progress':
        item = {
          type: 'Progress',
          value: Number.isFinite(node.value) ? Math.max(0, Math.min(1, node.value)) : 0,
          ...(node.color === undefined ? {} : { color: node.color }),
        };
        break;
      case 'Clock':
        item = { type: 'Clock' };
        break;
      case 'Timer':
        item = {
          type: 'Timer',
          to: node.to,
          ...(node.countsDown === undefined ? {} : { countsDown: node.countsDown }),
          ...(node.fallback === undefined ? {} : { fallback: node.fallback }),
        };
        break;
      case 'RelativeDate':
        item = {
          type: 'RelativeDate',
          date: node.date,
          ...(node.locale === undefined ? {} : { locale: node.locale }),
        };
        break;
    }
    item.styles = [...(node.styles ?? []), ...extra];
    if (node.accessibilityLabel) item.accessibilityLabel = node.accessibilityLabel;
    return emit(id, item, node.action);
  }

  function visit(node: WidgetNode): string[] {
    const { id, style: s, action } = node;
    if (node.visibleWhen && lookup(data, node.visibleWhen) !== true) return [];
    const styles = commonStyles(s, resolve);
    const align = s?.alignment ?? 'center';
    const horizontal = align === 'start' ? 'leading' : align === 'end' ? 'trailing' : 'center';
    const vertical = align === 'start' ? 'top' : align === 'end' ? 'bottom' : 'center';
    switch (node.type) {
      case 'column':
      case 'row':
      case 'stack':
        return [
          emit(
            id,
            {
              type: node.type === 'column' ? 'Column' : node.type === 'row' ? 'Row' : 'Box',
              alignment: node.type === 'row' ? vertical : horizontal,
              gap: Number(resolve(s?.gap ?? 0)),
              children: node.children.flatMap(visit),
              styles,
            },
            action,
          ),
        ];
      case 'text':
      case 'button': {
        const bound = node.type === 'text' && node.binding ? lookup(data, node.binding) : undefined;
        const fallback = node.type === 'text' ? (node.defaultValue ?? '') : '';
        const text =
          node.type === 'button'
            ? interpolate(node.label, data)
            : node.binding
              ? bound == null || typeof bound === 'object'
                ? fallback
                : String(bound)
              : interpolate(node.text ?? '', data, fallback);
        // Platforms apply the system text scale themselves; keep the authored
        // size fixed so preview and widget start from the same value.
        styles.unshift(
          ['font', { size: s?.fontSize ?? 14, weight: s?.fontWeight ?? 'regular' }],
          ['lines', s?.maxLines ?? 1],
        );
        if (s?.color) styles.splice(1, 0, ['fill', String(resolve(s.color))]);
        return [emit(id, { type: 'Text', text, styles }, action)];
      }
      case 'image':
        styles.unshift(['resizable'], ['fit', { contentMode: node.fit ?? 'fit' }], ['crop']);
        return [emit(id, { type: 'Image', uri: node.uri, styles }, action)];
      case 'icon': {
        const mapped = extensions?.icons?.[node.name];
        const fallback =
          (typeof mapped === 'string' && mapped.length > 0 ? mapped : undefined) ?? node.fallback;
        const props: JsonObject = {
          name: node.name,
          ...(node.size === undefined ? {} : { size: node.size }),
          ...(node.color === undefined ? {} : { color: String(resolve(node.color)) }),
          ...(fallback === undefined ? {} : { fallback }),
          ...(node.uri === undefined ? {} : { uri: node.uri }),
        };
        const override = node.uri
          ? undefined
          : extensions?.render?.('icon', {
              name: 'icon',
              props,
              data,
              environment: env,
            });
        if (override) {
          const rootId = action ? id + ':content' : id;
          lowerTemplate(override, rootId, styles);
          if (!action) return [rootId];
          elements[id] = {
            type: 'Button',
            target: id,
            action,
            children: [rootId],
            styles: [['buttonStyle', 'plain']],
            ...(action.type === 'navigate' && env.host === 'widget' ? { destination: action.url } : {}),
          };
          return [id];
        }
        return [
          emit(
            id,
            {
              type: 'Icon',
              name: node.name,
              size: node.size ?? 16,
              color: String(resolve(node.color ?? '#000000')),
              ...(fallback === undefined ? {} : { fallback }),
              ...(node.uri === undefined ? {} : { uri: node.uri }),
              styles,
            },
            action,
          ),
        ];
      }
      case 'custom': {
        const bound = node.binding ? lookup(data, node.binding) : undefined;
        const props: JsonObject = {
          ...(node.props ?? {}),
          ...(bound && typeof bound === 'object' && !Array.isArray(bound) ? (bound as JsonObject) : {}),
        };
        const rendered = extensions?.render?.(node.component, {
          name: node.component,
          props,
          data,
          environment: env,
        });
        if (!rendered) {
          return [emit(id, { type: 'Box', children: [], styles }, action)];
        }
        const rootId = action ? id + ':content' : id;
        lowerTemplate(rendered, rootId, styles);
        if (!action) return [rootId];
        elements[id] = {
          type: 'Button',
          target: id,
          action,
          children: [rootId],
          styles: [['buttonStyle', 'plain']],
          ...(action.type === 'navigate' && env.host === 'widget' ? { destination: action.url } : {}),
        };
        return [id];
      }
      case 'progress': {
        const value = node.binding ? lookup(data, node.binding) : node.value;
        return [
          emit(
            id,
            {
              type: 'Progress',
              value: typeof value === 'number' ? Math.max(0, Math.min(1, value)) : (node.defaultValue ?? 0),
              ...(s?.color === undefined ? {} : { color: String(resolve(s.color)) }),
              styles,
            },
            action,
          ),
        ];
      }
      case 'divider':
        return [emit(id, { type: 'Divider', styles }, action)];
      case 'spacer':
        return [emit(id, { type: 'Spacer', minLength: 0, styles }, action)];
      default:
        throw new Error('Unknown node');
    }
  }

  if (!visit(root).length) elements[root.id] = { type: 'Box', children: [] };
  return { version: 1, root: root.id, elements, background: '#00000000' };
}

export function normalizeDocument(
  document: WidgetDocument,
  data: JsonObject,
  env: RenderEnvironment,
  options?: ValidationOptions,
  extensions?: WidgetExtensions,
) {
  validateDocument(document, options);
  assertJson(data);
  if (!data || Array.isArray(data) || typeof data !== 'object') throw new Error('Expected data object');
  return lowerDocument(document, { ...document.initialData, ...data }, env, extensions);
}