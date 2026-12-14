/**
 * Scene primitives (`Scene.*`) and the React-free JSX-to-template runtime used
 * by custom component renderers and inlined widget entries.
 */
import type { ReactNode } from 'react';
import type { WidgetAction } from '../protocol/actions';
import type {
  CustomSceneTemplate,
  IconName,
  Placement,
  SceneStyle,
  StyleArguments,
} from './scene';

export interface LayoutProps {
  modifiers?: SceneStyle[];
  children?: ReactNode;
}
export interface StackProps extends LayoutProps {
  alignment?: Placement | 'firstTextBaseline' | 'lastTextBaseline';
  spacing?: number;
}
export type IconNameInput = IconName | (string & {});
export interface ImageProps extends LayoutProps {
  uiImage?: string;
  systemName?: IconNameInput;
  size?: number;
  color?: string;
  fallback?: string;
}
export interface IconProps extends LayoutProps {
  name: IconNameInput;
  size?: number;
  color?: string;
  fallback?: string;
  uri?: string;
}
export interface TextProps extends LayoutProps {
  live?: boolean;
}
export interface TimerProps extends LayoutProps {
  to: string;
  countsDown?: boolean;
  fallback?: string;
}
export interface RelativeDateProps extends LayoutProps {
  date: string;
  locale?: string;
}
export interface ButtonProps extends LayoutProps {
  target: string;
  action: object;
}
export interface PressableProps extends LayoutProps {
  action: WidgetAction;
}
export interface SpacerProps extends LayoutProps {
  minLength?: number;
}
export interface ProgressProps extends LayoutProps {
  value: number;
  color?: string;
}
export type ElementProps = StackProps &
  ImageProps &
  IconProps &
  TextProps &
  SpacerProps &
  ProgressProps &
  TimerProps &
  RelativeDateProps &
  ButtonProps &
  PressableProps;

// These elements are typed scene input and are never mounted.
function element<P extends LayoutProps>(kind: string) {
  return Object.assign((_props: P) => null, { kind });
}

export const Row = element<StackProps>('Row');
export const Column = element<StackProps>('Column');
export const Box = element<StackProps>('Box');
export const Text = element<TextProps>('Text');
export const Image = element<ImageProps>('Image');
export const Icon = element<IconProps>('Icon');
export const Spacer = element<SpacerProps>('Spacer');
export const Progress = element<ProgressProps>('Progress');
export const Divider = element<LayoutProps>('Divider');
export const Circle = element<LayoutProps>('Circle');
export const Rectangle = element<LayoutProps>('Rectangle');
export const Timer = element<TimerProps>('Timer');
export const RelativeDate = element<RelativeDateProps>('RelativeDate');
export function sceneButton<A extends object>() {
  return element<Omit<ButtonProps, 'action'> & { action: A }>('Button');
}
export const Button = sceneButton<object>();
export const Pressable = element<PressableProps>('Pressable');

function style<K extends keyof StyleArguments>(kind: K) {
  return (...args: StyleArguments[K]): [K, ...StyleArguments[K]] => [kind, ...args];
}

export const aspectRatio = style('fit');
export const background = style('background');
export const clipShape = style('clip');
export const clipped = style('crop');
export const containerRelativeFrame = style('relativeFrame');
export const font = style('font');
export const foregroundStyle = style('fill');
export const frame = style('frame');
export const lineLimit = style('lines');
export const minimumScaleFactor = style('minScale');
export const monospacedDigit = style('tabular');
export const multilineTextAlignment = style('textAlign');
export const offset = style('offset');
export const opacity = style('opacity');
export const padding = style('padding');
export const resizable = style('resizable');
export const rotationEffect = style('rotate');
export const shadow = style('shadow');
export const strokeBorder = style('border');
export const symbolEffect = style('symbolEffect');
export const contentTransition = style('contentTransition');
export const buttonStyle = style('buttonStyle');
export const shapes = {
  capsule: () => ({ type: 'capsule' as const }),
  circle: () => ({ type: 'circle' as const }),
  rectangle: () => ({ type: 'rectangle' as const }),
  roundedRectangle: ({ cornerRadius }: { cornerRadius: number }) => ({
    type: 'roundedRectangle' as const,
    cornerRadius,
  }),
};

