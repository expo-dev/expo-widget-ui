import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { SceneStyle, WidgetSpec } from '../../core/scene';

export interface WebRenderOptions {
  locale?: string;
  appearance?: 'light' | 'dark';
  layoutDirection?: 'ltr' | 'rtl';
}

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const MONO_STACK = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

const WEB_SYMBOL_GLYPHS: Record<string, string> = {
  'pawprint.fill': '🐾',
  'heart.fill': '♥',
  'heart': '♡',
  sparkles: '✨',
  'star.fill': '★',
  star: '☆',
  'birthday.cake.fill': '🎂',
  'clock.fill': '🕒',
  calendar: '📅',
  'fork.knife': '🍴',
  'tennisball.fill': '🎾',
  'sun.max.fill': '☀',
  'sun.max': '☀',
  sun: '☀',
  'cloud.sun.fill': '⛅',
};

type Paint =
  | string
  | {
      type: 'linearGradient';
      colors: string[];
      startPoint: { x: number; y: number };
      endPoint: { x: number; y: number };
    };
type ShapeName = 'capsule' | 'circle' | 'rectangle' | 'roundedRectangle';

function cssColor(paint: Paint): string {
  if (typeof paint === 'string') return paint;
  return paint.colors[0] ?? 'transparent';
}

function cssBackground(paint: Paint): string {
  if (typeof paint === 'string') return paint;
  if (!paint.colors.length) return 'transparent';
  if (paint.colors.length === 1) return paint.colors[0];
  const dx = paint.endPoint.x - paint.startPoint.x;
  const dy = paint.endPoint.y - paint.startPoint.y;
  const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return `linear-gradient(${angle.toFixed(2)}deg, ${paint.colors.join(', ')})`;
}

function shapeRadius(shape?: ShapeName, cornerRadius?: number): string | number | undefined {
  if (!shape) return cornerRadius;
  if (shape === 'capsule') return '9999px';
  if (shape === 'circle') return '50%';
  if (shape === 'rectangle') return 0;
  return cornerRadius ?? 0;
}

function fontFamily(design?: 'rounded' | 'default' | 'serif' | 'monospaced'): string {
  if (design === 'rounded') {
    return 'ui-rounded, "SF Pro Rounded", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  }
  if (design === 'serif') return 'ui-serif, Georgia, "Times New Roman", serif';
  if (design === 'monospaced') return MONO_STACK;
  return FONT_STACK;
}

function fontWeight(weight: string): number {
  switch (weight) {
    case 'medium':
      return 500;
    case 'semibold':
      return 600;
    case 'bold':
      return 700;
    case 'heavy':
      return 800;
    case 'black':
      return 900;
    default:
      return 400;
  }
}

function frameAlign(alignment?: string): CSSProperties {
  const value = (alignment ?? 'center').toLowerCase();
  return {
    justifyContent: value.includes('leading')
      ? 'flex-start'
      : value.includes('trailing')
        ? 'flex-end'
        : 'center',
    alignItems: value.includes('top')
      ? 'flex-start'
      : value.includes('bottom')
        ? 'flex-end'
        : 'center',
  };
}

function rowAlign(alignment?: string): CSSProperties['alignItems'] {
  const value = alignment?.toLowerCase();
  if (value === 'top') return 'flex-start';
  if (value === 'bottom') return 'flex-end';
  if (value === 'firsttextbaseline' || value === 'lasttextbaseline') return 'baseline';
  return 'center';
}

function columnAlign(alignment?: string): CSSProperties['alignItems'] {
  const value = alignment?.toLowerCase();
  if (value === 'leading') return 'flex-start';
  if (value === 'trailing') return 'flex-end';
  return 'center';
}

function boxAlign(alignment?: string): { horizontal: string; vertical: string } {
  const value = (alignment ?? 'center').toLowerCase();
  return {
    horizontal: value.includes('leading')
      ? 'flex-start'
      : value.includes('trailing')
        ? 'flex-end'
        : 'center',
    vertical: value.includes('top')
      ? 'flex-start'
      : value.includes('bottom')
        ? 'flex-end'
        : 'center',
  };
}

function paddingStyle(
  inset: Partial<Record<'all' | 'horizontal' | 'vertical' | 'top' | 'bottom' | 'leading' | 'trailing', number>>,
  direction: 'ltr' | 'rtl',
): CSSProperties {
  const horizontal = inset.horizontal ?? inset.all ?? 0;
  const vertical = inset.vertical ?? inset.all ?? 0;
  const leading = inset.leading ?? horizontal;
  const trailing = inset.trailing ?? horizontal;
  const top = inset.top ?? vertical;
  const bottom = inset.bottom ?? vertical;
  if (!top && !bottom && !leading && !trailing) return {};
  return {
    paddingTop: top,
    paddingBottom: bottom,
    paddingLeft: direction === 'rtl' ? trailing : leading,
    paddingRight: direction === 'rtl' ? leading : trailing,
    boxSizing: 'border-box',
  };
}

function pad2(value: number) {
  return String(value).padStart(2, '0');
}

function formatTimer(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  return hours > 0 ? `${hours}:${pad2(minutes)}:${pad2(rest)}` : `${minutes}:${pad2(rest)}`;
}

function WebTimer({
  to,
  countsDown,
  fallback,
}: {
  to: string;
  countsDown?: boolean;
  fallback?: string;
}) {
  const target = Date.parse(to);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [startMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!Number.isFinite(target)) return <>{fallback ?? to}</>;
  const seconds =
    countsDown === false ? (nowMs - startMs) / 1000 : (target - nowMs) / 1000;
  return <>{formatTimer(seconds)}</>;
}

function relativeParts(seconds: number): [Intl.RelativeTimeFormatUnit, number] {
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
    ['second', 1],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size || unit === 'second') {
      return [unit, Math.round(seconds / size)];
    }
  }
  return ['second', Math.round(seconds)];
}

