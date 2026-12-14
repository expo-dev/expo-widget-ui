import type { JsonObject, WidgetAction } from '../protocol/actions';
import type { CustomComponentManifestMap, RenderEnvironment } from '../protocol/nodes';
import type { CustomSceneTemplate } from './scene';

/** Input passed to a custom component renderer. `props` already includes the
 * merged `binding` object. */
export interface CustomComponentContext {
  name: string;
  props: JsonObject;
  data: JsonObject;
  environment: RenderEnvironment;
}

/** Return an ID-less scene template, or `null` to use the built-in renderer. */
export type CustomComponentRenderer = (
  name: string,
  context: CustomComponentContext,
) => CustomSceneTemplate<WidgetAction> | null | undefined;

/**
 * Optional extensions for the JSON/custom-node route.
 *
 * `manifest` is used by preview and publisher preflight, `icons` provides
 * Android glyph fallbacks, and `render` is inlined by the code generator for
 * isolated widget entries.
 */
export interface WidgetExtensions {
  manifest?: CustomComponentManifestMap;
  render?: CustomComponentRenderer;
  icons?: Record<string, string>;
}