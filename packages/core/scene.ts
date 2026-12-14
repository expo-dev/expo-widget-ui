import type { WidgetAction } from '../protocol/actions';

export type Placement =
  | 'center'
  | 'leading'
  | 'trailing'
  | 'top'
  | 'bottom'
  | 'topLeading'
  | 'topTrailing'
  | 'bottomLeading'
  | 'bottomTrailing';
export type Weight = 'regular' | 'medium' | 'semibold' | 'bold' | 'heavy' | 'black';
export type IconName =
  | 'pawprint.fill'
  | 'heart.fill'
  | 'sparkles'
  | 'star.fill'
  | 'birthday.cake.fill'
  | 'clock.fill'
  | 'calendar'
  | 'fork.knife'
  | 'tennisball.fill';

export type SymbolEffectStyle = {
  effect: 'pulse' | 'bounce' | 'variableColor' | 'wiggle';
  repeat?: 'continuous' | 'nonRepeating';
  speed?: number;
};

type Paint =
  | string
  | {
      type: 'linearGradient';
      colors: string[];
      startPoint: { x: number; y: number };
      endPoint: { x: number; y: number };
    };
type Shape = 'capsule' | 'circle' | 'rectangle' | 'roundedRectangle';
type BackgroundShape = { type: Shape; cornerRadius?: number };
type Inset = Partial<
  Record<'all' | 'horizontal' | 'vertical' | 'top' | 'bottom' | 'leading' | 'trailing', number>
>;
type Frame = {
  width?: number;
  height?: number;
  maxWidth?: number | 'fill';
  maxHeight?: number | 'fill';
  alignment?: Placement;
};

export type StyleArguments = {
  frame: [Frame];
  relativeFrame: [{ axes: 'horizontal' | 'vertical'; count: number; span: number }];
  padding: [Inset];
  fill: [Paint];
  background: [Paint, BackgroundShape?];
  clip: [Shape, number?];
  crop: [];
  fit: [{ contentMode: 'fill' | 'fit' }];
  resizable: [];
  font: [{ size: number; weight: Weight; design?: 'rounded' | 'default' | 'serif' | 'monospaced' }];
  lines: [number];
  minScale: [number];
  textAlign: ['leading' | 'center' | 'trailing'];
  tabular: [];
  opacity: [number];
  offset: [{ x?: number; y?: number }];
  rotate: [number];
  shadow: [{ radius: number; x?: number; y?: number; color?: string }];
  border: [
    {
      shape?: Shape;
      cornerRadius?: number;
      content?: Paint;
      style?: { lineWidth?: number; dash?: number[] };
    },
  ];
  symbolEffect: [SymbolEffectStyle];
  contentTransition: ['numericText' | 'opacity' | 'interpolate'];
  buttonStyle: ['automatic' | 'bordered' | 'borderless' | 'plain'];
};

/**
 * Ordered scene modifier tuples. Order matters, especially for frames and
 * image clipping.
 */
export type SceneStyle = {
  [K in keyof StyleArguments]: [K, ...StyleArguments[K]];
}[keyof StyleArguments];

/**
 * One element in a flattened scene. Container `children` hold IDs that index
 * into `WidgetSpec.elements`.
 */
export type SceneNode<A> = {
  styles?: SceneStyle[];
  accessibilityLabel?: string;
} & (
  | {
      type: 'Row' | 'Column' | 'Box';
      alignment?: Placement | 'firstTextBaseline' | 'lastTextBaseline';
      gap?: number;
      children: string[];
    }
  | { type: 'Text'; text: string; role?: string }
  | { type: 'Image'; uri: string; bind?: string }
  | {
      type: 'Icon';
      name: string;
      size: number;
      color: string;
      fallback?: string;
      uri?: string;
      role?: string;
    }
  | { type: 'Shape'; shape: 'circle' | 'rectangle' }
  | { type: 'Spacer'; minLength?: number }
  | { type: 'Divider' }
  | { type: 'Progress'; value: number; color?: string }
  | { type: 'Clock' }
  | { type: 'Timer'; to: string; countsDown?: boolean; fallback?: string }
  | { type: 'RelativeDate'; date: string; locale?: string }
  | { type: 'Button'; target: string; action: A; destination?: string; children: string[] }
);

export type SceneTemplateBase<A> = {
  styles?: SceneStyle[];
  accessibilityLabel?: string;
  action?: A;
};

/**
 * ID-less scene input returned by custom component renderers. The lowerer
 * assigns element IDs, applies the node's style/action wrapper and flattens it
 * into the same WidgetSpec used by built-in protocol nodes.
 */
export type CustomSceneTemplate<A = WidgetAction> = SceneTemplateBase<A> &
  (
    | {
        type: 'Row' | 'Column' | 'Box';
        alignment?: Placement | 'firstTextBaseline' | 'lastTextBaseline';
        gap?: number;
        children: CustomSceneTemplate<A>[];
      }
    | { type: 'Text'; text: string; role?: string }
    | { type: 'Image'; uri: string; bind?: string }
    | {
        type: 'Icon';
        name: string;
        size: number;
        color: string;
        fallback?: string;
        uri?: string;
        role?: string;
      }
    | { type: 'Shape'; shape: 'circle' | 'rectangle' }
    | { type: 'Spacer'; minLength?: number }
    | { type: 'Divider' }
    | { type: 'Progress'; value: number; color?: string }
    | { type: 'Clock' }
    | { type: 'Timer'; to: string; countsDown?: boolean; fallback?: string }
    | { type: 'RelativeDate'; date: string; locale?: string }
  );

/**
 * Fully lowered, serializable scene consumed by `SceneView` and `renderScene`.
 * The same shape is published to the isolated widget entry.
 */
export interface WidgetSpec<A> {
  version: 1;
  background: string;
  root: string;
  elements: Record<string, SceneNode<A>>;
}

/** Public alias for a renderable widget scene. */
export type WidgetScene<A = WidgetAction> = WidgetSpec<A>;

/** Create a typed scene style tuple, e.g. `style('padding')({ all: 8 })`. */
export function style<K extends keyof StyleArguments>(kind: K) {
  return (...args: StyleArguments[K]): [K, ...StyleArguments[K]] => [kind, ...args];
}
