import { background, clip, fillMaxHeight, fillMaxWidth, Shapes } from '@expo/ui/jetpack-compose/modifiers';
import { Box } from '@expo/ui/jetpack-compose';
import { Host } from '@expo/ui';
import { renderScene } from '../renderer-expo/android/render';
import type { SceneViewProps } from './native';

/** Render a `WidgetScene` through Jetpack Compose in the app preview. */
export function SceneView<A>({
  scene,
  size,
  now,
  onAction,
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
      {/* The generated widget entry also renders the scene inside a Box. */}
      <Box modifiers={[fillMaxWidth(), fillMaxHeight(), background(scene.background)]}>
        {renderScene(
          scene,
          size,
          now,
          onAction,
          (radius) => clip(Shapes.RoundedCorner(radius)),
        )}
      </Box>
    </Host>
  );
}
