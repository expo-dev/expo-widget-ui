import type { WidgetSpec } from '../core/scene';
import type { RenderEnvironment } from '../core';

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
/** Platform entry point. Unsupported hosts throw instead of rendering a web fallback. */
export function SceneView<A>(_props: SceneViewProps<A>): React.ReactNode {
  throw new Error('No Expo UI adapter for this host');
}