function WebRelativeDate({ date, locale }: { date: string; locale?: string }) {
  const target = Date.parse(date);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);
  if (!Number.isFinite(target)) return <>{date}</>;
  const [unit, value] = relativeParts((target - nowMs) / 1000);
  try {
    return <>{new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(value, unit)}</>;
  } catch {
    return <>{new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(value, unit)}</>;
  }
}

function formatClock(now: Date, locale?: string) {
  try {
    return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(now);
  } catch {
    return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  }
}

interface RenderContext {
  parentRow: boolean;
  direction: 'ltr' | 'rtl';
  appearance: 'light' | 'dark';
  locale?: string;
  canvas?: { width: number; height: number };
  lines?: number;
}

interface StylePlan {
  layers: CSSProperties[];
  frameIndex: number;
  fillWidth: boolean;
  fillHeight: boolean;
  resizable: boolean;
  contentMode: 'fill' | 'fit';
  lines?: number;
  fillColor?: string;
}

function planStyles(styles: SceneStyle[] | undefined, ctx: RenderContext): StylePlan {
  const plan: StylePlan = {
    layers: [],
    frameIndex: -1,
    fillWidth: false,
    fillHeight: false,
    resizable: false,
    contentMode: 'fit',
  };
  const push = (layer: CSSProperties, constrain = true) => {
    if (constrain) {
      layer.minWidth = 0;
      layer.minHeight = 0;
      if (layer.width === undefined && layer.maxWidth === undefined) layer.maxWidth = '100%';
      if (layer.height === undefined && layer.maxHeight === undefined) layer.maxHeight = '100%';
    }
    if (Object.keys(layer).length) plan.layers.push(layer);
  };
  for (const style of styles ?? []) {
    switch (style[0]) {
      case 'frame': {
        const f = style[1];
        const constrained =
          f.width != null || f.height != null || f.maxWidth != null || f.maxHeight != null;
        if (!constrained) break;
        const align = frameAlign(f.alignment);
        const fillWidth = f.maxWidth === 'fill';
        const fillHeight = f.maxHeight === 'fill';
        const content: CSSProperties = {
          display: 'flex',
          flexDirection: 'column',
          alignItems: fillWidth ? 'stretch' : align.justifyContent,
          justifyContent: align.alignItems,
          minWidth: 0,
          minHeight: 0,
          boxSizing: 'border-box',
        };
        if (fillWidth || f.width != null) content.width = '100%';
        else if (f.maxWidth != null) content.maxWidth = '100%';
        if (fillHeight || f.height != null) content.height = '100%';
        else if (f.maxHeight != null) content.maxHeight = '100%';
        push(content);

        const layer: CSSProperties = {
          display: 'flex',
          flexDirection: 'row',
          boxSizing: 'border-box',
          ...align,
        };
        if (typeof f.width === 'number') {
          layer.width = f.width;
          layer.flexShrink = 0;
        }
        if (fillWidth) {
          layer.width = '100%';
          layer.minWidth = 0;
        } else if (typeof f.maxWidth === 'number') {
          layer.maxWidth = f.maxWidth;
          layer.minWidth = 0;
        }
        if (typeof f.height === 'number') {
          layer.height = f.height;
          layer.flexShrink = 0;
        }
        if (fillHeight) {
          layer.height = '100%';
          layer.minHeight = 0;
        } else if (typeof f.maxHeight === 'number') {
          layer.maxHeight = f.maxHeight;
          layer.minHeight = 0;
        }
        plan.frameIndex = plan.layers.length;
        plan.fillWidth = fillWidth;
        plan.fillHeight = fillHeight;
        push(layer, false);
        break;
      }
      case 'relativeFrame': {
        const { axes, span, count } = style[1];
        if (count <= 0) break;
        const fraction = span / count;
        const size = ctx.canvas
          ? (axes === 'horizontal' ? ctx.canvas.width : ctx.canvas.height) * fraction
          : undefined;
        const layer: CSSProperties = { boxSizing: 'border-box', flexShrink: 0 };
        if (axes === 'horizontal') {
          layer.width = size ?? `${fraction * 100}%`;
          layer.minWidth = 0;
        } else {
          layer.height = size ?? `${fraction * 100}%`;
          layer.minHeight = 0;
        }
        push(layer);
        break;
      }
      case 'padding':
        push(paddingStyle(style[1], ctx.direction));
        break;
      case 'background': {
        const layer: CSSProperties = { background: cssBackground(style[1]) };
        const shape = style[2];
        const radius = shapeRadius(shape?.type, shape?.cornerRadius);
        if (radius !== undefined) layer.borderRadius = radius;
        push(layer);
        break;
      }
      case 'clip':
        push({ borderRadius: shapeRadius(style[1], style[2]) ?? 0, overflow: 'hidden' });
        break;
      case 'crop':
        push({ overflow: 'hidden' });
        break;
      case 'fit':
        plan.contentMode = style[1].contentMode;
        break;
      case 'resizable':
        plan.resizable = true;
        break;
      case 'font': {
        const f = style[1];
        push({
          fontSize: f.size,
          fontWeight: fontWeight(f.weight),
          fontFamily: fontFamily(f.design),
        });
        break;
      }
      case 'lines':
        plan.lines = style[1];
        break;
      case 'minScale':
        break;
      case 'textAlign':
        push({
          textAlign:
            style[1] === 'leading'
              ? ctx.direction === 'rtl'
                ? 'right'
                : 'left'
              : style[1] === 'trailing'
                ? ctx.direction === 'rtl'
                  ? 'left'
                  : 'right'
                : 'center',
        });
        break;
      case 'tabular':
        push({ fontVariantNumeric: 'tabular-nums' });
        break;
      case 'opacity':
        if (style[1] !== 1) push({ opacity: style[1] });
        break;
      case 'offset':
        if (style[1].x || style[1].y) {
          push({ transform: `translate(${style[1].x ?? 0}px, ${style[1].y ?? 0}px)` });
        }
        break;
      case 'rotate':
        if (style[1]) push({ transform: `rotate(${style[1]}deg)` });
        break;
      case 'shadow': {
        const s = style[1];
        push({
          boxShadow: `${s.x ?? 0}px ${s.y ?? 0}px ${s.radius}px ${s.color ?? 'rgba(0,0,0,0.35)'}`,
        });
        break;
      }
      case 'border': {
        const b = style[1];
        const width = b.style?.lineWidth ?? 1;
        const color = b.content === undefined ? '#000000' : cssColor(b.content);
        const layer: CSSProperties = {
          border: `${width}px ${b.style?.dash?.length ? 'dashed' : 'solid'} ${color}`,
          boxSizing: 'border-box',
        };
        const radius = shapeRadius(b.shape, b.cornerRadius);
        if (radius !== undefined) layer.borderRadius = radius;
        push(layer);
        break;
      }
      case 'fill': {
        const color = cssColor(style[1]);
        plan.fillColor = color;
        push({ color });
        break;
      }
      case 'symbolEffect':
      case 'contentTransition':
      case 'buttonStyle':
        break;
      default:
        break;
    }
  }
  return plan;
}