type ElementType = { kind?: string } | symbol | string | ((props: ElementProps) => ReactNode);
type TemplateElement = {
  type: ElementType;
  props: ElementProps;
};

function isElement(value: unknown): value is TemplateElement {
  return (
    !!value &&
    typeof value === 'object' &&
    'type' in value &&
    'props' in value &&
    !!(value as { props?: unknown }).props
  );
}

function isFragmentType(type: unknown): boolean {
  return typeof type === 'symbol' || type === 'react.fragment';
}

function componentName(type: unknown): string {
  if (typeof type === 'function') {
    const fn = type as { displayName?: string; name?: string };
    return fn.displayName || fn.name || 'anonymous';
  }
  if (typeof type === 'string') return type;
  if (typeof type === 'symbol') return type.description ?? 'Fragment';
  if (type && typeof type === 'object') {
    const named = type as { displayName?: string; type?: unknown };
    if (typeof named.displayName === 'string') return named.displayName;
    if (named.type !== undefined) return componentName(named.type);
  }
  return String(type);
}

function flattenChildren(children: unknown): unknown[] {
  if (Array.isArray(children)) return children.flatMap(flattenChildren);
  if (children === null || children === undefined || typeof children === 'boolean') return [];
  return [children];
}

function textContent(children: unknown): string {
  if (children === null || children === undefined || typeof children === 'boolean') return '';
  if (typeof children === 'string') return children;
  if (typeof children === 'number') return String(children);
  if (Array.isArray(children)) return children.map(textContent).join('');
  if (isElement(children) && isFragmentType(children.type))
    return textContent(children.props.children);
  throw new Error('Unsupported child inside widget Text');
}

/**
 * Convert JSX primitives into an ID-less `CustomSceneTemplate`.
 *
 * Used by a custom component renderer:
 *
 * @example
 * ```tsx
 * const { Row, Text } = Scene;
 * return createTemplate(<Row spacing={4}><Text>Hello</Text></Row>);
 * ```
 *
 * The runtime is React-free (aside from types), so the generator can inline it
 * into isolated widget entries.
 */
