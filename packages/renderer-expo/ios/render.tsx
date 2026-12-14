import type { ComponentProps, JSX } from 'react';
import {
  Background,
  Button,
  Divider,
  Link,
  ProgressView,
  Circle,
  HStack,
  Image,
  Rectangle,
  Spacer,
  Text,
  VStack,
  ZStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  tint,
  aspectRatio,
  background,
  buttonStyle,
  clipShape,
  clipped,
  containerRelativeFrame,
  contentTransition,
  environment,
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
  shapes,
  strokeBorder,
  symbolEffect,
} from '@expo/ui/swift-ui/modifiers';

import type { SceneStyle, WidgetSpec } from '../../core/scene';

// This function is also inlined into the isolated WidgetKit entry by the generator.
export function renderScene<A>(
  spec: WidgetSpec<A>,
  canvas?: { width: number; height: number },
  now: Date = new Date(),
  onAction?: (action: A, spec: WidgetSpec<A>) => void | Record<string, unknown>,
): JSX.Element | null {
  if (spec?.version !== 1 || !spec.elements || typeof spec.background !== 'string') return null;
  const seen = new Set<string>();

  function modifier(style: SceneStyle) {
    switch (style[0]) {
      case 'frame': {
        const { maxWidth, maxHeight, ...placement } = style[1];
        return frame({
          ...placement,
          maxWidth: maxWidth === 'fill' ? Infinity : maxWidth,
          maxHeight: maxHeight === 'fill' ? Infinity : maxHeight,
        });
      }
      case 'relativeFrame': {
        const { axes, span, count } = style[1];
        if (!canvas) return containerRelativeFrame(style[1]);
        const ratio = span / count;
        return axes === 'horizontal'
          ? frame({ width: canvas.width * ratio })
          : frame({ height: canvas.height * ratio });
      }
      case 'padding':
        return padding(style[1]);
      case 'fill':
        return foregroundStyle(style[1]);
      case 'background': {
        const paint = style[1];
        const shape = style[2];
        if (shape?.type === 'capsule') return background(paint, shapes.capsule());
        if (shape?.type === 'circle') return background(paint, shapes.circle());
        if (shape?.type === 'roundedRectangle') {
          return background(paint, shapes.roundedRectangle({ cornerRadius: shape.cornerRadius ?? 0 }));
        }
        return background(paint);
      }
      case 'clip':
        return clipShape(style[1], style[2]);
      case 'crop':
        return clipped();
      case 'fit':
        return aspectRatio(style[1]);
      case 'resizable':
        return resizable();
      case 'font':
        return font(style[1]);
      case 'lines':
        return lineLimit(style[1]);
      case 'minScale':
        return minimumScaleFactor(style[1]);
      case 'textAlign':
        return multilineTextAlignment(style[1]);
      case 'tabular':
        return monospacedDigit();
      case 'opacity':
        return opacity(style[1]);
      case 'offset':
        return offset(style[1]);
      case 'rotate':
        return rotationEffect(style[1]);
      case 'shadow':
        return shadow(style[1]);
      case 'border':
        return strokeBorder(style[1]);
      case 'symbolEffect': {
        const { effect, repeat, speed } = style[1];
        return symbolEffect({ effect } as Parameters<typeof symbolEffect>[0], {
          options: { repeat, speed },
        });
      }
      case 'contentTransition':
        return contentTransition(style[1]);
      case 'buttonStyle':
        return buttonStyle(style[1]);
      default:
        throw new Error('Unknown scene style');
    }
  }

  function render(id: string, depth: number): JSX.Element {
    if (depth > 24 || seen.size >= 384 || seen.has(id) || !Object.hasOwn(spec.elements, id)) {
      throw new Error('Invalid widget scene tree');
    }
    seen.add(id);
    const node = spec.elements[id];
    const modifiers = node.styles?.map(modifier) ?? [];
    if (node.accessibilityLabel) modifiers.push(accessibilityLabel(node.accessibilityLabel));
    switch (node.type) {
      case 'Row': {
        const { alignment } = node;
        const vertical =
          alignment === 'top' ||
          alignment === 'bottom' ||
          alignment === 'firstTextBaseline' ||
          alignment === 'lastTextBaseline'
            ? alignment
            : 'center';
        const children = node.children.map((child) => render(child, depth + 1));
        return (
          <HStack key={id} alignment={vertical} spacing={node.gap ?? 0} modifiers={modifiers}>
            {children}
          </HStack>
        );
      }
      case 'Column': {
        const alignment =
          node.alignment === 'leading' || node.alignment === 'trailing' ? node.alignment : 'center';
        const children = node.children.map((child) => render(child, depth + 1));
        return (
          <VStack key={id} alignment={alignment} spacing={node.gap ?? 0} modifiers={modifiers}>
            {children}
          </VStack>
        );
      }
      case 'Box': {
        const { alignment } = node;
        const placement =
          alignment === 'firstTextBaseline' || alignment === 'lastTextBaseline' ? 'center' : alignment;
        const children = node.children.map((child) => render(child, depth + 1));
        return (
          <ZStack key={id} alignment={placement} modifiers={modifiers}>
            {children}
          </ZStack>
        );
      }
      case 'Text':
        return (
          <Text key={id} modifiers={modifiers}>
            {node.text}
          </Text>
        );
      case 'Divider':
        return <Divider key={id} modifiers={modifiers} />;
      case 'Progress':
        return (
          <ProgressView
            key={id}
            value={node.value}
            modifiers={node.color ? [tint(node.color), ...modifiers] : modifiers}
          />
        );
      case 'Clock':
        return <Text key={id} date={now} dateStyle="time" modifiers={modifiers} />;
      case 'Timer':
        return (
          <Text
            key={id}
            timerInterval={{ lower: now, upper: new Date(node.to) }}
            countsDown={node.countsDown ?? true}
            modifiers={modifiers}
          >
            {node.fallback ?? ''}
          </Text>
        );
      case 'RelativeDate': {
        const locale = node.locale ? [environment({ key: 'locale', value: node.locale })] : [];
        return (
          <Text
            key={id}
            date={new Date(node.date)}
            dateStyle="relative"
            modifiers={[...locale, ...(modifiers ?? [])]}
          />
        );
      }
      case 'Button': {
        const children = node.children.map((child) => render(child, depth + 1));
        if (node.destination)
          return (
            <Link key={id} destination={node.destination} modifiers={modifiers}>
              {children}
            </Link>
          );
        return (
          <Button
            key={id}
            target={node.target}
            onPress={() => onAction?.(node.action, spec)}
            modifiers={modifiers}
          >
            {children}
          </Button>
        );
      }
      case 'Image': {
        const styles = node.styles ?? [];
        if (!styles.some((style) => style[0] === 'resizable')) {
          return <Image key={id} uiImage={node.uri} modifiers={modifiers} />;
        }
        // An aspect-filled image reports the size it needs at the proposed
        // width, which can exceed the proposed height and stretch every
        // ancestor stack (for example, a 1:1 photo in a 58% height frame).
        // Lay the image out as the background of a flexible clear rectangle:
        // the rectangle takes exactly the proposed frame, and `clipped`
        // trims the overflow without the image affecting the layout.
        const imageStyles = styles.filter((style) => style[0] === 'resizable' || style[0] === 'fit');
        const containerStyles = styles.filter((style) => style[0] !== 'resizable' && style[0] !== 'fit');
        return (
          <Background
            key={id}
            modifiers={[
              ...containerStyles.map(modifier),
              ...(node.accessibilityLabel ? [accessibilityLabel(node.accessibilityLabel)] : []),
            ]}
          >
            <Rectangle modifiers={[foregroundStyle('#00000000')]} />
            <Background.Content>
              <Image uiImage={node.uri} modifiers={imageStyles.map(modifier)} />
            </Background.Content>
          </Background>
        );
      }
      case 'Icon':
        if (node.uri)
          return (
            <Image
              key={id}
              uiImage={node.uri}
              modifiers={[resizable(), frame({ width: node.size, height: node.size }), ...modifiers]}
            />
          );
        return (
          <Image
            key={id}
            systemName={node.name as ComponentProps<typeof Image>['systemName']}
            size={node.size}
            color={node.color}
            modifiers={modifiers}
          />
        );
      case 'Shape':
        return node.shape === 'circle' ? (
          <Circle key={id} modifiers={modifiers} />
        ) : (
          <Rectangle key={id} modifiers={modifiers} />
        );
      case 'Spacer':
        return <Spacer key={id} minLength={node.minLength} modifiers={modifiers} />;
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