function applyFill(layers: CSSProperties[], plan: StylePlan, parentRow: boolean): CSSProperties[] {
  if (!plan.fillWidth && !plan.fillHeight) return layers;
  const result = layers.map((layer) => ({ ...layer }));
  const last = result.length - 1;
  if (last < 0) return result;
  const start = plan.frameIndex >= 0 ? plan.frameIndex : last;
  for (let index = start; index < last; index++) {
    if (plan.fillWidth) {
      result[index].width = '100%';
      result[index].minWidth = 0;
    }
    if (plan.fillHeight) {
      result[index].height = '100%';
      result[index].minHeight = 0;
    }
  }
  const outer = result[last];
  if (plan.fillWidth) {
    if (parentRow) {
      outer.flexGrow = 1;
      outer.flexBasis = 0;
      outer.minWidth = 0;
    } else {
      outer.alignSelf = 'stretch';
    }
  }
  if (plan.fillHeight) {
    if (parentRow) outer.alignSelf = 'stretch';
    else {
      outer.flexGrow = 1;
      outer.flexBasis = 0;
      outer.minHeight = 0;
    }
  }
  return result;
}

function wrapLayers(base: ReactNode, layers: CSSProperties[], id: string): ReactNode {
  let element = base;
  layers.forEach((style, index) => {
    element = (
      <div key={index === layers.length - 1 ? id : 'layer:' + index} style={style}>
        {element}
      </div>
    );
  });
  return element;
}