export function createTemplate(body: ReactNode): CustomSceneTemplate<WidgetAction> | null {
  function pressable(
    action: WidgetAction,
    props: ElementProps,
  ): CustomSceneTemplate<WidgetAction>[] {
    const children = visit(props.children);
    if (children.length === 1) {
      const child = children[0];
      return [
        {
          ...child,
          action,
          styles: [...(child.styles ?? []), ...(props.modifiers ?? [])],
        } as CustomSceneTemplate<WidgetAction>,
      ];
    }
    return [
      {
        type: 'Column',
        action,
        children,
        ...(props.modifiers?.length ? { styles: props.modifiers } : {}),
      },
    ];
  }

  function visit(children: unknown): CustomSceneTemplate<WidgetAction>[] {
    return flattenChildren(children).flatMap((child) => {
      if (typeof child === 'string' && child.length > 0)
        return [{ type: 'Text' as const, text: child }];
      if (typeof child === 'number') return [{ type: 'Text' as const, text: String(child) }];
      if (!isElement(child)) return [];
      const { props } = child;
      const type = child.type;
      const kind =
        typeof type === 'object' || typeof type === 'function'
          ? (type as { kind?: string }).kind
          : undefined;
      const styles = props.modifiers?.length ? { styles: props.modifiers } : {};
      if (!kind) {
        if (isFragmentType(type)) return visit(props.children);
        if (typeof type === 'function') {
          const component = type as (input: ElementProps) => ReactNode;
          if ((component as { prototype?: { isReactComponent?: unknown } }).prototype?.isReactComponent)
            throw new Error('Class components are not supported in widget templates');
          return visit(component(props));
        }
        throw new Error('Unknown widget scene element: ' + componentName(type));
      }
      switch (kind) {
        case 'Row':
        case 'Column':
        case 'Box':
          return [
            {
              type: kind,
              ...(props.alignment === undefined ? {} : { alignment: props.alignment }),
              ...(props.spacing === undefined ? {} : { gap: props.spacing }),
              children: visit(props.children),
              ...styles,
            },
          ];
        case 'Text':
          return [
            props.live
              ? { type: 'Clock', ...styles }
              : {
                  type: 'Text',
                  text: textContent(props.children),
                  ...styles,
                },
          ];
        case 'Icon':
          return [
            {
              type: 'Icon',
              name: props.name,
              size: props.size ?? 16,
              color: props.color ?? '#000000',
              ...(props.fallback === undefined ? {} : { fallback: props.fallback }),
              ...(props.uri === undefined ? {} : { uri: props.uri }),
              ...styles,
            },
          ];
        case 'Image':
          return [
            props.systemName
              ? {
                  type: 'Icon',
                  name: props.systemName,
                  size: props.size ?? 16,
                  color: props.color ?? '#000000',
                  ...(props.fallback === undefined ? {} : { fallback: props.fallback }),
                  ...styles,
                }
              : {
                  type: 'Image',
                  uri: props.uiImage ?? '',
                  ...styles,
                },
          ];
        case 'Button':
          return pressable(props.action as WidgetAction, props);
        case 'Pressable':
          return pressable(props.action, props);
        case 'Timer':
          return [
            {
              type: 'Timer',
              to: props.to,
              ...(props.countsDown === undefined ? {} : { countsDown: props.countsDown }),
              ...(props.fallback === undefined ? {} : { fallback: props.fallback }),
              ...styles,
            },
          ];
        case 'RelativeDate':
          return [
            {
              type: 'RelativeDate',
              date: props.date,
              ...(props.locale === undefined ? {} : { locale: props.locale }),
              ...styles,
            },
          ];
        case 'Circle':
        case 'Rectangle':
          return [{ type: 'Shape', shape: kind === 'Circle' ? 'circle' : 'rectangle', ...styles }];
        case 'Spacer':
          return [
            {
              type: 'Spacer',
              ...(props.minLength === undefined ? {} : { minLength: props.minLength }),
              ...styles,
            },
          ];
        case 'Progress':
          return [
            {
              type: 'Progress',
              value: props.value,
              ...(props.color === undefined ? {} : { color: props.color }),
              ...styles,
            },
          ];
        case 'Divider':
          return [{ type: 'Divider', ...styles }];
        default:
          throw new Error(`Unknown widget scene element: ${kind}`);
      }
    });
  }

  const nodes = visit(body);
  if (!nodes.length) return null;
  return nodes.length === 1 ? nodes[0] : { type: 'Box', children: nodes };
}

/**
 * Namespace for JSX scene elements and style helpers.
 *
 * Use `Scene.Text`, `Scene.Row`, `Scene.padding`, etc. in extension modules so
 * imported native renderer names (`Text`, `Image`, `frame`) cannot collide.
 *
 * @example
 * ```tsx
 * const { Column, Text, padding } = Scene;
 * <Column modifiers={[padding({ all: 8 })]}><Text>Hello</Text></Column>
 * ```
 */
export const Scene = {
  Row,
  Column,
  Box,
  Text,
  Image,
  Icon,
  Spacer,
  Progress,
  Divider,
  Circle,
  Rectangle,
  Timer,
  RelativeDate,
  Button,
  Pressable,
  aspectRatio,
  background,
  clipShape,
  clipped,
  containerRelativeFrame,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  multilineTextAlignment,
  offset,
  opacity,
  padding,
  resizable,
  rotationEffect,
  shadow,
  strokeBorder,
  symbolEffect,
  contentTransition,
  buttonStyle,
  shapes,
};