import type { JSX } from 'react';
import {
  Box,
  Button,
  Column,
  Image,
  LinearProgressIndicator,
  Row,
  Spacer,
  Text,
} from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxHeight,
  fillMaxWidth,
  height,
  padding,
  width,
} from '@expo/ui/jetpack-compose/modifiers';
import type { SceneStyle, WidgetSpec } from '../../core/scene';

// This file also runs in the Glance bundle. Only use modifiers handled by ExpoWidgetEmittableTree.
export function renderScene<A>(
  spec: WidgetSpec<A>,
  canvas?: { width: number; height: number },
  now = new Date(),
  onAction?: (action: A, spec: WidgetSpec<A>) => void | Record<string, unknown>,
  round: typeof cornerRadius = cornerRadius,
): JSX.Element | null {
  const seen = new Set<string>();
  function render(id: string, depth: number, row = false, inheritedAlpha = 1): JSX.Element {
    if (depth > 24 || seen.size >= 384 || seen.has(id) || !Object.hasOwn(spec.elements, id)) {
      throw new Error('Invalid widget scene tree');
    }
    seen.add(id);
    const node = spec.elements[id];
    const modifiers: ReturnType<typeof width>[] = [];
    let color: string | undefined;
    let fontSize: number | undefined;
    let fontWeight: 'normal' | 'bold' | undefined;
    let maxLines: number | undefined;
    let textAlign: 'start' | 'center' | 'end' | undefined;
    let crop = false;
    let alpha = inheritedAlpha;
    // SwiftUI frames center their contents by default. Compose size modifiers
    // constrain the child itself, so preserve placement separately.
    let horizontal: 'start' | 'center' | 'end' | undefined;
    let vertical: 'top' | 'center' | 'bottom' | undefined;
    let frameAlignment: string | undefined;
    let frameConstrained = false;
    function applyAlpha(value: string, factor: number) {
      if (factor >= 1) return value;
      const color = value.trim();
      if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color)) return value;
      const source = color.length === 9 ? parseInt(color.slice(7), 16) : 255;
      const next = Math.max(0, Math.min(255, Math.round(source * factor)));
      return color.slice(0, 7) + next.toString(16).padStart(2, '0');
    }
    function solid(paint: Extract<SceneStyle, ['fill', unknown]>[1]) {
      if (typeof paint === 'string') return paint;
      // A scrim with a transparent stop needs to keep the underlying photo visible.
      const first = paint.colors[0] ?? '#00000000';
      return paint.colors.some((value) => value.endsWith('00') && value.length === 9)
        ? first.slice(0, 7) + '73'
        : first;
    }
    // Compose wraps from outside in. Extended JSX scenes use conservative
    // static equivalents for SwiftUI decorations without a Glance primitive.
    function apply(style: SceneStyle) {
      switch (style[0]) {
        case 'frame': {
          const f = style[1];
          const constrained =
            f.width != null || f.maxWidth != null || f.height != null || f.maxHeight != null;
          if (constrained) {
            frameConstrained = true;
            if (frameAlignment === undefined && f.alignment !== undefined) frameAlignment = f.alignment;
          }
          const align = f.alignment?.toLowerCase() ?? 'center';
          if (f.width != null || f.maxWidth != null) {
            horizontal = align.includes('leading')
              ? 'start'
              : align.includes('trailing')
                ? 'end'
                : 'center';
          }
          if (f.height != null || f.maxHeight != null) {
            vertical = align.includes('top') ? 'top' : align.includes('bottom') ? 'bottom' : 'center';
          }
          if (f.width != null) modifiers.push(width(f.width));
          else if (f.maxWidth === 'fill') modifiers.push(fillMaxWidth());
          else if (typeof f.maxWidth === 'number') modifiers.push(width(f.maxWidth));
          if (f.height != null) modifiers.push(height(f.height));
          else if (f.maxHeight === 'fill') modifiers.push(fillMaxHeight());
          else if (typeof f.maxHeight === 'number') modifiers.push(height(f.maxHeight));
          break;
        }
        case 'relativeFrame': {
          const f = style[1];
          const fraction = f.span / f.count;
          if (f.axes === 'horizontal')
            modifiers.push(canvas ? width(canvas.width * fraction) : fillMaxWidth());
          else modifiers.push(canvas ? height(canvas.height * fraction) : fillMaxHeight());
          break;
        }
        case 'padding': {
          const p = style[1];
          const x = p.horizontal ?? p.all ?? 0;
          const y = p.vertical ?? p.all ?? 0;
          modifiers.push(padding(p.leading ?? x, p.top ?? y, p.trailing ?? x, p.bottom ?? y));
          break;
        }
        case 'background': {
          const shape = style[2];
          if (shape) {
            const radius =
              shape.type === 'rectangle'
                ? 0
                : shape.type === 'roundedRectangle'
                  ? (shape.cornerRadius ?? 0)
                  : 100;
            modifiers.push(round(radius));
          }
          modifiers.push(background(applyAlpha(solid(style[1]), alpha)));
          break;
        }
        case 'clip':
          modifiers.push(round(style[2] ?? (style[1] === 'rectangle' ? 0 : 100)));
          break;
        case 'fill':
          color = solid(style[1]);
          break;
        case 'font':
          fontSize = style[1].size;
          // Glance supports two weights. Mirror them in the Compose preview.
          fontWeight = ['regular', 'medium'].includes(style[1].weight) ? 'normal' : 'bold';
          break;
        case 'lines':
          maxLines = style[1];
          break;
        case 'textAlign':
          textAlign = style[1] === 'leading' ? 'start' : style[1] === 'trailing' ? 'end' : 'center';
          break;
        case 'fit':
          crop = style[1].contentMode === 'fill';
          break;
      }
    }
    for (const style of node.styles ?? []) {
      if (style[0] === 'opacity' && Number.isFinite(style[1])) alpha *= style[1];
    }
    alpha = Math.max(0, Math.min(1, alpha));
    if (alpha <= 0) return <Spacer key={id} modifiers={[width(0), height(0)]} />;
    node.styles?.slice().reverse().forEach(apply);
    switch (node.type) {
      case 'Column':
      case 'Row':
      case 'Box': {
        const gap = node.gap ?? 0;
        // Glance has no weight modifier. With flexible spacers on either end
        // we can express the same placement using the stack arrangement.
        function flexible(child: string) {
          const item = spec.elements[child];
          return item?.type === 'Spacer' && !item.styles?.length && !item.minLength;
        }
        const leading = flexible(node.children[0]);
        const trailing = flexible(node.children[node.children.length - 1]);
        const innerSpacer = node.children.slice(1, -1).some(flexible);
        const children: JSX.Element[] = [];
        node.children.forEach((child, index) => {
          if (gap > 0 && index > 0 && node.type !== 'Box') {
            children.push(
              <Spacer
                key={'gap:' + index}
                modifiers={[node.type === 'Row' ? width(gap) : height(gap)]}
              />,
            );
          }
          children.push(render(child, depth + 1, node.type === 'Row', alpha));
        });
        const a = node.alignment;
        const placements = {
          leading: 'centerStart',
          trailing: 'centerEnd',
          top: 'topCenter',
          bottom: 'bottomCenter',
          center: 'center',
          topLeading: 'topStart',
          topTrailing: 'topEnd',
          bottomLeading: 'bottomStart',
          bottomTrailing: 'bottomEnd',
          firstTextBaseline: 'center',
          lastTextBaseline: 'center',
        } as const;
        const wrapFrame = frameAlignment !== undefined && frameConstrained;
        const innerKey = wrapFrame ? id + ':inner' : id;
        const innerModifiers = wrapFrame ? [] : modifiers;
        let element: JSX.Element;
        if (node.type === 'Row') {
          element = (
            <Row
              key={innerKey}
              modifiers={innerModifiers}
              horizontalArrangement={
                leading
                  ? trailing
                    ? 'center'
                    : 'end'
                  : trailing && !innerSpacer
                    ? 'start'
                    : (horizontal ?? 'start')
              }
              verticalAlignment={a === 'top' || a === 'bottom' ? a : 'center'}
            >
              {children}
            </Row>
          );
        } else if (node.type === 'Column') {
          element = (
            <Column
              key={innerKey}
              modifiers={innerModifiers}
              verticalArrangement={
                leading
                  ? trailing
                    ? 'center'
                    : 'bottom'
                  : trailing && !innerSpacer
                    ? 'top'
                    : (vertical ?? 'top')
              }
              horizontalAlignment={a === 'leading' ? 'start' : a === 'trailing' ? 'end' : 'center'}
            >
              {children}
            </Column>
          );
        } else {
          element = (
            <Box
              key={innerKey}
              modifiers={innerModifiers}
              contentAlignment={placements[a ?? 'center']}
            >
              {children}
            </Box>
          );
        }
        if (!wrapFrame) return element;
        return (
          <Box
            key={id}
            modifiers={modifiers}
            contentAlignment={
              placements[frameAlignment as keyof typeof placements] ?? 'center'
            }
          >
            {element}
          </Box>
        );
      }
      case 'Button':
        return (
          <Button
            key={id}
            {...{ target: node.target }}
            modifiers={modifiers}
            onClick={() => onAction?.(node.action, spec)}
            colors={{ containerColor: '#00000000' }}
            contentPadding={{ start: 0, top: 0, bottom: 0, end: 0 }}
          >
            <Box contentAlignment="center">
              {node.children.map((child) => render(child, depth + 1, false, alpha))}
            </Box>
          </Button>
        );
      case 'Text':
      case 'Clock':
      case 'Timer':
      case 'RelativeDate': {
        const text =
          node.type === 'Text'
            ? node.text
            : node.type === 'Clock'
              ? String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0')
              : node.type === 'Timer'
                ? (node.fallback ?? node.to)
                : node.date;
        const label = (
          <Text
            key={id}
            modifiers={vertical ? [] : modifiers}
            color={color === undefined ? undefined : applyAlpha(color, alpha)}
            style={{ fontSize, fontWeight, textAlign: textAlign ?? horizontal }}
            maxLines={maxLines}
            overflow="ellipsis"
          >
            {text}
          </Text>
        );
        if (!vertical) return label;
        const placement = {
          top: { start: 'topStart', center: 'topCenter', end: 'topEnd' },
          center: { start: 'centerStart', center: 'center', end: 'centerEnd' },
          bottom: { start: 'bottomStart', center: 'bottomCenter', end: 'bottomEnd' },
        } as const;
        return (
          <Box
            key={id}
            modifiers={modifiers}
            contentAlignment={placement[vertical][horizontal ?? 'center']}
          >
            {label}
          </Box>
        );
      }
      case 'Image':
        return (
          <Image
            key={id}
            source={{ uri: node.uri }}
            contentScale={crop ? 'crop' : 'fit'}
            contentDescription={node.accessibilityLabel}
            alpha={alpha}
            modifiers={modifiers}
          />
        );
      case 'Spacer': {
        // Glance has no weighted spacers. Keep an unstyled spacer visible as a
        // minimum gap instead of collapsing it to zero width/height.
        const minLength = node.minLength && node.minLength > 0 ? node.minLength : 6;
        return (
          <Spacer
            key={id}
            modifiers={
              modifiers.length ? modifiers : [row ? width(minLength) : height(minLength)]
            }
          />
        );
      }
      case 'Progress':
        return (
          <LinearProgressIndicator
            key={id}
            modifiers={modifiers}
            progress={node.value}
            color={node.color === undefined ? undefined : applyAlpha(node.color, alpha)}
          />
        );
      case 'Divider':
        return (
          <Box
            key={id}
            modifiers={[
              ...modifiers,
              ...(row ? [width(1), fillMaxHeight()] : [height(1), fillMaxWidth()]),
              background(applyAlpha('#80808080', alpha)),
            ]}
          />
        );
      case 'Shape':
        // Empty Compose boxes otherwise measure zero: photos lose their
        // placeholder color, captions lose contrast and avatar rings disappear.
        if (
          !node.styles?.some(
            (s) =>
              (s[0] === 'frame' && (s[1].width != null || s[1].maxWidth != null)) ||
              (s[0] === 'relativeFrame' && s[1].axes === 'horizontal'),
          )
        ) {
          modifiers.push(fillMaxWidth());
        }
        if (
          !node.styles?.some(
            (s) =>
              (s[0] === 'frame' && (s[1].height != null || s[1].maxHeight != null)) ||
              (s[0] === 'relativeFrame' && s[1].axes === 'vertical'),
          )
        ) {
          modifiers.push(fillMaxHeight());
        }
        return (
          <Box
            key={id}
            modifiers={[
              ...modifiers,
              ...(node.shape === 'circle' ? [round(100)] : []),
              background(applyAlpha(color ?? '#00000000', alpha)),
            ]}
          />
        );
      case 'Icon': {
        if (node.uri) {
          return (
            <Image
              key={id}
              source={{ uri: node.uri }}
              contentScale="fit"
              contentDescription={node.accessibilityLabel}
              alpha={alpha}
              modifiers={[width(node.size), height(node.size), ...modifiers]}
            />
          );
        }
        const glyph = node.fallback;
        if (!glyph) return <Spacer key={id} modifiers={[width(0), height(0)]} />;
        return (
          <Text
            key={id}
            modifiers={modifiers}
            color={applyAlpha(color ?? node.color, alpha)}
            style={{ fontSize: fontSize ?? node.size }}
          >
            {glyph}
          </Text>
        );
      }
      default:
        throw new Error('Unknown scene node');
    }
  }
  try {
    const body = render(spec.root, 0);
    return seen.size === Object.keys(spec.elements).length ? body : null;
  } catch (error) {
    if (typeof console !== 'undefined') console.warn('[expo-widget-ui] scene render failed', error);
    return null;
  }
}