export function renderScene<A>(
  spec: WidgetSpec<A>,
  canvas?: { width: number; height: number },
  now: Date = new Date(),
  onAction?: (action: A, spec: WidgetSpec<A>) => void | Record<string, unknown>,
  options: WebRenderOptions = {},
): ReactNode {
  if (spec?.version !== 1 || !spec.elements || typeof spec.background !== 'string') return null;
  const appearance = options.appearance ?? 'light';
  const direction = options.layoutDirection === 'rtl' ? 'rtl' : 'ltr';
  const seen = new Set<string>();

  function render(id: string, depth: number, ctx: RenderContext): ReactNode {
    if (depth > 24 || seen.size >= 384 || seen.has(id) || !Object.hasOwn(spec.elements, id)) {
      throw new Error('Invalid widget scene tree');
    }
    seen.add(id);
    const node = spec.elements[id];
    const plan = planStyles(node.styles, ctx);
    const lines = plan.lines ?? ctx.lines;
    const childCtx: RenderContext = { ...ctx, lines };
    const layers = applyFill(plan.layers, plan, ctx.parentRow);

    const textStyle: CSSProperties = {
      margin: 0,
      padding: 0,
      minWidth: 0,
      maxWidth: '100%',
      boxSizing: 'border-box',
      overflowWrap: 'break-word',
    };
    if (lines === 1) {
      textStyle.whiteSpace = 'nowrap';
      textStyle.overflow = 'hidden';
      textStyle.textOverflow = 'ellipsis';
    } else if (lines !== undefined && lines > 1) {
      textStyle.display = '-webkit-box';
      textStyle.WebkitLineClamp = lines;
      textStyle.WebkitBoxOrient = 'vertical';
      textStyle.whiteSpace = 'pre-wrap';
      textStyle.overflow = 'hidden';
    } else {
      textStyle.whiteSpace = 'pre-wrap';
    }
    const textBase = (content: ReactNode) => (
      <div key={id} aria-label={node.accessibilityLabel} style={textStyle}>
        {content}
      </div>
    );

    let base: ReactNode = null;
    switch (node.type) {
      case 'Row':
      case 'Column': {
        const parentRow = node.type === 'Row';
        const children = node.children.map((child) =>
          render(child, depth + 1, { ...childCtx, parentRow }),
        );
        const style: CSSProperties = {
          display: 'flex',
          flexDirection: parentRow ? 'row' : 'column',
          alignItems: parentRow ? rowAlign(node.alignment) : columnAlign(node.alignment),
          justifyContent: 'flex-start',
          gap: node.gap ?? 0,
          minWidth: 0,
          minHeight: 0,
          boxSizing: 'border-box',
        };
        base = (
          <div key={id} aria-label={node.accessibilityLabel} style={style}>
            {children}
          </div>
        );
        break;
      }
      case 'Box': {
        const alignment = boxAlign(node.alignment);
        const children = node.children.map((child) => (
          <div
            key={'cell:' + child}
            style={{
              gridArea: '1 / 1',
              display: 'flex',
              flexDirection: 'column',
              alignItems: alignment.horizontal,
              justifyContent: alignment.vertical,
              minWidth: 0,
              minHeight: 0,
              boxSizing: 'border-box',
            }}
          >
            {render(child, depth + 1, { ...childCtx, parentRow: false })}
          </div>
        ));
        base = (
          <div
            key={id}
            aria-label={node.accessibilityLabel}
            style={{ display: 'grid', minWidth: 0, minHeight: 0, boxSizing: 'border-box' }}
          >
            {children}
          </div>
        );
        break;
      }
      case 'Button': {
        const content = (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minWidth: 0,
              minHeight: 0,
            }}
          >
            {node.children.map((child) =>
              render(child, depth + 1, { ...childCtx, parentRow: false }),
            )}
          </div>
        );
        const baseStyle: CSSProperties = {
          appearance: 'none',
          WebkitAppearance: 'none',
          background: 'transparent',
          border: 0,
          margin: 0,
          padding: 0,
          font: 'inherit',
          color: 'inherit',
          textAlign: 'inherit',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: 0,
          minHeight: 0,
          boxSizing: 'border-box',
          cursor: onAction ? 'pointer' : 'default',
        };
        if (node.destination) {
          base = (
            <a
              key={id}
              href={node.destination}
              aria-label={node.accessibilityLabel}
              style={{ ...baseStyle, textDecoration: 'none' }}
            >
              {content}
            </a>
          );
        } else {
          base = (
            <button
              key={id}
              type="button"
              aria-label={node.accessibilityLabel}
              style={baseStyle}
              onClick={onAction ? () => onAction(node.action, spec) : undefined}
            >
              {content}
            </button>
          );
        }
        break;
      }
      case 'Text':
        base = textBase(node.text);
        break;
      case 'Clock':
        base = textBase(formatClock(now, ctx.locale));
        break;
      case 'Timer':
        base = textBase(
          <WebTimer to={node.to} countsDown={node.countsDown} fallback={node.fallback} />,
        );
        break;
      case 'RelativeDate':
        base = textBase(
          <WebRelativeDate date={node.date} locale={node.locale ?? ctx.locale} />,
        );
        break;
      case 'Image': {
        if (!node.uri) {
          base = (
            <div
              key={id}
              aria-label={node.accessibilityLabel}
              style={{
                display: 'block',
                width: plan.resizable ? '100%' : undefined,
                height: plan.resizable ? '100%' : undefined,
                minWidth: 0,
                minHeight: 0,
                boxSizing: 'border-box',
              }}
            />
          );
          break;
        }
        const imageStyle: CSSProperties = plan.resizable
          ? {
              display: 'block',
              width: '100%',
              height: '100%',
              minWidth: 0,
              minHeight: 0,
              objectFit: plan.contentMode === 'fill' ? 'cover' : 'contain',
              objectPosition: 'center',
              boxSizing: 'border-box',
            }
          : { display: 'block', flexShrink: 0, boxSizing: 'border-box' };
        base = (
          <img
            key={id}
            src={node.uri}
            alt={node.accessibilityLabel ?? ''}
            draggable={false}
            style={imageStyle}
          />
        );
        break;
      }
      case 'Icon': {
        if (node.uri) {
          base = (
            <img
              key={id}
              src={node.uri}
              alt={node.accessibilityLabel ?? node.name}
              draggable={false}
              style={{
                display: 'block',
                width: node.size,
                height: node.size,
                objectFit: 'contain',
                flexShrink: 0,
                boxSizing: 'border-box',
              }}
            />
          );
          break;
        }
        const glyph = node.fallback ?? WEB_SYMBOL_GLYPHS[node.name] ?? '';
        base = (
          <span
            key={id}
            role={glyph ? 'img' : undefined}
            aria-label={node.accessibilityLabel ?? node.name}
            style={{
              display: 'inline-block',
              lineHeight: 1,
              fontSize: node.size,
              color: node.color,
              fontFamily: FONT_STACK,
              flexShrink: 0,
            }}
          >
            {glyph}
          </span>
        );
        break;
      }
      case 'Shape': {
        const style: CSSProperties = {
          display: 'block',
          width: '100%',
          height: '100%',
          minWidth: 10,
          minHeight: 10,
          background: 'currentColor',
          boxSizing: 'border-box',
        };
        if (node.shape === 'circle') style.borderRadius = '50%';
        base = <div key={id} aria-label={node.accessibilityLabel} style={style} />;
        break;
      }
      case 'Spacer': {
        const minLength = node.minLength ?? 0;
        base = (
          <div
            key={id}
            aria-label={node.accessibilityLabel}
            style={{
              flexGrow: 1,
              flexShrink: 1,
              flexBasis: 0,
              minWidth: ctx.parentRow ? minLength : 0,
              minHeight: ctx.parentRow ? 0 : minLength,
            }}
          />
        );
        break;
      }
      case 'Divider': {
        const color = ctx.appearance === 'dark' ? 'rgba(84,84,88,0.6)' : 'rgba(60,60,67,0.29)';
        const style: CSSProperties = ctx.parentRow
          ? { width: 1, minWidth: 1, alignSelf: 'stretch', background: color, flexShrink: 0 }
          : { height: 1, minHeight: 1, width: '100%', background: color, flexShrink: 0 };
        base = <div key={id} aria-label={node.accessibilityLabel} style={style} />;
        break;
      }
      case 'Progress': {
        const value = Math.max(0, Math.min(1, node.value));
        const color =
          node.color ?? plan.fillColor ?? (ctx.appearance === 'dark' ? '#0A84FF' : '#007AFF');
        const track = ctx.appearance === 'dark' ? 'rgba(120,120,128,0.4)' : 'rgba(120,120,128,0.24)';
        base = (
          <div
            key={id}
            role="progressbar"
            aria-label={node.accessibilityLabel}
            aria-valuemin={0}
            aria-valuemax={1}
            aria-valuenow={value}
            style={{
              display: 'block',
              width: '100%',
              height: 4,
              minWidth: 0,
              borderRadius: 2,
              background: track,
              overflow: 'hidden',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                width: `${value * 100}%`,
                height: '100%',
                borderRadius: 2,
                background: color,
              }}
            />
          </div>
        );
        break;
      }
      default:
        throw new Error('Unknown scene node');
    }
    return wrapLayers(base, layers, id);
  }

  try {
    const body = render(spec.root, 0, {
      parentRow: false,
      direction,
      appearance,
      locale: options.locale,
      canvas,
    });
    return seen.size === Object.keys(spec.elements).length ? body : null;
  } catch (error) {
    if (typeof console !== 'undefined') {
      console.warn('[expo-widget-ui] scene render failed', error);
    }
    return null;
  }
}


