/**
 * TSX-first cross-platform widget rendering for Expo.
 *
 * This entry is the scene API:
 * `createScene`, `Scene` / `createTemplate`, `SceneView`, `registerWidget` and
 * `publishScene`. It renders one serializable `WidgetScene` through
 * `@expo/ui/swift-ui` or `@expo/ui/jetpack-compose` in both the app and the
 * generated Expo Widgets entry.
 *
 * JSON documents, `WidgetView`, the editor and `publishWidget` live in
 * `expo-widget-ui/json`.
 *
 * @example
 * ```tsx
 * import { Scene, SceneView, createScene } from 'expo-widget-ui';
 *
 * const scene = createScene(<Scene.Text>Hello</Scene.Text>);
 * <SceneView scene={scene} size={{ width: 160, height: 160 }} />;
 * ```
 *
 * @packageDocumentation
 */
export * from './packages/core/scene';
export * from './packages/core/family';
export * from './packages/core/jsx';
export type { JsonObject, JsonValue, WidgetAction } from './packages/protocol/actions';
export type {
  CustomComponentManifest,
  CustomComponentManifestMap,
  RenderEnvironment,
  SupportLevel,
  WidgetPlatform,
} from './packages/protocol/nodes';
export * from './packages/preview/native';
export * from './packages/preview/sizes';
export { registerWidget } from './packages/publisher/channel';
export type {
  Registration,
  SnapshotHost,
  Target,
} from './packages/publisher/channel';
export * from './packages/publisher/scene';
export * from './packages/publisher/timeline';