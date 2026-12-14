import type { RenderEnvironment } from '../core';
import type { WidgetSpec } from '../core/scene';

/**
 * Props for the native scene preview host.
 *
 * `size` is in points on iOS and dp on Android. Pass the real home-screen size
 * for the current family. `onAction` receives actions from `Scene.Button` /
 * `Scene.Pressable` nodes.
 */
export interface SceneViewProps<A> {
  scene: WidgetSpec<A>;
  size?: RenderEnvironment['size'];
  now?: Date;
  locale?: string;
  layoutDirection?: RenderEnvironment['layoutDirection'];
  appearance?: RenderEnvironment['appearance'];
  onAction?: (action: A, scene: WidgetSpec<A>) => void;
}
