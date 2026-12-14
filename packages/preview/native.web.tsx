import type { CSSProperties } from 'react';
import type { SceneViewProps } from './types';
import { renderScene } from '../renderer-expo/web/render';

/** Render a `WidgetScene` as a DOM preview aligned with the iOS SwiftUI renderer. */
export function SceneView<A>({
  scene,
  size,
  now,
  onAction,
  locale,
  appearance,
  layoutDirection,
}: SceneViewProps<A>) {
  const scheme = appearance ?? 'light';
  const style: CSSProperties = {
    display: size ? 'flex' : 'inline-flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    width: size?.width,
    height: size?.height,
    background: scene.background,
    color: scheme === 'dark' ? '#FFFFFF' : '#000000',
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    overflow: 'hidden',
    boxSizing: 'border-box',
    position: 'relative',
    direction: layoutDirection === 'rtl' ? 'rtl' : 'ltr',
  };
  return (
    <div className="expo-widget-ui-preview" lang={locale} style={style}>
      {renderScene(scene, size, now, onAction, {
        locale,
        appearance: scheme,
        layoutDirection,
      })}
    </div>
  );
}
