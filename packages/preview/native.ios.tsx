import { Host } from '@expo/ui';
import { ZStack } from '@expo/ui/swift-ui';
import { background, environment, frame } from '@expo/ui/swift-ui/modifiers';
import { renderScene } from '../renderer-expo/ios/render';
import type { SceneViewProps } from './native';

/** Render a `WidgetScene` through SwiftUI in the app preview. */
export function SceneView<A>({
  scene,
  size,
  now,
  onAction,
  locale,
  appearance,
  layoutDirection,
}: SceneViewProps<A>) {
  return (
    <Host
      style={size}
      matchContents={!size}
      layoutDirection={
        layoutDirection === 'rtl' ? 'rightToLeft' : layoutDirection === 'ltr' ? 'leftToRight' : undefined
      }
      colorScheme={appearance}
      ignoreSafeArea="all"
    >
      <ZStack
        modifiers={[
          ...(locale ? [environment({ key: 'locale', value: locale })] : []),
          frame({ maxWidth: Infinity, maxHeight: Infinity }),
          // The desktop host paints this through `containerBackground`.
          background(scene.background),
        ]}
      >
        {renderScene(scene, size, now, onAction)}
      </ZStack>
    </Host>
  );
}
