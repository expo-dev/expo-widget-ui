import { requireOptionalNativeModule } from 'expo';
import { type RenderEnvironment } from '../core';
import { familyForSize } from '../core/family';

type Size = NonNullable<RenderEnvironment['size']>;
type Family = NonNullable<RenderEnvironment['family']>;

/**
 * Measured Android widget bounds in dp, grouped by family, for a registered
 * kind. Requires the companion `expo-widgets` measurements patch; without it
 * this returns an empty object.
 */
export function getAndroidWidgetSizes(kind: string): Partial<Record<Family, Size>> {
  const host = requireOptionalNativeModule<{ getWidgetSizes?: (name: string) => Size[] }>('ExpoWidgets');
  const sizes: Partial<Record<Family, Size>> = {};
  for (const size of host?.getWidgetSizes?.(kind) ?? []) {
    const family = familyForSize(size);
    if (family && Number.isFinite(size.width) && Number.isFinite(size.height)) sizes[family] ??= size;
  }
  return sizes;
}
