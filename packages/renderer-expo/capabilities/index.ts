import type {
  CustomComponentManifestMap,
  RenderEnvironment,
  SupportLevel,
  WidgetDocument,
  WidgetNode,
} from '../../protocol/nodes';
import { selectRoot } from '../../core/normalize';
import { resolveToken } from '../../core/tokens';

export type { SupportLevel } from '../../protocol/nodes';
export interface CapabilityMatrix {
  environment: RenderEnvironment;
  components: Record<WidgetNode['type'], SupportLevel>;
  properties: Record<string, SupportLevel>;
}
export type CompatibilityMode = 'strict' | 'fallback' | 'diagnostic';
export interface DiagnoseOptions {
  manifest?: CustomComponentManifestMap;
  icons?: Record<string, string>;
}

export function capabilities(environment: RenderEnvironment): CapabilityMatrix {
  const { host, platform, sdkVersion = 58, osVersion } = environment;
  const android = platform === 'android';
  const glance = android && host === 'widget';
  const unknown = platform === 'harmony' || sdkVersion !== 58;
  const native = unknown ? 'unverified' : 'native';
  const interactive = !android && host === 'widget' && (osVersion ?? 17) < 17 ? 'unsupported' : native;
  return {
    environment: { ...environment, sdkVersion },
    components: {
      row: native,
      column: native,
      stack: native,
      text: native,
      image: native,
      icon: android ? 'emulated' : native,
      custom: 'unverified',
      button: interactive,
      progress: native,
      spacer: android ? 'emulated' : native,
      divider: android ? 'emulated' : native,
    },
    properties: {
      width: native,
      height: native,
      padding: native,
      gap: android ? 'emulated' : native,
      alignment: native,
      radius: glance && (osVersion ?? 0) < 31 ? 'unsupported' : native,
      background: native,
      fontSize: native,
      fontWeight: glance ? 'emulated' : native,
      color: native,
      maxLines: native,
      accessibilityLabel: glance ? 'unsupported' : native,
      fit: native,
      dispatch: interactive,
      refresh: interactive,
      navigate: glance ? 'unsupported' : native,
    },
  };
}

export function diagnose(
  document: WidgetDocument,
  matrix: CapabilityMatrix,
  options: DiagnoseOptions = {},
) {
  const issues: string[] = [];
  const platform = matrix.environment.platform;
  const unknown = platform === 'harmony' || (matrix.environment.sdkVersion ?? 58) !== 58;
  function check(id: string, name: string, level: SupportLevel) {
    if (level !== 'native' && level !== 'emulated')
      issues.push(id + ': ' + name + ' ' + (level ?? 'unknown'));
  }
  function supported(manifest: CustomComponentManifestMap[string]) {
    if (unknown) return false;
    if (manifest.platforms && !manifest.platforms.includes(platform)) return false;
    return (manifest.support?.[platform] ?? 'native') === 'native' ||
      manifest.support?.[platform] === 'emulated';
  }
  function custom(id: string, component: string) {
    const manifest = options.manifest?.[component];
    if (!manifest) {
      issues.push(id + ': custom component ' + component + ' is not registered');
      return;
    }
    const level = unknown ? 'unverified' : (manifest.support?.[platform] ?? 'native');
    if (manifest.platforms && !manifest.platforms.includes(platform))
      issues.push(id + ': custom component ' + component + ' unsupported on ' + platform);
    else check(id, 'custom component ' + component, level);
  }
  function icon(id: string, node: Extract<WidgetNode, { type: 'icon' }>) {
    check(id, node.type, matrix.components.icon);
    if (platform !== 'android' || matrix.environment.host !== 'widget') return;
    const glyph = options.icons?.[node.name];
    if (node.uri || node.fallback || (typeof glyph === 'string' && glyph.length > 0)) return;
    const override = options.manifest?.icon;
    if (override && supported(override)) return;
    issues.push(
      id + ': icon ' + node.name + ' cannot resolve on Android; add uri, fallback, an icons map, or an icon component',
    );
  }
  function visit(node: WidgetNode) {
    if (node.type === 'custom') custom(node.id, node.component);
    else if (node.type === 'icon') icon(node.id, node);
    else check(node.id, node.type, matrix.components[node.type]);
    for (const key of Object.keys(node.style ?? {})) check(node.id, key, matrix.properties[key]);
    if (node.accessibilityLabel !== undefined && node.type !== 'image') {
      check(node.id, 'accessibilityLabel', matrix.properties.accessibilityLabel);
    }
    if (node.action) check(node.id, node.action.type, matrix.properties[node.action.type]);
    if ('children' in node) {
      const glance = matrix.environment.platform === 'android' && matrix.environment.host === 'widget';
      const gap = resolveToken(document.tokens, node.style?.gap ?? 0, matrix.environment.appearance);
      const count = gap && node.type !== 'stack' ? node.children.length * 2 - 1 : node.children.length;
      if (glance && count > 10) issues.push(node.id + ': Glance child limit exceeded');
      node.children.forEach(visit);
    }
  }
  visit(selectRoot(document, matrix.environment));
  return issues;
}
