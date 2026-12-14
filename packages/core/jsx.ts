import { Children, Fragment, isValidElement, type ReactNode } from 'react';

import type { WidgetAction } from '../protocol/actions';
import type { ElementProps } from './template';
import type { SceneNode, WidgetScene, WidgetSpec } from './scene';

export * from './template';

/**
 * Build a serializable `WidgetScene` from trusted JSX.
 *
 * This is the recommended authoring API for the default TSX route. Rebuild the
 * scene whenever data changes, then republish it.
 *
 * @example
 * ```tsx
 * const scene = createScene(
 *   <Scene.Column spacing={4}>
 *     <Scene.Text>Hello</Scene.Text>
 *   </Scene.Column>,
 *   { background: '#FFFFFF' },
 * );
 * ```
 */
export function createScene<A extends object = WidgetAction>(
  body: ReactNode,
  options: { background?: string } = {},
): WidgetScene<A> {
  return createSpec<A>(options.background ?? '#00000000', body);
}

/**
 * Build a `WidgetSpec` scene with the background passed positionally.
 *
 * Prefer {@link createScene}; `createSpec` remains available for callers that
 * already pass an explicit background string.
 *
 * @example
 * ```tsx
 * const scene = createSpec('#FFFFFF', <Scene.Text>Hello</Scene.Text>);
 * ```
 */
export function createSpec<A extends object = object>(
  background: string,
  body: ReactNode,
): WidgetSpec<A> {
  const elements: Record<string, SceneNode<A>> = {};
  let nextId = 0;

  function visit(children: ReactNode): string[] {
    return Children.toArray(children).flatMap((child) => {
      if (!isValidElement<ElementProps>(child)) {
        // React renders numeric/string operands left by conditional expressions as text.
        return typeof child === 'string' && child.length > 0
          ? [add({ type: 'Text', text: child })]
          : typeof child === 'number'
            ? [add({ type: 'Text', text: String(child) })]
            : [];
      }
      const { props } = child;
      if (child.type === Fragment) return visit(props.children);
      const kind = (child.type as { kind?: string }).kind;
      const styles = props.modifiers?.length ? { styles: props.modifiers } : {};
      switch (kind) {
        case 'Row':
        case 'Column':
        case 'Box':
          return [
            add({
              type: kind,
              ...(props.alignment === undefined ? {} : { alignment: props.alignment }),
              ...(props.spacing === undefined ? {} : { gap: props.spacing }),
              children: visit(props.children),
              ...styles,
            }),
          ];
        case 'Text':
          return [
            add(
              props.live
                ? { type: 'Clock', ...styles }
                : {
                    type: 'Text',
                    text: Children.toArray(props.children).join(''),
                    ...(props.role === undefined ? {} : { role: props.role }),
                    ...styles,
                  },
            ),
          ];
        case 'Timer':
          return [
            add({
              type: 'Timer',
              to: props.to,
              ...(props.countsDown === undefined ? {} : { countsDown: props.countsDown }),
              ...(props.fallback === undefined ? {} : { fallback: props.fallback }),
              ...styles,
            }),
          ];
        case 'RelativeDate':
          return [
            add({
              type: 'RelativeDate',
              date: props.date,
              ...(props.locale === undefined ? {} : { locale: props.locale }),
              ...styles,
            }),
          ];
        case 'Button':
          return [
            add({
              type: 'Button',
              target: props.target,
              action: props.action as A,
              children: visit(props.children),
              ...styles,
            }),
          ];
        case 'Pressable': {
          const target = 'pressable-' + nextId;
          const childIds = visit(props.children);
          return [
            add({
              type: 'Button',
              target,
              action: props.action as A,
              children: childIds,
              ...styles,
            }),
          ];
        }
        case 'Image':
          return [
            add(
              props.systemName
                ? {
                    type: 'Icon',
                    name: props.systemName,
                    size: props.size ?? 16,
                    color: props.color ?? '#000000',
                    ...(props.fallback === undefined ? {} : { fallback: props.fallback }),
                    ...(props.role === undefined ? {} : { role: props.role }),
                    ...styles,
                  }
                : {
                    type: 'Image',
                    uri: props.uiImage ?? '',
                    ...(props.bind === undefined ? {} : { bind: props.bind }),
                    ...(props.role === undefined ? {} : { role: props.role }),
                    ...styles,
                  },
            ),
          ];
        case 'Icon':
          return [
            add({
              type: 'Icon',
              name: props.name,
              size: props.size ?? 16,
              color: props.color ?? '#000000',
              ...(props.fallback === undefined ? {} : { fallback: props.fallback }),
              ...(props.uri === undefined ? {} : { uri: props.uri }),
              ...(props.role === undefined ? {} : { role: props.role }),
              ...styles,
            }),
          ];
        case 'Circle':
        case 'Rectangle':
          return [add({ type: 'Shape', shape: kind === 'Circle' ? 'circle' : 'rectangle', ...styles })];
        case 'Spacer':
          return [
            add({
              type: 'Spacer',
              ...(props.minLength === undefined ? {} : { minLength: props.minLength }),
              ...styles,
            }),
          ];
        case 'Progress':
          return [
            add({
              type: 'Progress',
              value: props.value,
              ...(props.color === undefined ? {} : { color: props.color }),
              ...styles,
            }),
          ];
        case 'Divider':
          return [add({ type: 'Divider', ...styles })];
        default:
          throw new Error(`Unknown widget scene element: ${kind}`);
      }
    });
  }

  function add(node: SceneNode<A>): string {
    const id = String(nextId++);
    elements[id] = node;
    return id;
  }

  const children = visit(body);
  const root = children.length === 1 ? children[0] : add({ type: 'Box', children });
  return { version: 1, background, root, elements };
}